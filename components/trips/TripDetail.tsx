import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BatteryCharging, BatteryFull, BatteryLow, BatteryMedium, ChevronRight, Clock, HeartHandshake, Hourglass, LogOut, MapPin, Route as RouteIcon, Timer, MessageCircle, Phone, ShieldAlert, ShieldCheck, Users } from "lucide-react-native";
import { BiometricButton } from "@/components/auth";
import { AvatarFace, BackButton, Button, Card, Plate, Sheet, VerifiedSeal } from "@/components/ui";
import { tap } from "@/lib/haptics";
import { estimateTrip, fmtKm, type TripEstimate } from "@/lib/geo";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";
import { ago, clock, minutesSince } from "@/lib/time";
import type { LatLng, Position, Trip, TripBattery, TripCompanion } from "@/lib/types";
import * as api from "@/services/api";
import { resolvePlace, type ResolvedPlace } from "@/services/places";
import { LiveTripMap } from "./LiveTripMap";
import { TripExperience } from "./TripExperience";

type Status = "route" | "alert" | "ok";

const PILL: Record<Status, { label: string; bg: string; dot: string; fg: string }> = {
  route: { label: "En ruta", bg: "#FEF3C7", dot: "#F59E0B", fg: "#92400E" },
  alert: { label: "En alerta", bg: "#FEE2E2", dot: "#EF4444", fg: "#B91C1C" },
  ok: { label: "Llegó bien", bg: "#D1FAE5", dot: "#10B981", fg: "#047857" },
};

function StatusPill({ status }: { status: Status }) {
  const s = PILL[status];
  return (
    <View accessibilityLabel={`Estado: ${s.label}`} style={{ backgroundColor: s.bg }} className="flex-row items-center gap-1.5 rounded-full px-3 py-1.5">
      <View style={{ backgroundColor: s.dot }} className="h-2 w-2 rounded-full" />
      <Text style={{ color: s.fg }} className="font-sansBold text-[13px]">{s.label}</Text>
    </View>
  );
}

/** "Katheryn Guasca" → "Katheryn G." (como display_name en la base). */
const shortName = (full: string) => {
  const [a, b] = full.trim().split(/\s+/);
  return !a ? "Tú" : b ? `${a} ${b[0]}.` : a;
};

function Stat({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <View className="flex-1 items-center rounded-2xl bg-canvas px-2 py-2.5 dark:bg-night-bg">
      <Icon size={16} color={colors.brandInk} />
      <Text className="mt-1 font-sansBold text-[15px] text-ink dark:text-night-text">{value}</Text>
      <Text className="font-sans text-[11px] text-ink2 dark:text-night-text2">{label}</Text>
    </View>
  );
}

/**
 * Badge flotante del mapa: "Ubicación en vivo", "Última señal hace X min" o "Posición estimada en ruta"
 * (cuando aún no llegan puntos GPS y el carro se dibuja según el tiempo transcurrido).
 */
