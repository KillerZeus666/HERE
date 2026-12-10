-- Aviso por demora en la llegada y nivel de batería durante el viaje (issue #7).
--
-- Demora: trips.eta_at se calcula al iniciar el viaje (misma fórmula que network_trips). Una tarea de pg_cron
-- corre cada minuto private.notify_overdue_trips(): si el viaje sigue en curso 15 min después de eta_at, avisa
-- una sola vez a los contactos con "Si no confirmo mi llegada" (checkin) y marca trips.overdue_notified_at.
--
-- Batería: va en su propia tabla trip_battery y no en trips, porque trips lo puede leer toda la Red HERE
-- cuando el viaje es público. trip_battery solo la ven la dueña y los contactos con "Ver mi batería".
--
-- Idempotente: se puede correr varias veces.

-- ─────────────────────────────────────────────────────────────── demora
alter table public.trips add column if not exists eta_at timestamptz;
alter table public.trips add column if not exists overdue_notified_at timestamptz;
create index if not exists trips_overdue_idx on public.trips (eta_at) where status = 'route' and overdue_notified_at is null;

-- Minutos estimados de viaje: distancia en línea recta × 1,35 (calles) a 22 km/h + 4 min (mín. 6).
-- Null sin coordenadas: sin una estimación confiable no se avisa por demora.
create or replace function private.trip_eta_minutes(o_lat double precision, o_lng double precision, d_lat double precision, d_lng double precision)
returns int language sql immutable set search_path = '' as $$
  select case when o_lat is null or o_lng is null or d_lat is null or d_lng is null then null else
    greatest(6, round(
      2 * 6371 * asin(sqrt(
        power(sin(radians(d_lat - o_lat) / 2), 2)
        + cos(radians(o_lat)) * cos(radians(d_lat)) * power(sin(radians(d_lng - o_lng) / 2), 2)
      )) * 1.35 / 22 * 60 + 4
    )::int)
  end
$$;

-- Al crear el viaje (o al completar sus coordenadas después) se calcula eta_at si la app no la mandó.
-- Si eta_at cambia (la usuaria extiende el viaje o se recalcula), el aviso de demora vuelve a quedar pendiente.
create or replace function private.trip_set_eta()
returns trigger language plpgsql set search_path = '' as $$
declare
  mins int;
begin
  if new.eta_at is null then
    mins := private.trip_eta_minutes(new.origin_lat, new.origin_lng, new.dest_lat, new.dest_lng);
    if mins is not null then new.eta_at := new.started_at + make_interval(mins => mins); end if;
  end if;
  if tg_op = 'UPDATE' and new.eta_at is distinct from old.eta_at then new.overdue_notified_at := null; end if;
  return new;
end $$;
revoke execute on function private.trip_set_eta() from public, anon, authenticated;
drop trigger if exists trips_set_eta on public.trips;
create trigger trips_set_eta before insert or update of eta_at, origin_lat, origin_lng, dest_lat, dest_lng on public.trips
  for each row execute function private.trip_set_eta();

-- Viajes en curso sin eta_at (iniciados antes de esta migración).
update public.trips
set eta_at = started_at + make_interval(mins => private.trip_eta_minutes(origin_lat, origin_lng, dest_lat, dest_lng))
where status in ('route', 'alert') and eta_at is null and origin_lat is not null and dest_lat is not null;

-- Nuevo tipo de aviso "overdue" en el registro por contacto y en la bandeja de la app.
alter table public.contact_notifications drop constraint if exists contact_notifications_kind_check;
alter table public.contact_notifications add constraint contact_notifications_kind_check
  check (kind in ('start', 'alert', 'arrival', 'overdue'));
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('companion', 'trip_started', 'alert', 'arrival', 'verification', 'overdue'));

-- Busca viajes demorados y avisa una sola vez. El update marca el viaje en la misma sentencia que lo elige
-- ("for update skip locked"), así dos ejecuciones simultáneas nunca avisan dos veces.
-- Solo viajes en "route": en "alert" el círculo ya recibió la alerta. Se ignoran los que vencieron hace más de
-- 6 h (viajes olvidados sin cerrar) para no avisar de golpe al activar la tarea.
create or replace function private.notify_overdue_trips()
returns int language plpgsql security definer set search_path = '' as $$
declare
  t   record;
  who text;
  pic text;
  n   int := 0;
