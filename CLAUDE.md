# CLAUDE.md · HERE

Guía permanente para trabajar en este repositorio. **Responde siempre en español.**

## Qué es

HERE es una app móvil de seguridad para mujeres en Colombia: comparten sus viajes (Uber, DiDi, InDrive, Taxi, Picap) en vivo con su círculo de confianza, consultan y califican placas de conductores y activan alertas SOS. Solo entran usuarias con identidad verificada.

## Stack

- **App:** React Native + Expo (SDK 58) + Expo Router (rutas tipadas), TypeScript estricto y NativeWind (Tailwind).
- **Estado global:** React Context en `lib/store.tsx` (`useApp()`). No hay Zustand ni Redux: no los agregues sin pedirlo.
- **Backend:** Supabase. Auth por OTP al correo, PostgreSQL con RLS y vistas `security_invoker`, Realtime y Storage (buckets `avatars`, público, y `verification-docs`, privado).
- **Mapas:** `react-native-maps` + `services/places.ts` (Google si hay `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`; si no, Photon, Nominatim y OSRM).

## Estructura

```
app/
  _layout.tsx · index.tsx · auth-callback.tsx · legal.tsx · +not-found.tsx
  (auth)/        welcome · login · register · verify
  (tabs)/        index (Inicio) · trip · drivers (Conductores) · profile (Mi perfil)
  trip/          share.tsx (compartir viaje) · [id].tsx (seguimiento)
  driver/[plate].tsx   ficha del conductor
  contact/[id].tsx     perfil privado de un contacto del círculo
components/
  ui/            Avatar, IllustratedAvatar, Badge, Button, Card, Header, Input, Logo, Plate, PlatformChip,
                 Screen, Segmented, Sheet, Stars, VehicleIllustration (carro/moto)
  trips/         TripDetail, TripMonitor, TripExperience, ShareTripForm, ActiveTripCard, LiveTripMap, TripMap,
                 MapPickerModal, PlaceInput, SOSButton
  drivers/       DriversHero, DriverCard, PlateSearch, ReviewList
  activity/      RecentActivity        notifications/  NotificationCenter
  profile/       AvatarEditorSheet     auth/           DocumentCapture, SelfieCapture, BiometricButton, CountryPicker
services/
  api.ts         ÚNICA capa de datos: toda consulta, RPC o Storage de Supabase pasa por aquí
  places.ts      autocompletado, geocodificación y rutas
lib/             store.tsx, supabase.ts, types.ts, theme.ts, plates.ts, rating.ts, phone.ts, time.ts, geo.ts,
                 zones.ts, avatars.ts, notifications.ts, push.ts, backgroundLocation.ts, legal.ts, haptics.ts, useCooldown.ts
supabase/        migrations/ (orden por fecha) · templates/ · README.md
docs/            páginas públicas de GitHub Pages, generadas con `npm run legal:web` (scripts/legal-web.mjs) desde lib/legal.ts: no las edites a mano
```

Cada carpeta de `components/` exporta por su `index.ts`; importa con `@/components/<carpeta>`.

## Comandos

```bash
npm install            # aplica patches/ con patch-package
npx expo start         # Expo Go o simulador
npx tsc --noEmit       # obligatorio antes de cada commit
```

## Supabase (proyecto `yffdbtsmujknvjcuvpod`)

- Todo cambio de esquema, función, vista, política o bucket va en un archivo nuevo de `supabase/migrations/` con el formato `AAAAMMDDNNNNNN_descripcion.sql`, posterior al último. Nunca edites una migración ya aplicada; crea otra. Actualiza `supabase/README.md` si cambia algo operativo.
- Si no hay acceso al CLI ni al MCP de Supabase, entrega el **bloque SQL completo e idempotente** (`if not exists`, `create or replace`, `drop … if exists`) listo para pegar en el SQL Editor, y termina con `notify pgrst, 'reload schema';`. Dile a la usuaria que debe correrlo.
- Las funciones `security definer` viven en el esquema `private` (sin `grant` a `anon`) con `set search_path = ''`. Lo público son vistas `with (security_invoker = true)` o funciones `security invoker` que llaman a `private.*`.
- Todo lo de la red exige usuaria verificada: `verification_status = 'approved'` (`private.is_verified()`).
- La app debe degradar con gracia si falta una migración (códigos `PGRST202` / `PGRST204`): avisa con `console.warn` en `__DEV__` y no rompas la pantalla.
- Nunca uses ni pidas la `service_role` en la app. La clave publicable va en `.env` (ver `.env.example`).
- La aprobación de identidad es manual (ver `supabase/README.md`).

