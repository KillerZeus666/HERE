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

| `push_tokens` | Tabla `push_tokens` (RLS: cada usuaria ve y borra los suyos), RPC `register_push_token` y trigger que envía cada aviso nuevo de `notifications` a la Edge Function `send-push` con `pg_net`. **Pendiente de aplicar.** |

## Notificaciones push

Cada aviso que se crea en `notifications` (la bandeja de la app) se envía también como push a los
teléfonos de su destinataria. Las destinatarias y los textos son los mismos de la bandeja. Hay una
excepción: «inició un viaje» solo llega como push a quien tiene `auto_notify`, y si es `night_only`, solo de noche.
El SOS sale con prioridad alta, en el canal «Alertas SOS» de Android (importancia máxima) y como
*time-sensitive* en iOS.

```
trigger en notifications ──► pg_net ──► send-push ──► Expo Push API ──► FCM / APNs
                                            └── borra los tokens con DeviceNotRegistered
```

**Puesta en marcha**

1. App: `eas init` (agrega `extra.eas.projectId` a `app.json`) y `eas credentials` para subir la cuenta de
   servicio de Firebase (FCM v1, Android) y la clave APNs (iOS). Los push solo llegan a builds nativos, no a Expo Go.
2. Aplicar `migrations/20261219000001_push_tokens.sql`.
3. Guardar dos secretos en Vault (SQL Editor). Sin ellos el trigger no envía nada y la bandeja sigue igual:
   ```sql
   select vault.create_secret('https://yffdbtsmujknvjcuvpod.supabase.co', 'project_url');
   select vault.create_secret('<mismo valor que PUSH_WEBHOOK_SECRET>', 'push_webhook_secret');
   ```
4. Función:
   ```bash
   supabase secrets set PUSH_WEBHOOK_SECRET=<valor aleatorio, p. ej. openssl rand -hex 32>
   # Opcional, si activas "Enhanced push security" en expo.dev: supabase secrets set EXPO_ACCESS_TOKEN=…
   supabase functions deploy send-push --no-verify-jwt
   ```

**Diagnóstico:** las llamadas del trigger quedan en `net._http_response` (código y cuerpo de respuesta) y
los errores de Expo en los logs de la función `send-push`.

## Aprobar a una usuaria (cédula + selfie)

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
