/**
 * Capa de datos sobre Supabase. Las pantallas y el store solo hablan con este archivo.
 * Tablas, vistas y reglas: supabase/migrations/.
 */
import { estimateTrip } from "@/lib/geo";
import { rawOf } from "@/lib/plates";
import { supabase } from "@/lib/supabase";
import { ago, clock, minutesSince, monthYear, responseTime, reviewDate } from "@/lib/time";
import type { Activity, AppNotification, Contact, ContactEvent, CountryCode, Driver, NetworkTrip, PlatformName, Position, Review, Trip, TripBattery, TripCompanion, UserProfile, VehicleType, Visibility } from "@/lib/types";

const ok = <T,>({ data, error }: { data: T; error: unknown }): T => {
  if (error) throw error;
  return data;
};

// ───────────────────────────────────────────── filas de la base
interface ProfileRow { id: string; full_name: string; phone: string | null; email: string | null; country: CountryCode; verification_status: UserProfile["verificationStatus"]; avatar_url: string | null; created_at?: string }
interface DriverRow { id: string; plate: string; name: string; platform: PlatformName; vehicle_type: VehicleType; vehicle: string; dist: number[]; alerts: number; trips?: number; since: string; last_activity_at: string; tags: Record<string, number> }
interface FeedRow { id: string; driver_id: string; plate: string; kind: "rec" | "rep"; stars: number; text: string; tags: string[]; anonymous: boolean; author_name: string | null; created_at: string; is_mine?: boolean;
  /** Desde la migración 20261214000001. */ driver_name?: string | null; author_avatar?: string | null }
interface TripRow {
  id: string; user_id: string; driver_id: string | null; plate: string; driver_name: string; platform: PlatformName; vehicle_type: VehicleType; origin: string; destination: string;
  visibility: Visibility; notify: boolean; share_link: string | null; status: string; started_at: string;
  origin_lat: number | null; origin_lng: number | null; dest_lat: number | null; dest_lng: number | null;
  /** Desde la migración 20261218000001. */ eta_at?: string | null;
}
interface PositionRow { trip_id: string; current_lat: number; current_lng: number; current_accuracy: number | null; updated_at: string }
interface NetTripRow {
  id: string; who: string; who_avatar: string | null; who_verified: boolean; origin: string; destination: string; platform: PlatformName; plate: string;
  status: "route" | "ok" | "alert"; started_at: string; ended_at: string | null; driver_rating: number | string | null; eta_total_min: number | null;
  watchers: number; is_watching: boolean; watcher_faces: { name: string; avatar: string | null }[] | null;
}
interface ContactRow { id: string; name: string; relation: string; phone: string; contact_user_id: string | null; role: Contact["role"]; auto_notify: boolean; checkin: boolean; night_only: boolean; battery: boolean; keyword: string; trips_count: number; alerts_count: number; avg_response_secs: number | null; avatar_url?: string | null; contact_avatar_url?: string | null; contact_verified?: boolean | null }

// ───────────────────────────────────────────── mapeos al modelo de la UI
const toProfile = (p: ProfileRow): UserProfile => ({
  name: p.full_name, phone: p.phone ?? "", email: p.email ?? "", country: p.country,
  verified: p.verification_status === "approved", verificationStatus: p.verification_status, avatarUrl: p.avatar_url ?? undefined, memberSince: p.created_at ?? undefined,
});

const toDriver = (d: DriverRow): Driver => ({
  id: d.id, plate: d.plate, name: d.name, platform: d.platform, vehicle: d.vehicle, type: d.vehicle_type,
  dist: [d.dist[0] ?? 0, d.dist[1] ?? 0, d.dist[2] ?? 0, d.dist[3] ?? 0, d.dist[4] ?? 0],
  alerts: d.alerts, trips: d.trips ?? 0, since: monthYear(d.since), sinceAt: Date.parse(d.since), lastMin: minutesSince(d.last_activity_at), tags: d.tags ?? {},
});

const toReview = (r: FeedRow): Review => ({
  id: r.id, plate: r.plate, driverId: r.driver_id, type: r.kind, author: r.author_name ?? "", anon: r.anonymous,
  stars: r.stars, date: reviewDate(r.created_at), text: r.text, tags: r.tags,
  authorAvatar: r.anonymous ? undefined : r.author_avatar ?? undefined, mine: !!r.is_mine, when: ago(r.created_at),
});

