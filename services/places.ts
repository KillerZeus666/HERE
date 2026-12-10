/**
 * Lugares, direcciones y rutas.
 *
 * Con EXPO_PUBLIC_GOOGLE_MAPS_API_KEY: Google Places API (New), Geocoding y Directions.
 * Sin clave (desarrollo, gratis):
 *  - Autocompletado → Photon (photon.komoot.io).
 *  - Dirección del pin → Nominatim (/reverse), una llamada al confirmar. Su política prohíbe autocompletar.
 *  - Ruta → servidor demo de OSRM (con límites de uso); si falla, línea recta.
 * En producción con clave se usa SOLO Google: los servicios gratuitos no permiten uso comercial intensivo ni
 * garantizan disponibilidad. Si Google falla, se degrada sin ellos (sin sugerencias, coordenadas, línea recta).
 * La clave queda dentro de la app (EXPO_PUBLIC_*): restríngela en Google Cloud a esas APIs (README).
 */
import type { LatLng, Place } from "@/lib/types";
import { BOGOTA_CENTER, bogotaGrid, mentionsOtherCity, zoneOf } from "@/lib/zones";

const GOOGLE_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() || "";
export const hasGoogleKey = !!GOOGLE_KEY;
/** Producción con clave: sin respaldo gratuito (Photon, Nominatim, OSRM). En desarrollo el respaldo sigue activo. */
const googleOnly = hasGoogleKey && !__DEV__;

/** Centro de Bogotá: sesgo de búsqueda y punto inicial del mapa. */
export const BOGOTA: LatLng = { lat: 4.711, lng: -74.0721 };
const COLOMBIA_BBOX = "-79.1,-4.3,-66.8,12.6"; // minLon,minLat,maxLon,maxLat
const UA = { "User-Agent": "HERE-app/1.0 (ride safety)" };

export interface Suggestion {
  id: string;
  title: string;
  subtitle: string;
  /** Photon ya trae coordenadas; Google las pide en placeDetails(). */
  coords?: LatLng;
}

/** Token de sesión de Google Places: agrupa autocompletado + detalle en un solo cobro. */
export const newSessionToken = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

// ───────────────────────────────────────────── autocompletado
export async function searchPlaces(query: string, sessionToken: string, near: LatLng = BOGOTA): Promise<Suggestion[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  if (GOOGLE_KEY && !googleOff.places) {
    try { return await searchGoogle(q, sessionToken, near); }
    catch (e) {
      if (isDenied(e)) googleOff.places = true;
      if (googleOnly) { if (__DEV__) console.warn("Places", e); return []; }
    }
  }
  if (googleOnly) return [];
  return searchPhoton(q, near);
}

async function searchGoogle(q: string, sessionToken: string, near: LatLng): Promise<Suggestion[]> {
  type R = { suggestions?: { placePrediction?: { placeId: string; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } }; text?: { text: string } } }[] };
  const data = await getJson<R>("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": GOOGLE_KEY },
    body: JSON.stringify({
      input: q, sessionToken, languageCode: "es", includedRegionCodes: ["co"],
      locationBias: { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 30000 } },
    }),
  });
  return (data.suggestions ?? []).flatMap((s) => {
    const p = s.placePrediction;
    if (!p) return [];
    return [{ id: p.placeId, title: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "", subtitle: p.structuredFormat?.secondaryText?.text ?? "" }];
  });
}

async function searchPhoton(q: string, near: LatLng): Promise<Suggestion[]> {
  type F = { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> };
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lat=${near.lat}&lon=${near.lng}&bbox=${COLOMBIA_BBOX}`;
  const data = await getJson<{ features?: F[] }>(url, { headers: UA });
  return (data.features ?? []).map((f, i) => {
    const p = f.properties;
    const street = [p.street, p.housenumber].filter(Boolean).join(" ");
    const title = p.name || street || p.city || "Lugar";
    const subtitle = [p.name ? street : "", p.district || p.locality, p.city, p.state].filter(Boolean).join(", ");
    return { id: `${p.osm_type ?? ""}${p.osm_id ?? i}`, title, subtitle, coords: { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] } };
  });
}

/** Convierte una sugerencia elegida en un lugar con coordenadas. */
export async function placeDetails(s: Suggestion, sessionToken: string): Promise<Place> {
  const label = [s.title, s.subtitle].filter(Boolean).join(", ");
  if (s.coords) return { label, ...s.coords };
  type R = { location?: { latitude: number; longitude: number }; formattedAddress?: string };
  const d = await getJson<R>(`https://places.googleapis.com/v1/places/${encodeURIComponent(s.id)}?sessionToken=${encodeURIComponent(sessionToken)}&languageCode=es`, {
    headers: { "X-Goog-Api-Key": GOOGLE_KEY, "X-Goog-FieldMask": "location,formattedAddress" },
  });
  if (!d.location) throw new Error("No encontramos ese lugar.");
  return { label: s.title && d.formattedAddress && !d.formattedAddress.startsWith(s.title) ? `${s.title}, ${d.formattedAddress}` : d.formattedAddress ?? label, lat: d.location.latitude, lng: d.location.longitude };
}

