-- Eliminar la cuenta desde la app (issue #9 · derecho de supresión, Ley 1581; exigido por App Store y Google Play).
-- Idempotente: se puede correr varias veces.
--
-- Flujo:
--   1. La app borra sus archivos con la API de Storage (Supabase no permite borrar storage.objects por SQL):
--      avatars/{uid}/… (incluidas las fotos de sus contactos) y verification-docs/{uid}/….
--   2. La app llama a public.delete_my_account(). La función se niega si quedan archivos (para no dejar
--      fotos huérfanas), anonimiza sus reseñas y borra su fila de auth.users. Todo lo demás cae en cascada.
--
-- Qué se borra (on delete cascade hacia auth.users): profiles, verification_submissions, trips (y con ellos
-- trip_locations, trip_positions, trip_battery, trip_watchers de sus viajes, alerts y contact_notifications),
-- trip_watchers propios, trusted_contacts y notifications.
-- Qué queda sin vínculo (on delete set null): drivers.created_by, trusted_contacts.contact_user_id (el contacto
-- pertenece al círculo de otra usuaria), notifications.actor_id y, desde aquí, reviews.author_id.
-- Sus reseñas quedan anónimas: las demás siguen viendo las alertas sobre ese conductor.

-- ── 1. reseñas: al borrar la cuenta quedan sin autora (antes se borraban en cascada)
alter table public.reviews alter column author_id drop not null;
alter table public.reviews drop constraint if exists reviews_author_id_fkey;
alter table public.reviews add constraint reviews_author_id_fkey
  foreign key (author_id) references auth.users (id) on delete set null;

-- ── 2. la usuaria puede borrar sus propias fotos de verificación (para poder eliminar su cuenta)
drop policy if exists "verification-docs: borrar mi carpeta" on storage.objects;
create policy "verification-docs: borrar mi carpeta" on storage.objects
  for delete to authenticated
  using (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── 3. registro mínimo de supresiones, como evidencia de que se atendió la solicitud.
-- Solo el id (que ya no corresponde a ninguna persona) y la fecha: ningún dato personal.
create table if not exists private.account_deletions (
  user_id    uuid primary key,
  deleted_at timestamptz not null default now()
);
revoke all on private.account_deletions from public, anon, authenticated;

-- ── 4. eliminar mi cuenta
create or replace function private.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Tu sesión expiró. Vuelve a entrar.' using errcode = '28000';
  end if;

  -- Sin archivos pendientes: si la app no alcanzó a borrarlos, que lo reintente antes de perder la sesión.
  if exists (
    select 1 from storage.objects o
    where o.bucket_id in ('avatars', 'verification-docs') and (storage.foldername(o.name))[1] = uid::text
  ) then
    raise exception 'Aún quedan fotos tuyas por borrar. Intenta de nuevo.' using errcode = 'P0001', hint = 'storage_pending';
  end if;

  update public.reviews set anonymous = true where author_id = uid;
  insert into private.account_deletions (user_id) values (uid) on conflict (user_id) do nothing;
  delete from auth.users where id = uid;
end $$;
revoke execute on function private.delete_my_account() from public, anon;
grant execute on function private.delete_my_account() to authenticated;

create or replace function public.delete_my_account()
returns void language sql volatile security invoker set search_path = '' as $$
  select private.delete_my_account()
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

notify pgrst, 'reload schema';