const toTrip = (t: TripRow): Trip => ({
  id: t.id, driverId: t.driver_id ?? undefined, plate: t.plate, driverName: t.driver_name, platform: t.platform,
  vehicleType: t.vehicle_type, from: t.origin, to: t.destination, visibility: t.visibility, notify: t.notify,
  fromCoords: t.origin_lat != null && t.origin_lng != null ? { lat: t.origin_lat, lng: t.origin_lng } : undefined,
  toCoords: t.dest_lat != null && t.dest_lng != null ? { lat: t.dest_lat, lng: t.dest_lng } : undefined,
  link: t.share_link ?? undefined, startedAt: Date.parse(t.started_at), etaAt: t.eta_at ? Date.parse(t.eta_at) : undefined, alert: t.status === "alert", ownerId: t.user_id,
});

const toContact = (c: ContactRow): Contact => ({
  id: c.id, name: c.name, rel: c.relation, phone: c.phone, isHereUser: !!c.contact_user_id, userId: c.contact_user_id ?? undefined, autoNotify: c.auto_notify,
  role: c.role, checkin: c.checkin, nightOnly: c.night_only, battery: c.battery, keyword: c.keyword,
  trips: c.trips_count, alerts: c.alerts_count, responds: responseTime(c.avg_response_secs),
  avatarUrl: c.avatar_url ?? undefined, hereAvatarUrl: c.contact_avatar_url ?? undefined, hereVerified: !!c.contact_verified,
});

const contactPatch = (p: Partial<Contact>) => {
  const m: Record<string, unknown> = {};
  if (p.name !== undefined) m.name = p.name;
  if (p.rel !== undefined) m.relation = p.rel;
  if (p.phone !== undefined) m.phone = p.phone;
  if (p.role !== undefined) m.role = p.role;
  if (p.autoNotify !== undefined) m.auto_notify = p.autoNotify;
  if (p.checkin !== undefined) m.checkin = p.checkin;
  if (p.nightOnly !== undefined) m.night_only = p.nightOnly;
  if (p.battery !== undefined) m.battery = p.battery;
  if (p.keyword !== undefined) m.keyword = p.keyword;
  if (p.avatarUrl !== undefined) m.avatar_url = p.avatarUrl || null;
  return m;
};

// ───────────────────────────────────────────── cuenta
/** Envía el código de 6 dígitos al correo. Al registrarse se guardan nombre, celular y país. */
export async function sendCode(email: string, opts: { createUser: boolean; redirectTo: string; data?: { full_name: string; phone: string; country: CountryCode } }) {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { shouldCreateUser: opts.createUser, emailRedirectTo: opts.redirectTo, data: opts.data },
  });
  if (error) throw new Error(sendCodeMessage(error));
}

/** Errores de Supabase Auth (en inglés) al pedir el código → mensaje en español para la usuaria. */
function sendCodeMessage(e: { message?: string; code?: string; status?: number }) {
  const m = e.message ?? "";
  const wait = m.match(/after (\d+) seconds?/i);
  if (wait) return `Por seguridad, espera ${wait[1]} s antes de pedir otro código.`;
  if (e.code === "over_email_send_rate_limit" || /email rate limit/i.test(m)) return "Enviamos muchos correos en este momento. Intenta de nuevo en unos minutos.";
  if (e.code === "over_request_rate_limit" || e.status === 429) return "Hiciste muchos intentos seguidos. Espera un momento e intenta de nuevo.";
  if (/signups not allowed|user not found/i.test(m)) return "No hay una cuenta con ese correo. Crea tu cuenta primero.";
  if (/invalid.*email|unable to validate email/i.test(m)) return "Revisa tu correo: parece que no está bien escrito.";
  if (/network|fetch/i.test(m)) return "No hay conexión. Revisa tu internet e intenta de nuevo.";
  if (/error sending|smtp/i.test(m)) return "No pudimos enviar el correo. Intenta de nuevo en unos minutos.";
  return m || "Intenta de nuevo.";
}

export async function verifyCode(email: string, token: string) {
  const { data, error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: token.trim(), type: "email" });
  if (error) throw error;
  return data.session;
}

export async function fetchProfile(userId: string): Promise<UserProfile | null> {
  const row = ok(await supabase.from("profiles").select("*").eq("id", userId).maybeSingle<ProfileRow>());
  return row ? toProfile(row) : null;
}

export async function updateProfile(userId: string, p: Partial<Pick<UserProfile, "name" | "phone" | "email" | "country" | "avatarUrl">>) {
  const m: Record<string, unknown> = {};
  if (p.name !== undefined) m.full_name = p.name;
  if (p.phone !== undefined) m.phone = p.phone;
  if (p.email !== undefined) m.email = p.email;
  if (p.country !== undefined) m.country = p.country;
  if (p.avatarUrl !== undefined) m.avatar_url = p.avatarUrl || null;
  ok(await supabase.from("profiles").update(m).eq("id", userId));
}