// ───────────────────────────────────────────── texto → coordenadas (viajes sin coordenadas guardadas)
/** exact: geocodificador · approx: cuadrícula de Bogotá o localidad · city: solo la ciudad (último recurso). */
export type GeoPrecision = "exact" | "approx" | "city";
export interface ResolvedPlace extends LatLng { precision: GeoPrecision }

const geoCache = new Map<string, Promise<ResolvedPlace>>();
const inColombia = (c: LatLng) => c.lat > -4.3 && c.lat < 12.6 && c.lng > -79.1 && c.lng < -66.8;

/** "Carrera 80J # 12-30, Kennedy, Bogotá" → variantes más fáciles para los geocodificadores. */
function queryVariants(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  const first = clean.split(",")[0].trim();
  const noHash = first.replace(/\s*(#|no\.?|n°)\s*/gi, " ").replace(/\s*-\s*/g, "-");
  const city = mentionsOtherCity(clean) ? "" : ", Bogotá";
  return [...new Set([clean, `${noHash}${city}`, `${first}${city}`])].filter((q) => q.length >= 4);
}

async function nominatimSearch(q: string): Promise<LatLng | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=co&accept-language=es&q=${encodeURIComponent(q)}`;
  const d = await getJson<{ lat: string; lon: string }[]>(url, { headers: UA });
  return d[0] ? { lat: Number(d[0].lat), lng: Number(d[0].lon) } : null;
}

/** Geocoding de Google limitado a Colombia. Null si no encuentra o la API no está disponible. */
async function geocodeGoogle(q: string): Promise<LatLng | null> {
  if (!GOOGLE_KEY || googleOff.geocode) return null;
  try {
    const d = await getJson<{ status?: string; results?: { geometry: { location: { lat: number; lng: number } } }[] }>(
      `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&components=country:CO&language=es&key=${GOOGLE_KEY}`);
    if (d.status && DENIED.has(d.status)) { googleOff.geocode = true; return null; }
    const loc = d.results?.[0]?.geometry.location;
    return d.status === "OK" && loc ? { lat: loc.lat, lng: loc.lng } : null;
  } catch (e) {
    if (isDenied(e)) googleOff.geocode = true;
    return null;
  }
}

async function resolve(text: string, near: LatLng): Promise<ResolvedPlace> {
  // 1a. Google (si hay clave), con variantes simplificadas de la dirección.
  if (GOOGLE_KEY) {
    for (const q of queryVariants(text)) {
      const hit = await withTimeout(geocodeGoogle(q), 5000).catch(() => null);
      if (hit && inColombia(hit)) return { ...hit, precision: "exact" };
    }
  }
  // 1b. Photon y Nominatim (gratis): solo sin clave o en desarrollo.
  if (!googleOnly) {
    for (const q of queryVariants(text)) {
      const hit = await withTimeout(searchPhoton(q, near).then((r) => r[0]?.coords ?? null), 5000).catch(() => null);
      if (hit && inColombia(hit)) return { ...hit, precision: "exact" };
    }
    const nom = await withTimeout(nominatimSearch(queryVariants(text)[1] ?? text), 5000).catch(() => null);
    if (nom && inColombia(nom)) return { ...nom, precision: "exact" };
  }
  // 2. Referencias locales: cuadrícula de calles y carreras de Bogotá, localidad o barrio.
  const grid = mentionsOtherCity(text) ? null : bogotaGrid(text);
  if (grid) return { ...grid, precision: "approx" };
  const zone = zoneOf(text);
  if (zone) return { ...zone, precision: "approx" };
  // 3. Nunca en blanco: el centro de Bogotá.
  return { ...BOGOTA_CENTER, precision: "city" };
}

/**
 * Ubica una dirección escrita (p. ej. "Carrera 80J # 12-30"). Siempre devuelve un punto e indica su precisión.
 * Se cachea por texto durante la sesión.
 */
export function resolvePlace(text: string, near: LatLng = BOGOTA): Promise<ResolvedPlace> {
  const q = text.trim();
  let p = geoCache.get(q);
  if (!p) {
    p = resolve(q, near);
    geoCache.set(q, p);
  }
  return p;
}

/** Compatibilidad: solo coordenadas. */
export const geocodeText = (text: string, near: LatLng = BOGOTA): Promise<LatLng | null> => resolvePlace(text, near).then(({ lat, lng }) => ({ lat, lng }));

/** Rechaza si la promesa tarda más de `ms`. */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((ok, ko) => {
    const t = setTimeout(() => ko(new Error("timeout")), ms);
    p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); ko(e); });
  });
}

// ───────────────────────────────────────────── APIs de Google no activadas
// Geocoding y Directions responden HTTP 200 con status "REQUEST_DENIED" si la API no está
// activada en Google Cloud (o 403 en algunos casos). Tras una negativa no se vuelve a intentar
// en esta sesión: se usa directamente el servicio gratuito, sin avisos a la usuaria.
const googleOff = { geocode: false, directions: false, places: false };
const DENIED = new Set(["REQUEST_DENIED", "OVER_DAILY_LIMIT", "OVER_QUERY_LIMIT", "INVALID_REQUEST"]);
const isDenied = (e: unknown) => e instanceof Error && /HTTP (401|403|429)/.test(e.message);

// ───────────────────────────────────────────── dirección del pin
export async function reverseGeocode(c: LatLng): Promise<Place> {
  if (GOOGLE_KEY && !googleOff.geocode) {
    try {
      const d = await getJson<{ status?: string; results?: { formatted_address: string }[] }>(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${c.lat},${c.lng}&language=es&key=${GOOGLE_KEY}`);
      const label = d.results?.[0]?.formatted_address;
      if (d.status === "OK" && label) return { ...c, label };
      if (d.status && DENIED.has(d.status)) googleOff.geocode = true;
    } catch (e) {
      if (isDenied(e)) googleOff.geocode = true;
    }
  }
  if (googleOnly) return { ...c, label: `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}` };
  return reverseNominatim(c);
}

