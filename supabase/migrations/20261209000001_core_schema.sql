-- HERE · esquema base: perfiles, verificación, conductores, reseñas, viajes,
-- ubicación en vivo, acompañantes, alertas y círculo de confianza.

-- ─────────────────────────────────────────────────────────────── utilidades
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Últimos 10 dígitos de un teléfono: "300 482 1937" y "+57 3004821937" coinciden.
create or replace function public.phone_key(p text)
returns text language sql immutable set search_path = '' as $$
  select nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10), '')
$$;

-- ─────────────────────────────────────────────────────────────── profiles
create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  full_name           text not null default '',
  phone               text,
  email               text,
  country             text not null default 'CO' check (country in ('CO','MX','PE','CL','AR','EC','ES')),
  verification_status text not null default 'pending' check (verification_status in ('pending','in_review','approved','rejected')),
  verified_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index profiles_phone_key_idx on public.profiles (public.phone_key(phone));

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- La usuaria no puede cambiar su propio estado de verificación. Solo el panel
-- (postgres / service_role) o las funciones internas (security definer) pueden.
create or replace function public.protect_verification_status()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.verification_status := old.verification_status;
    new.verified_at := old.verified_at;
  elsif new.verification_status = 'approved' and old.verification_status <> 'approved' and new.verified_at is null then
    new.verified_at := now();
  end if;
  return new;
end $$;

create trigger profiles_protect_verification before update on public.profiles
  for each row execute function public.protect_verification_status();

-- Crea el perfil al registrarse (datos enviados en signInWithOtp → options.data).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cc text := coalesce(new.raw_user_meta_data ->> 'country', 'CO');
begin
  insert into public.profiles (id, full_name, phone, email, country)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'phone',
    new.email,
    case when cc in ('CO','MX','PE','CL','AR','EC','ES') then cc else 'CO' end
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ¿La usuaria actual está aprobada? Se usa en todas las políticas sensibles.
create or replace function public.is_verified()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and verification_status = 'approved'
  )
$$;

-- Nombre público: "Valentina Martínez" → "Valentina M."
create or replace function public.display_name(full_name text)
returns text language sql immutable set search_path = '' as $$
  select case
    when coalesce(trim(full_name), '') = '' then 'Usuaria HERE'
    when split_part(trim(full_name), ' ', 2) = '' then trim(full_name)
    else split_part(trim(full_name), ' ', 1) || ' ' || left(split_part(trim(full_name), ' ', 2), 1) || '.'
  end
$$;

-- ─────────────────────────────────────────────────────────────── verificación (cédula + selfie)
create table public.verification_submissions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  doc_front_path text not null,
  doc_back_path  text not null,
  selfie_path    text not null,
  status         text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewer_notes text,
  submitted_at   timestamptz not null default now(),
  reviewed_at    timestamptz
);
create index verification_submissions_user_idx on public.verification_submissions (user_id, submitted_at desc);

create or replace function public.on_verification_submitted()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set verification_status = 'in_review'
  where id = new.user_id and verification_status <> 'approved';
  return new;
end $$;

create trigger verification_submitted after insert on public.verification_submissions
  for each row execute function public.on_verification_submitted();

create or replace function public.on_verification_reviewed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.status in ('approved','rejected') then
    if new.reviewed_at is null then new.reviewed_at := now(); end if;
    update public.profiles set verification_status = new.status where id = new.user_id;
  end if;
  return new;
end $$;

create trigger verification_reviewed before update on public.verification_submissions
  for each row execute function public.on_verification_reviewed();

-- ─────────────────────────────────────────────────────────────── conductores
create table public.drivers (
  id            uuid primary key default gen_random_uuid(),
  country       text not null default 'CO' check (country in ('CO','MX','PE','CL','AR','EC','ES')),
  plate         text not null,
  plate_raw     text not null,
  vehicle_type  text not null default 'car' check (vehicle_type in ('car','moto')),
  name          text not null default 'Sin nombre',
  platform      text not null check (platform in ('Uber','DiDi','InDrive','Taxi','Picap')),
  vehicle_model text,
  vehicle_color text,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (country, plate_raw)
);

create or replace function public.normalize_plate()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.plate := upper(trim(new.plate));
  new.plate_raw := upper(regexp_replace(new.plate, '[^A-Za-z0-9]', '', 'g'));
  return new;
end $$;

