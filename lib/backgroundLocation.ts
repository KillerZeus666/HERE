/**
 * Rastreo GPS en segundo plano durante un viaje activo (expo-task-manager + expo-location).
 *
 * La tarea se define al importar este archivo (desde app/_layout.tsx): iOS y Android pueden despertar la app
 * sin interfaz solo para entregar ubicaciones, y la tarea tiene que existir antes de que lleguen.
 *
 * Reglas de privacidad (Ley 1581): solo corre con un viaje en curso. El id del viaje se guarda al empezar y se
 * borra al terminar; si una ubicación llega sin viaje guardado, la tarea se detiene y no registra nada.
 *
 * Requiere un build nativo (EAS): en Expo Go y en web no hay segundo plano y todo esto queda inactivo.
 */
import { Alert, Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { haversineKm } from "./geo";
import { keepSessionReadableWhileLocked, localStore } from "./supabase";
import * as api from "@/services/api";

export const TRIP_LOCATION_TASK = "here-trip-location";
const TRIP_KEY = "bg.trip";
const QUEUE_KEY = "bg.queue";
const ASKED_KEY = "bg.asked";
/** Tope de la cola sin red: ~1 h de puntos cada 15 s. Si se llena, se descartan los más viejos. */
const MAX_QUEUE = 240;

type Point = { lat: number; lng: number; accuracy: number | null; at: number };

/** Misma regla que en primer plano: como mucho un punto cada 15 s, salvo que se haya movido 30 m. */
export function shouldPush(last: { at: number; lat: number; lng: number } | null, c: { lat: number; lng: number }, now: number) {
  return !last || now - last.at >= 15_000 || haversineKm(last, c) * 1000 >= 30;
}

/** Segundo plano disponible: build nativo (no Expo Go) y no web. */
export const backgroundSupported =
  Platform.OS !== "web" && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

// ── cola local de puntos (sin red se guardan y se envían al recuperarla)
const readQueue = async (): Promise<Point[]> => {
  try { return JSON.parse((await localStore.getItem(QUEUE_KEY)) ?? "[]") as Point[]; } catch { return []; }
};
const writeQueue = (q: Point[]) => (q.length ? localStore.setItem(QUEUE_KEY, JSON.stringify(q.slice(-MAX_QUEUE))) : localStore.removeItem(QUEUE_KEY));

let lastPush: { at: number; lat: number; lng: number } | null = null;
let flushing: Promise<void> | null = null;

/** Error de permisos o de datos (no de red): reintentar no sirve. 42501 = RLS (el viaje ya no está en curso). */
const isPermanent = (e: unknown) => {
  const code = e && typeof e === "object" && "code" in e ? String((e as { code: unknown }).code) : "";
  return /^(42501|23|22|PGRST)/.test(code);
};

async function flush(tripId: string) {
  if (flushing) return flushing;
  flushing = (async () => {
    const q = await readQueue();
    if (!q.length) return;
    try {
      await api.pushLocations(tripId, q);
      // Solo se quitan los enviados: la tarea pudo agregar puntos mientras tanto.
      await writeQueue((await readQueue()).slice(q.length));
    } catch (e) {
      // El viaje terminó en otro lado (o la sesión ya no es la dueña): se deja de rastrear.
      if (isPermanent(e)) await forget();
      // Sin red: la cola se queda para el próximo intento.
    }
  })().finally(() => { flushing = null; });
  return flushing;
}

if (Platform.OS !== "web") TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TRIP_LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const tripId = await localStore.getItem(TRIP_KEY).catch(() => null);
  if (!tripId) { await Location.stopLocationUpdatesAsync(TRIP_LOCATION_TASK).catch(() => {}); return; }

  const fresh: Point[] = [];
  for (const l of data.locations) {
    const c = { lat: l.coords.latitude, lng: l.coords.longitude };
    if (!shouldPush(lastPush, c, l.timestamp)) continue;
    lastPush = { at: l.timestamp, ...c };
    fresh.push({ ...c, accuracy: l.coords.accuracy ?? null, at: l.timestamp });
  }
  if (!fresh.length) return;
  await writeQueue([...(await readQueue()), ...fresh]);
  await flush(tripId);
});

