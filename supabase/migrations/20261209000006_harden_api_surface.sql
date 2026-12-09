-- Endurecimiento (recomendaciones del Security Advisor de Supabase):
-- 1. Las funciones SECURITY DEFINER salen del esquema expuesto por la API (public) a "private".
--    Triggers, políticas y vistas las referencian por OID, así que siguen funcionando.
-- 2. Las vistas que muestran datos de otras usuarias pasan a security_invoker y leen de
--    funciones privadas que aplican las mismas reglas (is_verified + visibilidad).
-- La app no cambia: sigue consultando drivers_with_stats, reviews_feed y network_trips.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter function public.handle_new_user()            set schema private;
alter function public.is_verified()                set schema private;
alter function public.is_contact_of(uuid)          set schema private;
alter function public.can_view_trip(uuid)          set schema private;
alter function public.on_verification_submitted()  set schema private;
alter function public.on_verification_reviewed()   set schema private;
alter function public.trip_link_driver()           set schema private;
alter function public.link_contact_user()          set schema private;
alter function public.link_profile_to_contacts()   set schema private;
alter function public.on_trip_started()            set schema private;
alter function public.on_trip_status_change()      set schema private;
alter function public.on_alert_change()            set schema private;

-- Los cuerpos llaman a public.is_verified / public.is_contact_of por nombre: se recrean apuntando a private.
create or replace function private.can_view_trip(tid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t
    where t.id = tid and (
      t.user_id = (select auth.uid())
      or (private.is_verified() and (
            t.visibility in ('net','both')
         or (t.visibility in ('circle','both') and private.is_contact_of(t.user_id))))
    )
  )
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_verified(), private.is_contact_of(uuid), private.can_view_trip(uuid) to authenticated;

-- ── vistas: mismas columnas, ahora sobre funciones privadas
drop view public.drivers_with_stats;
drop view public.reviews_feed;
drop view public.network_trips;

create function private.drivers_with_stats()
returns table (id uuid, country text, plate text, plate_raw text, name text, platform text, vehicle_type text, vehicle text,
               dist int[], alerts int, since timestamptz, last_activity_at timestamptz, tags jsonb)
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

create function private.reviews_feed()
returns table (id uuid, driver_id uuid, plate text, country text, kind text, stars int, text text, tags text[],
               anonymous boolean, author_name text, is_mine boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.driver_id, d.plate, d.country, r.kind, r.stars, r.text, r.tags, r.anonymous,
         case when r.anonymous then null else public.display_name(p.full_name) end,
         r.author_id = (select auth.uid()),
         r.created_at
  from public.reviews r
  join public.drivers d on d.id = r.driver_id
  left join public.profiles p on p.id = r.author_id
  where private.is_verified()
$$;

create function private.network_trips()
returns table (id uuid, who text, origin text, destination text, platform text, plate text, vehicle_type text, status text,
               started_at timestamptz, ended_at timestamptz, watchers int, is_watching boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, public.display_name(p.full_name), t.origin, t.destination, t.platform, t.plate, t.vehicle_type, t.status,
         t.started_at, t.ended_at,
         (select count(*) from public.trip_watchers w where w.trip_id = t.id)::int,
         exists (select 1 from public.trip_watchers w where w.trip_id = t.id and w.user_id = (select auth.uid()))
  from public.trips t
  join public.profiles p on p.id = t.user_id
  where private.is_verified()
    and t.user_id <> (select auth.uid())
    and (t.status in ('route','alert') or (t.status = 'ok' and t.ended_at > now() - interval '3 hours'))
    and (t.visibility in ('net','both') or (t.visibility in ('circle','both') and private.is_contact_of(t.user_id)))
$$;

revoke execute on function private.drivers_with_stats(), private.reviews_feed(), private.network_trips() from public, anon;
grant execute on function private.drivers_with_stats(), private.reviews_feed(), private.network_trips() to authenticated;

create view public.drivers_with_stats with (security_invoker = true) as select * from private.drivers_with_stats();
create view public.reviews_feed       with (security_invoker = true) as select * from private.reviews_feed();
create view public.network_trips      with (security_invoker = true) as select * from private.network_trips();

revoke all on public.drivers_with_stats, public.reviews_feed, public.network_trips from anon;
grant select on public.drivers_with_stats, public.reviews_feed, public.network_trips to authenticated;

-- ── índices para llaves foráneas (Performance Advisor)
create index if not exists alerts_user_idx                   on public.alerts (user_id);
create index if not exists contact_notifications_trip_idx    on public.contact_notifications (trip_id);
create index if not exists drivers_created_by_idx            on public.drivers (created_by);
create index if not exists reviews_author_idx                on public.reviews (author_id);
create index if not exists reviews_trip_idx                  on public.reviews (trip_id);
create index if not exists trips_driver_idx                  on public.trips (driver_id);