create trigger drivers_normalize_plate before insert or update of plate on public.drivers
  for each row execute function public.normalize_plate();

-- ─────────────────────────────────────────────────────────────── viajes
create table public.trips (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  driver_id    uuid references public.drivers (id) on delete set null,
  plate        text not null,
  driver_name  text not null default '',
  platform     text not null check (platform in ('Uber','DiDi','InDrive','Taxi','Picap')),
  vehicle_type text not null default 'car' check (vehicle_type in ('car','moto')),
  origin       text not null,
  destination  text not null,
  visibility   text not null default 'circle' check (visibility in ('circle','net','both')),
  notify       boolean not null default true,
  share_link   text,
  status       text not null default 'route' check (status in ('route','ok','alert','cancelled')),
  started_at   timestamptz not null default now(),
  ended_at     timestamptz
);
create index trips_user_idx on public.trips (user_id, started_at desc);
create index trips_status_idx on public.trips (status, started_at desc);

-- Al compartir un viaje con una placa nueva se crea el conductor automáticamente.
create or replace function public.trip_link_driver()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cc  text;
  raw text := upper(regexp_replace(new.plate, '[^A-Za-z0-9]', '', 'g'));
  did uuid;
begin
  new.plate := upper(trim(new.plate));
  select country into cc from public.profiles where id = new.user_id;
  cc := coalesce(cc, 'CO');
  select id into did from public.drivers where country = cc and plate_raw = raw;
  if did is null then
    insert into public.drivers (country, plate, vehicle_type, name, platform, created_by)
    values (cc, new.plate, new.vehicle_type, coalesce(nullif(trim(new.driver_name), ''), 'Sin nombre'), new.platform, new.user_id)
    returning id into did;
  elsif nullif(trim(new.driver_name), '') is not null then
    update public.drivers set name = trim(new.driver_name) where id = did and name = 'Sin nombre';
  end if;
  new.driver_id := did;
  return new;
end $$;

create trigger trips_link_driver before insert on public.trips
  for each row execute function public.trip_link_driver();

-- ─────────────────────────────────────────────────────────────── reseñas
create table public.reviews (
  id         uuid primary key default gen_random_uuid(),
  driver_id  uuid not null references public.drivers (id) on delete cascade,
  author_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id    uuid references public.trips (id) on delete set null,
  kind       text not null check (kind in ('rec','rep')),
  stars      int  not null check (stars between 1 and 5),
  text       text not null check (char_length(trim(text)) >= 8 and char_length(text) <= 2000),
  tags       text[] not null default '{}',
  anonymous  boolean not null default false,
  created_at timestamptz not null default now()
);
create index reviews_driver_idx on public.reviews (driver_id, created_at desc);
create index reviews_created_idx on public.reviews (created_at desc);

-- ─────────────────────────────────────────────────────────────── ubicación en vivo
create table public.trip_locations (
  id          bigint generated always as identity primary key,
  trip_id     uuid not null references public.trips (id) on delete cascade,
  lat         double precision not null,
  lng         double precision not null,
  accuracy    double precision,
  recorded_at timestamptz not null default now()
);
create index trip_locations_trip_idx on public.trip_locations (trip_id, recorded_at desc);

