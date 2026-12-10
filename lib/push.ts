/**
 * Notificaciones push remotas (expo-notifications).
 *
 * Los avisos los genera la base (public.notifications) y la Edge Function send-push los envía por la Expo Push API;
 * aquí solo se pide el permiso, se registra el token del teléfono y se abre el viaje al tocar la notificación.
 *
 * Requiere un build nativo con `extra.eas.projectId` (lo agrega `eas init`): en Expo Go y en web no hay push remotos
 * y todo esto queda inactivo.
 */
import { useEffect } from "react";
import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import type { AppNotification } from "./types";

/** Push disponible: teléfono real con build nativo (no Expo Go, no web, no simulador). */
const pushSupported = Platform.OS !== "web" && Device.isDevice && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

if (Platform.OS !== "web") {
  // Con la app abierta también se muestra el banner (la bandeja se actualiza sola por Realtime).
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      const sos = (n.request.content.data as { kind?: string } | undefined)?.kind === "alert";
      return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: sos, shouldSetBadge: false };
    },
  });
}

/** Canales de Android: "alerts" con importancia máxima para el SOS; "default" para el resto. */
async function ensureChannels() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "Avisos de tu círculo",
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: "#E91E8C",
  });
  await Notifications.setNotificationChannelAsync("alerts", {
    name: "Alertas SOS",
    description: "Cuando alguien de tu círculo activa una alerta.",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 400, 200, 400, 200, 400],
    lightColor: "#DC2626",
    sound: "default",
    bypassDnd: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

/**
 * Pide permiso y devuelve el token de Expo de este teléfono, o null si no hay push (Expo Go, web, simulador,
 * sin projectId o permiso negado). Nunca lanza: el push es un extra y no debe romper el inicio de sesión.
 */
export async function getPushToken(): Promise<{ token: string; platform: "ios" | "android" } | null> {
  if (!pushSupported) return null;
  if (!projectId) { if (__DEV__) console.warn("Push: falta extra.eas.projectId en app.json (corre `eas init`)."); return null; }
  try {
    await ensureChannels();
    let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
    if (!granted) return null;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return { token: data, platform: Platform.OS === "ios" ? "ios" : "android" };
  } catch (e) {
    if (__DEV__) console.warn("Push: no se pudo obtener el token", e);
    return null;
  }
}

/**
 * Al tocar una notificación (también si abrió la app desde cerrada) lleva al seguimiento del viaje.
 * Espera a `ready` (sesión desbloqueada y verificada) para no chocar con las redirecciones de AuthGate.
 */
export const usePushNavigation: (ready: boolean) => void = Platform.OS === "web" ? () => {} : function usePushNavigation(ready) {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!ready || !response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const data = response.notification.request.content.data as { kind?: AppNotification["kind"]; tripId?: string | null } | undefined;
    // Igual que en la bandeja: los avisos de viaje abren el viaje, salvo "llegó bien" (ya terminó).
    if (data?.tripId && data.kind !== "arrival") router.push({ pathname: "/trip/[id]", params: { id: data.tripId } });
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
  }, [ready, response]);
};