/** Métricas del perfil: viajes que terminaron bien y reseñas publicadas (las propias se leen por RLS). */
export async function fetchMyStats(userId: string): Promise<{ trips: number; reviews: number }> {
  const [t, r] = await Promise.all([
    supabase.from("trips").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "ok"),
    supabase.from("reviews").select("id", { count: "exact", head: true }).eq("author_id", userId),
  ]);
  if (t.error) throw t.error;
  if (r.error) throw r.error;
  return { trips: t.count ?? 0, reviews: r.count ?? 0 };
}

// ───────────────────────────────────────────── foto de perfil / avatar
const AVATAR_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Sube la foto (ya recortada 1:1) a avatars/{uid}/ y devuelve su URL pública. Nombre nuevo cada vez: evita la caché vieja. */
export async function uploadAvatarPhoto(userId: string, base64: string, mime = "image/jpeg") {
  const type = AVATAR_EXT[mime] ? mime : "image/jpeg";
  const path = `${userId}/avatar-${Date.now()}.${AVATAR_EXT[type]}`;
  ok(await supabase.storage.from("avatars").upload(path, base64ToBytes(base64), { contentType: type, upsert: true }));
  return supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
}

/** Guarda la foto o avatar en el perfil y borra las fotos anteriores de su carpeta. */
export async function saveAvatar(userId: string, avatarUrl: string) {
  await updateProfile(userId, { avatarUrl });
  try {
    const files = ok(await supabase.storage.from("avatars").list(userId, { limit: 100 })) ?? [];
    // Solo las fotos propias anteriores: las de los contactos (contact-…) viven en la misma carpeta.
    const stale = files.filter((f) => f.name.startsWith("avatar-")).map((f) => `${userId}/${f.name}`).filter((path) => !avatarUrl.endsWith(path));
    if (stale.length) await supabase.storage.from("avatars").remove(stale);
  } catch { /* limpiar es opcional */ }
}

// ───────────────────────────────────────────── notificaciones push
/** Guarda el token de Expo de este teléfono para la usuaria actual (si era de otra cuenta, pasa a esta). */
export async function savePushToken(token: string, platform: "ios" | "android") {
  const { error } = await supabase.rpc("save_push_token", { p_token: token, p_platform: platform });
  if (error?.code === "PGRST202") {
    if (__DEV__) console.warn("[HERE] Falta public.save_push_token: corre supabase/migrations/20261220000001_push_notifications.sql.");
    return;
  }
  if (error) throw error;
}

/** Al cerrar sesión: este teléfono deja de recibir push de la cuenta. */
export async function clearPushToken(token: string) {
  const { error } = await supabase.from("push_tokens").delete().eq("token", token);
  if (error && !isMissingTable(error)) throw error;
}

// ───────────────────────────────────────────── eliminar la cuenta (Ley 1581 · derecho de supresión)
/** Borra todos los archivos de su carpeta en un bucket (de a 100, hasta que no quede ninguno). */
async function emptyFolder(bucket: "avatars" | "verification-docs", userId: string) {
  for (let round = 0; round < 50; round++) {
    const files = ok(await supabase.storage.from(bucket).list(userId, { limit: 100 })) ?? [];
    if (!files.length) return;
    ok(await supabase.storage.from(bucket).remove(files.map((f) => `${userId}/${f.name}`)));
  }
}

/**
 * Elimina la cuenta y sus datos: primero sus fotos (perfil, contactos y verificación) y después la
 * cuenta (public.delete_my_account), que anonimiza sus reseñas y borra lo demás en cascada.
 * Se puede reintentar: si algo falla a mitad de camino, la sesión sigue activa.
 */
export async function deleteAccount(userId: string) {
  await emptyFolder("avatars", userId);
  await emptyFolder("verification-docs", userId);
  const { error } = await supabase.rpc("delete_my_account");
  if (error?.code === "PGRST202") {
    if (__DEV__) console.warn("[HERE] Falta public.delete_my_account: corre supabase/migrations/20261219000001_account_deletion.sql.");
    throw new Error("Por ahora no podemos eliminar tu cuenta desde la app. Escríbenos y lo hacemos por ti.");
  }
  if (error) throw error;
}

