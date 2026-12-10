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

| `account_deletion` | Registro `account_deletions` (sin datos personales) de las cuentas eliminadas. La auditoría de llaves foráneas está en el encabezado del archivo. **Pendiente de aplicar.** |

## Eliminar una cuenta

La usuaria la elimina desde **Mi perfil → Preferencias y privacidad → Eliminar mi cuenta**. Tiene que escribir
ELIMINAR para confirmar. La app llama a la Edge Function `delete-account`, que:

1. borra sus archivos de Storage: `avatars/{uid}/…` (su foto y las de sus contactos) y `verification-docs/{uid}/…`;
2. borra el usuario con `auth.admin.deleteUser`. Todas sus tablas se borran en cascada, **incluidas sus reseñas**;
3. deja constancia en `account_deletions` (id aleatorio, fechas y número de archivos, sin datos personales).

Es idempotente: si falla a mitad, la usuaria puede volver a intentarlo.

```bash
supabase functions deploy delete-account   # con verificación de JWT (por defecto)
```

**Solicitudes por correo** (usuarias sin la app, página `docs/delete-account.html`): confirma que el correo
coincide con la cuenta y elimínala desde el panel (Authentication → Users → Delete user). Borra antes sus
carpetas en Storage → `avatars/{uid}` y `verification-docs/{uid}`.

**Si hay proveedor de KYC** (Truora, PR #10): pídele también el borrado de sus datos biométricos.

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
