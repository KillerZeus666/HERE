import { Alert, Platform } from "react-native";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { haversineKm } from "./geo";
import { localStore } from "./supabase";
import * as api from "@/services/api";

/**
 * GPS del viaje con la pantalla bloqueada o con otra app abierta (issue #5).
 *
 * - Solo corre entre «iniciar viaje» y «Ya llegué» (o cerrar sesión). Sin viaje activo no se registra nada.
 * - La tarea se define al importar este archivo (lo importa app/_layout.tsx): el sistema puede despertar
 *   la app en segundo plano solo para entregarle ubicaciones.
 * - Sube como mucho un punto cada 15 s o al moverse 30 m (la misma regla del primer plano). Sin red,
 *   los guarda en el llavero y los envía con el siguiente punto.
 * - Necesita un build nativo: en Expo Go, o si la usuaria no da el permiso «Siempre», sigue el GPS en
 *   primer plano de lib/store.tsx como siempre.
 */
const TASK = "here-trip-location";
const TRIP_KEY = "here.bg.trip";
const QUEUE_KEY = "here.bg.queue";
const ASKED_KEY = "here.bg.asked";
const MAX_QUEUE = 120;
const MIN_MS = 15_000;
const MIN_M = 30;

type Point = api.LocationPoint & { at: number };


// ── envío con regla de 15 s / 30 m y cola sin red (lo usan la tarea y el GPS de primer plano)
let last: Point | null = null;
let pending: Point[] | null = null; // se carga del llavero la primera vez
let stored = false; // hay cola guardada en el llavero
let sending = false;

async function readQueue(): Promise<Point[]> {
  const raw = await localStore.getItem(QUEUE_KEY).catch(() => null);
  try { return raw ? (JSON.parse(raw) as Point[]) : []; } catch { return []; }
}

/** Envía todo lo pendiente; lo que no sale (sin red) queda guardado para el próximo intento. */
async function flush(tripId: string) {
  if (sending || !pending) return;
  sending = true;
  try {
    while (pending.length) {
      const batch = pending.slice();
      try { await api.pushLocations(tripId, batch); } catch { break; }
      pending = pending.slice(batch.length); // los que llegaron mientras tanto siguen en la fila
    }
    if (pending.length) { await localStore.setItem(QUEUE_KEY, JSON.stringify(pending)).catch(() => {}); stored = true; }
    else if (stored) { await localStore.removeItem(QUEUE_KEY).catch(() => {}); stored = false; }
  } finally {
    sending = false;
  }
}

/** Sube un punto del viaje si pasó la regla de 15 s / 30 m; si falla la red, queda en cola. */
export async function sendPoint(tripId: string, p: Point) {
  if (last && p.at - last.at < MIN_MS && haversineKm(last, p) * 1000 < MIN_M) return;
  last = p;
  if (!pending) { pending = await readQueue(); stored = pending.length > 0; }
  pending.push(p);
  if (pending.length > MAX_QUEUE) pending = pending.slice(-MAX_QUEUE);
  await flush(tripId);
}

if (Platform.OS !== "web") {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    const tripId = await localStore.getItem(TRIP_KEY).catch(() => null);
    if (!tripId) { await Location.stopLocationUpdatesAsync(TASK).catch(() => {}); return; }
    for (const l of data.locations) {
      await sendPoint(tripId, { lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy, at: l.timestamp });
    }
  });
}

/** Explica el permiso «Siempre» antes de pedirlo (una sola vez). Devuelve true si quedó concedido. */
async function askBackground(): Promise<boolean> {
  const bg = await Location.getBackgroundPermissionsAsync();
  if (bg.granted) return true;
  if (!bg.canAskAgain || (await localStore.getItem(ASKED_KEY).catch(() => null))) return false;
  const go = await new Promise<boolean>((resolve) => Alert.alert(
    "Que tu círculo te siga viendo",
    "Para que vean tu ubicación aunque bloquees la pantalla o abras Uber, permite la ubicación «Siempre». Solo la usamos mientras tienes un viaje activo y se detiene al marcar «Ya llegué».",
    [
      { text: "Ahora no", style: "cancel", onPress: () => resolve(false) },
      { text: "Continuar", onPress: () => resolve(true) },
    ],
    { cancelable: false },
  ));
  await localStore.setItem(ASKED_KEY, "1").catch(() => {});
  if (!go) return false;
  return (await Location.requestBackgroundPermissionsAsync()).granted;
}

/** Empieza el rastreo en segundo plano del viaje. Devuelve false si no se pudo (sigue el de primer plano). */
export async function startTripTracking(tripId: string): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    if (!(await TaskManager.isAvailableAsync())) return false;
    if (!(await Location.getForegroundPermissionsAsync()).granted) return false;
    if (!(await askBackground())) return false;
    await localStore.setItem(TRIP_KEY, tripId);
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: MIN_MS,
      distanceInterval: MIN_M,
      activityType: Location.ActivityType.AutomotiveNavigation,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: "HERE está compartiendo tu viaje",
        notificationBody: "Tu círculo ve tu ubicación hasta que marques «Ya llegué».",
        notificationColor: "#E91E8C",
        killServiceOnDestroy: false,
      },
    });
    return true;
  } catch (e) {
    if (__DEV__) console.warn("[HERE] GPS en segundo plano no disponible (¿Expo Go?):", e);
    return false;
  }
}

/**
 * Detiene el rastreo. Con `tripId` (al marcar «Ya llegué», antes de cerrar el viaje) intenta enviar
 * lo pendiente; después lo descarta: con el viaje cerrado la base ya no acepta más puntos.
 */
let stopping: Promise<void> | null = null;
export function stopTripTracking(tripId?: string): Promise<void> {
  // Si ya se está deteniendo (p. ej. «Ya llegué» enviando lo pendiente), no se interrumpe.
  if (!stopping) stopping = doStop(tripId).finally(() => { stopping = null; });
  return stopping;
}

async function doStop(tripId?: string) {
  if (Platform.OS === "web") return;
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TASK).catch(() => {});
  }
  if (tripId) {
    if (!pending) pending = await readQueue();
    await flush(tripId).catch(() => {});
  }
  last = null; pending = []; stored = false;
  await localStore.removeItem(TRIP_KEY).catch(() => {});
  await localStore.removeItem(QUEUE_KEY).catch(() => {});
}