begin
  for t in
    update public.trips tr set overdue_notified_at = now()
    where tr.id in (
      select x.id from public.trips x
      where x.status = 'route' and x.overdue_notified_at is null and x.eta_at is not null
        and now() > x.eta_at + interval '15 minutes' and x.eta_at > now() - interval '6 hours'
      for update skip locked
    )
    returning tr.id, tr.user_id, tr.destination, tr.eta_at
  loop
    n := n + 1;
    insert into public.contact_notifications (contact_id, trip_id, kind)
    select c.id, t.id, 'overdue' from public.trusted_contacts c
    where c.owner_id = t.user_id and c.checkin;

    select public.display_name(p.full_name), p.avatar_url into who, pic from public.profiles p where p.id = t.user_id;
    insert into public.notifications (user_id, actor_id, kind, title, body, actor_name, actor_avatar, trip_id)
    select distinct c.contact_user_id, t.user_id, 'overdue',
           coalesce(who, 'Tu amiga') || ' aún no confirma su llegada',
           'Debía llegar a ' || t.destination || ' hacia las ' || to_char(t.eta_at at time zone 'America/Bogota', 'HH24:MI') || '. Abre el viaje para ver dónde está.',
           who, pic, t.id
    from public.trusted_contacts c
    where c.owner_id = t.user_id and c.checkin and c.contact_user_id is not null and c.contact_user_id <> t.user_id;
  end loop;
  return n;
end $$;
revoke execute on function private.notify_overdue_trips() from public, anon, authenticated;

-- Tarea programada (requiere la extensión pg_cron: Database → Extensions en el panel de Supabase).
create extension if not exists pg_cron;
do $$
begin
  if exists (select 1 from cron.job where jobname = 'notify-overdue-trips') then
    perform cron.unschedule('notify-overdue-trips');
  end if;
  perform cron.schedule('notify-overdue-trips', '* * * * *', 'select private.notify_overdue_trips()');
end $$;

-- ─────────────────────────────────────────────────────────────── batería
create table if not exists public.trip_battery (
  trip_id     uuid primary key references public.trips (id) on delete cascade,
  level       smallint not null check (level between 0 and 100),
  charging    boolean not null default false,
  reported_at timestamptz not null default now()
);

-- ¿La usuaria actual puede ver la batería de este viaje? La dueña, o un contacto suyo con "Ver mi batería".
create or replace function private.can_view_battery(p_trip uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip and (
      t.user_id = (select auth.uid())
      or exists (
        select 1 from public.trusted_contacts c
        where c.owner_id = t.user_id and c.contact_user_id = (select auth.uid()) and c.battery
      )
    )
  )
$$;
revoke execute on function private.can_view_battery(uuid) from public, anon;
grant execute on function private.can_view_battery(uuid) to authenticated;

alter table public.trip_battery enable row level security;
drop policy if exists "batería: dueña y contactos con batería" on public.trip_battery;
drop policy if exists "batería: la dueña reporta" on public.trip_battery;
drop policy if exists "batería: la dueña actualiza" on public.trip_battery;
create policy "batería: dueña y contactos con batería" on public.trip_battery
  for select to authenticated using (private.can_view_battery(trip_id));
create policy "batería: la dueña reporta" on public.trip_battery
  for insert to authenticated with check (
    exists (select 1 from public.trips t where t.id = trip_id and t.user_id = (select auth.uid()) and t.status in ('route', 'alert'))
  );
create policy "batería: la dueña actualiza" on public.trip_battery
  for update to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.user_id = (select auth.uid()) and t.status in ('route', 'alert')))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.user_id = (select auth.uid()) and t.status in ('route', 'alert')));
revoke all on public.trip_battery from anon, authenticated;
grant select, insert, update on public.trip_battery to authenticated;

notify pgrst, 'reload schema';
