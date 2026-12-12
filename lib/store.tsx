import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState as RNAppState, Linking, Platform } from "react-native";
import * as Battery from "expo-battery";
import * as ExpoLinking from "expo-linking";
import { router } from "expo-router";
import * as Location from "expo-location";
import type { Session } from "@supabase/supabase-js";
import { sessionFromUrl, supabase } from "./supabase";
import { estimateTrip } from "./geo";
import { COUNTRIES, rawOf } from "./plates";
import { useNotifications } from "./notifications";
import { sendPoint, startTripTracking, stopTripTracking } from "./backgroundLocation";
import { onPushOpened, registerPush, type PushData } from "./push";
import type { Activity, AppNotification, Contact, CountryCode, Driver, NetworkTrip, PlatformName, Position, Review, Trip, UserProfile, VehicleType } from "./types";
import * as api from "@/services/api";

type Draft = Omit<Trip, "id" | "startedAt" | "alert" | "etaAt">;
/** Testimonio nuevo. Si la placa aún no existe se registra con la plataforma, tipo y nombre del viaje. */
type NewReview = Omit<Review, "id" | "date"> & { platform?: PlatformName; vehicleType?: VehicleType; driverName?: string };

interface AppState {
  /** La sesión guardada ya se leyó del llavero. */
  ready: boolean;
  /** Hay sesión de Supabase guardada en este teléfono. */
  hasSession: boolean;
  /** La usuaria se desbloqueó con biometría (o acaba de entrar con su código). */
  unlocked: boolean;
  /** Perfil cargado desde la base (false mientras carga). */
  profileLoaded: boolean;
  signedIn: boolean;
  /** id de la usuaria en Supabase (null sin sesión). */
  userId: string | null;
  user: UserProfile;
  drivers: Driver[];
  reviews: Review[];
  activity: Activity[];
  networkTrips: NetworkTrip[];
  contacts: Contact[];
  trip: Trip | null;
  /** Mi posición en vivo mientras hay un viaje activo (null sin viaje o sin permiso). */
  myPosition: Position | null;
  watching: string[];
  /** URL a la que vuelve el enlace del correo. */
  authRedirect: string;
  sendCode: (email: string, mode: "signup" | "login", profile?: { name: string; phone: string; country: CountryCode }) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  signIn: () => void;
  signOut: () => Promise<void>;
  /** Elimina la cuenta y todos sus datos (reseñas anónimas) y cierra la sesión en este teléfono. */
  deleteAccount: () => Promise<void>;
  setCountry: (c: CountryCode) => void;
  updateUser: (u: Partial<UserProfile>) => void;
  /** Guarda el nombre visible en profiles.full_name. */
  saveName: (name: string) => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
  submitVerification: (photos: { front: string; back: string; selfie: string }) => Promise<void>;
  /** Guarda en Supabase una foto (base64, ya recortada 1:1) o un avatar ilustrado ("here-avatar:v1:…"). */
  setAvatar: (a: { kind: "photo"; base64: string; mime?: string } | { kind: "preset"; code: string }) => Promise<void>;
  refresh: () => Promise<void>;
  /** Vuelve a leer los viajes de la red y la bandeja (respaldo silencioso del tiempo real). */
  refreshNetwork: () => Promise<void>;
  loadReviews: (driverId: string) => Promise<void>;
  startTrip: (t: Draft) => Promise<void>;
  setAlert: (on: boolean) => void;
  endTrip: () => Trip | null;
  /** "Voy a tardar más": suma minutos a la hora estimada y reinicia el aviso por demora a su círculo. */
  extendTrip: (minutes: number) => Promise<void>;
  addReview: (r: NewReview) => Promise<void>;
  /** Busca la placa en la base (aunque no esté en `drivers`) y la agrega a la lista. */
  lookupDriver: (plate: string) => Promise<Driver | null>;
  addContact: (c: Pick<Contact, "name" | "rel" | "phone">) => void;
  updateContact: (id: string, patch: Partial<Contact>) => void;
  removeContact: (id: string) => void;
  /** Foto (se sube al bucket) o avatar ilustrado para un contacto; null la quita. */
  setContactAvatar: (id: string, a: { kind: "photo"; base64: string; mime?: string } | { kind: "preset"; code: string } | null) => Promise<void>;
  /** Acompañar o dejar de acompañar. Optimista; ignora toques repetidos mientras el anterior está en curso. */
  toggleWatch: (tripId: string) => Promise<void>;
  /** Bandeja de la campana (más reciente primero). */
  notifications: AppNotification[];
  unreadCount: number;
  markNotificationsRead: () => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;
}

