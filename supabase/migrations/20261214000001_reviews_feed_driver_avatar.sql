-- "Actividad reciente" rediseñada: cada tarjeta muestra el nombre del conductor y la foto o avatar
-- de quien escribió (si no es anónima). reviews_feed suma dos columnas al final: driver_name y author_avatar.
-- El tipo de retorno cambia: hay que borrar vista y función y crearlas de nuevo.
-- Opcional: sin esta migración la app toma el nombre del conductor de drivers_with_stats y muestra la inicial.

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

-- Las pestañas de Inicio piden los 6 más recientes de cada tipo por país.
create index if not exists reviews_kind_created_idx on public.reviews (kind, created_at desc);
