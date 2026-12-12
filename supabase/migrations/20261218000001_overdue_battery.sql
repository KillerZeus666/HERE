-- Aviso automático por demora en la llegada y nivel de batería durante el viaje (issue #7).
-- Idempotente: se puede correr varias veces.
--
-- 1. trips.eta_at: hora estimada de llegada. La manda la app al iniciar (misma fórmula que lib/geo.ts);
--    si no llega, se calcula aquí. trips.overdue_notified_at marca que ya se avisó la demora.
-- 2. "Voy a tardar más": al cambiar eta_at se reinicia overdue_notified_at (puede volver a avisarse).
-- 3. private.notify_overdue_trips(): viajes en ruta 15 min después de eta_at → aviso 'overdue' una sola vez
--    a los contactos con "Si no confirmo mi llegada" (checkin). pg_cron la corre cada minuto.
-- 4. Batería: tabla aparte public.trip_battery (no en trips: trips va por Realtime con la fila completa
--    a todas las que ven el viaje, incluida la Red HERE). La ven solo la dueña y los contactos enlazados
--    con "Ver mi batería" activo. Se escribe solo con public.report_trip_battery() y se borra al terminar.

-- ── 1. columnas nuevas en trips
alter table public.trips
  add column if not exists eta_at              timestamptz,
  add column if not exists overdue_notified_at timestamptz;

-- Para que el cron solo recorra los viajes que todavía pueden avisar.
create index if not exists trips_overdue_idx on public.trips (eta_at)
  where status = 'route' and overdue_notified_at is null;

-- ── 1b/2. ETA por defecto al iniciar y reinicio del aviso al extenderla
create or replace function private.trip_eta()
returns trigger language plpgsql set search_path = '' as $$
declare
  mins int;
begin
  if tg_op = 'INSERT' then
    if new.eta_at is null then
      -- Misma fórmula que network_trips y lib/geo.ts (estimateTrip): Haversine × 1,35 a 22 km/h + 4 min (mín. 6).
      -- Sin coordenadas: trayecto urbano típico de 7 km (23 min).
      mins := case when new.origin_lat is not null and new.dest_lat is not null then
        greatest(6, round(
          2 * 6371 * asin(sqrt(
            power(sin(radians(new.dest_lat - new.origin_lat) / 2), 2)
            + cos(radians(new.origin_lat)) * cos(radians(new.dest_lat)) * power(sin(radians(new.dest_lng - new.origin_lng) / 2), 2)
          )) * 1.35 / 22 * 60 + 4
        )::int)
      else 23 end;
      new.eta_at := new.started_at + make_interval(mins => mins);
    end if;
    new.overdue_notified_at := null;
  elsif new.eta_at is distinct from old.eta_at then
    new.overdue_notified_at := null;
  end if;
  -- Entre 6 min y 24 h después de la salida: un valor absurdo no deja el aviso sin efecto ni lo dispara de inmediato.
  if new.eta_at is not null then
    new.eta_at := least(greatest(new.eta_at, new.started_at + interval '6 minutes'), new.started_at + interval '24 hours');
  end if;
  return new;
end $$;
revoke execute on function private.trip_eta() from public, anon, authenticated;

drop trigger if exists trips_eta on public.trips;
create trigger trips_eta before insert or update of eta_at on public.trips
  for each row execute function private.trip_eta();

-- ── 3a. nuevo tipo de aviso 'overdue'
alter table public.contact_notifications drop constraint if exists contact_notifications_kind_check;
alter table public.contact_notifications add constraint contact_notifications_kind_check
  check (kind in ('start','alert','arrival','overdue'));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('companion','trip_started','alert','arrival','verification','overdue'));

-- ── 3b. avisos por demora (una sola vez por viaje: el UPDATE marca y devuelve solo los que no tenían marca)
create or replace function private.notify_overdue_trips()
returns int language plpgsql security definer set search_path = '' as $$
declare
  t     record;
  who   text;
  pic   text;
  total int := 0;