// ───────────────────────────────────────────── verificación de identidad
function base64ToBytes(b64: string) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = b64.replace(/^data:[^,]+,/, "").replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (A.indexOf(clean[i]) << 18) | (A.indexOf(clean[i + 1]) << 12) | ((A.indexOf(clean[i + 2]) & 63) << 6) | (A.indexOf(clean[i + 3]) & 63);
    out[o++] = (n >> 16) & 255;
    if (i + 2 < clean.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < clean.length) out[o++] = n & 255;
  }
  return out.slice(0, o);
}

/** Sube cédula (frente y reverso) + selfie al bucket privado y crea la solicitud de revisión. */
export async function submitVerification(userId: string, photos: { front: string; back: string; selfie: string }) {
  const paths = { front: `${userId}/front.jpg`, back: `${userId}/back.jpg`, selfie: `${userId}/selfie.jpg` };
  for (const k of ["front", "back", "selfie"] as const) {
    ok(await supabase.storage.from("verification-docs").upload(paths[k], base64ToBytes(photos[k]), { contentType: "image/jpeg", upsert: true }));
  }
  ok(await supabase.from("verification_submissions").insert({ doc_front_path: paths.front, doc_back_path: paths.back, selfie_path: paths.selfie }));
}

// ───────────────────────────────────────────── conductores y testimonios
export async function fetchDrivers(country: CountryCode): Promise<Driver[]> {
  const rows = ok(await supabase.from("drivers_with_stats").select("*").eq("country", country).returns<DriverRow[]>());
  return (rows ?? []).map(toDriver);
}

/** Una placa en cualquier país (prefiere el de la usuaria). Null si nadie la ha registrado. */
export async function fetchDriverByPlate(plate: string, country: CountryCode): Promise<Driver | null> {
  const rows = ok(await supabase.from("drivers_with_stats").select("*").eq("plate_raw", rawOf(plate)).limit(5).returns<(DriverRow & { country: CountryCode })[]>()) ?? [];
  const row = rows.find((r) => r.country === country) ?? rows[0];
  return row ? toDriver(row) : null;
}

/** Registra la placa si aún no existe (RPC ensure_driver) y devuelve su id. */
export async function ensureDriver(d: { plate: string; platform: PlatformName; vehicleType?: VehicleType; name?: string }): Promise<string> {
  const { data, error } = await supabase.rpc("ensure_driver", { p_plate: d.plate, p_platform: d.platform, p_vehicle_type: d.vehicleType ?? "car", p_name: d.name ?? null });
  if (error) {
    // PGRST202: falta la migración 20261212000001 en la base.
    if ((error as { code?: string }).code === "PGRST202") throw new Error("Esta placa aún no está registrada. Inténtalo de nuevo en unos minutos.");
    throw error;
  }
  return data as string;
}

export async function fetchReviews(driverId: string): Promise<Review[]> {
  const rows = ok(await supabase.from("reviews_feed").select("*").eq("driver_id", driverId).order("created_at", { ascending: false }).returns<FeedRow[]>());
  return (rows ?? []).map(toReview);
}

export async function postReview(r: { driverId: string; tripId?: string; type: "rec" | "rep"; stars: number; text: string; tags: string[]; anon: boolean }) {
  ok(await supabase.from("reviews").insert({
    driver_id: r.driverId, trip_id: r.tripId ?? null, kind: r.type, stars: r.stars, text: r.text, tags: r.tags, anonymous: r.anon,
  }));
}

/** "Actividad reciente": máximo 6 por pestaña (Todo, Alertas, Recomendaciones), del más reciente al más antiguo. */
export const ACTIVITY_LIMIT = 6;

const toActivity = (r: FeedRow): Activity => ({
  id: r.id, plate: r.plate, driverId: r.driver_id, driverName: r.driver_name ?? undefined, kind: r.kind, quote: r.text, stars: r.stars,
  tag: r.tags[0] ?? (r.kind === "rep" ? "Reporte" : "Recomendación"),
  who: r.anonymous ? null : r.author_name, whoAvatar: r.anonymous ? undefined : r.author_avatar ?? undefined,
  when: ago(r.created_at), at: Date.parse(r.created_at), mine: !!r.is_mine,
});

/**
 * Los 6 reportes y las 6 recomendaciones más recientes del país (hasta 12, ordenados).
 * "Todo" toma los 6 primeros de la mezcla: siempre están entre estos 12.
 */
