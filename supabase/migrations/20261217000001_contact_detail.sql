-- Detalle de un contacto del círculo de confianza.
--   · trusted_contacts.avatar_url: foto o avatar ilustrado que la dueña le elige al contacto
--     (URL pública en avatars/{owner}/contact-… o un código "here-avatar:v1:…").
--   · trusted_contacts_with_stats suma la foto y la verificación de su cuenta HERE enlazada.
--   · contact_history(p_contact): historial juntas (ruta recibida, llegada, alerta y viajes que acompañó).
--   · "Solo de noche" pasa a 21:00–06:00 (hora de Bogotá), como dice la app.

alter table public.trusted_contacts
  add column if not exists avatar_url text check (avatar_url is null or length(avatar_url) <= 1024);

-- ── Foto y verificación de la cuenta HERE enlazada: solo para la dueña del contacto.
create or replace function private.contact_profile(p_contact uuid)
returns table (avatar_url text, verified boolean)
language sql stable security definer set search_path = '' as $$
  select p.avatar_url, p.verification_status = 'approved'
  from public.trusted_contacts c
  join public.profiles p on p.id = c.contact_user_id
  where c.id = p_contact and c.owner_id = (select auth.uid())
$$;
revoke execute on function private.contact_profile(uuid) from public, anon;
grant execute on function private.contact_profile(uuid) to authenticated;

drop view if exists public.trusted_contacts_with_stats;
create view public.trusted_contacts_with_stats
with (security_invoker = true) as
select
  c.*,
  (select count(*) from public.contact_notifications n where n.contact_id = c.id and n.kind = 'start')::int as trips_count,
  (select count(*) from public.contact_notifications n where n.contact_id = c.id and n.kind = 'alert')::int as alerts_count,
  (select extract(epoch from avg(n.acknowledged_at - n.sent_at))::int
     from public.contact_notifications n where n.contact_id = c.id and n.acknowledged_at is not null) as avg_response_secs,
  cp.avatar_url as contact_avatar_url,
  coalesce(cp.verified, false) as contact_verified
from public.trusted_contacts c
left join lateral private.contact_profile(c.id) cp on true;

revoke all on public.trusted_contacts_with_stats from anon;
grant select on public.trusted_contacts_with_stats to authenticated;

-- ── Historial juntas: avisos que recibió y viajes míos que acompañó (si tiene cuenta HERE).
create or replace function private.contact_history(p_contact uuid, p_limit int default 20)
returns table (id text, kind text, at timestamptz, trip_id uuid, origin text, destination text)
language sql stable security definer set search_path = '' as $$
  with c as (
    select id, contact_user_id from public.trusted_contacts
    where id = p_contact and owner_id = (select auth.uid())
  )
  select h.ev_id, h.ev_kind, h.ev_at, h.ev_trip, h.ev_origin, h.ev_destination from (
    select n.id::text as ev_id, n.kind as ev_kind, n.sent_at as ev_at, t.id as ev_trip, t.origin as ev_origin, t.destination as ev_destination
    from c
    join public.contact_notifications n on n.contact_id = c.id
    left join public.trips t on t.id = n.trip_id
    union all
    select 'w-' || w.trip_id::text, 'watch', w.created_at, t.id, t.origin, t.destination
    from c
    join public.trip_watchers w on w.user_id = c.contact_user_id
    join public.trips t on t.id = w.trip_id and t.user_id = (select auth.uid())
  ) h
  order by h.ev_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50))
$$;
revoke execute on function private.contact_history(uuid, int) from public, anon;
grant execute on function private.contact_history(uuid, int) to authenticated;

create or replace function public.contact_history(p_contact uuid, p_limit int default 20)
returns table (id text, kind text, at timestamptz, trip_id uuid, origin text, destination text)
language sql stable security invoker set search_path = '' as $$
  select * from private.contact_history(p_contact, p_limit)
$$;
revoke execute on function public.contact_history(uuid, int) from public, anon;
grant execute on function public.contact_history(uuid, int) to authenticated;

-- ── "Solo de noche": 21:00–06:00 (hora de Bogotá).
create or replace function public.is_night()
returns boolean language sql stable set search_path = '' as $$
  select extract(hour from (now() at time zone 'America/Bogota')) >= 21
      or extract(hour from (now() at time zone 'America/Bogota')) < 6
$$;

notify pgrst, 'reload schema';
