-- Notificaciones push remotas (issue #6). Sin Edge Function ni servicios pagos: cada aviso que entra en
-- public.notifications sale también como push por la API gratuita de Expo, con pg_net desde Postgres.
-- Idempotente: se puede correr varias veces.
--
-- 1. public.push_tokens: un token de Expo por teléfono. Se guarda con public.save_push_token() (si el
--    teléfono cambia de cuenta, el token pasa a la nueva) y se borra al cerrar sesión o eliminar la cuenta.
-- 2. Trigger after insert en notifications → POST a https://exp.host/--/api/v2/push/send.
--    · "inició un viaje" respeta "Aviso automático" y "Solo de noche" del contacto.
--    · El texto del push es mínimo (quién y qué pasó): el destino, la placa y la ubicación solo se ven
--      dentro de la app. Así viaja lo menos posible por Expo, Google y Apple.
--    · alert y overdue van por el canal de Android "alertas" con prioridad alta.
-- 3. pg_cron cada 10 min: borra los tokens que Expo marcó como DeviceNotRegistered (app desinstalada).

create extension if not exists pg_net;

-- ── 1. tokens
create table if not exists public.push_tokens (
  token      text primary key check (token ~ '^Expo(nent)?PushToken\[.+\]$'),
  user_id    uuid not null references auth.users (id) on delete cascade,
  platform   text not null check (platform in ('ios','android')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;

revoke all on public.push_tokens from anon, authenticated;
grant select, delete on public.push_tokens to authenticated;
drop policy if exists "push: ver los míos" on public.push_tokens;
create policy "push: ver los míos" on public.push_tokens
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "push: borrar los míos" on public.push_tokens;
create policy "push: borrar los míos" on public.push_tokens
  for delete to authenticated using (user_id = (select auth.uid()));

create or replace function private.save_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Sin sesión' using errcode = '28000'; end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, uid, p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;
revoke execute on function private.save_push_token(text, text) from public, anon;
grant execute on function private.save_push_token(text, text) to authenticated;

create or replace function public.save_push_token(p_token text, p_platform text)
returns void language sql volatile security invoker set search_path = '' as $$
  select private.save_push_token(p_token, p_platform)
$$;
revoke execute on function public.save_push_token(text, text) from public, anon;
grant execute on function public.save_push_token(text, text) to authenticated;

-- ── 2. envío
-- Qué tokens recibió cada petición (en el mismo orden que los mensajes), para leer después la respuesta.
create table if not exists private.push_sends (
  request_id bigint primary key,
  tokens     text[] not null,
  created_at timestamptz not null default now()
);
revoke all on private.push_sends from public, anon, authenticated;

create or replace function private.push_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  toks   text[];
  msgs   jsonb;
  rid    bigint;
  urgent boolean := new.kind in ('alert','overdue');
  body   text;
begin
  -- "X inició un viaje": solo a quien tiene "Aviso automático" y, si es "Solo de noche", de noche.
  if new.kind = 'trip_started' and not exists (
    select 1 from public.trusted_contacts c
    where c.owner_id = new.actor_id and c.contact_user_id = new.user_id
      and c.auto_notify and (not c.night_only or public.is_night())
  ) then
    return new;
  end if;

  select array_agg(t.token order by t.token) into toks from public.push_tokens t where t.user_id = new.user_id;
  if toks is null then return new; end if;

  body := case new.kind
    when 'alert'        then 'Abre HERE para ver su ubicación en vivo.'
    when 'overdue'      then 'Abre HERE para ver su viaje y escribirle.'
    when 'trip_started' then 'Abre HERE para acompañarla.'
    when 'verification' then new.body
    else 'Abre HERE para ver los detalles.'
  end;

  select jsonb_agg(jsonb_build_object(
           'to', tk,
           'title', new.title,
           'body', body,
           'sound', 'default',
           'priority', case when urgent then 'high' else 'default' end,
           'channelId', case when urgent then 'alertas' else 'avisos' end,
           'data', jsonb_build_object('kind', new.kind, 'tripId', new.trip_id, 'notificationId', new.id)
         ) order by tk)
    into msgs
  from unnest(toks) tk;

  rid := net.http_post(
    url     := 'https://exp.host/--/api/v2/push/send',
    body    := msgs,
    headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb
  );
  insert into private.push_sends (request_id, tokens) values (rid, toks);
  return new;
exception when others then
  -- Un push que falla nunca debe impedir que el aviso quede en la campana.
  raise warning 'push_notification: %', sqlerrm;
  return new;
end $$;
revoke execute on function private.push_notification() from public, anon, authenticated;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function private.push_notification();

-- ── 3. limpieza de tokens inválidos
create or replace function private.clean_push_tokens()
returns int language plpgsql security definer set search_path = '' as $$
declare
  removed int := 0;
begin
  with res as (
    select s.tokens, (h.content::jsonb) -> 'data' as tickets
    from private.push_sends s
    join net._http_response h on h.id = s.request_id
    where h.status_code = 200 and h.content like '{%'
  ), bad as (
    select r.tokens[e.i] as token
    from res r, jsonb_array_elements(r.tickets) with ordinality as e(ticket, i)
    where e.ticket ->> 'status' = 'error' and e.ticket -> 'details' ->> 'error' = 'DeviceNotRegistered'
  ), del as (
    delete from public.push_tokens p using bad where p.token = bad.token returning 1
  )
  select count(*) into removed from del;

  -- Ya leídas (o muy viejas: pg_net guarda las respuestas unas horas).
  delete from private.push_sends s
  where s.created_at < now() - interval '1 day'
     or exists (select 1 from net._http_response h where h.id = s.request_id);
  return removed;
end $$;
revoke execute on function private.clean_push_tokens() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'here-clean-push-tokens';
  perform cron.schedule('here-clean-push-tokens', '*/10 * * * *', 'select private.clean_push_tokens()');
end $$;

notify pgrst, 'reload schema';
