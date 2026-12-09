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
  _layout.tsx            fuentes, AppProvider, Stack raíz
  index.tsx              redirección según sesión
  auth-callback.tsx      destino del enlace del correo
  (auth)/                welcome · login (biometría) · register (país + datos) · verify (cédula + selfie)
  (tabs)/                index (viajes activos) · trip (monitoreo + SOS + llegada) · drivers (placas) · profile
  trip/share.tsx         modal para compartir viaje
  driver/[plate].tsx     detalle + testimonios
  contact/[id].tsx       perfil de contacto del círculo
components/
  ui/                    Button, Input, Card, Badge, Header, Logo, Plate, Avatar, Segmented, Sheet, Stars…
  trips/                 TripMonitor, LiveTripMap, TripMap, ActiveTripCard, SOSButton, TripExperience, ShareTripForm, PlaceInput, MapPickerModal
  drivers/               PlateSearch, DriverCard, ReviewList, ReviewForm, VehicleArt
  auth/                  DocumentCapture, SelfieCapture, BiometricButton, CountryPicker
services/api.ts          ÚNICA capa de datos (consultas a Supabase)
lib/                     tipos, tema, placas por país, store (sesión, Realtime, GPS), fechas, cliente Supabase
supabase/                migraciones SQL, plantillas de correo y guía de aprobación
```

## Supabase

Copia `.env.example` a `.env` y pon la publishable key. El esquema, RLS, Storage y Realtime están en `supabase/migrations/` y la guía en `supabase/README.md`.

## Mapas y ubicación

- **Lugares** (`services/places.ts`): con `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` usa Google Places (New), Geocoding y Directions. Sin clave usa servicios gratuitos con límites de uso: Photon para autocompletar, Nominatim solo para la dirección del pin (su política prohíbe autocompletar) y el servidor demo de OSRM para la ruta (si falla, línea recta).
- **Mapa** (`components/trips/LiveTripMap.tsx`): `react-native-maps` con el proveedor por defecto. En Expo Go para iOS es Apple Maps; Google Maps en iOS exige una versión de desarrollo propia.
- **GPS**: solo en primer plano (Expo Go no permite segundo plano). El mapa propio se actualiza cada ~5 s; a `trip_locations` sube como mucho un punto cada 15 s o 30 m, y un trigger copia el último a `trip_positions` (`current_lat`, `current_lng`).
- **Privacidad**: la posición y el historial solo los ven la dueña, su círculo y quien la acompaña (migración `20261210000001_trip_geo.sql`), nunca toda la Red HERE.

## Pendiente para producción

- KYC automático: proveedor (Truora, Metamap o Veriff) en lugar de la revisión manual.
- Envío automático de avisos por WhatsApp/push: Edge Function. Hoy los avisos quedan registrados en `contact_notifications` y el SOS abre WhatsApp con el mensaje listo para la contacta principal.
- SMTP propio para que el correo traiga el código (ver `supabase/README.md`).
