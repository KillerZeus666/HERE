import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Linking, Platform } from "react-native";
import * as ExpoLinking from "expo-linking";
import * as Location from "expo-location";
import type { Session } from "@supabase/supabase-js";
import { sessionFromUrl, supabase } from "./supabase";
import { COUNTRIES } from "./plates";
import type { Activity, Contact, CountryCode, Driver, NetworkTrip, Review, Trip, UserProfile } from "./types";
import * as api from "@/services/api";

type Draft = Omit<Trip, "id" | "startedAt" | "alert">;
type NewReview = Omit<Review, "id" | "date">;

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
  user: UserProfile;
  drivers: Driver[];
  reviews: Review[];
  activity: Activity[];
  networkTrips: NetworkTrip[];
  contacts: Contact[];
  trip: Trip | null;
  watching: string[];
  /** URL a la que vuelve el enlace del correo. */
  authRedirect: string;
  sendCode: (email: string, mode: "signup" | "login", profile?: { name: string; phone: string; country: CountryCode }) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  signIn: () => void;
  signOut: () => Promise<void>;
  setCountry: (c: CountryCode) => void;
  updateUser: (u: Partial<UserProfile>) => void;
  refreshProfile: () => Promise<UserProfile | null>;
  submitVerification: (photos: { front: string; back: string; selfie: string }) => Promise<void>;
  refresh: () => Promise<void>;
  loadReviews: (driverId: string) => Promise<void>;
  startTrip: (t: Draft) => Promise<void>;
  setAlert: (on: boolean) => void;
  endTrip: () => Trip | null;
  addReview: (r: NewReview) => Promise<void>;
  addContact: (c: Pick<Contact, "name" | "rel" | "phone">) => void;
  updateContact: (id: string, patch: Partial<Contact>) => void;
  removeContact: (id: string) => void;
  toggleWatch: (tripId: string) => void;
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
    const ch = supabase.channel("network")
      .on("postgres_changes", { event: "*", schema: "public", table: "trips" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "trip_watchers" }, soon)
      .subscribe();
    const every = setInterval(soon, 60_000); // refresca "Salió hace N min"
    return () => { clearTimeout(timer); clearInterval(every); void supabase.removeChannel(ch); };
  }, [live, refresh, loadNetwork]);

  // ── GPS durante el viaje: se guarda en trip_locations (Realtime)
  const lastCoords = useRef<{ lat: number; lng: number } | null>(null);
  const tripId = trip?.id;
  useEffect(() => {
    if (!tripId || Platform.OS === "web") return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted" || cancelled) return;
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 30_000, distanceInterval: 50 }, (p) => {
        lastCoords.current = { lat: p.coords.latitude, lng: p.coords.longitude };
        api.pushLocation(tripId, { ...lastCoords.current, accuracy: p.coords.accuracy }).catch(() => {});
      });
      if (cancelled) sub.remove();
    })().catch(() => {});
    return () => { cancelled = true; sub?.remove(); };
  }, [tripId]);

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
    setUnlocked(false); setTrip(null); setDrivers([]); setReviews([]); setActivity([]); setNetworkTrips([]); setContacts([]); setWatchingIds([]);
    await supabase.auth.signOut();
  }, []);

  const submitVerification = useCallback(async (photos: { front: string; back: string; selfie: string }) => {
    if (!uid) throw new Error("Tu sesión expiró. Vuelve a entrar.");
    await api.submitVerification(uid, photos);
    await refreshProfile();
  }, [uid, refreshProfile]);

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
    if (t) api.confirmArrival(t.id).then(loadNetwork).catch(fail("No pudimos cerrar el viaje"));
    setTrip(null);
    return t;
  }, [loadNetwork]);

  const addReview = useCallback(async (r: NewReview) => {
    const driverId = r.driverId ?? drivers.find((d) => d.plate === r.plate)?.id;
    if (!driverId) throw new Error(`No encontramos la placa ${r.plate}.`);
    await api.postReview({ driverId, tripId: r.tripId, type: r.type, stars: r.stars, text: r.text, tags: r.tags, anon: r.anon });
    const [d, a] = await Promise.all([api.fetchDrivers(user.country), api.fetchActivity(user.country), loadReviews(driverId)]);
    setDrivers(d); setActivity(a);
  }, [drivers, user.country, loadReviews]);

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

  const value = useMemo<AppState>(() => ({
    ready, hasSession: !!session, unlocked, profileLoaded, signedIn, user, drivers, reviews, activity, networkTrips, contacts, trip, watching, authRedirect,
    sendCode, verifyCode, signOut, refreshProfile, submitVerification, refresh, loadReviews, startTrip, setAlert, endTrip, addReview, updateContact,
    signIn: () => setUnlocked(true),
    setCountry: (c) => setUser((u) => ({ ...u, country: c })),
    updateUser: (p) => setUser((u) => ({ ...u, ...p })),
    addContact: (c) => { api.addContact(c).then((nc) => setContacts((cs) => [...cs, nc])).catch(fail("No pudimos agregar el contacto")); },
    removeContact: (id) => {
      const before = contactsRef.current;
      setContacts((cs) => cs.filter((c) => c.id !== id));
      api.removeContact(id).catch((e) => { setContacts(before); fail("No pudimos quitar el contacto")(e); });
    },
    toggleWatch: (id) => {
      if (!uid) return;
      const on = !watching.includes(id);
      setWatchingIds((w) => (on ? [...w, id] : w.filter((x) => x !== id)));
      api.setWatching(id, on, uid).catch((e) => { setWatchingIds((w) => (on ? w.filter((x) => x !== id) : [...w, id])); fail("No pudimos actualizar")(e); });
    },
  }), [ready, session, unlocked, profileLoaded, signedIn, user, drivers, reviews, activity, networkTrips, contacts, trip, watching, authRedirect,
    sendCode, verifyCode, signOut, refreshProfile, submitVerification, refresh, loadReviews, startTrip, setAlert, endTrip, addReview, updateContact, uid]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp debe usarse dentro de <AppProvider>");
  return v;
}
