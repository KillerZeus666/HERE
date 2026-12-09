-- Vistas de lectura. drivers_with_stats, reviews_feed y network_trips se ejecutan
-- con los permisos de su dueño (no "security_invoker") a propósito: así muestran
-- reseñas y viajes de otras usuarias sin exponer author_id ni user_id. Cada una
-- filtra por public.is_verified() y por las reglas de visibilidad.

-- Conductores con estadísticas calculadas a partir de las reseñas.
create view public.drivers_with_stats as
select
  d.id,
  d.country,
  d.plate,
  d.plate_raw,
  d.name,
  d.platform,
  d.vehicle_type,
  case
    when d.vehicle_model is not null then d.vehicle_model || coalesce(' · ' || d.vehicle_color, '')
    when d.vehicle_type = 'moto' then 'Moto sin registrar'
    else 'Vehículo sin registrar'
  end as vehicle,
  array[
    count(r.id) filter (where r.stars = 5),
    count(r.id) filter (where r.stars = 4),
    count(r.id) filter (where r.stars = 3),
    count(r.id) filter (where r.stars = 2),
    count(r.id) filter (where r.stars = 1)
  ]::int[] as dist,
  (count(r.id) filter (where r.kind = 'rep'))::int as alerts,
  d.created_at as since,
  coalesce(max(r.created_at), d.created_at) as last_activity_at,
  coalesce((
    select jsonb_object_agg(t.tag, t.n)
    from (
      select tag, count(*)::int as n
      from public.reviews r2, unnest(r2.tags) as tag
      where r2.driver_id = d.id
      group by tag
    ) t
  ), '{}'::jsonb) as tags
from public.drivers d
left join public.reviews r on r.driver_id = d.id
where public.is_verified()
group by d.id;

-- Reseñas sin author_id: el nombre se oculta si es anónima.
create view public.reviews_feed as
select
  r.id,
  r.driver_id,
  d.plate,
  d.country,
  r.kind,
  r.stars,
  r.text,
  r.tags,
  r.anonymous,
  case when r.anonymous then null else public.display_name(p.full_name) end as author_name,
  (r.author_id = (select auth.uid())) as is_mine,
  r.created_at
from public.reviews r
join public.drivers d on d.id = r.driver_id
left join public.profiles p on p.id = r.author_id
where public.is_verified();

-- Viajes de la red que la usuaria actual puede ver (sin los propios).
-- Incluye los terminados en las últimas 3 horas para mostrar "Llegó a las…".
create view public.network_trips as
select
  t.id,
  public.display_name(p.full_name) as who,
  t.origin,
  t.destination,
  t.platform,
  t.plate,
  t.vehicle_type,
  t.status,
  t.started_at,
  t.ended_at,
  (select count(*) from public.trip_watchers w where w.trip_id = t.id)::int as watchers,
  exists (select 1 from public.trip_watchers w where w.trip_id = t.id and w.user_id = (select auth.uid())) as is_watching
from public.trips t
join public.profiles p on p.id = t.user_id
where public.is_verified()
  and t.user_id <> (select auth.uid())
  and (t.status in ('route','alert') or (t.status = 'ok' and t.ended_at > now() - interval '3 hours'))
  and (
       t.visibility in ('net','both')
    or (t.visibility in ('circle','both') and public.is_contact_of(t.user_id))
  );

-- Círculo de confianza con sus estadísticas (solo la dueña, por RLS de las tablas).
create view public.trusted_contacts_with_stats
with (security_invoker = true) as
select
  c.*,
  (select count(*) from public.contact_notifications n where n.contact_id = c.id and n.kind = 'start')::int as trips_count,
  (select count(*) from public.contact_notifications n where n.contact_id = c.id and n.kind = 'alert')::int as alerts_count,
  (select extract(epoch from avg(n.acknowledged_at - n.sent_at))::int
     from public.contact_notifications n where n.contact_id = c.id and n.acknowledged_at is not null) as avg_response_secs
from public.trusted_contacts c;

revoke all on public.drivers_with_stats, public.reviews_feed, public.network_trips, public.trusted_contacts_with_stats from anon;
grant select on public.drivers_with_stats, public.reviews_feed, public.network_trips, public.trusted_contacts_with_stats to authenticated;
