-- Notificaciones push remotas (issue #6).
-- · push_tokens: los tokens de Expo de cada teléfono. Cada usuaria solo ve y borra los suyos (RLS).
-- · Cada fila nueva de public.notifications (bandeja de la app) se envía también como push: un trigger
--   llama con pg_net a la Edge Function send-push. Las destinatarias son las mismas de la bandeja.
-- · "Inició un viaje" solo se envía como push a quien tiene auto_notify (y de noche si es night_only).
-- Idempotente: se puede correr varias veces.

create extension if not exists pg_net;

-- ─────────────────────────────────────────────────────────────── tokens
create table if not exists public.push_tokens (
  token      text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  platform   text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
drop policy if exists "push: ver los propios" on public.push_tokens;
drop policy if exists "push: borrar los propios" on public.push_tokens;
create policy "push: ver los propios" on public.push_tokens
  for select to authenticated using (user_id = (select auth.uid()));
create policy "push: borrar los propios" on public.push_tokens
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.push_tokens from anon, authenticated;
grant select, delete on public.push_tokens to authenticated;

-- Registrar pasa por una función: si el teléfono cambió de cuenta, el token se reasigna a la usuaria actual
-- (con RLS directa no podría tocar la fila de la cuenta anterior).
create or replace function private.register_push_token(p_token text, p_platform text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'sin sesión' using errcode = '42501'; end if;
  if p_token !~ '^Expo(nent)?PushToken\[[^\]]+\]$' then raise exception 'token inválido' using errcode = '22023'; end if;
  if p_platform not in ('ios', 'android') then raise exception 'plataforma inválida' using errcode = '22023'; end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, (select auth.uid()), p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;
revoke execute on function private.register_push_token(text, text) from public, anon;
grant execute on function private.register_push_token(text, text) to authenticated;

create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language sql security invoker set search_path = '' as $$
  select private.register_push_token(p_token, p_platform)
$$;
revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

-- ─────────────────────────────────────────────────────────────── envío
-- Necesita dos secretos en Vault (ver supabase/README.md): project_url y push_webhook_secret.
-- Sin ellos no envía nada y la bandeja sigue funcionando igual.
create or replace function private.push_notification()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  base   text;
  secret text;
begin
  if new.kind = 'trip_started' and not exists (
    select 1 from public.trusted_contacts c
    where c.owner_id = new.actor_id and c.contact_user_id = new.user_id
      and c.auto_notify and (not c.night_only or public.is_night())
  ) then
    return new;
  end if;
  if not exists (select 1 from public.push_tokens p where p.user_id = new.user_id) then return new; end if;

  select decrypted_secret into base from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_webhook_secret';
  if base is null or secret is null then return new; end if;

  perform net.http_post(
    url     := rtrim(base, '/') || '/functions/v1/send-push',
    body    := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-here-push-secret', secret)
  );
  return new;
exception when others then
  -- Un fallo del push nunca debe impedir que el aviso quede en la bandeja.
  raise warning 'push_notification: %', sqlerrm;
  return new;
end $$;
revoke execute on function private.push_notification() from public, anon, authenticated;

drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function private.push_notification();

notify pgrst, 'reload schema';