-- ─────────────────────────────────────────────────────────────── acompañantes ("Acompañar")
create table public.trip_watchers (
  trip_id    uuid not null references public.trips (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index trip_watchers_user_idx on public.trip_watchers (user_id);

-- ─────────────────────────────────────────────────────────────── círculo de confianza
create table public.trusted_contacts (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (char_length(trim(name)) > 0),
  relation        text not null default 'Contacto',
  phone           text not null,
  contact_user_id uuid references auth.users (id) on delete set null,
  role            text not null default 'backup' check (role in ('main','backup')),
  auto_notify     boolean not null default true,
  checkin         boolean not null default true,
  night_only      boolean not null default false,
  battery         boolean not null default false,
  keyword         text not null default '',
  created_at      timestamptz not null default now()
);
create index trusted_contacts_owner_idx on public.trusted_contacts (owner_id);
create index trusted_contacts_contact_user_idx on public.trusted_contacts (contact_user_id);

-- Si el teléfono del contacto es de una usuaria HERE, se enlaza.
create or replace function public.link_contact_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select p.id into new.contact_user_id
  from public.profiles p
  where public.phone_key(p.phone) = public.phone_key(new.phone) and p.id <> new.owner_id
  limit 1;
  return new;
end $$;

create trigger trusted_contacts_link_user before insert or update of phone on public.trusted_contacts
  for each row execute function public.link_contact_user();

-- Y al revés: cuando una usuaria registra o cambia su teléfono, se enlaza en los círculos existentes.
create or replace function public.link_profile_to_contacts()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.phone_key(new.phone) is not null then
    update public.trusted_contacts set contact_user_id = new.id
    where public.phone_key(phone) = public.phone_key(new.phone) and owner_id <> new.id;
  end if;
  return new;
end $$;

create trigger profiles_link_contacts after insert or update of phone on public.profiles
  for each row execute function public.link_profile_to_contacts();

-- ¿La usuaria actual es contacto (usuaria HERE enlazada) de "owner"?
create or replace function public.is_contact_of(owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trusted_contacts
    where owner_id = owner and contact_user_id = (select auth.uid())
  )
$$;

-- ¿La usuaria actual puede ver este viaje?
create or replace function public.can_view_trip(tid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t
    where t.id = tid and (
      t.user_id = (select auth.uid())
      or (public.is_verified() and (
            t.visibility in ('net','both')
         or (t.visibility in ('circle','both') and public.is_contact_of(t.user_id))))
    )
  )
$$;

-- ─────────────────────────────────────────────────────────────── alertas (SOS)
create table public.alerts (
  id           uuid primary key default gen_random_uuid(),
  trip_id      uuid not null references public.trips (id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lat          double precision,
  lng          double precision,
  triggered_at timestamptz not null default now(),
  resolved_at  timestamptz
);
create index alerts_trip_idx on public.alerts (trip_id, triggered_at desc);

-- ─────────────────────────────────────────────────────────────── avisos al círculo
create table public.contact_notifications (
  id              uuid primary key default gen_random_uuid(),
  contact_id      uuid not null references public.trusted_contacts (id) on delete cascade,
  trip_id         uuid references public.trips (id) on delete cascade,
  kind            text not null check (kind in ('start','alert','arrival')),
  sent_at         timestamptz not null default now(),
  acknowledged_at timestamptz
);
create index contact_notifications_contact_idx on public.contact_notifications (contact_id, sent_at desc);

-- ¿Es de noche (20:00–06:00, hora de Bogotá)? Para la opción "Solo de noche".
create or replace function public.is_night()
returns boolean language sql stable set search_path = '' as $$
  select extract(hour from (now() at time zone 'America/Bogota')) >= 20
      or extract(hour from (now() at time zone 'America/Bogota')) < 6
$$;

-- Inicio de viaje → aviso "start" a los contactos con aviso automático.
create or replace function public.on_trip_started()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.notify then
    insert into public.contact_notifications (contact_id, trip_id, kind)
    select c.id, new.id, 'start' from public.trusted_contacts c
    where c.owner_id = new.user_id and c.auto_notify and (not c.night_only or public.is_night());
  end if;
  return new;
end $$;

create trigger trips_started after insert on public.trips
  for each row execute function public.on_trip_started();

-- Llegada confirmada → aviso "arrival" a quienes tienen check-in.
create or replace function public.on_trip_status_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'ok' and old.status <> 'ok' then
    insert into public.contact_notifications (contact_id, trip_id, kind)
    select c.id, new.id, 'arrival' from public.trusted_contacts c
    where c.owner_id = new.user_id and c.checkin;
  end if;
  return new;
end $$;

create trigger trips_status_change after update of status on public.trips
  for each row execute function public.on_trip_status_change();

-- SOS: el viaje pasa a "alert" y se avisa a la principal y a quienes reciben viajes.
-- Al resolver la última alerta abierta, el viaje vuelve a "route".
create or replace function public.on_alert_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.trips set status = 'alert' where id = new.trip_id and status = 'route';
    insert into public.contact_notifications (contact_id, trip_id, kind)
    select c.id, new.trip_id, 'alert' from public.trusted_contacts c
    where c.owner_id = new.user_id and (c.auto_notify or c.role = 'main');
  elsif new.resolved_at is not null and old.resolved_at is null then
    if not exists (select 1 from public.alerts where trip_id = new.trip_id and resolved_at is null and id <> new.id) then
      update public.trips set status = 'route' where id = new.trip_id and status = 'alert';
    end if;
  end if;
  return new;
end $$;

create trigger alerts_change after insert or update of resolved_at on public.alerts
  for each row execute function public.on_alert_change();