const EMPTY_USER: UserProfile = { name: "", phone: "", email: "", country: "CO", verified: false, verificationStatus: "pending" };

const Ctx = createContext<AppState | null>(null);

const fail = (title: string) => (e: unknown) => {
  const msg = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  Alert.alert(title, msg);
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [user, setUser] = useState<UserProfile>(EMPTY_USER);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [networkTrips, setNetworkTrips] = useState<NetworkTrip[]>([]);
  const [watching, setWatchingIds] = useState<string[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [trip, setTrip] = useState<Trip | null>(null);

  const uid = session?.user.id ?? null;
  const approved = user.verificationStatus === "approved";
  const signedIn = !!session && unlocked;
  const live = signedIn && approved;
  const authRedirect = useMemo(() => ExpoLinking.createURL("auth-callback"), []);

  // ── sesión
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Enlace del correo (plantilla por defecto de Supabase): here://auth-callback#access_token=…
  const url = ExpoLinking.useURL();
  useEffect(() => {
    if (!url || !/access_token=|error_description=/.test(url)) return;
    setUnlocked(true);
    sessionFromUrl(url).then((okLink) => { if (!okLink) setUnlocked(false); }).catch((e) => { setUnlocked(false); fail("El enlace no funcionó")(e); });
  }, [url]);

  const refreshProfile = useCallback(async () => {
    if (!uid) return null;
    const p = await api.fetchProfile(uid);
    if (p) setUser(p);
    setProfileLoaded(true);
    return p;
  }, [uid]);

  useEffect(() => {
    if (!uid) { setProfileLoaded(false); setUser((u) => ({ ...EMPTY_USER, country: u.country })); return; }
    refreshProfile().catch(fail("No pudimos cargar tu perfil"));
    // Aprobación en vivo desde el panel.
    const ch = supabase.channel(`profile:${uid}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${uid}` }, () => { void refreshProfile(); })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [uid, refreshProfile]);

  // ── datos de la red (solo usuarias verificadas y desbloqueadas)
  const loadNetwork = useCallback(async () => {
    const { trips, watching: w } = await api.fetchNetworkTrips();
    setNetworkTrips(trips); setWatchingIds(w);
  }, []);

  const refresh = useCallback(async () => {
    if (!uid) return;
    const [d, a, c, t] = await Promise.all([api.fetchDrivers(user.country), api.fetchActivity(user.country), api.fetchContacts(), api.fetchActiveTrip(uid), loadNetwork()]);
    setDrivers(d); setActivity(a); setContacts(c); setTrip(t);
  }, [uid, user.country, loadNetwork]);

  useEffect(() => {
    if (!live) return;
    refresh().catch(fail("No pudimos cargar la red"));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => { loadNetwork().catch(() => {}); }, 400); };
    const ch = supabase.channel(`network:${Math.random().toString(36).slice(2, 8)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "trips" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "trip_watchers" }, soon)
      .subscribe();
    const every = setInterval(soon, 60_000); // refresca "Salió hace N min"
    // Al volver a primer plano, el canal pudo perder eventos: se relee.
    const fg = RNAppState.addEventListener("change", (s) => { if (s === "active") soon(); });
    return () => { clearTimeout(timer); clearInterval(every); fg.remove(); void supabase.removeChannel(ch); };
  }, [live, refresh, loadNetwork]);

  const notif = useNotifications(uid, live, networkTrips, trip?.id);

  // ── Push: el token se registra al entrar (también sin verificar: le avisa cuando la aprueban)
  // y se borra al cerrar sesión. Sin build nativo ni projectId de EAS, registerPush devuelve null.
  const pushToken = useRef<string | null>(null);
  useEffect(() => {
    if (!signedIn || !uid) return;
    let alive = true;
    registerPush().then((t) => {
      if (!t || !alive) return;
      pushToken.current = t.token;
      api.savePushToken(t.token, t.platform).catch((e) => { if (__DEV__) console.warn("[HERE] No se pudo guardar el token push", e); });
    }).catch(() => {});
    return () => { alive = false; };
  }, [signedIn, uid]);

  // Al tocar una notificación se abre el viaje, pero solo cuando ya pasó la biometría y está aprobada.
  const [pushOpen, setPushOpen] = useState<PushData | null>(null);
  useEffect(() => onPushOpened(setPushOpen), []);
  useEffect(() => {
    if (!pushOpen || !live) return;
    setPushOpen(null);
    notif.reload();
    if (pushOpen.tripId && pushOpen.kind !== "arrival") router.push({ pathname: "/trip/[id]", params: { id: pushOpen.tripId } });
  }, [pushOpen, live, notif.reload]);
  const reloadNotifications = notif.reload;
  const refreshNetwork = useCallback(async () => {
    if (!live) return;
    await Promise.all([loadNetwork().catch(() => {}), reloadNotifications().catch(() => {})]);
  }, [live, loadNetwork, reloadNotifications]);

  // ── GPS durante el viaje.
  // Primer plano: el mapa propio se actualiza con cada lectura (~5 s / 10 m).
  // Segundo plano (lib/backgroundLocation.ts, build nativo + permiso «Siempre»): sigue con la pantalla
  // bloqueada. Ambos suben por sendPoint: como mucho un punto cada 15 s o 30 m, sin duplicar, y con
  // cola si no hay red. Un trigger copia el último a trip_positions.
  const lastCoords = useRef<{ lat: number; lng: number } | null>(null);
  const [myPosition, setMyPosition] = useState<Position | null>(null);
  const tripId = trip?.id;
  useEffect(() => {
    if (!tripId || Platform.OS === "web") return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted" || cancelled) return;
      // Después del permiso de primer plano: el de «Siempre» solo se puede pedir con ese concedido.
      void startTripTracking(tripId);
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5_000, distanceInterval: 10 }, (p) => {
        const c = { lat: p.coords.latitude, lng: p.coords.longitude };
        lastCoords.current = c;
        setMyPosition({ ...c, accuracy: p.coords.accuracy, at: p.timestamp });
        void sendPoint(tripId, { ...c, accuracy: p.coords.accuracy, at: p.timestamp });
      });
      if (cancelled) sub.remove();
    })().catch(() => {});
    return () => { cancelled = true; sub?.remove(); setMyPosition(null); };
  }, [tripId]);

  // Sin viaje (terminó aquí o en otro teléfono, o se cerró la sesión): el segundo plano se detiene.
  const hadTrip = useRef(false);
  useEffect(() => {
    if (tripId) { hadTrip.current = true; return; }
    if (hadTrip.current) { hadTrip.current = false; void stopTripTracking(); }
  }, [tripId]);

  // ── Batería durante el viaje, solo si algún contacto tiene "Ver mi batería" (el servidor lo vuelve a
  // comprobar y la borra al terminar). Se reporta al iniciar, cada 5 min, al volver a la app,
  // al conectar o desconectar el cargador y al bajar del 15 %.
  const shareBattery = contacts.some((c) => c.battery);
  useEffect(() => {
    if (!tripId || !shareBattery || Platform.OS === "web") return;
    let alive = true;
    let last = -1;
    const send = async () => {
      const [level, state] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
      if (!alive || level < 0) return; // -1: el dispositivo no la informa (simulador)
      last = level;
      await api.reportBattery(tripId, level * 100, state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL);
    };
    const report = () => { send().catch(() => {}); };
    report();
    const every = setInterval(report, 5 * 60_000);
    const low = Battery.addBatteryLevelListener(({ batteryLevel }) => { if (batteryLevel >= 0 && batteryLevel < 0.15 && last >= 0.15) report(); });
    const plug = Battery.addBatteryStateListener(report);
    const fg = RNAppState.addEventListener("change", (s) => { if (s === "active") report(); });
    return () => { alive = false; clearInterval(every); low.remove(); plug.remove(); fg.remove(); };
  }, [tripId, shareBattery]);

  // ── acciones
  const sendCode = useCallback(async (email: string, mode: "signup" | "login", p?: { name: string; phone: string; country: CountryCode }) => {
    await api.sendCode(email, {
      createUser: mode === "signup",
      redirectTo: authRedirect,
      data: p ? { full_name: p.name.trim(), phone: p.phone.trim(), country: p.country } : undefined,
    });
  }, [authRedirect]);

  const verifyCode = useCallback(async (email: string, code: string) => {
    const draft = user;
    setUnlocked(true); // acaba de probar que es ella: no pedimos biometría esta vez
    try {
      const s = await api.verifyCode(email, code);
      // Si se registró, guarda los datos del formulario (por si la cuenta ya existía).
      if (s && draft.name.trim()) await api.updateProfile(s.user.id, { name: draft.name.trim(), phone: draft.phone.trim(), email: email.trim().toLowerCase(), country: draft.country });
    } catch (e) {
      setUnlocked(false);
      throw e;
    }
  }, [user]);

  const signOut = useCallback(async () => {
    // Primero el estado biométrico: sin sesión activa nunca se pide rostro/huella.
    setUnlocked(false); setTrip(null); setDrivers([]); setReviews([]); setActivity([]); setNetworkTrips([]); setContacts([]); setWatchingIds([]);
    await stopTripTracking();
    // Con la sesión aún viva: este teléfono deja de recibir push de esta cuenta.
    if (pushToken.current) { await api.clearPushToken(pushToken.current).catch(() => {}); pushToken.current = null; }
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch {
      // Sin red el servidor puede fallar: igual borramos la sesión de este teléfono.
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    } finally {
      setSession(null); // hasSession = false ya, sin esperar a onAuthStateChange
    }
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!uid) throw new Error("Tu sesión expiró. Vuelve a entrar.");
    await stopTripTracking();
    await api.deleteAccount(uid);
    // La cuenta ya no existe: solo queda borrar la sesión guardada en este teléfono y el estado local.
    setUnlocked(false); setTrip(null); setDrivers([]); setReviews([]); setActivity([]); setNetworkTrips([]); setContacts([]); setWatchingIds([]);
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    setSession(null);
  }, [uid]);

  const submitVerification = useCallback(async (photos: { front: string; back: string; selfie: string }) => {
    if (!uid) throw new Error("Tu sesión expiró. Vuelve a entrar.");
    await api.submitVerification(uid, photos);
    await refreshProfile();
  }, [uid, refreshProfile]);

  const setAvatar = useCallback<AppState["setAvatar"]>(async (a) => {
    if (!uid) throw new Error("Tu sesión expiró. Vuelve a entrar.");
    const url = a.kind === "photo" ? await api.uploadAvatarPhoto(uid, a.base64, a.mime) : a.code;
    await api.saveAvatar(uid, url);
    setUser((u) => ({ ...u, avatarUrl: url }));
    // Su cara también aparece en "la acompañan" de los viajes que sigue.
    if (watching.length) loadNetwork().catch(() => {});
  }, [uid, watching.length, loadNetwork]);

  const loadReviews = useCallback(async (driverId: string) => {
    const list = await api.fetchReviews(driverId);
    setReviews((rs) => [...rs.filter((r) => r.driverId !== driverId), ...list]);
  }, []);

  const startTrip = useCallback(async (t: Draft) => {
    const full = await api.startTrip(t);
    setTrip(full);
    api.fetchDrivers(user.country).then(setDrivers).catch(() => {});
    api.fetchContacts().then(setContacts).catch(() => {});
  }, [user.country]);

  const tripRef = useRef(trip);
  tripRef.current = trip;
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;

  const setAlert = useCallback((on: boolean) => {
    const t = tripRef.current;
    if (!t) return;
    setTrip({ ...t, alert: on });
    if (on) {
      api.sendAlert(t.id, lastCoords.current).catch(fail("No pudimos enviar la alerta"));
      setContacts((cs) => cs.map((c) => (c.autoNotify || c.role === "main" ? { ...c, alerts: c.alerts + 1 } : c)));
      // Mientras no haya envío automático (Edge Function + WhatsApp API), abrimos WhatsApp con el mensaje listo.
      const main = contactsRef.current.find((c) => c.role === "main") ?? contactsRef.current.find((c) => c.autoNotify);
      if (main) {
        const dial = COUNTRIES[user.country].dial.replace(/\D/g, "");
        const where = lastCoords.current ? ` Mi ubicación: https://maps.google.com/?q=${lastCoords.current.lat},${lastCoords.current.lng}` : "";
        const msg = `🚨 Necesito ayuda. Voy en ${t.platform}, placa ${t.plate}, de ${t.from} a ${t.to}.${where}`;
        Linking.openURL(`https://wa.me/${dial}${main.phone.replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`).catch(() => {});
      }
    } else {
      api.resolveAlert(t.id).catch(fail("No pudimos apagar la alerta"));
    }
  }, [user.country]);

  const endTrip = useCallback(() => {
    const t = tripRef.current;
    // Primero sale lo que quedó en cola sin red; luego se cierra el viaje (después la base ya no acepta puntos).
    if (t) stopTripTracking(t.id).then(() => api.confirmArrival(t.id)).then(loadNetwork).catch(fail("No pudimos cerrar el viaje"));
    setTrip(null);
    return t;
  }, [loadNetwork]);

  const extendTrip = useCallback(async (minutes: number) => {
    const t = tripRef.current;
    if (!t) return;
    const eta = t.etaAt ?? t.startedAt + estimateTrip(t.fromCoords, t.toCoords).minutes * 60_000;
    const etaAt = Math.max(Date.now(), eta) + minutes * 60_000;
    setTrip({ ...t, etaAt });
    await api.extendTrip(t.id, etaAt).catch(fail("No pudimos actualizar tu hora de llegada"));
  }, []);

  const addReview = useCallback(async (r: NewReview) => {
    const driverId = r.driverId ?? drivers.find((d) => rawOf(d.plate) === rawOf(r.plate))?.id
      ?? await api.ensureDriver({ plate: r.plate, platform: r.platform ?? "Taxi", vehicleType: r.vehicleType, name: r.driverName });
    await api.postReview({ driverId, tripId: r.tripId, type: r.type, stars: r.stars, text: r.text, tags: r.tags, anon: r.anon });
    const [d, a] = await Promise.all([api.fetchDrivers(user.country), api.fetchActivity(user.country), loadReviews(driverId)]);
    setDrivers(d); setActivity(a);
  }, [drivers, user.country, loadReviews]);

  const saveName = useCallback(async (name: string) => {
    if (!uid) throw new Error("Tu sesión expiró. Vuelve a entrar.");
    const clean = name.trim().replace(/\s+/g, " ");
    if (clean.length < 2) throw new Error("Escribe tu nombre.");
    await api.updateProfile(uid, { name: clean });
    setUser((u) => ({ ...u, name: clean }));
  }, [uid]);

  const setContactAvatar = useCallback<AppState["setContactAvatar"]>(async (id, a) => {
    if (!uid) throw new Error("Tu sesión expiró. Vuelve a entrar.");
    const url = !a ? "" : a.kind === "photo" ? await api.uploadContactPhoto(uid, id, a.base64, a.mime) : a.code;
    await api.updateContact(id, { avatarUrl: url });
    setContacts((cs) => cs.map((c) => (c.id === id ? { ...c, avatarUrl: url || undefined } : c)));
    void api.cleanContactPhotos(uid, id, url || undefined);
  }, [uid]);

  const lookupDriver = useCallback(async (plate: string) => {
    const d = await api.fetchDriverByPlate(plate, user.country);
    if (d) setDrivers((ds) => [...ds.filter((x) => x.id !== d.id), d]);
    return d;
  }, [user.country]);

  // Cambios del contacto: se ven al instante y se guardan agrupados (la palabra clave se escribe letra a letra).
  const pending = useRef<Record<string, { patch: Partial<Contact>; timer: ReturnType<typeof setTimeout> }>>({});
  const updateContact = useCallback((id: string, patch: Partial<Contact>) => {
    setContacts((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    const prev = pending.current[id];
    if (prev) clearTimeout(prev.timer);
    const merged = { ...prev?.patch, ...patch };
    pending.current[id] = {
      patch: merged,
      timer: setTimeout(() => { delete pending.current[id]; api.updateContact(id, merged).catch(fail("No pudimos guardar el contacto")); }, 600),
    };
  }, []);

  // Acompañar: el cambio se ve al instante; si el servidor falla se revierte. Un toque a la vez por viaje.
  const watchingRef = useRef(watching);
  watchingRef.current = watching;
  const watchInFlight = useRef(new Set<string>());
  const toggleWatch = useCallback(async (id: string) => {
    if (!uid || watchInFlight.current.has(id)) return;
    watchInFlight.current.add(id);
    const on = !watchingRef.current.includes(id);
    setWatchingIds((w) => (on ? [...w.filter((x) => x !== id), id] : w.filter((x) => x !== id)));
    try {
      await api.setWatching(id, on, uid);
      loadNetwork().catch(() => {}); // caras y conteo de "la acompañan" en Inicio
    } catch (e) {
      setWatchingIds((w) => (on ? w.filter((x) => x !== id) : [...w.filter((x) => x !== id), id]));
      fail("No pudimos actualizar")(e);
    } finally {
      watchInFlight.current.delete(id);
    }
  }, [uid, loadNetwork]);

  const value = useMemo<AppState>(() => ({
    ready, hasSession: !!session, unlocked, profileLoaded, signedIn, userId: uid, user, drivers, reviews, activity, networkTrips, contacts, trip, myPosition, watching, authRedirect,
    refreshNetwork,
    notifications: notif.items, unreadCount: notif.unread, markNotificationsRead: notif.markAllRead, removeNotification: notif.remove, clearNotifications: notif.clear,
    sendCode, verifyCode, signOut, deleteAccount, refreshProfile, submitVerification, setAvatar, refresh, loadReviews, startTrip, setAlert, endTrip, extendTrip, addReview, lookupDriver, updateContact,
    signIn: () => setUnlocked(true),
    setCountry: (c) => setUser((u) => ({ ...u, country: c })),
    updateUser: (p) => setUser((u) => ({ ...u, ...p })),
    addContact: (c) => { api.addContact(c).then((nc) => setContacts((cs) => [...cs, nc])).catch(fail("No pudimos agregar el contacto")); },
    removeContact: (id) => {
      const before = contactsRef.current;
      setContacts((cs) => cs.filter((c) => c.id !== id));
      api.removeContact(id).catch((e) => { setContacts(before); fail("No pudimos quitar el contacto")(e); });
    },
    toggleWatch, setContactAvatar, saveName,
  }), [ready, session, unlocked, profileLoaded, signedIn, user, drivers, reviews, activity, networkTrips, contacts, trip, myPosition, watching, authRedirect,
    sendCode, verifyCode, signOut, deleteAccount, refreshProfile, submitVerification, setAvatar, refresh, loadReviews, startTrip, setAlert, endTrip, extendTrip, addReview, lookupDriver, updateContact, toggleWatch, setContactAvatar, saveName, refreshNetwork, uid,
    notif.items, notif.unread, notif.markAllRead, notif.remove, notif.clear]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp debe usarse dentro de <AppProvider>");
  return v;
}