/**
 * Pide "Permitir siempre" con una explicación previa (exigida por Google Play y App Store).
 * Solo se pregunta una vez: si dice que no, el viaje sigue con el rastreo en primer plano.
 */
async function ensureBackgroundPermission(): Promise<boolean> {
  const current = await Location.getBackgroundPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain || (await localStore.getItem(ASKED_KEY))) return false;
  await localStore.setItem(ASKED_KEY, "1");

  const accepted = await new Promise<boolean>((resolve) => {
    Alert.alert(
      "Que tu círculo te vea aunque bloquees el celular",
      (Platform.OS === "android"
        ? "Para seguir compartiendo tu ubicación con la pantalla apagada, elige «Permitir todo el tiempo» en la siguiente pantalla."
        : "Para seguir compartiendo tu ubicación con la pantalla bloqueada, elige «Permitir siempre» cuando el sistema te lo pregunte.")
        + "\n\nHERE solo usa tu ubicación mientras tienes un viaje activo y deja de hacerlo apenas lo terminas. Solo la ven tu círculo y quien te acompaña.",
      [
        { text: "Ahora no", style: "cancel", onPress: () => resolve(false) },
        { text: "Continuar", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
  if (!accepted) return false;
  return (await Location.requestBackgroundPermissionsAsync()).granted;
}

/**
 * Empieza el rastreo en segundo plano del viaje. Devuelve false si no se puede (Expo Go, web o sin permiso
 * "Siempre"): en ese caso el rastreo en primer plano de lib/store.tsx sigue subiendo los puntos como antes.
 */
export async function startTripTracking(tripId: string): Promise<boolean> {
  if (!backgroundSupported) return false;
  if (!(await ensureBackgroundPermission())) return false;
  await keepSessionReadableWhileLocked().catch(() => {});
  await localStore.setItem(TRIP_KEY, tripId);
  lastPush = null;
  if (await Location.hasStartedLocationUpdatesAsync(TRIP_LOCATION_TASK).catch(() => false)) return true;
  await Location.startLocationUpdatesAsync(TRIP_LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 15_000,
    distanceInterval: 30,
    // iOS: flecha azul en la barra de estado mientras se comparte; sin pausas automáticas en semáforos o trancones.
    showsBackgroundLocationIndicator: true,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.AutomotiveNavigation,
    // Android: servicio en primer plano con notificación fija (desaparece al terminar el viaje).
    foregroundService: {
      notificationTitle: "HERE está compartiendo tu viaje",
      notificationBody: "Tu círculo ve tu ubicación hasta que termines el viaje.",
      notificationColor: "#E91E8C",
      killServiceOnDestroy: false,
    },
  });
  return true;
}

/** Olvida el viaje, vacía la cola y apaga las actualizaciones (y la notificación de Android). */
async function forget() {
  await localStore.removeItem(TRIP_KEY).catch(() => {});
  await writeQueue([]).catch(() => {});
  lastPush = null;
  if (await Location.hasStartedLocationUpdatesAsync(TRIP_LOCATION_TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TRIP_LOCATION_TASK).catch(() => {});
  }
}

/** Detiene el rastreo en segundo plano (al terminar, cancelar o cerrar sesión). */
export async function stopTripTracking() {
  if (!backgroundSupported) return;
  const tripId = await localStore.getItem(TRIP_KEY).catch(() => null);
  // Antes de olvidar el viaje, intenta enviar lo que quedó en la cola (mientras sigue en curso).
  if (tripId) await flush(tripId).catch(() => {});
  await forget();
}

/** Al volver la red o a primer plano: envía los puntos que quedaron en la cola. */
export async function flushPendingLocations() {
  if (!backgroundSupported) return;
  const tripId = await localStore.getItem(TRIP_KEY).catch(() => null);
  if (tripId) await flush(tripId);
}
