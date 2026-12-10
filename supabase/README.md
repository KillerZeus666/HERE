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

El código ya está configurado en 6 dígitos y vence en 10 minutos. Con el servidor de correo por
defecto de Supabase **no se pueden editar las plantillas** (el correo llega con un enlace), solo se
envían unos pocos correos por hora y el remitente genérico cae en spam. Por eso hace falta un SMTP
propio. La app acepta las dos formas, el código y el enlace (`here://auth-callback`), así que nada se
rompe mientras se configura.

### 1. Proveedor y dominio

Cualquier proveedor SMTP sirve (Resend, Brevo, Amazon SES). Con **Resend** como ejemplo:

1. Crea la cuenta y agrega el dominio de envío (mejor un subdominio, p. ej. `mail.tudominio.co`, para
   no afectar el correo del dominio principal).
2. Copia en el DNS los registros que te da el proveedor y espera a que salgan verificados:
   - **SPF** (TXT): autoriza al proveedor a enviar por tu dominio.
   - **DKIM** (TXT o CNAME): firma los correos.
   - **DMARC** (TXT en `_dmarc.tudominio.co`): empieza con `v=DMARC1; p=none; rua=mailto:dmarc@tudominio.co`
     y, cuando los reportes salgan limpios, súbelo a `p=quarantine`.
3. Crea una API key solo de envío. Es la contraseña SMTP: **no la guardes en el repositorio**.

### 2. SMTP en Supabase

Authentication → Emails → **SMTP Settings** → *Enable custom SMTP*:

| Campo | Valor (Resend) |
|---|---|
| Sender email | `no-reply@mail.tudominio.co` |
| Sender name | `HERE` |
| Host / Port | `smtp.resend.com` / `465` |
| Username | `resend` |
| Password | la API key del paso anterior |

### 3. Plantillas

Authentication → Emails → **Templates**. Pega el HTML completo de cada archivo:

| Plantilla | Archivo | Asunto |
|---|---|---|
| Magic Link (inicio de sesión) | `templates/magic_link.html` | `Tu código de HERE: {{ .Token }}` |
| Confirm signup (registro) | `templates/confirmation.html` | `Bienvenida a HERE: tu código es {{ .Token }}` |

Las plantillas no incluyen `{{ .ConfirmationURL }}` a propósito: sin enlace, Supabase manda solo el código.

### 4. Límites

- Authentication → Providers → Email: **Email OTP Expiration** = `600` s (10 min) y **Email OTP Length** = `6`.
- Authentication → **Rate Limits**: sube *Rate limit for sending emails* (con SMTP propio deja de estar
  fijo; p. ej. `100` por hora, según el plan del proveedor). Deja el intervalo mínimo entre correos a la
  misma dirección en `60` s.
- La app espera 60 s entre reenvíos (`useCooldown(60)` en `login.tsx` y `register.tsx`). Si Supabase
  frena el envío, `sendCode()` en `services/api.ts` lo traduce a un mensaje en español y la cuenta
  regresiva toma los segundos que pide el servidor.

### 5. Prueba

Envía un código de inicio de sesión y uno de registro a cuentas de **Gmail, Outlook e iCloud**:
deben llegar en menos de un minuto a la bandeja de entrada (no a spam), mostrar el código y funcionar
en la app. Si alguno cae en spam, revisa en la cabecera del correo que SPF, DKIM y DMARC digan `pass`.

## Borrar la semilla de demostración

```sql
delete from auth.users where email like '%@seed.here.invalid';
delete from public.drivers where id::text like '00000000-0000-4000-8000-0000000000d%';
```