export async function fetchActivity(country: CountryCode): Promise<Activity[]> {
  const kind = (k: "rec" | "rep") => supabase.from("reviews_feed").select("*").eq("country", country).eq("kind", k)
    .order("created_at", { ascending: false }).limit(ACTIVITY_LIMIT).returns<FeedRow[]>();
  const [rec, rep] = await Promise.all([kind("rec"), kind("rep")]);
  return [...(ok(rec) ?? []), ...(ok(rep) ?? [])].map(toActivity).sort((a, b) => b.at - a.at);
}

// ───────────────────────────────────────────── viajes de la red
export async function fetchNetworkTrips(): Promise<{ trips: NetworkTrip[]; watching: string[] }> {
  const rows = ok(await supabase.from("network_trips").select("*").order("started_at", { ascending: false }).limit(20).returns<NetTripRow[]>()) ?? [];
  // Solo viajes en curso: al llegar (status "ok") salen de la lista aunque la base aún no tenga la migración 20261212000001.
  const trips = rows.filter((t) => t.status === "route" || t.status === "alert").map((t): NetworkTrip => {
    const done = t.status === "ok";
    const mins = minutesSince(t.started_at);
    // Sin coordenadas no hay distancia: 25 min es un trayecto urbano típico. Si ya pasó el estimado, quedan "1 min".
    const total = Math.max(t.eta_total_min ?? 25, mins + 1);
    const arrival = done && t.ended_at ? t.ended_at : new Date(Date.parse(t.started_at) + total * 60_000).toISOString();
    return {
      id: t.id, who: t.who, whoAvatar: t.who_avatar ?? undefined, whoVerified: t.who_verified,
      from: t.origin, to: t.destination, platform: t.platform, plate: t.plate, status: t.status,
      eta: done && t.ended_at ? clock(t.ended_at) : "", at: clock(t.started_at),
      startedMin: mins, etaMin: done ? 0 : total - mins, arrival: clock(arrival),
      rating: t.driver_rating == null ? null : Number(t.driver_rating),
      companions: (t.watcher_faces ?? []).map((f) => ({ name: f.name, avatar: f.avatar ?? undefined })),
      watch: Math.max(0, t.watchers - (t.is_watching ? 1 : 0)),
      progress: done ? 1 : Math.min(0.95, mins / total),
      left: done && t.ended_at ? `Llegó a las ${clock(t.ended_at)}` : `Salió hace ${mins} min`,
    };
  });
  return { trips, watching: rows.filter((t) => t.is_watching && t.status !== "ok").map((t) => t.id) };
}

interface CompanionRow { user_id: string; name: string; avatar: string | null; verified: boolean; since: string }

/**
 * Quiénes acompañan el viaje (la dueña y quien puede verlo), por la RPC trip_companions.
 * Si la base aún no tiene la RPC (PGRST202), lee trip_watchers directo: la dueña siempre puede leer
 * las filas de su viaje, aunque sin nombre ni foto (profiles solo deja leer el propio).
 */
export async function fetchTripCompanions(tripId: string): Promise<TripCompanion[]> {
  const { data, error } = await supabase.rpc("trip_companions", { p_trip: tripId });
  if (error) {
    if ((error as { code?: string }).code !== "PGRST202") throw error;
    if (__DEV__) console.warn("[HERE] PostgREST no encuentra public.trip_companions(p_trip): corre supabase/migrations/20261216000001_companions_avatars.sql.");
    const rows = ok(await supabase.from("trip_watchers").select("user_id, created_at").eq("trip_id", tripId).order("created_at")
      .returns<{ user_id: string; created_at: string }[]>()) ?? [];
    return rows.map((r) => ({ userId: r.user_id, name: "Usuaria HERE", verified: true, since: Date.parse(r.created_at), placeholder: true }));
  }
  return ((data ?? []) as CompanionRow[]).map((r) => ({ userId: r.user_id, name: r.name, avatar: r.avatar ?? undefined, verified: r.verified, since: Date.parse(r.since) }));
}

/**
 * Cambios del viaje y de sus acompañantes en vivo.
 * trip_watchers: todos los eventos filtrados por trip_id (la clave primaria incluye trip_id, así que las bajas
 * también traen el filtro). Por si el servidor no filtra los DELETE, se escuchan además sin filtro y se
 * descartan los de otros viajes.
 */
