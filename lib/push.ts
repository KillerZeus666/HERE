import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";

/**
 * Notificaciones push (Expo Push, gratuito). Los envía la base (migración 20261220000001_push_notifications)
 * cada vez que entra un aviso en la campana; aquí solo se pide permiso, se obtiene el token y se manejan.
 *
 * Requisitos: build nativo (Expo Go en Android ya no recibe push remotos) y projectId de EAS en app.json
 * (`npx eas init`). Sin ellos, registerPush devuelve null y la app sigue con la campana como siempre.
 */

export type PushKind = "companion" | "trip_started" | "alert" | "arrival" | "verification" | "overdue";
export interface PushData { kind?: PushKind; tripId?: string | null; notificationId?: string }

// Con la app abierta, la campana ya muestra los avisos: solo se anuncian los urgentes.
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const kind = (n.request.content.data as PushData | undefined)?.kind;
    const urgent = kind === "alert" || kind === "overdue";
    return { shouldShowBanner: urgent, shouldShowList: urgent, shouldPlaySound: urgent, shouldSetBadge: false };
  },
});

let warned = false;
const warn = (msg: string, e?: unknown) => {
  if (__DEV__ && !warned) console.warn(`[HERE] Push: ${msg}`, e ?? "");
  warned = true;
};

/** Canales de Android: los nombres los ve la usuaria en los ajustes del teléfono. */
async function ensureChannels() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("alertas", {
    name: "Alertas y demoras",
    description: "Cuando alguien de tu círculo activa una alerta o no confirma su llegada.",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 400, 200, 400],
    lightColor: "#E91E8C",
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync("avisos", {
    name: "Viajes y acompañantes",
    description: "Cuando una amiga inicia un viaje, llega bien o alguien te acompaña.",
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: "#E91E8C",
  });
}

/** Pide permiso y devuelve el token de Expo de este teléfono, o null si no se puede (sin permiso, simulador, Expo Go…). */
export async function registerPush(): Promise<{ token: string; platform: "ios" | "android" } | null> {
  if (Platform.OS === "web" || !Device.isDevice) return null;
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) { warn("falta extra.eas.projectId en app.json (corre `npx eas init`)."); return null; }
  try {
    await ensureChannels();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== "granted") return null;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return { token: data, platform: Platform.OS === "ios" ? "ios" : "android" };
  } catch (e) {
    warn("no se pudo obtener el token (¿Expo Go o sin credenciales FCM/APNs?).", e);
    return null;
  }
}

/** Llama a `onOpen` con los datos de la notificación que la usuaria toca (también la que abrió la app). */
export function onPushOpened(onOpen: (d: PushData) => void) {
  if (Platform.OS === "web") return () => {};
  Notifications.getLastNotificationResponseAsync()
    .then((r) => {
      if (!r) return;
      onOpen(r.notification.request.content.data as PushData);
      void Notifications.clearLastNotificationResponseAsync(); // que no se vuelva a abrir al volver a montar
    })
    .catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener((r) => onOpen(r.notification.request.content.data as PushData));
  return () => sub.remove();
}
