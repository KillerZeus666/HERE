import type { LatLng } from "./types";

/** Factor vial urbano: las calles suman ~35 % sobre la línea recta. */
export const ROAD_FACTOR = 1.35;
/** Velocidad promedio en ciudad (km/h), con semáforos y trancones. */
export const URBAN_KMH = 22;
/** Minutos fijos de recogida y llegada. */
const OVERHEAD_MIN = 4;
/** Trayecto urbano típico cuando solo hay texto y no se pudo ubicar (km por vía). */
export const DEFAULT_URBAN_KM = 7;

/** Distancia en línea recta entre dos puntos (Haversine), en km. */
export function haversineKm(a: LatLng, b: LatLng) {
  const k = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * k) / 2) ** 2 + Math.cos(a.lat * k) * Math.cos(b.lat * k) * Math.sin(((b.lng - a.lng) * k) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface TripEstimate {
  /** Kilómetros por vía (aprox.). */
  km: number;
  /** Duración total estimada en minutos. */
  minutes: number;
  /** true si no hubo coordenadas y se usó un trayecto urbano típico. */
  rough: boolean;
}

/** Misma fórmula que la vista network_trips: Haversine × factor vial a velocidad urbana + 4 min (mín. 6). */
export function estimateTrip(from?: LatLng, to?: LatLng): TripEstimate {
  const km = from && to ? haversineKm(from, to) * ROAD_FACTOR : DEFAULT_URBAN_KM;
  return { km, minutes: Math.max(6, Math.round((km / URBAN_KMH) * 60 + OVERHEAD_MIN)), rough: !(from && to) };
}

/** "850 m" · "4,2 km" · "12 km" */
export const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000 / 50) * 50} m` : km < 10 ? `${km.toFixed(1).replace(".", ",")} km` : `${Math.round(km)} km`);

/** Punto a una fracción `t` (0..1) del recorrido, medido por longitud. */
export function pointAlong(path: LatLng[], t: number): LatLng | null {
  if (!path.length) return null;
  if (path.length === 1) return path[0];
  const seg = path.slice(1).map((p, i) => haversineKm(path[i], p));
  const total = seg.reduce((s, x) => s + x, 0);
  if (!total) return path[0];
  let left = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) {
      const f = seg[i] ? Math.min(1, left / seg[i]) : 0;
      return { lat: path[i].lat + (path[i + 1].lat - path[i].lat) * f, lng: path[i].lng + (path[i + 1].lng - path[i].lng) * f };
    }
    left -= seg[i];
  }
  return path[path.length - 1];
}
