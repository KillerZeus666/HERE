-- Centro de notificaciones y "Quiénes la acompañan" en la vista del viaje.
--
-- 1. trip_watchers: quien puede ver un viaje (dueña, red o círculo) también ve quiénes lo acompañan,
--    para que la lista se actualice en vivo por Realtime en ambos lados.
-- 2. public.trip_companions(trip): nombre corto, foto/avatar y verificación de cada acompañante.
--    profiles solo deja leer el propio perfil, así que la lectura pasa por una función SECURITY DEFINER.
-- 3. public.notifications: bandeja por usuaria (RLS por user_id). Solo la escriben los triggers;
--    la dueña puede leer, marcar como leída y borrar.
-- 4. Triggers: alguien empieza a acompañarte · una amiga inicia viaje · activa una alerta · llega bien ·
--    cambia tu verificación.

-- ── 1. acompañantes visibles para quien ve el viaje
drop policy if exists "acompañar: ver las propias o de mi viaje" on public.trip_watchers;
create policy "acompañar: ver las propias o de viajes visibles" on public.trip_watchers
  for select to authenticated using (
    user_id = (select auth.uid()) or (select private.can_view_trip(trip_id))
  );

-- ── 2. lista de acompañantes
create or replace function private.trip_companions(p_trip uuid)
returns table (user_id uuid, name text, avatar text, verified boolean, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select w.user_id, public.display_name(p.full_name), p.avatar_url, p.verification_status = 'approved', w.created_at
  from public.trip_watchers w
  join public.profiles p on p.id = w.user_id
  where w.trip_id = p_trip and private.can_view_trip(p_trip)
  order by w.created_at
$$;
revoke execute on function private.trip_companions(uuid) from public, anon;
grant execute on function private.trip_companions(uuid) to authenticated;

create or replace function public.trip_companions(p_trip uuid)
returns table (user_id uuid, name text, avatar text, verified boolean, since timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from private.trip_companions(p_trip)
$$;
revoke execute on function public.trip_companions(uuid) from public, anon;
grant execute on function public.trip_companions(uuid) to authenticated;

-- ── 3. bandeja de notificaciones
create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('companion','trip_started','alert','arrival','verification')),
  title        text not null,
  body         text not null default '',
  actor_name   text,
  actor_avatar text,
  trip_id      uuid references public.trips (id) on delete cascade,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_trip_idx on public.notifications (trip_id);

alter table public.notifications enable row level security;

create policy "notificaciones: leer las propias" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "notificaciones: marcar las propias" on public.notifications
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notificaciones: borrar las propias" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

alter publication supabase_realtime add table public.notifications;

-- Destinatarias de un viaje: su círculo con cuenta HERE y quienes la acompañan (nunca ella misma).
create or replace function private.trip_audience(p_trip uuid)
returns table (user_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct u from (
    select c.contact_user_id as u
    from public.trips t join public.trusted_contacts c on c.owner_id = t.user_id
    where t.id = p_trip and c.contact_user_id is not null
    union
    select w.user_id from public.trip_watchers w where w.trip_id = p_trip
  ) x
  where u is not null and u <> (select t.user_id from public.trips t where t.id = p_trip)
$$;
revoke execute on function private.trip_audience(uuid) from public, anon, authenticated;

-- ── 4a. alguien empieza a acompañarte
create or replace function private.notify_companion()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  who   text;
  pic   text;
begin
  select t.user_id into owner from public.trips t where t.id = new.trip_id and t.status in ('route','alert');
  if owner is null or owner = new.user_id then return new; end if;
  select public.display_name(p.full_name), p.avatar_url into who, pic from public.profiles p where p.id = new.user_id;
  insert into public.notifications (user_id, kind, title, body, actor_name, actor_avatar, trip_id)
  values (owner, 'companion', coalesce(who, 'Una usuaria') || ' ahora te acompaña en tu viaje', 'Puede ver tu ubicación en vivo hasta que llegues.', who, pic, new.trip_id);
  return new;
end $$;
revoke execute on function private.notify_companion() from public, anon, authenticated;

drop trigger if exists trip_watchers_notify on public.trip_watchers;
create trigger trip_watchers_notify after insert on public.trip_watchers
  for each row execute function private.notify_companion();

-- ── 4b. una amiga inicia un viaje (avisa a su círculo con cuenta HERE)
create or replace function private.notify_trip_started()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  who text;
  pic text;
begin
  select public.display_name(p.full_name), p.avatar_url into who, pic from public.profiles p where p.id = new.user_id;
  insert into public.notifications (user_id, kind, title, body, actor_name, actor_avatar, trip_id)
  select distinct c.contact_user_id, 'trip_started', coalesce(who, 'Una amiga') || ' inició un viaje',
         'Va hacia ' || new.destination || ' en ' || new.platform || '. Acompáñala.', who, pic, new.id
  from public.trusted_contacts c
  where c.owner_id = new.user_id and c.contact_user_id is not null and c.contact_user_id <> new.user_id;
  return new;
end $$;
revoke execute on function private.notify_trip_started() from public, anon, authenticated;

drop trigger if exists trips_notify_started on public.trips;
create trigger trips_notify_started after insert on public.trips
  for each row execute function private.notify_trip_started();

-- ── 4c. llegó bien (círculo + acompañantes)
create or replace function private.notify_trip_arrival()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  who text;
  pic text;
begin
  if new.status = 'ok' and old.status <> 'ok' then
    select public.display_name(p.full_name), p.avatar_url into who, pic from public.profiles p where p.id = new.user_id;
    insert into public.notifications (user_id, kind, title, body, actor_name, actor_avatar, trip_id)
    select a.user_id, 'arrival', coalesce(who, 'Tu amiga') || ' llegó bien a su destino', 'Llegó a ' || new.destination || '.', who, pic, new.id
    from private.trip_audience(new.id) a;
  end if;
  return new;
end $$;
revoke execute on function private.notify_trip_arrival() from public, anon, authenticated;

drop trigger if exists trips_notify_arrival on public.trips;
create trigger trips_notify_arrival after update of status on public.trips
  for each row execute function private.notify_trip_arrival();

-- ── 4d. alerta (círculo + acompañantes)
create or replace function private.notify_alert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  who text;
  pic text;
  t   public.trips%rowtype;
begin
  select * into t from public.trips where id = new.trip_id;
  if t.id is null then return new; end if;
  select public.display_name(p.full_name), p.avatar_url into who, pic from public.profiles p where p.id = t.user_id;
  insert into public.notifications (user_id, kind, title, body, actor_name, actor_avatar, trip_id)
  select a.user_id, 'alert', coalesce(who, 'Una amiga') || ' activó una alerta',
         'Va en ' || t.platform || ', placa ' || t.plate || '. Abre el viaje para ver su ubicación.', who, pic, t.id
  from private.trip_audience(t.id) a;
  return new;
end $$;
revoke execute on function private.notify_alert() from public, anon, authenticated;

drop trigger if exists alerts_notify on public.alerts;
create trigger alerts_notify after insert on public.alerts
  for each row execute function private.notify_alert();

-- ── 4e. verificación de identidad
create or replace function private.notify_verification()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.verification_status is distinct from old.verification_status and new.verification_status in ('approved','rejected','in_review') then
    insert into public.notifications (user_id, kind, title, body)
    values (new.id, 'verification',
      case new.verification_status
        when 'approved' then 'Tu identidad fue verificada'
        when 'rejected' then 'No pudimos verificar tu identidad'
        else 'Estamos revisando tu identidad' end,
      case new.verification_status
        when 'approved' then 'Ya tienes tu insignia de verificada y acceso a toda la red.'
        when 'rejected' then 'Vuelve a enviar tus fotos desde tu perfil.'
        else 'Te avisaremos apenas terminemos.' end);
  end if;
  return new;
end $$;
revoke execute on function private.notify_verification() from public, anon, authenticated;

drop trigger if exists profiles_notify_verification on public.profiles;
create trigger profiles_notify_verification after update of verification_status on public.profiles
  for each row execute function private.notify_verification();
