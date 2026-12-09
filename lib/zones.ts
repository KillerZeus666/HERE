import type { LatLng } from "./types";

/**
 * Referencias para ubicar direcciones escritas cuando los geocodificadores no las encuentran.
 * Nunca se muestran como exactas: la vista del viaje las marca como "zona aproximada".
 */

/** Localidades y lugares conocidos de Bogotá (centroides aproximados). */
const BOGOTA_ZONES: [RegExp, LatLng][] = [
  [/usaqu[eé]n|santa b[aá]rbara|unicentro/i, { lat: 4.7030, lng: -74.0300 }],
  [/chapinero|zona g\b|rosales|chic[oó]\b/i, { lat: 4.6450, lng: -74.0630 }],
  [/zona t\b|andino|parque 93|virrey/i, { lat: 4.6670, lng: -74.0530 }],
  [/candelaria|centro hist/i, { lat: 4.5970, lng: -74.0730 }],
  [/santa fe|las aguas|germania/i, { lat: 4.6040, lng: -74.0660 }],
  [/san crist[oó]bal|20 de julio/i, { lat: 4.5560, lng: -74.0870 }],
  [/usme/i, { lat: 4.4800, lng: -74.1200 }],
  [/tunjuelito/i, { lat: 4.5760, lng: -74.1340 }],
  [/\bbosa\b/i, { lat: 4.6180, lng: -74.1900 }],
  [/kennedy|las am[eé]ricas|castilla|patio bonito|timiza/i, { lat: 4.6290, lng: -74.1500 }],
  [/fontib[oó]n|modelia|hayuelos/i, { lat: 4.6780, lng: -74.1430 }],
  [/el dorado|aeropuerto/i, { lat: 4.7016, lng: -74.1469 }],
  [/engativ[aá]|minuto de dios|normand[ií]a|bachu[eé]/i, { lat: 4.7070, lng: -74.1100 }],
  [/\bsuba\b|colina|niza|mazur[eé]n|britalia/i, { lat: 4.7410, lng: -74.0840 }],
  [/barrios unidos|siete de agosto|12 de octubre/i, { lat: 4.6660, lng: -74.0760 }],
  [/teusaquillo|galer[ií]as|palermo|campin|park way/i, { lat: 4.6380, lng: -74.0850 }],
  [/salitre|gran estaci[oó]n|ciudad salitre/i, { lat: 4.6560, lng: -74.1050 }],
  [/m[aá]rtires|paloquemao|san victorino/i, { lat: 4.6050, lng: -74.0900 }],
  [/antonio nari[ñn]o|restrepo/i, { lat: 4.5880, lng: -74.1000 }],
  [/puente aranda|zona industrial/i, { lat: 4.6150, lng: -74.1150 }],
  [/rafael uribe|quiroga/i, { lat: 4.5700, lng: -74.1150 }],
  [/ciudad bol[ií]var|arborizadora/i, { lat: 4.5100, lng: -74.1500 }],
  [/soacha/i, { lat: 4.5794, lng: -74.2168 }],
  [/\bch[ií]a\b/i, { lat: 4.8617, lng: -74.0328 }],
];

/** Otras ciudades: el centro. */
const CITIES: [RegExp, LatLng][] = [
  [/medell[ií]n|envigado|itag[uü][ií]|sabaneta/i, { lat: 6.2442, lng: -75.5812 }],
  [/\bcali\b/i, { lat: 3.4516, lng: -76.5320 }],
  [/barranquilla/i, { lat: 10.9685, lng: -74.7813 }],
  [/cartagena/i, { lat: 10.3910, lng: -75.4794 }],
  [/bucaramanga/i, { lat: 7.1193, lng: -73.1227 }],
  [/pereira/i, { lat: 4.8133, lng: -75.6961 }],
  [/manizales/i, { lat: 5.0703, lng: -75.5138 }],
  [/santa marta/i, { lat: 11.2408, lng: -74.1990 }],
  [/c[uú]cuta/i, { lat: 7.8939, lng: -72.5078 }],
  [/ibagu[eé]/i, { lat: 4.4389, lng: -75.2322 }],
  [/villavicencio/i, { lat: 4.1420, lng: -73.6266 }],
];

export const BOGOTA_CENTER: LatLng = { lat: 4.6097, lng: -74.0817 };

/**
 * Cuadrícula de Bogotá: las calles crecen hacia el norte y las carreras hacia el occidente.
 * "Calle 56 # 12-30" → calle 56 con carrera 12; "Carrera 80J # 12-30" → carrera 80 con calle 12.
 * Error típico de 1–2 km (la cuadrícula está algo girada): sirve para dibujar la zona, no para navegar.
 */
export function bogotaGrid(text: string): LatLng | null {
  const t = text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const m = t.match(/\b(av(?:enida)?\.?\s*)?(calle|cl|cll|ac|diagonal|dg|carrera|cra|kr|cr|ak|transversal|tv)\.?\s*(\d{1,3})[a-z]?\s*(bis)?\s*(sur|este)?[^\d]{0,12}(\d{1,3})[a-z]?\s*(?:bis)?\s*(?:[-–]\s*\d{1,3})?\s*(sur|este)?/);
  if (!m) return null;
  const kind = m[2];
  const main = Number(m[3]), cross = Number(m[6]);
  const south = /\bsur\b/.test(t), east = /\beste\b/.test(t);
  const isCalle = ["calle", "cl", "cll", "ac", "diagonal", "dg"].includes(kind);
  const calle = isCalle ? main : cross, carrera = isCalle ? cross : main;
  if (calle > 250 || carrera > 160) return null;
  const lat = 4.587 + (south ? -1 : 1) * 0.00096 * calle;
  const lng = east ? -74.052 + 0.0009 * carrera : -74.052 - 0.0009 * carrera;
  return { lat, lng };
}

/** Lugar de referencia: localidad o barrio de Bogotá, o centro de la ciudad mencionada. */
export function zoneOf(text: string): LatLng | null {
  for (const [re, c] of BOGOTA_ZONES) if (re.test(text)) return c;
  for (const [re, c] of CITIES) if (re.test(text)) return c;
  return null;
}

/** ¿Menciona otra ciudad (para no aplicar la cuadrícula de Bogotá)? */
export const mentionsOtherCity = (text: string) => CITIES.some(([re]) => re.test(text));
