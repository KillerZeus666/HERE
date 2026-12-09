/**
 * Datos de prueba para que la app funcione visualmente desde el primer momento.
 * Cada bloque indica la tabla de Supabase que lo reemplazará (ver services/api.ts).
 */
import type { Activity, Contact, Driver, NetworkTrip, Review, UserProfile } from "@/lib/types";

// TODO(supabase): tabla `profiles`
export const mockUser: UserProfile = {
  name: "Laura Gómez",
  phone: "300 482 1937",
  email: "laura.gomez@correo.co",
  country: "CO",
  verified: true,
};

// TODO(supabase): tabla `drivers` (+ vista con conteos de `reviews`)
export const mockDrivers: Driver[] = [
  { plate: "KLM-452", name: "Carlos Andrés Rincón", platform: "Uber", vehicle: "Chevrolet Onix · gris", type: "car", dist: [110, 10, 4, 1, 1], alerts: 0, since: "mar 2025", lastMin: 120, tags: { Respetuoso: 64, "Ruta segura": 51, Puntual: 38 } },
  { plate: "WXY-890", name: "Jhon Fredy Méndez", platform: "InDrive", vehicle: "Renault Logan · blanco", type: "car", dist: [4, 3, 5, 9, 17], alerts: 9, since: "ago 2025", lastMin: 25, tags: { "Desvío de ruta": 11, "Alerta de acoso": 7, "Conducción brusca": 5 } },
  { plate: "GHT-318", name: "Luis Ernesto Patiño", platform: "DiDi", vehicle: "Kia Picanto · rojo", type: "car", dist: [62, 19, 5, 2, 1], alerts: 0, since: "may 2025", lastMin: 300, tags: { Respetuoso: 40, "Ruta segura": 33 } },
  { plate: "SXT-417", name: "Diana Paola Gil", platform: "Taxi", vehicle: "Hyundai Atos · amarillo", type: "car", dist: [52, 4, 1, 0, 0], alerts: 0, since: "ene 2026", lastMin: 60, tags: { "Ruta segura": 30, Respetuoso: 29, "Vehículo limpio": 12 } },
  { plate: "ZPQ-705", name: "Andrés Felipe Vargas", platform: "Uber", vehicle: "Mazda 2 · azul", type: "car", dist: [8, 6, 3, 2, 2], alerts: 1, since: "oct 2026", lastMin: 170, tags: { Respetuoso: 8, "Desvío de ruta": 2 } },
  { plate: "FTR-23G", name: "Kevin Alexis Moreno", platform: "Picap", vehicle: "Yamaha FZ · negra", type: "moto", dist: [30, 6, 2, 0, 0], alerts: 0, since: "feb 2026", lastMin: 40, tags: { "Presta casco": 21, Respetuoso: 17, "Ruta segura": 9 } },
  { plate: "BCN-662", name: "Óscar Iván Torres", platform: "DiDi", vehicle: "Nissan March · negro", type: "car", dist: [26, 12, 4, 1, 1], alerts: 0, since: "jun 2025", lastMin: 2900, tags: { Puntual: 18, Respetuoso: 17 } },
];

// TODO(supabase): tabla `reviews`
export const mockReviews: Review[] = [
  { id: "r1", plate: "KLM-452", type: "rec", author: "Valentina M.", anon: false, stars: 5, date: "Hoy · hace 2 h", text: "Muy respetuoso. Puso la ruta de la app sin que se lo pidiera y esperó a que entrara al edificio.", tags: ["Respetuoso", "Ruta segura"] },
  { id: "r2", plate: "KLM-452", type: "rec", author: "", anon: true, stars: 5, date: "02 dic 2026", text: "Viaje nocturno desde la 85, todo tranquilo. Lo recomiendo.", tags: ["Ruta segura"] },
  { id: "r3", plate: "KLM-452", type: "rec", author: "Sara L.", anon: false, stars: 4, date: "28 nov 2026", text: "Puntual y amable. La música estaba alta pero la bajó apenas le pedí.", tags: ["Puntual"] },
  { id: "r4", plate: "WXY-890", type: "rep", author: "", anon: true, stars: 1, date: "Hoy · hace 25 min", text: "Se desvió por una calle sin luz y cerró la app. Me bajé en un semáforo y avisé al grupo.", tags: ["Desvío de ruta"] },
  { id: "r5", plate: "WXY-890", type: "rep", author: "", anon: true, stars: 1, date: "30 nov 2026", text: "Hizo comentarios incómodos sobre mi ropa e insistió en pedirme el número.", tags: ["Alerta de acoso"] },
  { id: "r6", plate: "WXY-890", type: "rep", author: "Juliana R.", anon: false, stars: 2, date: "21 nov 2026", text: "Frenazos todo el camino y no siguió la ruta que marcaba la app.", tags: ["Conducción brusca", "Desvío de ruta"] },
  { id: "r7", plate: "GHT-318", type: "rec", author: "Sara L.", anon: false, stars: 5, date: "01 dic 2026", text: "Siempre por avenidas principales. Muy tranquilo.", tags: ["Ruta segura"] },
  { id: "r8", plate: "SXT-417", type: "rec", author: "Camila R.", anon: false, stars: 5, date: "Hoy · hace 1 h", text: "Conductora súper amable, me dejó en la puerta.", tags: ["Ruta segura", "Respetuoso"] },
  { id: "r9", plate: "ZPQ-705", type: "rep", author: "", anon: true, stars: 2, date: "Hoy · 7:10", text: "Tomó una ruta más larga sin avisar.", tags: ["Desvío de ruta"] },
  { id: "r10", plate: "FTR-23G", type: "rec", author: "Sara L.", anon: false, stars: 5, date: "Hoy · hace 40 min", text: "Me prestó un casco limpio y manejó con calma.", tags: ["Presta casco"] },
];

