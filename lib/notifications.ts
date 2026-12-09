import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { localStore } from "./supabase";
import type { AppNotification, NetworkTrip } from "./types";
import * as api from "@/services/api";

/**
 * Bandeja de notificaciones.
 * - Con la tabla `notifications` (migración 20261213000001): la llenan los triggers y llega por Realtime.
 * - Sin ella (base vieja): se arma en el teléfono a partir de los viajes de la red y se guarda en el llavero.
 * En ambos casos los ids borrados se recuerdan localmente: lo que borras no vuelve al recargar,
 * aunque el borrado en el servidor falle por falta de red.
 */
const MAX_LOCAL = 30;
const MAX_HIDDEN = 200;

type Mode = "remote" | "local";

export function useNotifications(uid: string | null, enabled: boolean, networkTrips: NetworkTrip[], myTripId?: string) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [mode, setMode] = useState<Mode>("remote");
  const hidden = useRef<Set<string>>(new Set());
  const keys = useMemo(() => (uid ? { uid, hidden: `here.notif.hidden.${uid}`, local: `here.notif.local.${uid}` } : null), [uid]);

  const saveHidden = useCallback(() => {
    if (keys) localStore.setItem(keys.hidden, JSON.stringify([...hidden.current].slice(-MAX_HIDDEN))).catch(() => {});
  }, [keys]);
  const saveLocal = useCallback((list: AppNotification[]) => {
    if (keys) localStore.setItem(keys.local, JSON.stringify(list.slice(0, MAX_LOCAL))).catch(() => {});
  }, [keys]);

  const load = useCallback(async () => {
    if (!keys) return;
    try {
      const list = await api.fetchNotifications(keys.uid);
      setMode("remote");
      setItems(list.filter((n) => !hidden.current.has(n.id)));
    } catch (e) {
      if (!api.isMissingTable(e)) return; // sin red: se queda lo que ya había
      setMode("local");
      const raw = await localStore.getItem(keys.local).catch(() => null);
      setItems(raw ? (JSON.parse(raw) as AppNotification[]).filter((n) => !hidden.current.has(n.id) && n.actorId !== keys.uid) : []);
    }
  }, [keys]);

  // Carga inicial + Realtime.
  useEffect(() => {
    if (!enabled || !uid || !keys) { setItems([]); return; }
    let alive = true;
    (async () => {
      const raw = await localStore.getItem(keys.hidden).catch(() => null);
      hidden.current = new Set(raw ? (JSON.parse(raw) as string[]) : []);
      if (alive) await load();
    })().catch(() => {});
    const off = api.subscribeNotifications(uid, () => { void load(); });
    return () => { alive = false; off(); };
  }, [enabled, uid, keys, load]);

  // Modo local: deriva avisos de los cambios en los viajes de la red (amiga inicia viaje o activa alerta).
  // network_trips nunca trae los viajes propios; aun así se descarta el viaje propio: un aviso jamás va
  // hacia quien hizo la acción.
  const prevTrips = useRef<Map<string, NetworkTrip["status"]> | null>(null);
  useEffect(() => {
    const now = new Map(networkTrips.map((t) => [t.id, t.status] as const));
    const prev = prevTrips.current;
    prevTrips.current = now;
    if (mode !== "local" || !prev) return; // la primera lectura no genera avisos
    const fresh: AppNotification[] = [];
    for (const t of networkTrips) {
      if (t.id === myTripId) continue;
      const before = prev.get(t.id);
      const base = { actorName: t.who, actorAvatar: t.whoAvatar, tripId: t.id, read: false, at: Date.now() };
      if (!before) fresh.push({ ...base, id: `local:start:${t.id}`, kind: "trip_started", title: `${t.who} inició un viaje`, body: `Va hacia ${t.to} en ${t.platform}. Acompáñala.` });
      if (t.status === "alert" && before !== "alert") fresh.push({ ...base, id: `local:alert:${t.id}:${Date.now()}`, kind: "alert", title: `${t.who} activó una alerta`, body: `Va en ${t.platform}, placa ${t.plate}. Abre el viaje para ver su ubicación.` });
    }
    const add = fresh.filter((n) => !hidden.current.has(n.id));
    if (!add.length) return;
    setItems((list) => {
      const next = [...add, ...list.filter((n) => !add.some((a) => a.id === n.id))].slice(0, MAX_LOCAL);
      saveLocal(next);
      return next;
    });
  }, [networkTrips, mode, saveLocal, myTripId]);

  const markAllRead = useCallback(() => {
    const unread = items.filter((n) => !n.read).map((n) => n.id);
    if (!unread.length) return;
    setItems((list) => {
      const next = list.map((n) => (n.read ? n : { ...n, read: true }));
      if (mode === "local") saveLocal(next);
      return next;
    });
    if (mode === "remote") api.markNotificationsRead(unread).catch(() => {});
  }, [items, mode, saveLocal]);

  const remove = useCallback((id: string) => {
    hidden.current.add(id); saveHidden();
    setItems((list) => {
      const next = list.filter((n) => n.id !== id);
      if (mode === "local") saveLocal(next);
      return next;
    });
    if (mode === "remote") api.deleteNotification(id).catch(() => {});
  }, [mode, saveHidden, saveLocal]);

  const clear = useCallback(() => {
    items.forEach((n) => hidden.current.add(n.id)); saveHidden();
    setItems([]);
    if (mode === "local") saveLocal([]);
    else if (uid) api.clearNotifications(uid).catch(() => {});
  }, [items, mode, uid, saveHidden, saveLocal]);

  const unread = useMemo(() => items.filter((n) => !n.read).length, [items]);
  return { items, unread, markAllRead, remove, clear, reload: load };
}
