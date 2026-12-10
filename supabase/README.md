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

| `overdue_battery` | `trips.eta_at` y `overdue_notified_at`, aviso `overdue` (demora en la llegada) con `pg_cron` cada minuto, y tabla `trip_battery` (solo la ven la dueña y su círculo con «Ver mi batería»). **Pendiente de aplicar.** |

## Aviso por demora en la llegada

- `trips.eta_at` se calcula al iniciar el viaje con la misma fórmula de `network_trips` (sin coordenadas no hay
  hora estimada ni aviso). Si `eta_at` cambia, `overdue_notified_at` vuelve a `null`.
- La tarea `notify-overdue-trips` de `pg_cron` corre cada minuto `private.notify_overdue_trips()`. Si un viaje
  sigue en `route` 15 min después de `eta_at`, crea **un solo** aviso `overdue` para los contactos con
  `checkin`: en `contact_notifications` para todos y en la bandeja (`notifications`) para quienes tienen cuenta HERE.
  Los viajes en `alert` no reciben este aviso (el círculo ya recibió la alerta). Tampoco los que vencieron hace
  más de 6 h (viajes olvidados sin cerrar).
- Requiere la extensión **pg_cron** (Database → Extensions). La migración la activa y programa la tarea.

```sql
-- ¿Está programada y corriendo?
select jobname, schedule, active from cron.job where jobname = 'notify-overdue-trips';
select status, return_message, start_time from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'notify-overdue-trips')
order by start_time desc limit 5;
```

## Batería durante el viaje

Si algún contacto tiene «Ver mi batería», la app reporta el nivel en `trip_battery`: al iniciar el viaje,
cada 5 min, al cambiar 5 puntos o más y al bajar del 15 %. Va en su propia tabla y no en `trips`, porque
`trips` lo puede leer toda la Red HERE cuando el viaje es público. La leen solo la dueña y los contactos con
cuenta HERE que tienen `battery` activo (`private.can_view_battery`), y la escribe solo la dueña con el
viaje en curso.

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
