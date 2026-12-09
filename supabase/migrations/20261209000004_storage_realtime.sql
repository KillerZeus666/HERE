-- Bucket privado para cédula + selfie. Ruta: {user_id}/front.jpg | back.jpg | selfie.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification-docs', 'verification-docs', false, 5242880, array['image/jpeg','image/png'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "verification-docs: subir en mi carpeta" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "verification-docs: ver mi carpeta" on storage.objects
  for select to authenticated
  using (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "verification-docs: reemplazar en mi carpeta" on storage.objects
  for update to authenticated
  using (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Realtime: seguimiento en vivo (respeta RLS de cada tabla).
alter publication supabase_realtime add table
  public.trips, public.trip_locations, public.trip_watchers, public.alerts, public.profiles;
