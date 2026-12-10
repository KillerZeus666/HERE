# HERE · App móvil (Expo + Expo Router + TypeScript + NativeWind)

Conversión del prototipo HERE a React Native, solo con componentes nativos (`View`, `Text`, `Pressable`, `ScrollView`, `TextInput`, `Modal`, `Switch`).

## Arrancar

```bash
npm install
npx expo install --fix     # alinea versiones con tu SDK de Expo
npx expo start             # abre en Expo Go o simulador
```

> La biometría real necesita un dispositivo con Face ID/huella registrada. En simulador o web la app continúa automáticamente **solo en modo desarrollo** (`__DEV__`); en producción se exige biometría (ver `components/auth/BiometricButton.tsx`).

## Cómo se entra

1. **Registro:** país → datos → código de 6 dígitos al correo → cédula (frente y reverso) + selfie con la cámara → *en revisión*.
2. **Aprobación manual** desde Supabase (ver `supabase/README.md`). La app pasa sola a la red en cuanto se aprueba.
3. **Siguientes veces:** la sesión queda cifrada en el teléfono (`expo-secure-store`) y se desbloquea solo con Face ID / huella.
4. **Teléfono nuevo o tras cerrar sesión:** el código del correo una vez más.

## Estructura

```
app/
  _layout.tsx              fuentes, AppProvider, Stack raíz y redirecciones por sesión/verificación
  index.tsx                redirección según sesión
  auth-callback.tsx        destino del enlace del correo (here://auth-callback)
  legal.tsx                Política de Tratamiento de Datos (Ley 1581) y Términos de uso
  +not-found.tsx
  (auth)/                  welcome · login (biometría) · register (país + datos) · verify (cédula + selfie)
  (tabs)/                  index (Inicio: viajes de la red + Actividad reciente) · trip (viaje en curso)
                           drivers (Conductores: hero + buscador de placas) · profile (Mi perfil)
  trip/share.tsx           modal para compartir viaje
  trip/[id].tsx            seguimiento de un viaje (propio o de otra usuaria)
  driver/[plate].tsx       ficha del conductor + testimonios + calificar
  contact/[id].tsx         perfil privado de un contacto del círculo
components/
  ui/                      Avatar, IllustratedAvatar, Badge, Button, Card, Header, Input, Logo, Plate, PlatformChip,
                           Screen, Segmented, Sheet, Stars, VehicleIllustration (carro/moto, compacta y protagonista)
  trips/                   TripDetail, TripMonitor, TripExperience (calificación al llegar y desde la ficha),
                           ShareTripForm (con sugerencia del conductor por placa), ActiveTripCard, LiveTripMap,
                           TripMap, MapPickerModal, PlaceInput, SOSButton
  drivers/                 DriversHero (cabecera ilustrada y animada), DriverCard, PlateSearch, ReviewList
  activity/                RecentActivity (Actividad reciente de Inicio y tarjeta de testimonio)
  notifications/           NotificationCenter (bandeja de avisos en tiempo real)
  profile/                 AvatarEditorSheet (foto, galería o avatar ilustrado; propio o de un contacto)
  auth/                    DocumentCapture, SelfieCapture, BiometricButton, CountryPicker, useCapture
services/
  api.ts                   ÚNICA capa de datos (consultas, RPC y Storage de Supabase)
  places.ts                autocompletado, geocodificación y rutas (Google o Photon/Nominatim/OSRM)
lib/
  store.tsx                estado global: sesión, Realtime, GPS, viajes, círculo, reseñas
  supabase.ts              cliente de Supabase y almacenamiento cifrado de la sesión
  types.ts · theme.ts      tipos del dominio y colores del design system
  plates.ts                formatos de placa por país (máscara y validación)
  rating.ts                promedio, etiquetas de reseña y color del vehículo
  phone.ts                 número internacional y formato "+57 310 123 4567"
  time.ts                  fechas en español
  geo.ts · zones.ts        estimación de distancia/ETA y zonas conocidas de Bogotá
  avatars.ts               avatares ilustrados (código here-avatar:v1:…)
  notifications.ts         bandeja de notificaciones en la app (Realtime)
  legal.ts                 textos legales (completar los datos del Responsable antes de publicar)
  haptics.ts · useCooldown.ts
supabase/
  migrations/              esquema, RLS, vistas, Storage, Realtime y RPC (en orden por fecha)
  templates/               plantillas de correo (confirmation, magic_link)
  README.md                cómo aplicar migraciones y aprobar verificaciones
patches/                   parche de react-native-css-interop (se aplica con patch-package)
```