// TODO(supabase): tabla `trips` filtrada por visibilidad + canal Realtime
export const mockNetworkTrips: NetworkTrip[] = [
  { id: "t1", who: "Valentina M.", from: "Chapinero", to: "Cedritos", platform: "Uber", plate: "KLM-452", eta: "18 min", at: "21:58", status: "route", watch: 6, progress: 0.42, left: "Salió hace 9 min" },
  { id: "t2", who: "Sara L.", from: "Usaquén", to: "Teusaquillo", platform: "DiDi", plate: "GHT-318", eta: "9 min", at: "21:49", status: "route", watch: 4, progress: 0.71, left: "Salió hace 15 min" },
  { id: "t3", who: "Camila R.", from: "Suba", to: "Chicó", platform: "Taxi", plate: "SXT-417", eta: "21:42", at: "21:42", status: "ok", watch: 3, progress: 1, left: "Llegó a las 21:42" },
];

export const mockActivity: Activity[] = [
  { id: "a1", plate: "WXY-890", kind: "rep", tag: "Desvío de ruta", quote: "Se desvió por una calle sin luz y cerró la app.", who: null, when: "hace 25 min" },
  { id: "a2", plate: "FTR-23G", kind: "rec", stars: 5, tag: "Presta casco", quote: "Me prestó un casco limpio y manejó con calma.", who: "Sara L.", when: "hace 40 min" },
  { id: "a3", plate: "SXT-417", kind: "rec", stars: 5, tag: "Ruta segura", quote: "Conductora súper amable, me dejó en la puerta.", who: "Camila R.", when: "hace 1 h" },
  { id: "a4", plate: "ZPQ-705", kind: "rep", tag: "Desvío de ruta", quote: "Tomó una ruta más larga sin avisar.", who: null, when: "hoy 7:10" },
];

// TODO(supabase): tabla `trusted_contacts`
export const mockContacts: Contact[] = [
  { id: "c1", name: "Patricia Gómez", rel: "Mamá", phone: "310 555 0142", autoNotify: true, role: "main", checkin: true, nightOnly: false, battery: true, keyword: "girasol", trips: 24, alerts: 1, responds: "1 min" },
  { id: "c2", name: "Andrea Ruiz", rel: "Roomie", phone: "315 555 0199", autoNotify: true, role: "backup", checkin: true, nightOnly: true, battery: false, keyword: "", trips: 12, alerts: 0, responds: "3 min" },
  { id: "c3", name: "Juliana Rojas", rel: "Amiga", phone: "301 555 0107", autoNotify: false, role: "backup", checkin: false, nightOnly: false, battery: false, keyword: "", trips: 5, alerts: 0, responds: "—" },
];

/** Enlaces de ejemplo que "lee" el formulario de compartir viaje. */
export const mockTripLinks: Record<string, { platform: Driver["platform"]; plate: string; driver: string; vehicle: string; from: string; to: string }> = {
  "https://trip.uber.com/v2/aZ7kLm452q": { platform: "Uber", plate: "KLM-452", driver: "Carlos Andrés Rincón", vehicle: "Chevrolet Onix · gris", from: "Chapinero, Cl. 57 #9-20", to: "Cedritos, Cl. 140 #12-45" },
  "https://indrive.com/share/r/WXY890-7fd2": { platform: "InDrive", plate: "WXY-890", driver: "Jhon Fredy Méndez", vehicle: "Renault Logan · blanco", from: "Teusaquillo, Cra. 19 #39-10", to: "Suba, Cl. 145 #91-19" },
};
