-- Coordenadas del viaje: origen/destino elegidos en la app y la última posición conocida.
--
-- Privacidad: la posición en vivo (trip_positions.current_*) y el historial (trip_locations)
-- solo los ven la dueña, su círculo (contactos enlazados) y quien la acompaña (trip_watchers).
-- Nunca toda la Red HERE, aunque el viaje sea visible para la red.
--
-- current_lat/current_lng viven en su propia tabla y no en trips: trips está en la publicación
-- de Realtime y cada UPDATE (uno por punto GPS) se enviaría con la fila completa a todas las que
-- pueden ver el viaje, incluida la Red HERE, y además recargaría la red de todas cada pocos segundos.

-- ── origen y destino (misma exposición que el texto origin/destination que ya existe)
alter table public.trips
  add column if not exists origin_lat double precision,
  add column if not exists origin_lng double precision,
  add column if not exists dest_lat   double precision,
  add column if not exists dest_lng   double precision;

-- ── última posición conocida: una fila por viaje
create table if not exists public.trip_positions (
  trip_id     uuid primary key references public.trips (id) on delete cascade,
  current_lat double precision not null,
  current_lng double precision not null,
  current_accuracy double precision,
  updated_at  timestamptz not null default now()
);
alter table public.trip_positions enable row level security;

-- La escribe solo este trigger, copiando cada punto que sube la dueña a trip_locations.
create or replace function private.trip_sync_position()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.trip_positions (trip_id, current_lat, current_lng, current_accuracy, updated_at)
  values (new.trip_id, new.lat, new.lng, new.accuracy, new.recorded_at)
  on conflict (trip_id) do update
    set current_lat = excluded.current_lat, current_lng = excluded.current_lng,
        current_accuracy = excluded.current_accuracy, updated_at = excluded.updated_at;
  return new;
end $$;
revoke execute on function private.trip_sync_position() from public, anon, authenticated;

drop trigger if exists trip_locations_sync_position on public.trip_locations;
create trigger trip_locations_sync_position after insert on public.trip_locations
  for each row execute function private.trip_sync_position();

-- ── ¿La usuaria actual puede seguir la ubicación de este viaje?
create or replace function private.can_track_trip(tid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t
    where t.id = tid and (
         t.user_id = (select auth.uid())
      or private.is_contact_of(t.user_id)
      or exists (select 1 from public.trip_watchers w where w.trip_id = t.id and w.user_id = (select auth.uid()))
    )
  )
$$;
revoke execute on function private.can_track_trip(uuid) from public, anon;
grant execute on function private.can_track_trip(uuid) to authenticated;

-- trip_positions: solo lectura, y solo para dueña, círculo o acompañante.
revoke all on public.trip_positions from anon;
revoke insert, update, delete on public.trip_positions from authenticated;
grant select on public.trip_positions to authenticated;
drop policy if exists "posición: dueña, círculo o acompañante" on public.trip_positions;
create policy "posición: dueña, círculo o acompañante" on public.trip_positions
  for select to authenticated using ((select private.can_track_trip(trip_id)));

-- ── historial de ubicaciones: misma regla (antes lo leía cualquiera que viera el viaje).
drop policy if exists "ubicación: quien ve el viaje" on public.trip_locations;
drop policy if exists "ubicación: dueña, círculo o acompañante" on public.trip_locations;
create policy "ubicación: dueña, círculo o acompañante" on public.trip_locations
  for select to authenticated using ((select private.can_track_trip(trip_id)));