export function subscribeTrip(tripId: string, on: { trip?: () => void; watchers: () => void }) {
  const ch = supabase.channel(`trip:${tripId}:${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips", filter: `id=eq.${tripId}` }, () => on.trip?.())
    .on("postgres_changes", { event: "*", schema: "public", table: "trip_watchers", filter: `trip_id=eq.${tripId}` }, () => on.watchers())
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "trip_watchers" }, (msg) => {
      const old = msg.old as { trip_id?: string } | undefined;
      if (!old?.trip_id || old.trip_id === tripId) on.watchers();
    })
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}

export async function setWatching(tripId: string, on: boolean, userId: string) {
  if (on) ok(await supabase.from("trip_watchers").upsert({ trip_id: tripId, user_id: userId }, { ignoreDuplicates: true }));
  else ok(await supabase.from("trip_watchers").delete().eq("trip_id", tripId).eq("user_id", userId));
}

// ───────────────────────────────────────────── mi viaje
export async function fetchActiveTrip(userId: string): Promise<Trip | null> {
  const row = ok(await supabase.from("trips").select("*").eq("user_id", userId).in("status", ["route", "alert"]).order("started_at", { ascending: false }).limit(1).maybeSingle<TripRow>());
  return row ? toTrip(row) : null;
}

export async function startTrip(t: Omit<Trip, "id" | "startedAt" | "alert" | "etaAt">): Promise<Trip> {
  const base = {
    plate: t.plate, driver_name: t.driverName.trim(), platform: t.platform, vehicle_type: t.vehicleType,
    origin: t.from.trim(), destination: t.to.trim(), visibility: t.visibility, notify: t.notify, share_link: t.link ?? null,
  };
  const coords = {
    origin_lat: t.fromCoords?.lat ?? null, origin_lng: t.fromCoords?.lng ?? null,
    dest_lat: t.toCoords?.lat ?? null, dest_lng: t.toCoords?.lng ?? null,
  };
  // Hora estimada de llegada con la misma fórmula que ve la usuaria en el seguimiento.
  const etaAt = Date.now() + estimateTrip(t.fromCoords, t.toCoords).minutes * 60_000;
  let res = await supabase.from("trips").insert({ ...base, ...coords, eta_at: new Date(etaAt).toISOString() }).select("*").single<TripRow>();
  // PGRST204: a la base le faltan columnas. El viaje se inicia igual, con lo que haya.
  if (res.error?.code === "PGRST204") {
    if (__DEV__) console.warn("[HERE] La tabla trips no tiene eta_at: corre supabase/migrations/20261218000001_overdue_battery.sql. No habrá aviso por demora.");
    res = await supabase.from("trips").insert({ ...base, ...coords }).select("*").single<TripRow>();
  }
  if (res.error?.code === "PGRST204") {
    if (__DEV__) console.warn("[HERE] La tabla trips no tiene origin_lat/dest_lat: corre supabase/migrations/20261210000001_trip_geo.sql. Las acompañantes no verán la ruta exacta.");
    res = await supabase.from("trips").insert(base).select("*").single<TripRow>();
  }
  const row = ok(res);
  if (!row) throw new Error("No pudimos iniciar el viaje.");
  // Aunque la base no las guarde todavía, el mapa propio usa las coordenadas elegidas.
  const trip = toTrip(row);
  return { ...trip, fromCoords: trip.fromCoords ?? t.fromCoords, toCoords: trip.toCoords ?? t.toCoords };
}

/** "Voy a tardar más": corre la hora estimada y reinicia el aviso por demora (trigger trips_eta). */
export async function extendTrip(tripId: string, etaAt: number) {
  const { error } = await supabase.from("trips").update({ eta_at: new Date(etaAt).toISOString() }).eq("id", tripId);
  if (error?.code === "PGRST204") {
    if (__DEV__) console.warn("[HERE] La tabla trips no tiene eta_at: corre supabase/migrations/20261218000001_overdue_battery.sql.");
    return;
  }
  if (error) throw error;
}

/** Guarda coordenadas resueltas en un viaje que no las tenía (solo la dueña puede: RLS). Ignora si faltan columnas. */
export async function saveTripCoords(tripId: string, c: { from?: { lat: number; lng: number }; to?: { lat: number; lng: number } }) {
  const m: Record<string, number> = {};
  if (c.from) { m.origin_lat = c.from.lat; m.origin_lng = c.from.lng; }
  if (c.to) { m.dest_lat = c.to.lat; m.dest_lng = c.to.lng; }
  if (!Object.keys(m).length) return;
  const { error } = await supabase.from("trips").update(m).eq("id", tripId);
  if (error && error.code !== "PGRST204") throw error;
}

/** Viaje de otra usuaria (para acompañarla). Null si no existe o no lo puedes ver. */
export async function fetchTrip(tripId: string): Promise<(Trip & { status: string }) | null> {
  const row = ok(await supabase.from("trips").select("*").eq("id", tripId).maybeSingle<TripRow>());
  return row ? { ...toTrip(row), status: row.status } : null;
}

/** Última posición del viaje. Null si aún no hay o no eres dueña, círculo ni acompañante (RLS). */
export async function fetchTripPosition(tripId: string): Promise<Position | null> {
  const row = ok(await supabase.from("trip_positions").select("*").eq("trip_id", tripId).maybeSingle<PositionRow>());
  return row ? { lat: row.current_lat, lng: row.current_lng, accuracy: row.current_accuracy, at: Date.parse(row.updated_at) } : null;
}

/** Cada punto nuevo del viaje en vivo (Realtime respeta la RLS de trip_locations). */
export function subscribeTripLocations(tripId: string, onPoint: (p: Position) => void) {
  const ch = supabase.channel(`trip-locations:${tripId}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "trip_locations", filter: `trip_id=eq.${tripId}` }, (msg) => {
      const r = msg.new as { lat: number; lng: number; accuracy: number | null; recorded_at: string };
      onPoint({ lat: r.lat, lng: r.lng, accuracy: r.accuracy, at: Date.parse(r.recorded_at) });
    })
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}

