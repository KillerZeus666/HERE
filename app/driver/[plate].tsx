import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertTriangle, CheckCircle2, Info, Plus, Star } from "lucide-react-native";
import { ReviewForm, ReviewList, VehicleArt } from "@/components/drivers";
import { BackButton, Button, Card, Plate, Screen, SectionTitle, Sheet, Stars, Tag } from "@/components/ui";
import { plateCheck, rawOf } from "@/lib/plates";
import { fmtRating, rating, totalReviews } from "@/lib/rating";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";
import type { PlatformName, VehicleType } from "@/lib/types";

const isToday = (ms: number) => new Date(ms).toDateString() === new Date().toDateString();

/**
 * Ficha del conductor por placa. Si la placa aún no está en `drivers` (placa nueva de un viaje),
 * usa los datos del viaje como respaldo; al calificarla se registra sola (RPC ensure_driver).
 */
export default function DriverDetail() {
  const { plate: param } = useLocalSearchParams<{ plate: string }>();
  const { drivers, reviews, trip, networkTrips, user, addReview, loadReviews, lookupDriver } = useApp();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [looking, setLooking] = useState(true);
  const raw = rawOf(param ?? "");

  const d = drivers.find((x) => rawOf(x.plate) === raw);
  const mine = trip && rawOf(trip.plate) === raw ? trip : null;
  const net = networkTrips.find((t) => rawOf(t.plate) === raw);

  // Siempre consulta la base: la lista local puede no tener aún una placa recién compartida.
  useEffect(() => {
    let alive = true;
    setLooking(true);
    lookupDriver(raw).catch(() => null).finally(() => { if (alive) setLooking(false); });
    return () => { alive = false; };
  }, [raw, lookupDriver]);
  const driverId = d?.id;
  useEffect(() => { if (driverId) loadReviews(driverId).catch(() => {}); }, [driverId, loadReviews]);

  const type: VehicleType = d?.type ?? mine?.vehicleType ?? "car";
  const platform: PlatformName = d?.platform ?? mine?.platform ?? net?.platform ?? "Taxi";
  const tripName = mine?.driverName.trim() || undefined;
  const name = d && d.name !== "Sin nombre" ? d.name : tripName ?? "Vehículo registrado en viaje";
  const check = plateCheck(user.country, raw, type);
  const shown = check.full ? check.formatted : d?.plate ?? param ?? "";

  const dist = d?.dist ?? [0, 0, 0, 0, 0];
  const total = d ? totalReviews(d) : 0;
  const avg = d ? rating(d) : 0;
  const alerts = d?.alerts ?? 0;
  const trips = d ? Math.max(d.trips, mine || net ? 1 : 0) : mine || net ? 1 : 0;
  const newHere = !d || isToday(d.sinceAt);
  const list = d ? reviews.filter((r) => r.driverId === d.id) : [];

  const status =
    alerts >= 3 ? { tone: "bad", label: `${alerts} reportes de alerta`, Icon: AlertTriangle }
    : alerts > 0 ? { tone: "warn", label: alerts === 1 ? "1 reporte de alerta" : `${alerts} reportes de alerta`, Icon: AlertTriangle }
    : total === 0 ? { tone: "info", label: "Sin historial previo en HERE · Sé la primera en calificar", Icon: Info }
    : avg >= 4 ? { tone: "ok", label: "Recomendado · sin reportes de alerta", Icon: CheckCircle2 }
    : { tone: "info", label: "Sin reportes de alerta", Icon: Info };
  const pill = {
    bad: ["bg-badSoft", "text-badInk", colors.badInk],
    warn: ["bg-warnSoft", "text-warnInk", colors.warnInk],
    ok: ["bg-okSoft", "text-okInk", colors.okInk],
    info: ["bg-white dark:bg-night-card", "text-ink2 dark:text-night-text2", colors.ink2],
  }[status.tone]!;

  const author = (() => { const [a, b] = user.name.trim().split(/\s+/); return b ? `${a} ${b[0]}.` : a ?? ""; })();

  if (!d && looking && !mine && !net) return (
    <Screen><View className="p-5"><BackButton /></View><ActivityIndicator className="mt-10" color={colors.brand} /></Screen>
  );

  return (
    <View className="flex-1 bg-canvas dark:bg-night-bg">
      <Screen edges={["top"]}>
        {/* Cabecera ilustrada */}
        <LinearGradient colors={["#FFF1F8", "#FBD0EB"]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ marginHorizontal: 20, marginTop: 8, borderRadius: 28, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20 }}>
          <BackButton />
          <View className="items-center">
            <VehicleArt vehicle={d?.vehicle ?? ""} moto={type === "moto"} size={140} />
            <View className="mt-2"><Plate plate={shown} size="lg" moto={type === "moto"} country={user.country} /></View>
          </View>
        </LinearGradient>

        {/* Identidad */}
        <View className="mt-4 items-center px-5">
          <Text accessibilityRole="header" className="text-center font-display text-[22px] text-ink dark:text-night-text">{name}</Text>
          <View className="mt-1.5 flex-row flex-wrap items-center justify-center gap-2">
            <View className="rounded-full bg-[#111827] px-3 py-1"><Text className="font-sansSemi text-[12px] text-white">{platform}</Text></View>
            {d && !/sin registrar/i.test(d.vehicle) ? <Text className="font-sans text-[14px] text-ink2 dark:text-night-text2">{d.vehicle}</Text> : null}
          </View>
          <View className={`mt-3 flex-row items-center gap-1.5 rounded-full border border-line px-3 py-1.5 dark:border-night-line ${pill[0]}`}>
            <status.Icon size={14} color={pill[2]} />
            <Text className={`shrink font-sansSemi text-[12px] ${pill[1]}`}>{status.label}</Text>
          </View>
        </View>

        {/* Métricas */}
        <View className="mt-5 px-5">
          <Card className="flex-row py-3">
            <Metric value={total ? fmtRating(avg) : "Nuevo"} label="calificación" icon={<Star size={16} color="#F5B700" fill="#F5B700" />} />
            <View className="w-px bg-line dark:bg-night-line" />
            <Metric value={String(trips)} label={trips === 1 ? "viaje" : "viajes"} />
            <View className="w-px bg-line dark:bg-night-line" />
            <Metric value={String(alerts)} label="alertas" icon={<AlertTriangle size={16} color={alerts ? colors.badInk : colors.ink2} />} danger={alerts >= 3} />
          </Card>
          <Text className="mt-2 text-center font-sans text-[12px] text-ink2 dark:text-night-text2">
            {newHere ? "Primer viaje reportado hoy" : `En HERE desde ${d!.since}`}
          </Text>
        </View>

        {/* Desglose de calificaciones */}
        <View className="mt-4 px-5">
          <Card className="flex-row items-center gap-4">
            <View className="w-24 items-center">
              <Text className="font-display text-[40px] text-ink dark:text-night-text">{total ? fmtRating(avg) : "0,0"}</Text>
              <Stars value={avg} size={12} />
              <Text className="mt-1 font-sans text-[12px] text-ink2 dark:text-night-text2">{total} {total === 1 ? "reseña" : "reseñas"}</Text>
            </View>
            <View className="flex-1 gap-1.5" accessibilityLabel={`Calificaciones: ${dist.map((c, i) => `${5 - i} estrellas, ${c}`).join("; ")}`}>
              {dist.map((c, i) => (
                <View key={i} className="flex-row items-center gap-2">
                  <Text className="w-3 font-sansSemi text-[12px] text-ink2 dark:text-night-text2">{5 - i}</Text>
                  <View className="h-2 flex-1 overflow-hidden rounded-full bg-line dark:bg-night-line">
                    <View style={{ width: `${total ? (c / total) * 100 : 0}%` }} className="h-full rounded-full bg-brand" />
                  </View>
                  <Text className="w-6 text-right font-sans text-[12px] text-ink2 dark:text-night-text2">{c}</Text>
                </View>
              ))}
            </View>
          </Card>
        </View>

        {d && Object.keys(d.tags).length ? <View className="mt-4 flex-row flex-wrap gap-1.5 px-5">{Object.entries(d.tags).sort((a, b) => b[1] - a[1]).map(([t, c]) => <Tag key={t} label={t} count={c} />)}</View> : null}
        <SectionTitle title="Testimonios" />
        <View className="px-5"><ReviewList reviews={list} /></View>
      </Screen>

      {/* CTA fijo */}
      <View style={{ paddingBottom: Math.max(insets.bottom, 12) }} className="absolute bottom-0 left-0 right-0 border-t border-line bg-white px-5 pt-3 dark:border-night-line dark:bg-night-card">
        <Button title="Agregar reporte o calificación" icon={Plus} accessibilityHint={`Califica o reporta la placa ${shown}`} onPress={() => setOpen(true)} />
      </View>

      <Sheet visible={open} title={`Calificar · ${shown}`} onClose={() => setOpen(false)}>
        <ReviewForm plate={shown} author={author} onSubmit={(r) => {
          addReview({ ...r, driverId: d?.id, tripId: mine?.id, platform, vehicleType: type, driverName: tripName })
            .then(() => { setOpen(false); return lookupDriver(raw); })
            .catch((e) => Alert.alert("No pudimos publicar", e?.message ?? "Intenta de nuevo."));
        }} />
      </Sheet>
    </View>
  );
}

function Metric({ value, label, icon, danger }: { value: string; label: string; icon?: React.ReactNode; danger?: boolean }) {
  return (
    <View className="flex-1 items-center" accessible accessibilityLabel={`${value} ${label}`}>
      <View className="flex-row items-center gap-1">
        {icon}
        <Text className={`font-display text-[22px] ${danger ? "text-badInk" : "text-ink dark:text-night-text"}`}>{value}</Text>
      </View>
      <Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">{label}</Text>
    </View>
  );
}
