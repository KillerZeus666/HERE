import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View, type ViewStyle } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertTriangle, ChevronLeft, EyeOff, MessageSquareText, Plus, ShieldAlert, ShieldCheck, Sparkles, Star } from "lucide-react-native";
import { TripExperience } from "@/components/trips";
import { AvatarFace, goBack, VehicleIllustration, vehicleTypeOf, VerifiedSeal } from "@/components/ui";
import { tap } from "@/lib/haptics";
import { COUNTRIES, plateCheck, rawOf } from "@/lib/plates";
import { fmtRating, rating, totalReviews } from "@/lib/rating";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";
import type { CountryCode, PlatformName, Review, VehicleType } from "@/lib/types";

const VIVID = "#E91E8C";
const STAR = "#F59E0B";
const isToday = (ms: number) => new Date(ms).toDateString() === new Date().toDateString();

/** Sombras en línea (ver la nota de Segmented sobre shadow-* dinámico en NativeWind). */
const SOFT: ViewStyle = { shadowColor: "#7A2150", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 2 };
const TAB_ON: ViewStyle = { shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 3, elevation: 2 };

type Filter = "all" | "rec" | "rep";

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
  const [filter, setFilter] = useState<Filter>("all");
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

  const type: VehicleType = vehicleTypeOf(d?.plate ?? param, d?.type ?? mine?.vehicleType);
  const platform: PlatformName = d?.platform ?? mine?.platform ?? net?.platform ?? "Taxi";
  const tripName = mine?.driverName.trim() || undefined;
  const name = d && d.name !== "Sin nombre" ? d.name : tripName ?? "Conductor sin registro previo";
  const vehicle = d && !/sin registrar/i.test(d.vehicle) ? d.vehicle : "Vehículo reportado en viaje";
  const check = plateCheck(user.country, raw, type);
  const shown = check.full ? check.formatted : d?.plate ?? param ?? "";

  const dist = d?.dist ?? [0, 0, 0, 0, 0];
  const total = d ? totalReviews(d) : 0;
  const avg = d ? rating(d) : 0;
  const alerts = d?.alerts ?? 0;
  const trips = d ? Math.max(d.trips, mine || net ? 1 : 0) : mine || net ? 1 : 0;
  const newHere = !d || isToday(d.sinceAt);
  const fresh = total === 0 && alerts === 0;

  const list = useMemo(() => (d ? reviews.filter((r) => r.driverId === d.id) : []), [d, reviews]);
  const lists = useMemo(() => ({ all: list, rec: list.filter((r) => r.type === "rec"), rep: list.filter((r) => r.type === "rep") }), [list]);
  const shownList = lists[filter];

  const author = (() => { const [a, b] = user.name.trim().split(/\s+/); return b ? `${a} ${b[0]}.` : a ?? ""; })();

  const back = (
    <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={() => goBack()} hitSlop={6} style={SOFT}
      className="h-11 w-11 items-center justify-center rounded-full bg-white active:opacity-80 dark:bg-night-card">
      <ChevronLeft size={24} color={colors.ink} />
    </Pressable>
  );

  if (!d && looking && !mine && !net) return (
    <View style={{ paddingTop: insets.top + 8 }} className="flex-1 bg-canvas px-5 dark:bg-night-bg">
      {back}
      <ActivityIndicator className="mt-16" color={VIVID} />
    </View>
  );

  return (
    <View className="flex-1 bg-canvas dark:bg-night-bg">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}>
        {/* ── Cabecera: degradado, carro, placa, identidad y estado */}
        <LinearGradient colors={["#FFF0F7", "#FFFFFF"]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
          style={{ paddingTop: insets.top + 8, paddingBottom: 22, paddingHorizontal: 20 }}>
          <View className="flex-row">{back}</View>
          <View className="items-center">
            <VehicleIllustration type={type} variant="hero" width={240} />
            <View className="-mt-1"><HeroPlate plate={shown} country={user.country} moto={type === "moto"} /></View>

            <Text accessibilityRole="header" className="mt-4 text-center font-display text-[23px] leading-[29px] text-[#111827] dark:text-night-text">{name}</Text>
            <View className="mt-2 flex-row flex-wrap items-center justify-center gap-2">
              <View className="rounded-full bg-[#111827] px-3 py-1"><Text className="font-sansBold text-[12px] text-white">{platform}</Text></View>
              <Text className="font-sans text-[14px] text-[#4B5563] dark:text-night-text2">{vehicle}</Text>
            </View>
            <View className="mt-3.5"><StatusPill alerts={alerts} fresh={fresh} /></View>
          </View>
        </LinearGradient>

        {/* ── Métricas */}
        <View className="mt-2 px-5">
          <View style={SOFT} className="flex-row rounded-[20px] border border-[#F1E6EC] bg-white py-3.5 dark:border-night-line dark:bg-night-card">
            <Metric value={total ? fmtRating(avg) : "Nuevo"} label="calificación" icon={<Star size={17} color={STAR} fill={STAR} />} />
            <View className="my-1 w-px bg-[#F1E6EC] dark:bg-night-line" />
            <Metric value={String(trips)} label={trips === 1 ? "viaje" : "viajes"} />
            <View className="my-1 w-px bg-[#F1E6EC] dark:bg-night-line" />
            <Metric value={String(alerts)} label={alerts === 1 ? "alerta" : "alertas"} danger={alerts > 0}
              icon={<AlertTriangle size={17} color={alerts ? "#B91C1C" : "#9CA3AF"} />} />
          </View>
          <Text className="mt-2 text-center font-sans text-[12.5px] text-[#6B7280] dark:text-night-text2">
            {newHere ? "Primer viaje registrado hoy" : `En HERE desde ${d!.since}`}
          </Text>
        </View>

        {/* ── Distribución de calificaciones */}
        <View className="mt-4 px-5">
          <View style={SOFT} className="flex-row items-center gap-4 rounded-[20px] border border-[#F1E6EC] bg-white p-4 dark:border-night-line dark:bg-night-card">
            <View className="w-[92px] items-center">
              <Text className="font-display text-[42px] leading-[48px] text-[#111827] dark:text-night-text">{total ? fmtRating(avg) : "0,0"}</Text>
              <View className="flex-row gap-0.5" accessibilityLabel={`${fmtRating(avg)} de 5 estrellas`}>
                {[1, 2, 3, 4, 5].map((i) => {
                  const on = total > 0 && i <= Math.round(avg);
                  return <Star key={i} size={13} color={on ? STAR : "#E5E7EB"} fill={on ? STAR : "#E5E7EB"} />;
                })}
              </View>
              <Text className="mt-1 font-sans text-[12px] text-[#6B7280] dark:text-night-text2">{total} {total === 1 ? "calificación" : "calificaciones"}</Text>
            </View>
            <View className="flex-1 gap-2" accessibilityLabel={`Calificaciones: ${dist.map((c, i) => `${5 - i} estrellas, ${c}`).join("; ")}`}>
              {dist.map((c, i) => (
                <View key={i} className="flex-row items-center gap-2">
                  <Text className="w-3 text-right font-sansSemi text-[12px] text-[#4B5563] dark:text-night-text2">{5 - i}</Text>
                  <View className="h-2 flex-1 overflow-hidden rounded-full bg-[#F3F4F6] dark:bg-night-line">
                    <View style={{ width: `${total ? (c / total) * 100 : 0}%`, backgroundColor: VIVID }} className="h-full rounded-full" />
                  </View>
                  <Text className="w-6 text-right font-sans text-[12px] text-[#6B7280] dark:text-night-text2">{c}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        {/* ── Testimonios */}
        <View className="mt-7 px-5">
          <Text accessibilityRole="header" className="font-display text-[19px] text-[#111827] dark:text-night-text">Testimonios de la comunidad</Text>
          <SegmentedTabs value={filter} onChange={setFilter}
            options={[["all", "Todos", lists.all.length], ["rec", "Recomend.", lists.rec.length], ["rep", "Reportes", lists.rep.length]]} />
          {shownList.length ? shownList.map((r) => <ReviewCard key={r.id} r={r} myAvatar={user.avatarUrl} />) : <EmptyState filter={filter} fresh={fresh} />}
        </View>
      </ScrollView>

      {/* ── CTA fijo */}
      <View style={{ paddingBottom: Math.max(insets.bottom, 12) }} className="absolute bottom-0 left-0 right-0 border-t border-[#F1E6EC] bg-white px-5 pt-3 dark:border-night-line dark:bg-night-card">
        <Pressable accessibilityRole="button" accessibilityLabel="Agregar reporte o calificación" accessibilityHint={`Califica o reporta la placa ${shown}`}
          onPress={() => { tap(); setOpen(true); }} style={{ backgroundColor: VIVID }}
          className="min-h-[56px] flex-row items-center justify-center gap-2 rounded-2xl px-5 active:opacity-85">
          <Plus size={22} color="#fff" />
          <Text className="font-sansBold text-[18px] text-white">Agregar reporte o calificación</Text>
        </Pressable>
      </View>

      <TripExperience visible={open} source="driver" plate={shown} driverName={d && d.name !== "Sin nombre" ? d.name : tripName ?? ""}
        platform={platform} country={user.country} author={author} onClose={() => setOpen(false)}
        onPublish={async (e) => {
          // Si la placa no existía, addReview la registra (RPC ensure_driver) con la plataforma, tipo y nombre del viaje.
          await addReview({ plate: shown, type: e.type, stars: e.stars, text: e.text, tags: e.tags, anon: e.anon, author: e.anon ? "" : author,
            driverId: d?.id, tripId: mine?.id, platform, vehicleType: type, driverName: tripName });
          setOpen(false);
          void lookupDriver(raw);
        }} />
    </View>
  );
}

/** Placa protagonista estilo Colombia: franja amarilla vertical con el país + código en negrita espaciada. */
function HeroPlate({ plate, country, moto }: { plate: string; country: CountryCode; moto?: boolean }) {
  const tag = COUNTRIES[country].tag;
  return (
    <View accessibilityLabel={`Placa ${plate}`} style={{ shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 6, elevation: 3 }}
      className="h-[52px] flex-row overflow-hidden rounded-[12px] border border-[#D1D5DB] bg-white">
      <View style={{ backgroundColor: "#FACC15", width: 24 }} className="items-center justify-center">
        <Text style={{ transform: [{ rotate: "-90deg" }], width: 52 }} className="text-center font-sansBold text-[10px] tracking-[1px] text-[#422006]">
          {moto ? `${tag}·MOTO` : tag}
        </Text>
      </View>
      <View className="justify-center px-4">
        <Text style={{ letterSpacing: 3, fontVariant: ["tabular-nums"] }} className="font-display text-[28px] text-[#111827]">{plate.replace(/-/g, " ")}</Text>
      </View>
    </View>
  );
}

function StatusPill({ alerts, fresh }: { alerts: number; fresh: boolean }) {
  const s = alerts > 0
    ? { bg: "#FEE2E2", fg: "#B91C1C", Icon: ShieldAlert, label: `Con reportes de alerta (${alerts})` }
    : fresh
      ? { bg: "#FCE7F3", fg: "#9D174D", Icon: Sparkles, label: "Sin historial previo en HERE · Sé la primera en calificar" }
      : { bg: "#059669", fg: "#FFFFFF", Icon: ShieldCheck, label: "Recomendado · sin reportes de alerta" };
  return (
    <View accessibilityLabel={s.label} style={{ backgroundColor: s.bg }} className="max-w-[340px] flex-row items-center gap-1.5 rounded-full px-3.5 py-2">
      <s.Icon size={15} color={s.fg} strokeWidth={2.4} />
      <Text style={{ color: s.fg }} className="shrink font-sansBold text-[12.5px]">{s.label}</Text>
    </View>
  );
}

function Metric({ value, label, icon, danger }: { value: string; label: string; icon?: React.ReactNode; danger?: boolean }) {
  return (
    <View className="flex-1 items-center" accessible accessibilityLabel={`${value} ${label}`}>
      <View className="flex-row items-center gap-1">
        {icon}
        <Text className={`font-display text-[22px] ${danger ? "text-[#B91C1C]" : "text-[#111827] dark:text-night-text"}`}>{value}</Text>
      </View>
      <Text className="font-sans text-[12px] text-[#6B7280] dark:text-night-text2">{label}</Text>
    </View>
  );
}

/** Control segmentado: contenedor suave, opción activa blanca con sombra y texto en negrita. */
function SegmentedTabs({ value, onChange, options }: { value: Filter; onChange: (f: Filter) => void; options: [Filter, string, number][] }) {
  return (
    <View accessibilityRole="tablist" className="mb-4 mt-3 flex-row rounded-[14px] bg-[#F3F4F6] p-1 dark:bg-night-card">
      {options.map(([k, label, n]) => {
        const on = k === value;
        return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${label}, ${n}`}
            onPress={() => { if (!on) { tap(); onChange(k); } }}
            style={on ? TAB_ON : undefined}
            className={`h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-[10px] ${on ? "bg-white dark:bg-night-bg" : ""}`}>
            <Text numberOfLines={1} className={`text-[13.5px] ${on ? "font-sansBold text-[#111827] dark:text-night-text" : "font-sansSemi text-[#6B7280] dark:text-night-text2"}`}>{label}</Text>
            <View className={`min-w-[20px] items-center rounded-full px-1.5 py-[1px] ${on ? (k === "rep" && n ? "bg-[#FEE2E2]" : "bg-[#FCE7F3]") : "bg-[#E5E7EB] dark:bg-night-line"}`}>
              <Text className={`font-sansBold text-[11px] ${on ? (k === "rep" && n ? "text-[#B91C1C]" : "text-[#9D174D]") : "text-[#6B7280] dark:text-night-text2"}`}>{n}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Sombra muy sutil de las tarjetas de testimonio. */
const CARD: ViewStyle = { shadowColor: "#111827", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 1 };

/**
 * Testimonio en la ficha del conductor: autora (o Anónima) + fecha, píldora del tipo, estrellas,
 * el comentario completo y sus etiquetas. Solo cuentas verificadas pueden publicar (RLS de reviews),
 * así que toda autora con nombre lleva el sello.
 */
function ReviewCard({ r, myAvatar }: { r: Review; myAvatar?: string }) {
  const rep = r.type === "rep";
  const who = r.anon ? null : r.author || null;
  const avatar = who ? r.authorAvatar ?? (r.mine ? myAvatar : undefined) : undefined;
  const stars = Math.max(0, Math.min(5, Math.round(r.stars)));
  const kind = rep ? "Reporte" : "Recomendación";
  const label = `${kind} de ${who ?? "Anónima"}, ${r.date}.${stars ? ` ${stars} de 5 estrellas.` : ""} ${r.text}${r.tags.length ? `. Etiquetas: ${r.tags.join(", ")}` : ""}`;
  return (
    <View accessible accessibilityLabel={label} style={CARD}
      className={`mb-3 rounded-[20px] border bg-white p-4 dark:bg-night-card ${rep ? "border-[#F3E8EE] dark:border-bad/40" : "border-[#ECEEF2] dark:border-night-line"}`}>
      {/* Cabecera: autora + fecha · píldora del tipo */}
      <View className="flex-row items-center gap-3">
        <View>
          <View className="rounded-full border-2 border-[#FCE7F3] p-[1.5px] dark:border-night-line">
            {who ? <AvatarFace name={who} uri={avatar} size={38} /> : (
              <View className="h-[38px] w-[38px] items-center justify-center rounded-full bg-[#F3F4F6] dark:bg-night-bg"><EyeOff size={17} color="#6B7280" /></View>
            )}
          </View>
          {who ? <View className="absolute -bottom-0.5 -right-0.5 rounded-full bg-white p-[1.5px] dark:bg-night-card"><VerifiedSeal size={14} /></View> : null}
        </View>
        <View className="flex-1">
          <View className="flex-row items-center gap-1">
            <Text numberOfLines={1} className="shrink font-sansBold text-[15px] text-[#111827] dark:text-night-text">{who ?? "Anónima"}</Text>
            {who ? <VerifiedSeal size={14} /> : null}
          </View>
          <Text numberOfLines={1} className="mt-0.5 font-sans text-[12.5px] text-[#9CA3AF] dark:text-night-text2">{r.date}</Text>
        </View>
        <View style={{ backgroundColor: rep ? "#FEE2E2" : "#D1FAE5", borderRadius: 999 }} className="px-3 py-1.5">
          <Text style={{ color: rep ? "#B91C1C" : "#065F46" }} className="font-sansBold text-[12px]">{kind}</Text>
        </View>
      </View>

      {stars ? (
        <View className="mt-3 flex-row gap-1">
          {[1, 2, 3, 4, 5].map((i) => {
            const on = i <= stars;
            return <Star key={i} size={17} color={on ? STAR : "#E5E7EB"} fill={on ? STAR : "#E5E7EB"} />;
          })}
        </View>
      ) : null}

      {r.text ? <Text className="mt-2.5 font-sans text-[15px] leading-[23px] text-[#1F2937] dark:text-night-text">{r.text}</Text> : null}

      {r.tags.length ? (
        <View className="mt-3 flex-row flex-wrap gap-2">
          {r.tags.map((t, i) => (
            <View key={`${i}-${t}`} style={{ backgroundColor: rep ? "#FEE2E2" : "#FCE7F3", borderRadius: 999 }} className="px-2.5 py-1">
              <Text style={{ color: rep ? "#991B1B" : "#9D174D" }} className="font-sansSemi text-[12px]">{t}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function EmptyState({ filter, fresh }: { filter: Filter; fresh: boolean }) {
  const text = fresh && filter === "all"
    ? { title: "Aún no hay testimonios", body: "Esta placa es nueva en HERE. Tu experiencia ayuda a otras mujeres a viajar seguras." }
    : filter === "rep"
      ? { title: "Sin reportes de alerta para este vehículo", body: "Nadie ha reportado situaciones de riesgo con esta placa." }
      : filter === "rec"
        ? { title: "Aún no hay recomendaciones", body: "Si tu viaje fue bueno, cuéntalo y recomiéndalo." }
        : { title: "Aún no hay testimonios", body: "Sé la primera en contar cómo fue tu viaje." };
  const Icon = filter === "rep" ? ShieldCheck : MessageSquareText;
  return (
    <View className="items-center rounded-[20px] border border-dashed border-[#F1D5E4] bg-white px-6 py-8 dark:border-night-line dark:bg-night-card">
      <View className={`h-12 w-12 items-center justify-center rounded-full ${filter === "rep" ? "bg-[#DCFCE7]" : "bg-[#FCE7F3]"}`}>
        <Icon size={22} color={filter === "rep" ? "#15803D" : "#9D174D"} />
      </View>
      <Text className="mt-3 text-center font-sansBold text-[15px] text-[#111827] dark:text-night-text">{text.title}</Text>
      <Text className="mt-1 text-center font-sans text-[13px] leading-[19px] text-[#6B7280] dark:text-night-text2">{text.body}</Text>
    </View>
  );
}
