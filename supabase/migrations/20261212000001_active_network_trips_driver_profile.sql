-- 1. "Viajes activos en la red" muestra solo viajes en curso: al marcar "Llegué" (status = 'ok')
--    el viaje sale de la lista de inmediato (antes se quedaba 3 horas).
-- 2. drivers_with_stats suma `trips` (viajes compartidos con esa placa) para la ficha del conductor.
-- 3. public.ensure_driver(): registra una placa al calificarla o reportarla si aún no existe
--    (los conductores también se crean solos al iniciar un viaje, por el trigger trip_link_driver).

-- ── 1. network_trips: mismo tipo de retorno, solo cambia el filtro de estado
create or replace function private.network_trips()
returns table (id uuid, who text, who_avatar text, who_verified boolean, origin text, destination text, platform text, plate text,
               vehicle_type text, status text, started_at timestamptz, ended_at timestamptz,
               driver_rating numeric, eta_total_min int, watchers int, is_watching boolean, watcher_faces jsonb)
language sql stable security definer set search_path = '' as $$
  select
    t.id,
    public.display_name(p.full_name),
    p.avatar_url,
    p.verification_status = 'approved',
    t.origin, t.destination, t.platform, t.plate, t.vehicle_type, t.status, t.started_at, t.ended_at,
    (select round(avg(r.stars)::numeric, 1) from public.reviews r where r.driver_id = t.driver_id),
    -- Duración estimada: distancia en línea recta × 1,35 (calles) a 22 km/h de promedio urbano + 4 min.
    case when t.origin_lat is not null and t.dest_lat is not null then
      greatest(6, round(
        2 * 6371 * asin(sqrt(
          power(sin(radians(t.dest_lat - t.origin_lat) / 2), 2)
          + cos(radians(t.origin_lat)) * cos(radians(t.dest_lat)) * power(sin(radians(t.dest_lng - t.origin_lng) / 2), 2)
        )) * 1.35 / 22 * 60 + 4
      )::int)
    end,
    (select count(*) from public.trip_watchers w where w.trip_id = t.id)::int,
    exists (select 1 from public.trip_watchers w where w.trip_id = t.id and w.user_id = (select auth.uid())),
    coalesce((
      select jsonb_agg(jsonb_build_object('name', f.name, 'avatar', f.avatar) order by f.created_at)
      from (
        select public.display_name(wp.full_name) as name, wp.avatar_url as avatar, w.created_at
        from public.trip_watchers w
        join public.profiles wp on wp.id = w.user_id
        where w.trip_id = t.id
        order by w.created_at
        limit 4
      ) f
    ), '[]'::jsonb)
  from public.trips t
  join public.profiles p on p.id = t.user_id
  where private.is_verified()
    and t.user_id <> (select auth.uid())
    and t.status in ('route','alert')
    and (t.visibility in ('net','both') or (t.visibility in ('circle','both') and private.is_contact_of(t.user_id)))
$$;

-- ── 2. drivers_with_stats con número de viajes (el tipo de retorno cambia: se recrean vista y función)
drop view if exists public.drivers_with_stats;
drop function if exists private.drivers_with_stats();

create function private.drivers_with_stats()
returns table (id uuid, country text, plate text, plate_raw text, name text, platform text, vehicle_type text, vehicle text,
               dist int[], alerts int, trips int, since timestamptz, last_activity_at timestamptz, tags jsonb)
language sql stable security definer set search_path = '' as $$
  select
    d.id, d.country, d.plate, d.plate_raw, d.name, d.platform, d.vehicle_type,
    case
      when d.vehicle_model is not null then d.vehicle_model || coalesce(' · ' || d.vehicle_color, '')
      when d.vehicle_type = 'moto' then 'Moto sin registrar'
      else 'Vehículo sin registrar'
    end,
    array[
      count(r.id) filter (where r.stars = 5), count(r.id) filter (where r.stars = 4), count(r.id) filter (where r.stars = 3),
      count(r.id) filter (where r.stars = 2), count(r.id) filter (where r.stars = 1)
    ]::int[],
    (count(r.id) filter (where r.kind = 'rep'))::int,
    (select count(*) from public.trips t where t.driver_id = d.id)::int,
    d.created_at,
    coalesce(max(r.created_at), d.created_at),
    coalesce((
      select jsonb_object_agg(t.tag, t.n)
      from (select tag, count(*)::int as n from public.reviews r2, unnest(r2.tags) as tag where r2.driver_id = d.id group by tag) t
    ), '{}'::jsonb)
  from public.drivers d
  left join public.reviews r on r.driver_id = d.id
  where private.is_verified()
  group by d.id
$$;

revoke execute on function private.drivers_with_stats() from public, anon;
grant execute on function private.drivers_with_stats() to authenticated;

create view public.drivers_with_stats with (security_invoker = true) as select * from private.drivers_with_stats();
revoke all on public.drivers_with_stats from anon;
grant select on public.drivers_with_stats to authenticated;

-- ── 3. Registrar una placa nueva al calificarla. La lógica (SECURITY DEFINER) vive en private;
--    public.ensure_driver es un envoltorio SECURITY INVOKER para poder llamarla por RPC.
create or replace function private.ensure_driver(p_plate text, p_platform text, p_vehicle_type text default 'car', p_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  cc  text;
  raw text := upper(regexp_replace(coalesce(p_plate, ''), '[^A-Za-z0-9]', '', 'g'));
  did uuid;
begin
  if not private.is_verified() then raise exception 'Solo usuarias verificadas pueden calificar placas' using errcode = '42501'; end if;
  if length(raw) < 4 or length(raw) > 8 then raise exception 'Placa no válida' using errcode = '22023'; end if;
  select country into cc from public.profiles where id = (select auth.uid());
  cc := coalesce(cc, 'CO');
  insert into public.drivers (country, plate, vehicle_type, name, platform, created_by)
  values (cc, p_plate,
          case when p_vehicle_type = 'moto' then 'moto' else 'car' end,
          coalesce(nullif(trim(p_name), ''), 'Sin nombre'),
          case when p_platform in ('Uber','DiDi','InDrive','Taxi','Picap') then p_platform else 'Taxi' end,
          (select auth.uid()))
  on conflict (country, plate_raw) do nothing
  returning id into did;
  if did is null then select id into did from public.drivers where country = cc and plate_raw = raw; end if;
  return did;
end $$;

revoke execute on function private.ensure_driver(text, text, text, text) from public, anon;
grant execute on function private.ensure_driver(text, text, text, text) to authenticated;

create or replace function public.ensure_driver(p_plate text, p_platform text, p_vehicle_type text default 'car', p_name text default null)
returns uuid language sql security invoker set search_path = '' as $$
  select private.ensure_driver(p_plate, p_platform, p_vehicle_type, p_name)
$$;

revoke execute on function public.ensure_driver(text, text, text, text) from public, anon;
grant execute on function public.ensure_driver(text, text, text, text) to authenticated;
