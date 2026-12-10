# Backend de HERE (Supabase · proyecto `yffdbtsmujknvjcuvpod`)

Las migraciones de `migrations/` ya están aplicadas y registradas en el proyecto.

| Migración | Qué crea |
|---|---|
| `core_schema` | Tablas, funciones (`is_verified`, `is_contact_of`, `can_view_trip`…) y triggers |
| `views` | `drivers_with_stats`, `reviews_feed`, `network_trips`, `trusted_contacts_with_stats` |
| `rls` | Row Level Security de todas las tablas |
| `storage_realtime` | Bucket privado `verification-docs` y publicación de Realtime |
| `seed_demo` | 7 conductores y 10 reseñas de demostración (5 autoras que no pueden iniciar sesión) |
| `harden_api_surface` | Mueve las funciones internas al esquema `private` (fuera de la API) y deja las vistas como `security_invoker` |
| `trip_geo` | Coordenadas de origen/destino y `trip_positions` (posición en vivo solo para dueña, círculo y acompañantes) |
| `avatars_trip_cards` | `profiles.avatar_url`, bucket público `avatars` (`{uid}/…`, escribe solo la dueña) y `network_trips` con avatar, calificación del conductor, duración estimada y caras de acompañantes |
| `kyc_provider` | Columnas del proveedor en `verification_submissions` (`provider`, `provider_ref`, `provider_status`, `score`, `raw_result`), índice único por proceso y política de inserción solo para solicitudes manuales. **Pendiente de aplicar.** |

## Verificación automática con Truora

La usuaria abre el flujo web de Truora (cédula + validación con la Registraduría + prueba de vida). El resultado llega al webhook, que lo guarda en `verification_submissions` y los triggers de siempre actualizan `profiles.verification_status`; la app entra sola por Realtime.

```
app (verify.tsx) ──► kyc-session ──► Truora: token web ──► identity.truora.com
Truora ──► kyc-webhook ──► consulta /v1/processes/{id}/result ──► verification_submissions ──► profiles
```

| Resultado de Truora | Solicitud | Perfil |
|---|---|---|
| `success` | `approved` | `approved` |
| `failure` (rechazada, vencida o cancelada) | `rejected` + motivo en `reviewer_notes` | `rejected` (la app ofrece reintentar) |
| `failure` por error del sistema, o `pending` | `pending` | `in_review` (revisión manual) |

**Puesta en marcha**

1. En Truora: crear el flujo de Digital Identity (cédula colombiana + validación facial con prueba de vida) y copiar su `flow_id`. Crear una API key con permisos de Digital Identity.
2. Aplicar `migrations/20261218000001_kyc_provider.sql`.
3. Secretos y funciones:
   ```bash
   supabase secrets set TRUORA_API_KEY=… TRUORA_FLOW_ID=… TRUORA_WEBHOOK_SECRET=$(openssl rand -hex 32)
   # Opcional: KYC_REDIRECT_PREFIXES="here://,exp://,http://localhost:8081" para probar en web
   # Opcional: TRUORA_WEBHOOK_JWT_SECRET=… si Truora entrega la clave con la que firma el JWT del aviso
   supabase functions deploy kyc-session
   supabase functions deploy kyc-webhook --no-verify-jwt
   ```
4. En Truora → Webhooks/Automations → New Rule: producto *Digital Identity Verification*, subproducto *Web Processes*, eventos *Created*, *Success*, *Failed*, *Overwritten failure* y *Overwritten Success*. Acción *Notification via webhook*, método `POST`, URL `https://yffdbtsmujknvjcuvpod.supabase.co/functions/v1/kyc-webhook` y la cabecera `x-here-webhook-secret` con el valor de `TRUORA_WEBHOOK_SECRET`.

**Seguridad.** Las claves de Truora solo viven en los secretos de Supabase. El webhook rechaza (401) cualquier aviso sin la cabecera secreta, no confía en el contenido (vuelve a pedir el resultado a Truora con el `process_id`) y es idempotente: un mismo proceso nunca crea dos solicitudes. El `account_id` de Truora es el id de la usuaria y lo pone la función, nunca la app.

**Conservación de datos biométricos (Ley 1581).** Con Truora no guardamos imágenes: solo el resultado y `raw_result`. Las imágenes las conserva Truora según el contrato de encargo (acordar el plazo y pedir su borrado al cumplirlo). En la revisión manual, borrar las fotos de `verification-docs/{uid}/` al terminar la revisión (Storage → `verification-docs` → carpeta de la usuaria → Delete).

Si la verificación automática no está desplegada o configurada, la app pasa sola a la revisión manual.

## Revisión manual (respaldo: cédula + selfie)

**Desde el SQL Editor** (reemplaza el correo):

```sql
-- Ver quién está esperando y sus fotos
select p.full_name, p.email, p.verification_status, s.doc_front_path, s.doc_back_path, s.selfie_path, s.submitted_at
from public.profiles p
left join public.verification_submissions s on s.user_id = p.id
where p.verification_status in ('pending', 'in_review')
order by s.submitted_at desc nulls last;

-- Aprobar (marca la solicitud y el perfil; la app entra sola en vivo)
update public.verification_submissions set status = 'approved'
where user_id = (select id from auth.users where email = 'tu-correo@ejemplo.com');

-- Si todavía no subió fotos y solo quieres probar, aprueba el perfil directamente
update public.profiles set verification_status = 'approved'
where email = 'tu-correo@ejemplo.com';

-- Rechazar (la app le pide repetir las fotos)
update public.verification_submissions set status = 'rejected', reviewer_notes = 'Foto borrosa'
where user_id = (select id from auth.users where email = 'tu-correo@ejemplo.com');
```

**Desde el panel:** Table Editor → `profiles` → cambia `verification_status` a `approved`.
Las fotos se ven en Storage → `verification-docs` → carpeta con el id de la usuaria.

## Correo con código de 6 dígitos

El código ya está configurado en 6 dígitos y vence en 10 minutos. En el plan gratuito, Supabase
**no deja editar las plantillas de correo** con su servidor de correo por defecto, así que el correo
llega con un enlace. La app acepta las dos formas: el código y el enlace, que abre la app
(`here://auth-callback`).

Para que llegue el código: configura un SMTP propio (Authentication → Emails → SMTP, por ejemplo
Resend o Brevo, que tienen planes gratuitos) y pega `templates/magic_link.html` en **Magic Link** y
`templates/confirmation.html` en **Confirm signup**. El SMTP por defecto también limita el envío a
unos pocos correos por hora.

## Borrar la semilla de demostración

```sql
delete from auth.users where email like '%@seed.here.invalid';
delete from public.drivers where id::text like '00000000-0000-4000-8000-0000000000d%';
```
