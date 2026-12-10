import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Configuración dinámica sobre app.json: agrega lo que depende de variables de entorno, para que ninguna
 * clave quede en el repositorio. En EAS se cargan con `eas env:create` (ver README → Mapas y ubicación).
 *
 * GOOGLE_MAPS_ANDROID_API_KEY: clave del Maps SDK for Android (restringida por package co.here.app + SHA-1).
 * Sin ella, el mapa de Android queda gris en un build nativo; Expo Go trae su propia clave para desarrollar.
 * En iOS el mapa es Apple Maps (proveedor por defecto de react-native-maps) y no necesita clave.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const androidMapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();
  return {
    ...(config as ExpoConfig),
    plugins: [
      ...(config.plugins ?? []),
      ...(androidMapsKey ? [["react-native-maps", { androidGoogleMapsApiKey: androidMapsKey }] as [string, object]] : []),
    ],
  };
};