begin
  for t in
    update public.trips
       set overdue_notified_at = now()
     where status = 'route'
       and eta_at is not null
       and overdue_notified_at is null
       and now() > eta_at + interval '15 minutes'
    returning id, user_id, destination
  loop
    total := total + 1;

    insert into public.contact_notifications (contact_id, trip_id, kind)
    select c.id, t.id, 'overdue' from public.trusted_contacts c
    where c.owner_id = t.user_id and c.checkin;

    select public.display_name(p.full_name), p.avatar_url into who, pic from public.profiles p where p.id = t.user_id;
    insert into public.notifications (user_id, actor_id, kind, title, body, actor_name, actor_avatar, trip_id)
    select distinct c.contact_user_id, t.user_id, 'overdue',
           coalesce(who, 'Tu amiga') || ' aún no confirma su llegada',
           'Debía llegar a ' || t.destination || ' hace más de 15 minutos. Escríbele o llámala.', who, pic, t.id
    from public.trusted_contacts c
    where c.owner_id = t.user_id and c.checkin and c.contact_user_id is not null and c.contact_user_id <> t.user_id;
  end loop;
  return total;
end $$;
revoke execute on function private.notify_overdue_trips() from public, anon, authenticated;

-- ── 3c. pg_cron: cada minuto (reprograma si ya existía)
create extension if not exists pg_cron with schema pg_catalog;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'here-overdue-trips';
  perform cron.schedule('here-overdue-trips', '* * * * *', 'select private.notify_overdue_trips()');
end $$;

-- ── 4. batería durante el viaje
create table if not exists public.trip_battery (
  trip_id    uuid primary key references public.trips (id) on delete cascade,
  level      smallint not null check (level between 0 and 100),
  charging   boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.trip_battery enable row level security;

-- ¿La usuaria actual puede ver la batería de este viaje? La dueña, o un contacto enlazado con "Ver mi batería".
create or replace function private.can_see_battery(tid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t
    where t.id = tid and (
         t.user_id = (select auth.uid())
      or (private.is_verified() and exists (
            select 1 from public.trusted_contacts c
            where c.owner_id = t.user_id and c.contact_user_id = (select auth.uid()) and c.battery))
    )
  )
$$;
revoke execute on function private.can_see_battery(uuid) from public, anon;
grant execute on function private.can_see_battery(uuid) to authenticated;

revoke all on public.trip_battery from anon, authenticated;
grant select on public.trip_battery to authenticated;
drop policy if exists "batería: dueña o contacto con batería" on public.trip_battery;
create policy "batería: dueña o contacto con batería" on public.trip_battery
  for select to authenticated using ((select private.can_see_battery(trip_id)));

-- Reporte de la dueña. Solo se guarda si el viaje está en curso y algún contacto tiene "Ver mi batería":
-- si nadie la va a ver, no se guarda. Devuelve true si se guardó.
create or replace function private.report_trip_battery(p_trip uuid, p_level int, p_charging boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_level is null or p_level < 0 or p_level > 100 then return false; end if;
  if not exists (
    select 1 from public.trips t
    where t.id = p_trip and t.user_id = (select auth.uid()) and t.status in ('route','alert')
      and exists (select 1 from public.trusted_contacts c where c.owner_id = t.user_id and c.battery)
  ) then
    return false;
  end if;
  insert into public.trip_battery (trip_id, level, charging, updated_at)
  values (p_trip, p_level, coalesce(p_charging, false), now())
  on conflict (trip_id) do update
    set level = excluded.level, charging = excluded.charging, updated_at = excluded.updated_at;
  return true;
end $$;
revoke execute on function private.report_trip_battery(uuid, int, boolean) from public, anon;
grant execute on function private.report_trip_battery(uuid, int, boolean) to authenticated;

create or replace function public.report_trip_battery(p_trip uuid, p_level int, p_charging boolean default false)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select private.report_trip_battery(p_trip, p_level, p_charging)
$$;
revoke execute on function public.report_trip_battery(uuid, int, boolean) from public, anon;
grant execute on function public.report_trip_battery(uuid, int, boolean) to authenticated;

-- Al terminar el viaje, la batería se borra: solo existe mientras dura.
create or replace function private.trip_clear_battery()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('ok','cancelled') and old.status is distinct from new.status then
    delete from public.trip_battery where trip_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function private.trip_clear_battery() from public, anon, authenticated;

drop trigger if exists trips_clear_battery on public.trips;
create trigger trips_clear_battery after update of status on public.trips
  for each row execute function private.trip_clear_battery();

notify pgrst, 'reload schema';
