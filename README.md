# HERE · App móvil (Expo + Expo Router + TypeScript + NativeWind)

Conversión del prototipo HERE a React Native, solo con componentes nativos (`View`, `Text`, `Pressable`, `ScrollView`, `TextInput`, `Modal`, `Switch`).

## Arrancar

```bash
npm install
npx expo install --fix     # alinea versiones con tu SDK de Expo
npx expo start             # abre en Expo Go o simulador
```

> La biometría real necesita un dispositivo con Face ID/huella registrada. En simulador o web la app continúa automáticamente (modo desarrollo, ver `components/auth/BiometricButton.tsx`).

## Estructura

```
app/
  _layout.tsx            fuentes, AppProvider, Stack raíz
  index.tsx              redirección según sesión
  (auth)/                welcome · login (biometría) · register (país + datos) · verify (cédula + selfie)
  (tabs)/                index (viajes activos) · trip (monitoreo + SOS + llegada) · drivers (placas) · profile
  trip/share.tsx         modal para compartir viaje
  driver/[plate].tsx     detalle + testimonios
  contact/[id].tsx       perfil de contacto del círculo
components/
  ui/                    Button, Input, Card, Badge, Header, Logo, Plate, Avatar, Segmented, Sheet, Stars…
  trips/                 TripMonitor, TripMap, ActiveTripCard, SOSButton, ArrivalConfirm, ShareTripForm
  drivers/               PlateSearch, DriverCard, ReviewList, ReviewForm, VehicleArt
  auth/                  DocumentCapture, SelfieCapture, BiometricButton, CountryPicker
data/mockData.ts         datos de prueba (marcados con TODO(supabase))
services/api.ts          ÚNICA capa de datos; cambia aquí los mocks por Supabase
lib/                     tipos, tema, placas por país, store (Context), haptics, cliente Supabase
```

## Conectar Supabase

1. Copia `.env.example` a `.env` y llena `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
2. Crea las tablas `profiles`, `drivers`, `reviews`, `trips`, `trusted_contacts` (los tipos están en `lib/types.ts`).
3. Descomenta las consultas en `services/api.ts`. Las pantallas no cambian.

## Pendiente para producción

- Mapa real: `react-native-maps` con Google Maps API en `components/trips/TripMap.tsx`.
- Cámara y KYC: `expo-camera` + proveedor (Truora, Metamap o Veriff) en `DocumentCapture`/`SelfieCapture`.
- Envío de alertas por WhatsApp/push: Edge Function de Supabase en `sendAlert`.
