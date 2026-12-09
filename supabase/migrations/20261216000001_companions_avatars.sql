-- Nombres y fotos reales en "Quiénes te acompañan" y en "Actividad reciente". Corta, idempotente y autosuficiente.
--
-- La app llama exactamente: supabase.rpc('trip_companions', { p_trip: <uuid del viaje> })
-- → la función debe ser public.trip_companions(p_trip uuid). Si PostgREST no la encuentra (PGRST202: no se
--   aplicó la migración, se revirtió o la caché del esquema quedó vieja), la app muestra "Usuaria HERE" sin foto.

-- ── 1. Acompañantes: nombre corto (Sara M.), foto o avatar ilustrado y verificación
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
grant usage on schema private to authenticated;

-- ── 2. Actividad reciente: nombre del conductor y foto de la autora (null si es anónima)
drop view if exists public.reviews_feed;
drop function if exists private.reviews_feed();

create function private.reviews_feed()
returns table (id uuid, driver_id uuid, plate text, country text, kind text, stars int, text text, tags text[],
               anonymous boolean, author_name text, is_mine boolean, created_at timestamptz,
               driver_name text, author_avatar text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.driver_id, d.plate, d.country, r.kind, r.stars, r.text, r.tags, r.anonymous,
         case when r.anonymous then null else public.display_name(p.full_name) end,
         r.author_id = (select auth.uid()),
         r.created_at,
         d.name,
         case when r.anonymous then null else p.avatar_url end
  from public.reviews r
  join public.drivers d on d.id = r.driver_id
  left join public.profiles p on p.id = r.author_id
  where private.is_verified()
$$;
revoke execute on function private.reviews_feed() from public, anon;
grant execute on function private.reviews_feed() to authenticated;

create view public.reviews_feed with (security_invoker = true) as select * from private.reviews_feed();
revoke all on public.reviews_feed from anon;
grant select on public.reviews_feed to authenticated;

create index if not exists reviews_kind_created_idx on public.reviews (kind, created_at desc);

-- ── 3. Que PostgREST vea los cambios ya
notify pgrst, 'reload schema';
