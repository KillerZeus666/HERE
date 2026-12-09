-- Foto de perfil / avatar ilustrado + datos extra para las tarjetas de "Viajes activos en la red".
--
-- profiles.avatar_url guarda una de dos cosas:
--   · la URL pública de una foto subida al bucket "avatars"  (https://…/storage/v1/object/public/avatars/{uid}/…)
--   · un avatar ilustrado de la app, codificado como "here-avatar:v1:…" (se dibuja en el teléfono con SVG)

-- ── columna
alter table public.profiles
  add column if not exists avatar_url text check (avatar_url is null or length(avatar_url) <= 1024);

-- ── bucket público "avatars". Ruta: {user_id}/avatar-{timestamp}.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars: lectura pública" on storage.objects;
create policy "avatars: lectura pública" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'avatars');

drop policy if exists "avatars: subir en mi carpeta" on storage.objects;
create policy "avatars: subir en mi carpeta" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars: reemplazar en mi carpeta" on storage.objects;
create policy "avatars: reemplazar en mi carpeta" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars: borrar en mi carpeta" on storage.objects;
create policy "avatars: borrar en mi carpeta" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── network_trips con avatar, verificación, calificación del conductor, duración estimada y
--    las caras de quienes acompañan (máx. 4; mismo nombre corto "Valentina M." que ya expone la vista).
--    El tipo de retorno cambia: hay que borrar vista y función y crearlas de nuevo.
drop view if exists public.network_trips;
drop function if exists private.network_trips();

create function private.network_trips()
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
    and (t.status in ('route','alert') or (t.status = 'ok' and t.ended_at > now() - interval '3 hours'))
    and (t.visibility in ('net','both') or (t.visibility in ('circle','both') and private.is_contact_of(t.user_id)))
$$;

revoke execute on function private.network_trips() from public, anon;
grant execute on function private.network_trips() to authenticated;

create view public.network_trips with (security_invoker = true) as select * from private.network_trips();
revoke all on public.network_trips from anon;
grant select on public.network_trips to authenticated;
