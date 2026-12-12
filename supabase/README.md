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
| `push_notifications` | `push_tokens`, envío por Expo Push con `pg_net` en cada aviso nuevo de `notifications` y limpieza de tokens inválidos con `pg_cron` |
| `account_deletion` | `public.delete_my_account()`: elimina la cuenta (todo en cascada, reseñas anónimas) si ya no quedan sus archivos en Storage; política para borrar sus fotos de `verification-docs` |
| `overdue_battery` | `trips.eta_at` (hora estimada) y aviso `overdue` por demora con `pg_cron`; `trip_battery` (batería solo para la dueña y los contactos con "Ver mi batería") |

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

## Aviso por demora (`pg_cron`)

La migración `overdue_battery` activa la extensión `pg_cron` y programa el job `here-overdue-trips`
cada minuto. Ejecuta `private.notify_overdue_trips()`: a los viajes en ruta que pasan 15 min de su
`eta_at` sin "Ya llegué" les marca `overdue_notified_at` (un solo aviso por viaje) y crea el aviso
`overdue` para los contactos con "Si no confirmo mi llegada". Si la usuaria toca "Suma 15 min", la
hora se corre y el aviso se puede volver a enviar.

```sql
-- ¿Está programado y corriendo?
select jobid, schedule, command, active from cron.job where jobname = 'here-overdue-trips';
select status, return_message, start_time from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'here-overdue-trips')
order by start_time desc limit 5;

-- Pausarlo / quitarlo
select cron.unschedule('here-overdue-trips');
```

## Notificaciones push

Cada fila nueva de `public.notifications` sale también como push: el trigger `notifications_push` llama a
la API de Expo (`https://exp.host/--/api/v2/push/send`) con `pg_net` para los tokens de `push_tokens` de
esa usuaria. No hace falta Edge Function ni clave: Expo es gratuito. El job `here-clean-push-tokens`
(cada 10 min) borra los tokens de teléfonos donde ya no está la app.

```sql
-- Últimos envíos y la respuesta de Expo
select s.request_id, s.created_at, h.status_code, h.content
from private.push_sends s left join net._http_response h on h.id = s.request_id
order by s.created_at desc limit 10;

-- Tokens registrados por usuaria
select p.full_name, t.platform, t.updated_at from public.push_tokens t join public.profiles p on p.id = t.user_id;
```

## Eliminar una cuenta

La usuaria la elimina desde Mi perfil → Eliminar mi cuenta: la app borra sus carpetas `avatars/{uid}/` y
`verification-docs/{uid}/` y luego llama a `public.delete_my_account()`. Sus reseñas quedan anónimas
(`author_id = null`) y en `private.account_deletions` queda solo el id y la fecha, como constancia.

Si la pide por correo (sin la app): en el panel, Storage → borra sus carpetas en `avatars` y
`verification-docs`, y después Authentication → Users → **Delete user**. Antes, anonimiza sus reseñas:

```sql
update public.reviews set anonymous = true
where author_id = (select id from auth.users where email = 'correo@ejemplo.com');
```

### Comprobar que una eliminación no dejó nada

**Antes** de eliminar la cuenta de prueba, anota su id y cuántas reseñas tiene:

```sql
select u.id, (select count(*) from public.reviews r where r.author_id = u.id) as resenas
from auth.users u where u.email = 'prueba@ejemplo.com';
```

**Después** de eliminarla desde la app, pega el id en la primera línea. Todas las filas deben dar `0`,
salvo `constancia` (`1`) y `resenas_anonimas` (las que tenía y no se pueden distinguir de otras anónimas:
debe haber al menos esas).

```sql
with u as (select 'PEGA-AQUI-EL-ID'::uuid as id)
select 'auth.users' as donde, count(*) from auth.users, u where auth.users.id = u.id
union all select 'profiles', count(*) from public.profiles p, u where p.id = u.id
union all select 'verification_submissions', count(*) from public.verification_submissions v, u where v.user_id = u.id
union all select 'trips', count(*) from public.trips t, u where t.user_id = u.id
union all select 'trip_watchers', count(*) from public.trip_watchers w, u where w.user_id = u.id
union all select 'alerts', count(*) from public.alerts a, u where a.user_id = u.id
union all select 'trusted_contacts (suyos)', count(*) from public.trusted_contacts c, u where c.owner_id = u.id
union all select 'trusted_contacts (enlazada en otros)', count(*) from public.trusted_contacts c, u where c.contact_user_id = u.id
union all select 'notifications', count(*) from public.notifications n, u where n.user_id = u.id or n.actor_id = u.id
union all select 'reviews con autora', count(*) from public.reviews r, u where r.author_id = u.id
union all select 'drivers creados', count(*) from public.drivers d, u where d.created_by = u.id
union all select 'storage', count(*) from storage.objects o, u
  where o.bucket_id in ('avatars', 'verification-docs') and (storage.foldername(o.name))[1] = u.id::text
union all select 'constancia', count(*) from private.account_deletions x, u where x.user_id = u.id
union all select 'resenas_anonimas', count(*) from public.reviews r where r.author_id is null;
```

## Correo con código de 6 dígitos (SMTP gratuito con Brevo)

Sin SMTP propio, Supabase manda un **enlace** en vez del código, con un remitente genérico y solo unos
pocos correos por hora. La app acepta las dos cosas, pero con usuarias reales hace falta SMTP propio.
Se usa **Brevo** en su plan gratuito (unos 300 correos al día), sin comprar dominio.

**1. Brevo** (brevo.com → crear cuenta gratis)

1. *Senders, Domains & Dedicated IPs* → **Senders** → agrega el correo remitente (por ejemplo, el
   Gmail del proyecto) y confírmalo con el código que te llega.
2. *SMTP & API* → pestaña **SMTP** → **Generate a new SMTP key**. Copia la clave (se muestra una sola
   vez) y el **Login** (algo como `xxxx@smtp-brevo.com`). No los guardes en el repositorio.

**2. Supabase** (panel del proyecto)

1. *Authentication → Emails → SMTP Settings* → **Enable custom SMTP**:
   - Sender email: el remitente verificado en Brevo · Sender name: `HERE`
   - Host: `smtp-relay.brevo.com` · Port: `587`
   - Username: el **Login** de Brevo · Password: la **SMTP key**
2. *Authentication → Emails → Templates*:
   - **Magic Link**: asunto `Tu código de HERE`, cuerpo = `templates/magic_link.html`.
   - **Confirm signup**: asunto `Bienvenida a HERE: tu código`, cuerpo = `templates/confirmation.html`.
3. *Authentication → Sign In / Providers → Email*: largo del OTP `6` y vencimiento `600` s (10 min).
4. *Authentication → Rate Limits*: correos por hora acorde al plan de Brevo (por ejemplo `100`). La app
   ya espera 60 s entre reenvíos, como el intervalo mínimo de Supabase.

**3. Probar**: crea una cuenta y entra con correos de Gmail, Outlook e iCloud. Debe llegar en menos de
un minuto, con el código y en la bandeja de entrada. Sin dominio propio no se puede configurar
SPF/DKIM/DMARC del remitente, así que puede caer en spam: si pasa, márcalo como "no es spam" y avisa a
las usuarias que revisen esa carpeta.

## Borrar la semilla de demostración

```sql
delete from auth.users where email like '%@seed.here.invalid';
delete from public.drivers where id::text like '00000000-0000-4000-8000-0000000000d%';
```