async function reverseNominatim(c: LatLng): Promise<Place> {
  const fallback = `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`;
  try {
    const d = await getJson<{ display_name?: string; address?: Record<string, string> }>(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${c.lat}&lon=${c.lng}&accept-language=es&zoom=18`, { headers: UA });
    const a = d.address ?? {};
    const short = [[a.road, a.house_number].filter(Boolean).join(" "), a.suburb || a.neighbourhood, a.city || a.town].filter(Boolean).join(", ");
    return { ...c, label: short || d.display_name || fallback };
  } catch {
    return { ...c, label: fallback };
  }
}

// ───────────────────────────────────────────── ruta
export async function fetchRoute(from: LatLng, to: LatLng): Promise<LatLng[]> {
  const straight = [from, to];
  if (GOOGLE_KEY && !googleOff.directions) {
    try {
      const d = await withTimeout(getJson<{ status?: string; routes?: { overview_polyline?: { points: string } }[] }>(
        `https://maps.googleapis.com/maps/api/directions/json?origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&mode=driving&key=${GOOGLE_KEY}`), 6000);
      const pts = d.routes?.[0]?.overview_polyline?.points;
      if (d.status === "OK" && pts) return decodePolyline(pts);
      if (d.status && DENIED.has(d.status)) googleOff.directions = true;
    } catch (e) {
      if (isDenied(e)) googleOff.directions = true;
    }
  }
  // En producción con clave no se usa el servidor demo de OSRM: si Google falla, línea recta (LiveTripMap la punteará).
  if (googleOnly) return straight;
  try {
    const d = await withTimeout(getJson<{ routes?: { geometry: { coordinates: [number, number][] } }[] }>(
      `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`, { headers: UA }), 8000);
    const coords = d.routes?.[0]?.geometry.coordinates;
    if (coords?.length) return coords.map(([lng, lat]) => ({ lat, lng }));
  } catch { /* línea recta */ }
  return straight;
}

/** Polyline codificada de Google → puntos. */
function decodePolyline(encoded: string): LatLng[] {
  const out: LatLng[] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < encoded.length) {
    for (const axis of [0, 1]) {
      let shift = 0, result = 0, b: number;
      do { b = encoded.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta; else lng += delta;
    }
    out.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return out;
}