## Diseño

- Paleta: blanco, rosa vibrante `#E91E8C`, tonos pastel (`#FCE7F3`, `#FDF2F8`, `#FBCFE8`), tinta `#111827`. Verde `#10B981` / `#065F46` para estados seguros y rojo `#DC2626` / `#B91C1C` para alertas. Colores fuera de NativeWind en `lib/theme.ts`.
- Tarjetas blancas redondeadas (16–20px) con borde sutil y sombra suave.
- Modo claro y oscuro completos: cada color fijo lleva su variante `dark:` (`night-bg`, `night-card`, `night-line`, `night-text`, `night-text2`).
- Sombras siempre en `style` en línea y fijas, nunca clases `shadow-*` que cambien después del primer render (ver la nota en `components/ui/Segmented.tsx`).
- Ilustraciones SVG con `react-native-svg`. Las decorativas llevan `accessibilityElementsHidden` e `importantForAccessibility="no-hide-descendants"`. Las animaciones respetan "reducir movimiento".

## Accesibilidad

- Contraste WCAG AA en texto y en íconos que transmiten información.
- Todo elemento interactivo lleva `accessibilityRole` y `accessibilityLabel` (y `accessibilityState` en chips, switches y pestañas).
- Áreas táctiles de al menos 44×44 (usa `hitSlop` si el ícono es menor).

## Privacidad y Ley 1581

- La Política de Tratamiento de Datos y los Términos se abren **dentro de la app** con `router.push("/legal?doc=privacy" | "/legal?doc=terms")`, nunca con URLs externas.
- El GPS solo corre durante un viaje en curso, también en segundo plano (`lib/backgroundLocation.ts`): todo camino que termine un viaje o la sesión debe llamar a `stopTripTracking()`. La posición la ven solo la dueña, su círculo y quien la acompaña (RLS), nunca toda la red.
- No envíes datos personales a servicios externos sin necesidad. Las reseñas no deben pedir datos personales del conductor.
- Si cambias `lib/legal.ts`, corre `npm run legal:web` para que `docs/` (la versión pública) diga lo mismo.
- Eliminar la cuenta (`deleteAccount` → `public.delete_my_account`) borra todo en cascada y deja sus reseñas anónimas: toda tabla nueva con datos de la usuaria debe ir con `on delete cascade` (o `set null`) hacia `auth.users` o hacia una tabla que ya la tenga.
- Antes de publicar: completar el Responsable del Tratamiento en `lib/legal.ts` y lo demás de "Pendiente para producción" en `README.md`.

## Código

- Comentarios y textos de la interfaz en español, con tono cercano y en femenino cuando se habla a la usuaria.
- No accedas a Supabase desde pantallas ni componentes: agrega la función en `services/api.ts` y, si es estado compartido, exponla en `lib/store.tsx`.
- Reutiliza los helpers existentes (`prettyPhone`, `rawOf`, `vehicleTypeOf`, `monthYear`, `reviewText`…) antes de escribir otros.
- Al quitar un componente, bórralo y quítalo del `index.ts` de su carpeta. Actualiza la estructura del `README.md` y de este archivo.

## Git

1. `npx tsc --noEmit` sin errores.
2. Commit en español, con un título claro (`feat:`, `fix:`, `docs:`…) y viñetas con lo que cambió.
3. `git push origin main`.
4. Si hay una migración nueva, avisa que hay que correrla en Supabase.
