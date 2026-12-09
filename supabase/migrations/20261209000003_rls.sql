-- Row Level Security. Regla general: sin verificación aprobada (cédula + selfie)
-- no se lee ni se publica nada sensible. El panel (service_role) no pasa por RLS.

alter table public.profiles                 enable row level security;
alter table public.verification_submissions enable row level security;
alter table public.drivers                  enable row level security;
alter table public.reviews                  enable row level security;
alter table public.trips                    enable row level security;
alter table public.trip_locations           enable row level security;
alter table public.trip_watchers            enable row level security;
alter table public.alerts                   enable row level security;
alter table public.trusted_contacts         enable row level security;
alter table public.contact_notifications    enable row level security;

-- Nada es accesible sin sesión.
revoke all on all tables in schema public from anon;

-- ── profiles: solo el propio (verification_status lo protege un trigger)
create policy "profiles: leer el propio" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: editar el propio" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ── verification_submissions: enviar y ver las propias; nunca aprobarse sola
create policy "verificación: ver las propias" on public.verification_submissions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "verificación: enviar la propia" on public.verification_submissions
  for insert to authenticated with check (user_id = (select auth.uid()) and status = 'pending' and reviewed_at is null and reviewer_notes is null);

-- ── drivers: solo verificadas (se crean desde trips por trigger)
create policy "drivers: verificadas leen" on public.drivers
  for select to authenticated using ((select public.is_verified()));

-- ── reviews: se leen por reviews_feed; aquí solo las propias
create policy "reviews: leer las propias" on public.reviews
  for select to authenticated using (author_id = (select auth.uid()));
create policy "reviews: verificadas publican" on public.reviews
  for insert to authenticated with check (author_id = (select auth.uid()) and (select public.is_verified()));
create policy "reviews: borrar las propias" on public.reviews
  for delete to authenticated using (author_id = (select auth.uid()));

-- ── trips: la dueña siempre; las demás verificadas según la visibilidad
create policy "trips: dueña o visibles" on public.trips
  for select to authenticated using (
    user_id = (select auth.uid())
    or ((select public.is_verified()) and (
          visibility in ('net','both')
       or (visibility in ('circle','both') and public.is_contact_of(user_id))))
  );
create policy "trips: verificadas inician" on public.trips
  for insert to authenticated with check (user_id = (select auth.uid()) and (select public.is_verified()) and status = 'route');
create policy "trips: la dueña actualiza" on public.trips
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ── trip_locations: escribe la dueña del viaje; lee quien puede ver el viaje
create policy "ubicación: quien ve el viaje" on public.trip_locations
  for select to authenticated using (public.can_view_trip(trip_id));
create policy "ubicación: la dueña registra" on public.trip_locations
  for insert to authenticated with check (
    exists (select 1 from public.trips t where t.id = trip_id and t.user_id = (select auth.uid()) and t.status in ('route','alert'))
  );

-- ── trip_watchers
create policy "acompañar: ver las propias o de mi viaje" on public.trip_watchers
  for select to authenticated using (
    user_id = (select auth.uid())
    or exists (select 1 from public.trips t where t.id = trip_id and t.user_id = (select auth.uid()))
  );
create policy "acompañar: verificadas que ven el viaje" on public.trip_watchers
  for insert to authenticated with check (user_id = (select auth.uid()) and (select public.is_verified()) and public.can_view_trip(trip_id));
create policy "acompañar: dejar de acompañar" on public.trip_watchers
  for delete to authenticated using (user_id = (select auth.uid()));

-- ── alerts: la dueña y sus contactos enlazados
create policy "alertas: dueña y su círculo" on public.alerts
  for select to authenticated using (user_id = (select auth.uid()) or public.is_contact_of(user_id));
create policy "alertas: la dueña dispara" on public.alerts
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.trips t where t.id = trip_id and t.user_id = (select auth.uid()))
  );
create policy "alertas: la dueña resuelve" on public.alerts
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ── trusted_contacts: solo la dueña
create policy "círculo: solo la dueña" on public.trusted_contacts
  for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- ── contact_notifications: solo la dueña del contacto (las crean los triggers)
create policy "avisos: solo la dueña" on public.contact_notifications
  for select to authenticated using (
    exists (select 1 from public.trusted_contacts c where c.id = contact_id and c.owner_id = (select auth.uid()))
  );

-- Las funciones internas no se exponen como RPC a anon.
revoke execute on function public.is_contact_of(uuid), public.can_view_trip(uuid), public.is_verified() from anon, public;
grant execute on function public.is_contact_of(uuid), public.can_view_trip(uuid), public.is_verified() to authenticated;