export interface LocationPoint { lat: number; lng: number; accuracy?: number | null; /** ms; sin él, la hora del servidor */ at?: number }

export async function pushLocation(tripId: string, c: LocationPoint) {
  await pushLocations(tripId, [c]);
}

/** Varios puntos de una vez (la cola guardada sin red), del más viejo al más nuevo. */
export async function pushLocations(tripId: string, points: LocationPoint[]) {
  if (!points.length) return;
  const rows = [...points].sort((a, b) => (a.at ?? 0) - (b.at ?? 0)).map((c) => ({
    trip_id: tripId, lat: c.lat, lng: c.lng, accuracy: c.accuracy ?? null,
    ...(c.at ? { recorded_at: new Date(c.at).toISOString() } : {}),
  }));
  ok(await supabase.from("trip_locations").insert(rows));
}

// ───────────────────────────────────────────── batería durante el viaje
let warnedBattery = false;
const warnBattery = () => {
  if (__DEV__ && !warnedBattery) console.warn("[HERE] Falta la batería del viaje: corre supabase/migrations/20261218000001_overdue_battery.sql.");
  warnedBattery = true;
};

/** Reporta el nivel (0–100). El servidor solo lo guarda si algún contacto tiene "Ver mi batería". */
export async function reportBattery(tripId: string, level: number, charging: boolean) {
  const { error } = await supabase.rpc("report_trip_battery", { p_trip: tripId, p_level: Math.round(level), p_charging: charging });
  if (error?.code === "PGRST202") return warnBattery();
  if (error) throw error;
}

/** Última batería del viaje. Null si no hay reporte o no tienes permiso (RLS). */
export async function fetchTripBattery(tripId: string): Promise<TripBattery | null> {
  const { data, error } = await supabase.from("trip_battery").select("level, charging, updated_at").eq("trip_id", tripId)
    .maybeSingle<{ level: number; charging: boolean; updated_at: string }>();
  if (error) {
    if (isMissingTable(error)) { warnBattery(); return null; }
    throw error;
  }
  return data ? { level: data.level, charging: data.charging, at: Date.parse(data.updated_at) } : null;
}

export async function sendAlert(tripId: string, c?: { lat: number; lng: number } | null) {
  ok(await supabase.from("alerts").insert({ trip_id: tripId, lat: c?.lat ?? null, lng: c?.lng ?? null }));
}

export async function resolveAlert(tripId: string) {
  ok(await supabase.from("alerts").update({ resolved_at: new Date().toISOString() }).eq("trip_id", tripId).is("resolved_at", null));
}

export async function confirmArrival(tripId: string) {
  ok(await supabase.from("trips").update({ status: "ok", ended_at: new Date().toISOString() }).eq("id", tripId));
}

// ───────────────────────────────────────────── notificaciones
interface NotificationRow {
  id: string; kind: AppNotification["kind"]; title: string; body: string; actor_name: string | null; actor_avatar: string | null; actor_id?: string | null;
  trip_id: string | null; read_at: string | null; created_at: string;
}
const toNotification = (n: NotificationRow): AppNotification => ({
  id: n.id, kind: n.kind, title: n.title, body: n.body, actorId: n.actor_id ?? undefined, actorName: n.actor_name ?? undefined, actorAvatar: n.actor_avatar ?? undefined,
  tripId: n.trip_id ?? undefined, read: !!n.read_at, at: Date.parse(n.created_at),
});