function GpsBadge({ pos, hint, approx }: { pos: Position | null; hint?: string; approx?: boolean }) {
  const age = pos ? minutesSince(pos.at) : null;
  const live = age != null && age < 2;
  const label = live ? "Ubicación en vivo" : age != null ? `Última señal hace ${age} min` : "Posición estimada en ruta";
  return (
    <View className="items-start gap-1">
      <View className="flex-row items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 dark:bg-night-card/95">
        <View className={`h-2 w-2 rounded-full ${live ? "bg-ok" : age != null ? "bg-warn" : "bg-brand"}`} />
        <Text className="font-sansSemi text-[12px] text-ink dark:text-night-text">{label}</Text>
      </View>
      {!pos && hint ? (
        <View className="rounded-full bg-white/90 px-2.5 py-1 dark:bg-night-card/90">
          <Text className="font-sans text-[11px] text-ink2 dark:text-night-text2">{hint}</Text>
        </View>
      ) : null}
      {approx ? (
        <View className="rounded-full bg-warnSoft px-2.5 py-1">
          <Text className="font-sansSemi text-[11px] text-warnInk">Ruta aproximada por zona</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Batería de la dueña del viaje: solo llega a los contactos con "Ver mi batería" (RLS de trip_battery). */
function BatteryCard({ who, battery }: { who: string; battery: TripBattery }) {
  const low = battery.level < 15 && !battery.charging;
  const Icon = battery.charging ? BatteryCharging : battery.level < 15 ? BatteryLow : battery.level < 60 ? BatteryMedium : BatteryFull;
  const ink = low ? colors.badInk : colors.okInk;
  const when = ago(new Date(battery.at).toISOString());
  return (
    <Card tone={low ? "alert" : "default"}>
      <View accessible accessibilityLabel={`Batería de ${who}: ${battery.level} %${battery.charging ? ", cargando" : ""}. Último reporte ${when}.`} className="flex-row items-center gap-3">
        <View className={`h-10 w-10 items-center justify-center rounded-[12px] ${low ? "bg-badSoft" : "bg-okSoft"}`}><Icon size={20} color={ink} /></View>
        <View className="flex-1">
          <Text className="font-sansSemi text-[15px] text-ink dark:text-night-text">
            Batería de {who}: <Text className={`font-sansBold ${low ? "text-badInk dark:text-[#FCA5A5]" : ""}`}>{battery.level} %</Text>{battery.charging ? " · cargando" : ""}
          </Text>
          <Text className="font-sans text-[12.5px] text-ink2 dark:text-night-text2">
            {low ? "Batería baja: si deja de verse su ubicación, puede ser por eso. " : ""}Último reporte {when}.
          </Text>
        </View>
      </View>
    </Card>
  );
}

function RouteCard({ trip, minsAgo, etaMin, arrival, done, est }: { trip: Trip; minsAgo: number; etaMin: number; arrival: string; done: boolean; est: TripEstimate }) {
  return (
    <Card>
      <View className="flex-row items-stretch">
        <View className="w-4 items-center pt-[5px]">
          <View className="h-2.5 w-2.5 rounded-full bg-ink dark:bg-night-text" />
          <View className="my-1 w-px flex-1 bg-muted dark:bg-night-line" />
          <MapPin size={15} color={colors.brand} fill={colors.brand} stroke="#fff" />
        </View>
        <View className="ml-2.5 flex-1 justify-between gap-4">
          <View>
            <Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">Salida</Text>
            <Text numberOfLines={2} className="font-sans text-[15px] text-ink2 dark:text-night-text2">{trip.from}</Text>
          </View>
          <View>
            <Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">Destino</Text>
            <Text numberOfLines={2} className="font-sansBold text-[17px] text-ink dark:text-night-text">{trip.to}</Text>
          </View>
        </View>
        <View className="ml-3 items-end justify-between">
          <Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">{minsAgo < 1 ? "Salió ahora" : `Salió hace ${minsAgo} min`}</Text>
          {done ? (
            <Text className="font-sansBold text-[20px] text-okInk">Llegó</Text>
          ) : (
            <View className="items-end">
              <Text className="font-sansBold text-[26px] leading-[30px] text-ink dark:text-night-text">{etaMin} min</Text>
              <Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">llega ~{arrival}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Tiempo y distancia (Haversine × factor vial a velocidad urbana) */}
      <View className="mt-4 flex-row gap-2">
        <Stat icon={Timer} label="Transcurrido" value={minsAgo < 1 ? "0 min" : `${minsAgo} min`} />
        <Stat icon={RouteIcon} label={est.rough ? "Distancia aprox." : "Distancia"} value={`${est.rough ? "~" : ""}${fmtKm(est.km)}`} />
        <Stat icon={Clock} label={done ? "Llegó" : "Llegada aprox."} value={done ? "✓" : arrival} />
      </View>
      <Text className="mt-2 font-sans text-[11px] text-ink2 dark:text-night-text2">
        Estimado de {est.minutes} min {est.rough ? "para un trayecto urbano típico" : "por distancia y tráfico urbano promedio"}.
      </Text>

      {/* Vehículo y conductor */}
      <View className="mt-4 border-t border-line pt-3 dark:border-night-line">
        <View className="flex-row flex-wrap items-center gap-2">
          <Plate plate={trip.plate} />
          <View className="rounded-full bg-ink px-2.5 py-1 dark:bg-black"><Text className="font-sansSemi text-[12px] text-white">{trip.platform}</Text></View>
        </View>
        <View className="mt-2.5 flex-row items-center gap-2">
          <View className="flex-1">
            <Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">Conductor</Text>
            <Text numberOfLines={2} className="font-sansSemi text-[15px] text-ink dark:text-night-text">{trip.driverName || "Sin nombre"}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Ver conductor de la placa ${trip.plate}`} hitSlop={8}
            onPress={() => router.push(`/driver/${trip.plate}`)} className="flex-row items-center active:opacity-70">
            <Text className="font-sansSemi text-[14px] text-brandInk dark:text-brand">Ver conductor</Text>
            <ChevronRight size={16} color={colors.brand} />
          </Pressable>
        </View>
      </View>
    </Card>
  );
}

function CompanionsCard({ title, list, me, loading }: { title: string; list: TripCompanion[]; me: string | null; loading: boolean }) {
  return (
    <Card>
      <View className="flex-row items-center justify-between">
        <Text accessibilityRole="header" className="font-display text-[17px] text-ink dark:text-night-text">{title}</Text>
        {list.length ? (
          <View className="rounded-full bg-pink100 px-2.5 py-1"><Text className="font-sansBold text-[12px] text-brandInk">{list.length}</Text></View>
        ) : null}
      </View>
      {loading && !list.length ? <View className="items-center py-4"><ActivityIndicator color={colors.brand} /></View> : !list.length ? (
        <View className="mt-3 items-center rounded-2xl bg-canvas px-4 py-5 dark:bg-night-bg">
          <View className="h-11 w-11 items-center justify-center rounded-full bg-pink100"><Users size={20} color={colors.brandInk} /></View>
          <Text className="mt-2 text-center font-sansSemi text-[14px] text-ink dark:text-night-text">Aún nadie se ha unido al acompañamiento</Text>
          <Text className="mt-0.5 text-center font-sans text-[13px] text-ink2 dark:text-night-text2">Cuando alguien se una, aparecerá aquí al instante.</Text>
        </View>
      ) : (
        <View className="mt-2">
          {list.map((c, i) => (
            <View key={c.userId} accessibilityLabel={`${c.name}${c.verified ? ", verificada" : ""}, acompañando ahora`}
              className={`flex-row items-center gap-3 py-2.5 ${i ? "border-t border-line dark:border-night-line" : ""}`}>
              <AvatarFace name={c.name} uri={c.avatar} size={40} />
              <View className="flex-1">
                <View className="flex-row items-center gap-1">
                  <Text numberOfLines={1} className="shrink font-sansSemi text-[15px] text-ink dark:text-night-text">{c.name}{c.userId === me ? " (tú)" : ""}</Text>
                  {c.verified ? <VerifiedSeal size={14} /> : null}
                </View>
                <View className="mt-0.5 flex-row items-center gap-1.5">
                  <View className="h-2 w-2 rounded-full bg-ok" />
                  <Text className="font-sans text-[12px] text-okInk dark:text-ok">Acompañando ahora</Text>
                </View>
              </View>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

function IconAction({ icon: Icon, label, onPress }: { icon: typeof Phone; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }}
      className="h-14 w-14 items-center justify-center rounded-2xl border border-line bg-white active:opacity-80 dark:border-night-line dark:bg-night-card">
      <Icon size={22} color={colors.okInk} />
    </Pressable>
  );
}

interface Props {
  /** Viaje a mostrar. */
  id: string;
  /** Dentro de la pestaña "Mi viaje": sin botón de volver y la barra de pestañas cubre el borde inferior. */
  inTab?: boolean;
}

/**
 * Vista de seguimiento de un viaje. La dueña ve "Tu viaje en curso" con llegada y alerta;
 * una acompañante ve "Viaje de …" y puede dejar de acompañar o escribirle si es de su círculo.
 */
export function TripDetail({ id, inTab }: Props) {
  const app = useApp();
  const { userId, user, trip: myTrip, myPosition, watching, toggleWatch, networkTrips, contacts } = app;
  const insets = useSafeAreaInsets();
  const isMine = myTrip?.id === id;

  const [remote, setRemote] = useState<(Trip & { status: string }) | null>(null);
  const [remotePos, setRemotePos] = useState<Position | null>(null);
  const [battery, setBattery] = useState<TripBattery | null>(null);
  const [loading, setLoading] = useState(!isMine);
  const [companions, setCompanions] = useState<TripCompanion[]>([]);
  const [loadingPeople, setLoadingPeople] = useState(true);
  const [arrive, setArrive] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [geo, setGeo] = useState<{ from?: ResolvedPlace; to?: ResolvedPlace }>({});
  const isWatching = watching.includes(id);

  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 30_000); return () => clearInterval(t); }, []);

  // Varios eventos seguidos (INSERT + respaldo DELETE) se agrupan en una sola lectura.
  const peopleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fetchPeople = useCallback(() => {
    api.fetchTripCompanions(id).then(setCompanions)
      .catch((e) => { if (__DEV__) console.warn("[HERE] No se pudo leer la lista de acompañantes", e); })
      .finally(() => setLoadingPeople(false));
  }, [id]);
  const loadPeople = useCallback(() => {
    clearTimeout(peopleTimer.current);
    peopleTimer.current = setTimeout(fetchPeople, 150);
  }, [fetchPeople]);
  useEffect(() => () => clearTimeout(peopleTimer.current), []);

  const loadTrip = useCallback(async () => {
    if (isMine) return;
    const [t, p, b] = await Promise.all([api.fetchTrip(id), api.fetchTripPosition(id).catch(() => null), api.fetchTripBattery(id).catch(() => null)]);
    setRemote(t);
    if (p) setRemotePos((prev) => (!prev || p.at >= prev.at ? p : prev));
    setBattery(b);
  }, [id, isMine]);

  useEffect(() => {
    let alive = true;
    if (!isMine) {
      setLoading(true);
      loadTrip().catch(() => { if (alive) setRemote(null); }).finally(() => { if (alive) setLoading(false); });
    }
    return () => { alive = false; };
  }, [isMine, isWatching, loadTrip]); // al empezar a acompañar se vuelve a leer: la RLS ya deja ver la posición

  useEffect(() => { fetchPeople(); }, [fetchPeople]);

  // En vivo: posición, estado del viaje y acompañantes. Además, cada 8 s por si Realtime pierde un evento.
  useEffect(() => {
    const offLoc = isMine ? () => {} : api.subscribeTripLocations(id, (p) => setRemotePos((prev) => (!prev || p.at >= prev.at ? p : prev)));
    const offTrip = api.subscribeTrip(id, { trip: () => { loadTrip().catch(() => {}); }, watchers: loadPeople });
    const every = setInterval(() => { fetchPeople(); if (!isMine) loadTrip().catch(() => {}); }, 8_000);
    return () => { offLoc(); offTrip(); clearInterval(every); };
  }, [id, isMine, isWatching, loadPeople, fetchPeople, loadTrip]);

  const trip: Trip | null = isMine ? myTrip : remote;
  const status: Status = isMine ? (myTrip?.alert ? "alert" : "route") : remote?.status === "alert" ? "alert" : remote?.status === "ok" ? "ok" : "route";
  const live = status !== "ok";
  const pos = isMine ? myPosition : remotePos;

  // Viajes sin coordenadas guardadas: se ubican las direcciones escritas para el mapa y la distancia.
  const fromText = trip?.fromCoords ? "" : trip?.from ?? "", toText = trip?.toCoords ? "" : trip?.to ?? "";
  useEffect(() => {
    if (!fromText && !toText) return;
    let alive = true;
    // resolvePlace nunca falla en blanco: geocodificador → cuadrícula de Bogotá / localidad → centro de la ciudad.
    Promise.all([fromText ? resolvePlace(fromText) : undefined, toText ? resolvePlace(toText) : undefined]).then(([f, t]) => {
      if (alive) setGeo({ from: f, to: t });
    }).catch(() => {});
    return () => { alive = false; };
  }, [fromText, toText]);
  const from: LatLng | undefined = trip?.fromCoords ?? (geo.from && { lat: geo.from.lat, lng: geo.from.lng });
  let to: LatLng | undefined = trip?.toCoords ?? (geo.to && { lat: geo.to.lat, lng: geo.to.lng });
  // Si ambas cayeron en el mismo punto de referencia, el destino se separa ~2 km para que la ruta se vea.
  if (from && to && !trip?.toCoords && Math.abs(from.lat - to.lat) < 1e-4 && Math.abs(from.lng - to.lng) < 1e-4) to = { lat: to.lat + 0.014, lng: to.lng + 0.012 };
  // La dueña completa en la base las coordenadas que faltaban (solo las exactas): así las acompañantes ven la ruta.
  const tripIdForSave = trip?.id;
  useEffect(() => {
    if (!isMine || !tripIdForSave) return;
    const f = geo.from?.precision === "exact" ? geo.from : undefined, t = geo.to?.precision === "exact" ? geo.to : undefined;
    if (f || t) api.saveTripCoords(tripIdForSave, { from: f && { lat: f.lat, lng: f.lng }, to: t && { lat: t.lat, lng: t.lng } }).catch(() => {});
  }, [isMine, tripIdForSave, geo.from, geo.to]);
  const approxRoute = (!!geo.from && geo.from.precision !== "exact") || (!!geo.to && geo.to.precision !== "exact");

  // Lista optimista: al tocar Acompañar apareces al instante; al dejarlo, desapareces. El servidor confirma después.
  // Mi propia fila siempre con mi nombre y foto del perfil cargado (aunque la base devuelva el respaldo).
  // Para las demás, si la base aún no expone nombres, se usan las caras que ya trae network_trips (mismo orden).
  const people = useMemo(() => {
    const faces = networkTrips.find((t) => t.id === id)?.companions ?? [];
    // Ambas listas vienen por orden de llegada (created_at) e incluyen a todas: se cruzan por posición.
    const rest = companions.map((c, i) => (c.placeholder && faces[i] ? { ...c, name: faces[i].name, avatar: faces[i].avatar } : c))
      .filter((c) => c.userId !== userId);
    const mine = companions.find((c) => c.userId === userId);
    if (!isWatching || !userId || isMine) return rest;
    const me = { userId, name: shortName(user.name), avatar: user.avatarUrl, verified: user.verified, since: mine?.since ?? Date.now() };
    return [...rest, me];
  }, [companions, networkTrips, id, userId, isWatching, isMine, user.name, user.avatarUrl, user.verified]);

  const onToggleWatch = async () => {
    if (busy) return;
    setBusy(true);
    try { await toggleWatch(id); } finally { setBusy(false); fetchPeople(); }
  };

  const net = networkTrips.find((t) => t.id === id);
  const ownerContact = !isMine && trip?.ownerId ? contacts.find((c) => c.userId === trip.ownerId) : undefined;
  const who = net?.who ?? ownerContact?.name ?? "";
  const first = who.split(" ")[0];
  const title = isMine ? "Tu viaje en curso" : first ? `Viaje de ${first}` : "Viaje en curso";
  const verified = isMine ? user.verified : net?.whoVerified ?? false;

  const finish = () => { setArrive(false); app.endTrip(); router.replace("/(tabs)"); };
  const confirmAlert = () => Alert.alert("¿Activar alerta?", "Avisaremos a tu círculo y a quienes te acompañan con tu ubicación en vivo.", [
    { text: "Cancelar", style: "cancel" },
    { text: "Activar alerta", style: "destructive", onPress: () => app.setAlert(true) },
  ]);
  const phone = ownerContact ? `${COUNTRIES[user.country].dial.replace(/\D/g, "")}${ownerContact.phone.replace(/\D/g, "")}` : "";

  const header = (
    <View className="flex-row items-center gap-3 px-5 pb-3 pt-2">
      {inTab ? null : <BackButton />}
      <View className="flex-1 flex-row items-center gap-1.5">
        <Text accessibilityRole="header" numberOfLines={1} className="shrink font-display text-[22px] text-ink dark:text-night-text">{title}</Text>
        {verified ? <VerifiedSeal size={18} /> : null}
      </View>
      {trip ? <StatusPill status={status} /> : null}
    </View>
  );

  if (!trip) {
    return (
      <View style={{ paddingTop: insets.top }} className="flex-1 bg-canvas dark:bg-night-bg">
        {header}
        {loading ? <View className="items-center py-16"><ActivityIndicator color={colors.brand} /></View> : (
          <Text className="px-5 py-10 text-center font-sans text-[15px] text-ink2 dark:text-night-text2">Este viaje ya no está disponible.</Text>
        )}
      </View>
    );
  }

  const minsAgo = minutesSince(trip.startedAt);
  const est = estimateTrip(from, to);
  // La hora estimada guardada en el viaje manda (es la que usa el aviso por demora y cambia con "Sumar 15 min").
  const planned = trip.etaAt ? Math.max(1, Math.round((trip.etaAt - trip.startedAt) / 60_000)) : est.minutes;
  // Si ya pasó el estimado, queda "1 min" y la hora se corre.
  const total = Math.max(planned, minsAgo + 1);
  const etaMin = total - minsAgo;
  const arrival = clock(new Date(trip.startedAt + total * 60_000).toISOString());
  const progress = live ? Math.min(0.95, minsAgo / total) : 1;
  // Minutos desde la hora estimada (null si aún no pasa, si no hay ETA o si el viaje no está en ruta).
  const late = status === "route" && trip.etaAt && Date.now() > trip.etaAt ? minutesSince(trip.etaAt) : null;
  const gpsHint = isMine ? "Buscando tu GPS…" : isWatching ? "Sin señal GPS aún" : "Acompáñala para verla en vivo";

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-canvas dark:bg-night-bg">
      {header}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 12 }}>
        <LiveTripMap origin={from} destination={to} current={pos} alert={status === "alert"} height={240} progress={progress}
          overlay={<GpsBadge pos={pos} hint={gpsHint} approx={approxRoute} />} />

        {status === "alert" ? (
          <Card tone="alert">
            <View className="flex-row items-center gap-2">
              <ShieldAlert size={20} color={colors.badInk} />
              <Text className="flex-1 font-sansBold text-[15px] text-badInk">
                {isMine ? "Alerta activa: tu círculo recibió tu ubicación." : `${first || "Ella"} activó una alerta. Mantente atenta a su ubicación.`}
              </Text>
            </View>
          </Card>
        ) : null}

        {late != null && (isMine || late >= 15) ? (
          <Card tone="soft" className="border border-warnSoft dark:border-warn/40">
            <View className="flex-row items-start gap-2.5">
              <Hourglass size={19} color={colors.warnInk} style={{ marginTop: 1 }} />
              <View className="flex-1">
                <Text className="font-sansBold text-[15px] text-warnInk dark:text-[#FCD34D]">
                  {isMine
                    ? late >= 15 ? "Avisamos a tu círculo que aún no confirmas tu llegada." : "Ya pasó tu hora estimada de llegada."
                    : `${first || "Ella"} debía llegar hace ${late} min y aún no confirma su llegada.`}
                </Text>
                <Text className="mt-0.5 font-sans text-[13px] text-ink2 dark:text-night-text2">
                  {isMine
                    ? late >= 15 ? "Si estás bien, toca «Ya llegué» o suma tiempo si vas a tardar más." : `Si no confirmas, en ${15 - late} min avisaremos a quienes tienen activo el aviso de llegada.`
                    : ownerContact ? "Escríbele o llámala para saber cómo está." : "Mantente atenta a su ubicación."}
                </Text>
              </View>
            </View>
          </Card>
        ) : null}

        <RouteCard trip={trip} minsAgo={minsAgo} etaMin={Math.max(1, etaMin)} arrival={arrival} done={!live} est={est} />

        {isMine && live ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Voy a tardar más: sumar 15 minutos a mi hora de llegada"
            accessibilityHint="Corre la hora en la que avisamos a tu círculo si no confirmas" hitSlop={8}
            onPress={() => { tap(); app.extendTrip(15).catch(() => {}); }}
            className="min-h-[44px] flex-row items-center justify-center gap-1.5 self-center px-3 active:opacity-70">
            <Clock size={15} color={colors.brandInk} />
            <Text className="font-sansSemi text-[13.5px] text-brandInk dark:text-[#F9A8D4]">¿Vas a tardar más? Suma 15 min</Text>
          </Pressable>
        ) : null}

        {!isMine && live && battery ? <BatteryCard who={first || "ella"} battery={battery} /> : null}

        <CompanionsCard title={isMine ? "Te acompañan en este viaje" : "Quiénes la acompañan"} list={people} me={userId} loading={loadingPeople && !people.length} />

        {isMine && !pos ? (
          <Text className="px-1 text-center font-sans text-[12px] text-ink2 dark:text-night-text2">Mantén HERE abierta durante el viaje para compartir tu ubicación.</Text>
        ) : null}
      </ScrollView>

      {/* Barra de acciones */}
      {isMine || (live && remote?.ownerId !== userId) ? (
        <View style={{ paddingBottom: inTab ? 12 : Math.max(insets.bottom, 12) }}
          className="gap-2.5 border-t border-line bg-white px-5 pt-3 dark:border-night-line dark:bg-night-card">
          {isMine ? (
            <>
              <Button variant="ok" title="Ya llegué a mi destino" icon={ShieldCheck} onPress={() => setArrive(true)} />
              {status === "alert" ? (
                <Button variant="danger" title="Estoy bien, apagar alerta" onPress={() => setCancel(true)} />
              ) : (
                <Button variant="danger" title="Activar alerta" icon={ShieldAlert} onPress={confirmAlert}
                  accessibilityHint="Pide confirmación y avisa a tu círculo con tu ubicación" />
              )}
            </>
          ) : (
            <View className="flex-row items-center gap-2.5">
              <View className="flex-1">
                {isWatching ? (
                  <Button variant="outline" title="Dejar de acompañar" icon={LogOut} onPress={onToggleWatch} loading={busy} />
                ) : (
                  <Button title="Acompañar" icon={HeartHandshake} onPress={onToggleWatch} loading={busy} />
                )}
              </View>
              {ownerContact ? (
                <>
                  <IconAction icon={Phone} label={`Llamar a ${ownerContact.name}`} onPress={() => Linking.openURL(`tel:+${phone}`).catch(() => {})} />
                  <IconAction icon={MessageCircle} label={`Escribir a ${ownerContact.name} por WhatsApp`}
                    onPress={() => Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent("Hola, te estoy acompañando en tu viaje por HERE. ¿Todo bien? 💗")}`).catch(() => {})} />
                </>
              ) : null}
            </View>
          )}
        </View>
      ) : null}

      {isMine ? (
        <>
          <TripExperience visible={arrive} source="trip" plate={trip.plate} driverName={trip.driverName} platform={trip.platform} country={user.country}
            author={shortName(user.name)} onClose={finish /* la X termina el viaje sin reseña: no queda colgado como activo */}
            onPublish={async (e) => {
              // Primero la reseña: si falla, el viaje sigue abierto y la vista muestra el error.
              await app.addReview({ plate: trip.plate, driverId: trip.driverId, tripId: trip.id, type: e.type, stars: e.stars, text: e.text, tags: e.tags, anon: e.anon, platform: trip.platform, vehicleType: trip.vehicleType, driverName: trip.driverName, author: e.anon ? "" : shortName(user.name) });
              finish();
            }} />
          <Sheet visible={cancel} title="Apagar alerta" onClose={() => setCancel(false)}>
            <Text className="mb-4 font-sans text-[15px] text-ink2 dark:text-night-text2">Solo tú puedes apagarla. Usa tu rostro o huella.</Text>
            <BiometricButton title="Confirmar con biometría" reason="Apagar alerta" onSuccess={() => { app.setAlert(false); setCancel(false); }} />
          </Sheet>
        </>
      ) : null}
    </View>
  );
}