## Supabase

Copia `.env.example` a `.env` y pon la publishable key. El esquema, RLS, Storage y Realtime están en `supabase/migrations/` y la guía en `supabase/README.md`.

## Mapas y ubicación

- **Lugares** (`services/places.ts`): con `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` usa Google Places (New) con tokens de sesión (autocompletado + detalle se cobran como una sola sesión), Geocoding y Directions.
  - **Producción con clave:** solo Google. Si Google falla, la app sigue sin servicios externos: sin sugerencias, el pin con sus coordenadas y la ruta en línea recta.
  - **Sin clave o en desarrollo:** respaldo gratuito con límites de uso: Photon para autocompletar, Nominatim solo para la dirección del pin (su política prohíbe autocompletar) y el servidor demo de OSRM para la ruta (si falla, línea recta).
- **Mapa** (`components/trips/LiveTripMap.tsx`): `react-native-maps` con el proveedor por defecto: Google Maps en Android y Apple Maps en iOS (no necesita clave). En un build nativo de Android el mapa necesita `GOOGLE_MAPS_ANDROID_API_KEY`, que `app.config.ts` pasa al plugin de `react-native-maps` al compilar; sin ella sale gris. Expo Go trae su propia clave.

### Claves de Google Maps (producción)

1. **Google Cloud:** crea un proyecto con facturación y activa *Places API (New)*, *Geocoding API*, *Directions API* y *Maps SDK for Android*. En Facturación → Presupuestos y alertas, crea un presupuesto mensual con alertas al 50 %, 90 % y 100 %.
2. **Clave de servicios** (`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`): restricción de API solo a Places API (New), Geocoding API y Directions API. Viaja dentro de la app, así que la restricción por API es la principal defensa. Pon además cuotas diarias por API (APIs y servicios → Cuotas) para acotar el gasto si alguien la extrae. Si el uso crece, conviene moverla a una Edge Function que haga de proxy.
3. **Clave del mapa** (`GOOGLE_MAPS_ANDROID_API_KEY`): restricción de aplicación *Android* con el package `co.here.app` y el SHA-1 del certificado de firma (`eas credentials` → Android → muestra el SHA-1; agrega también el de Google Play si publicas con App Signing). Restricción de API: solo *Maps SDK for Android*.
4. **EAS:** carga ambas para los perfiles `preview` y `production` (nunca en el repositorio):
   ```bash
   eas env:create --name EXPO_PUBLIC_GOOGLE_MAPS_API_KEY --value "…" --environment preview --environment production --visibility sensitive
   eas env:create --name GOOGLE_MAPS_ANDROID_API_KEY --value "…" --environment preview --environment production --visibility secret
   ```
5. **Prueba** en un build de producción: autocompletado, dirección del pin y ruta en Bogotá, Medellín y Cali; el mapa de Android sin pantalla gris.
- **GPS**: solo en primer plano (Expo Go no permite segundo plano). El mapa propio se actualiza cada ~5 s; a `trip_locations` sube como mucho un punto cada 15 s o 30 m, y un trigger copia el último a `trip_positions` (`current_lat`, `current_lng`).
- **Privacidad**: la posición y el historial solo los ven la dueña, su círculo y quien la acompaña (migración `20261210000001_trip_geo.sql`), nunca toda la Red HERE.

## Compilar APK / build nativo

