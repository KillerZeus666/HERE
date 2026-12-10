-- Verificación automática con Truora (issue #2).
-- La sesión la crea la Edge Function kyc-session y el resultado llega a kyc-webhook, que escribe aquí con la
-- service_role. La revisión manual (fotos en verification-docs) sigue funcionando como respaldo.
-- Idempotente: se puede correr varias veces.

-- Las solicitudes de Truora no tienen fotos en nuestro bucket: las imágenes quedan en el proveedor.
alter table public.verification_submissions alter column doc_front_path drop not null;
alter table public.verification_submissions alter column doc_back_path  drop not null;
alter table public.verification_submissions alter column selfie_path    drop not null;

alter table public.verification_submissions add column if not exists provider        text not null default 'manual';
alter table public.verification_submissions add column if not exists provider_ref    text;
alter table public.verification_submissions add column if not exists provider_status text;
alter table public.verification_submissions add column if not exists score           numeric;
alter table public.verification_submissions add column if not exists raw_result      jsonb;

alter table public.verification_submissions drop constraint if exists verification_submissions_provider_check;
alter table public.verification_submissions add constraint verification_submissions_provider_check
  check (provider in ('manual', 'truora'));

-- Una solicitud manual lleva sus tres fotos; una de proveedor lleva su referencia.
alter table public.verification_submissions drop constraint if exists verification_submissions_source_check;
alter table public.verification_submissions add constraint verification_submissions_source_check
  check (
    (provider = 'manual' and doc_front_path is not null and doc_back_path is not null and selfie_path is not null)
    or (provider <> 'manual' and provider_ref is not null)
  );

-- El webhook es idempotente por proceso: un mismo process_id de Truora nunca crea dos filas.
create unique index if not exists verification_submissions_provider_ref_key
  on public.verification_submissions (provider, provider_ref) where provider_ref is not null;

-- La usuaria solo puede enviar solicitudes manuales: los resultados del proveedor los escribe el webhook.
drop policy if exists "verificación: enviar la propia" on public.verification_submissions;
create policy "verificación: enviar la propia" on public.verification_submissions
  for insert to authenticated with check (
    user_id = (select auth.uid()) and status = 'pending' and reviewed_at is null and reviewer_notes is null
    and provider = 'manual' and provider_ref is null and provider_status is null and score is null and raw_result is null
  );

notify pgrst, 'reload schema';