/** Error de "la tabla no existe" (falta la migración): la app sigue con la bandeja local. */
export const isMissingTable = (e: unknown) => {
  const code = (e as { code?: string } | null)?.code;
  return code === "PGRST205" || code === "42P01";
};

/** Bandeja de `userId`. Además de la RLS, descarta cualquier aviso originado por ella misma. */
export async function fetchNotifications(userId: string): Promise<AppNotification[]> {
  const rows = ok(await supabase.from("notifications").select("*").eq("user_id", userId)
    .order("created_at", { ascending: false }).limit(50).returns<NotificationRow[]>());
  return (rows ?? []).filter((n) => !n.actor_id || n.actor_id !== userId).map(toNotification);
}

export async function markNotificationsRead(ids: string[]) {
  if (ids.length) ok(await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids));
}

export async function deleteNotification(id: string) {
  ok(await supabase.from("notifications").delete().eq("id", id));
}

export async function clearNotifications(userId: string) {
  ok(await supabase.from("notifications").delete().eq("user_id", userId));
}

export function subscribeNotifications(userId: string, onChange: () => void) {
  const ch = supabase.channel(`notifications:${userId}:${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, onChange)
    .subscribe();
  return () => { void supabase.removeChannel(ch); };
}

// ───────────────────────────────────────────── círculo de confianza
export async function fetchContacts(): Promise<Contact[]> {
  const rows = ok(await supabase.from("trusted_contacts_with_stats").select("*").order("created_at").returns<ContactRow[]>());
  return (rows ?? []).map(toContact);
}

export async function addContact(c: Pick<Contact, "name" | "rel" | "phone">): Promise<Contact> {
  const row = ok(await supabase.from("trusted_contacts").insert({ name: c.name.trim(), relation: c.rel.trim(), phone: c.phone.trim() }).select("*").single());
  return toContact({ ...(row as ContactRow), trips_count: 0, alerts_count: 0, avg_response_secs: null });
}

export async function updateContact(id: string, p: Partial<Contact>) {
  const m = contactPatch(p);
  if (Object.keys(m).length) ok(await supabase.from("trusted_contacts").update(m).eq("id", id));
}

/** Sube la foto elegida para un contacto a avatars/{owner}/contact-{id}-… y devuelve su URL pública. */
export async function uploadContactPhoto(ownerId: string, contactId: string, base64: string, mime = "image/jpeg") {
  const type = AVATAR_EXT[mime] ? mime : "image/jpeg";
  const path = `${ownerId}/contact-${contactId}-${Date.now()}.${AVATAR_EXT[type]}`;
  ok(await supabase.storage.from("avatars").upload(path, base64ToBytes(base64), { contentType: type, upsert: true }));
  return supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
}

/** Borra las fotos anteriores del contacto (deja la actual). Opcional: si falla no pasa nada. */
export async function cleanContactPhotos(ownerId: string, contactId: string, keepUrl?: string) {
  try {
    const files = ok(await supabase.storage.from("avatars").list(ownerId, { limit: 100, search: `contact-${contactId}-` })) ?? [];
    const stale = files.filter((f) => f.name.startsWith(`contact-${contactId}-`)).map((f) => `${ownerId}/${f.name}`).filter((p) => !keepUrl?.endsWith(p));
    if (stale.length) await supabase.storage.from("avatars").remove(stale);
  } catch { /* limpiar es opcional */ }
}

/** Historial juntas con un contacto (RPC contact_history). Vacío si falta la migración. */
export async function fetchContactHistory(contactId: string): Promise<ContactEvent[]> {
  const { data, error } = await supabase.rpc("contact_history", { p_contact: contactId, p_limit: 20 });
  if (error) {
    if ((error as { code?: string }).code === "PGRST202") {
      if (__DEV__) console.warn("[HERE] Falta public.contact_history: corre supabase/migrations/20261217000001_contact_detail.sql.");
      return [];
    }
    throw error;
  }
  return ((data ?? []) as { id: string; kind: ContactEvent["kind"]; at: string; trip_id: string | null; origin: string | null; destination: string | null }[])
    .map((r) => ({ id: r.id, kind: r.kind, at: Date.parse(r.at), tripId: r.trip_id ?? undefined, from: r.origin ?? undefined, to: r.destination ?? undefined }));
}

export async function removeContact(id: string) {
  ok(await supabase.from("trusted_contacts").delete().eq("id", id));
}