Expo Go sirve para desarrollar, pero no permite ubicación en segundo plano, push remotos ni Google Maps en iOS. Para eso hace falta un build propio con [EAS Build](https://docs.expo.dev/build/introduction/).

```bash
npm install -g eas-cli
eas login
eas build:configure        # crea eas.json (todavía no está en el repo)
```

Perfil `preview` sugerido en `eas.json` para un `.apk` instalable directamente:

```json
{
  "build": {
    "development": { "developmentClient": true, "distribution": "internal" },
    "preview": { "distribution": "internal", "android": { "buildType": "apk" } },
    "production": { "autoIncrement": true }
  }
}
```

- **Variables de entorno:** `.env` no se sube a EAS. Crea `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` y `GOOGLE_MAPS_ANDROID_API_KEY` con `eas env:create` (o en expo.dev → Environment variables) para cada perfil (ver *Claves de Google Maps*).
- **Android (sin costo):** `eas build --platform android --profile preview` genera un `.apk` que se descarga e instala en el teléfono (con la cuenta gratuita de Expo, en la cola gratuita). Para Google Play: `eas build --platform android --profile production` (genera `.aab`) y `eas submit --platform android` (cuenta de Google Play Console, pago único).
- **iOS (TestFlight / App Store):** requiere cuenta de Apple Developer (pago anual). `eas build --platform ios --profile production` y luego `eas submit --platform ios` lo sube a App Store Connect, donde queda disponible en TestFlight y se envía a revisión.
- **Build de desarrollo:** `eas build --profile development` + `npx expo start --dev-client` para probar módulos nativos (segundo plano, push) con recarga en caliente.

## Pendiente para producción

- **KYC automático:** proveedor (Truora, Metamap o Veriff) en lugar de la revisión manual.
- **Envío automático de avisos por WhatsApp/push:** Edge Function. Hoy los avisos quedan registrados en `contact_notifications` y el SOS abre WhatsApp con el mensaje listo para la contacta principal.
- **SMTP propio** para que el correo traiga el código OTP en lugar del enlace (ver `supabase/README.md`).
- **Ubicación en segundo plano:** `expo-task-manager` + `expo-location` (`startLocationUpdatesAsync`) para seguir subiendo puntos con la pantalla bloqueada. En `app.json`: `ios.infoPlist.UIBackgroundModes: ["location"]`, texto de `locationAlwaysAndWhenInUsePermission` en el plugin de `expo-location` (`isIosBackgroundLocationEnabled` / `isAndroidBackgroundLocationEnabled`) y el permiso `ACCESS_BACKGROUND_LOCATION` en Android. Solo funciona en un build nativo y Google Play pide justificar el uso en su formulario de permisos.
- **Notificaciones push remotas:** `expo-notifications` (aún no instalado). Registrar el `expo_push_token` en `profiles` (columna nueva) y enviar push desde una Edge Function o trigger al iniciar un viaje y en alertas SOS. Requiere credenciales FCM (Android) y APNs (iOS) en EAS.
- **Alertas automáticas por demora y batería:** hoy el ajuste "Si no confirmo mi llegada" (`trusted_contacts.checkin`) solo avisa cuando ella confirma la llegada, y "Ver mi batería" (`trusted_contacts.battery`) se guarda pero no envía nada. Falta un cron en el servidor (`pg_cron` o Edge Function programada) que avise si no confirma 15 min después de la hora estimada, y enviar el nivel de batería (`expo-battery`) durante el viaje cuando `battery` esté activo.
- **API Key de Google Maps** (`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`): activar Places API (New), Geocoding y Directions, restringir la clave a esas APIs y a los identificadores de la app, y dejar de depender de Photon, Nominatim y el servidor demo de OSRM. Para que el mapa use Google en Android, agregar además `android.config.googleMaps.apiKey` en `app.json`.
- **Requisitos de tiendas y Ley 1581:** opción de **eliminar la cuenta y los datos personales** desde Perfil (obligatoria en App Store y Google Play; hoy no existe), una **URL pública** de la Política de Privacidad para las fichas de las tiendas y completar los datos del Responsable del Tratamiento en `lib/legal.ts`.
