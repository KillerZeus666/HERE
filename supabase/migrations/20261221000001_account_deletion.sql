-- Eliminación de cuenta (issue #9, Ley 1581: derecho de supresión; App Store 5.1.1(v) y Google Play).
--
-- Auditoría de llaves foráneas: todas las tablas con datos de la usuaria ya se borran en cascada desde auth.users,
-- directamente o a través de trips / trusted_contacts:
--   profiles, trips (→ trip_locations, trip_positions, trip_watchers, alerts, contact_notifications por trip),
--   trip_watchers, trusted_contacts (→ contact_notifications), alerts, reviews, verification_submissions,
--   notifications (user_id en cascada; actor_id queda en null en los avisos de otras usuarias).
--   drivers.created_by y trusted_contacts.contact_user_id quedan en null: son datos de otras usuarias.
-- Decisión: sus reseñas se BORRAN (reviews.author_id en cascada), no se anonimizan. El texto libre puede
-- identificarla y la supresión debe ser completa.
-- Storage (avatars/{uid}, verification-docs/{uid}) no tiene cascada: lo borra la Edge Function delete-account.
--
-- Esta migración solo agrega el registro de supresiones, como evidencia de que se atendió la solicitud.
-- No guarda datos personales: el id es aleatorio y ya no corresponde a ninguna cuenta.
-- Idempotente: se puede correr varias veces.

create table if not exists public.account_deletions (
  user_id      uuid primary key,
  requested_at timestamptz not null default now(),
  completed_at timestamptz,
  files_removed int not null default 0
);

-- Solo la service_role (la Edge Function) la usa: RLS activa y sin políticas para usuarias.
alter table public.account_deletions enable row level security;
revoke all on public.account_deletions from anon, authenticated;

notify pgrst, 'reload schema';
