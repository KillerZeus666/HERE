import { useMemo, useState } from "react";
import { Pressable, Text, View, type ViewStyle } from "react-native";
import { router } from "expo-router";
import { AlertTriangle, EyeOff, Star, ThumbsUp } from "lucide-react-native";
import { AvatarFace } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { tap } from "@/lib/haptics";
import { colors } from "@/lib/theme";
import type { Activity, CountryCode } from "@/lib/types";

type Filter = "all" | "rep" | "rec";
const FILTERS: [Filter, string][] = [["all", "Todo"], ["rep", "Alertas"], ["rec", "Recomendaciones"]];
const LIMIT = 6;

const EMPTY: Record<Filter, string> = {
  all: "Aún no hay testimonios en tu país.",
  rep: "Sin alertas recientes. ¡Buena señal!",
  rec: "Aún no hay recomendaciones recientes.",
};

/** Chips de filtro: el activo en tinta oscura con texto blanco (sin sombras dinámicas: ver nota en Segmented). */
function FilterChips({ value, onChange, counts }: { value: Filter; onChange: (f: Filter) => void; counts: Record<Filter, number> }) {
  return (
    <View accessibilityRole="tablist" className="mb-3 flex-row gap-2">
      {FILTERS.map(([k, label]) => {
        const on = k === value;
        return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${label}, ${counts[k]}`}
            onPress={() => { if (!on) { tap(); onChange(k); } }}
            className={`h-9 flex-row items-center gap-1.5 rounded-full px-3.5 active:opacity-80 ${on ? "bg-ink dark:bg-night-text" : "border border-line bg-white dark:border-night-line dark:bg-night-card"}`}>
            {k === "rep" ? <AlertTriangle size={13} color={on ? "#fff" : colors.badInk} /> : k === "rec" ? <ThumbsUp size={13} color={on ? "#fff" : colors.okInk} /> : null}
            <Text className={`font-sansSemi text-[13px] ${on ? "text-white dark:text-ink" : "text-ink dark:text-night-text"}`}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Sombra elevada sutil (en línea: ver la nota de Segmented sobre shadow-* dinámico). */
const CARD_SHADOW: ViewStyle = { shadowColor: "#7A2150", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.07, shadowRadius: 10, elevation: 2 };
const STAR = "#F59E0B";

/** Placa compacta estilo Colombia: franja amarilla con el país + número en negrita y tabular. */
function MiniPlate({ plate, country }: { plate: string; country: CountryCode }) {
  return (
    <View accessibilityLabel={`Placa ${plate}`} className="h-[26px] flex-row overflow-hidden rounded-[7px] border border-[#E5DCE2] bg-white">
      <View style={{ backgroundColor: "#FACC15" }} className="items-center justify-center px-1.5">
        <Text className="font-sansBold text-[8px] tracking-[0.5px] text-[#422006]">{COUNTRIES[country].tag}</Text>
      </View>
      <View className="justify-center px-2">
        <Text style={{ fontVariant: ["tabular-nums"], letterSpacing: 1.2 }} className="font-displaySemi text-[14px] text-[#111827]">{plate.replace(/-/g, " ")}</Text>
      </View>
    </View>
  );
}

function KindPill({ kind }: { kind: Activity["kind"] }) {
  const rep = kind === "rep";
  return (
    <View style={{ backgroundColor: rep ? "#FEE2E2" : "#DCFCE7" }} className="flex-row items-center gap-1 rounded-full px-2.5 py-[5px]">
      {rep ? <AlertTriangle size={12} color="#B91C1C" strokeWidth={2.5} /> : <ThumbsUp size={12} color="#15803D" strokeWidth={2.5} />}
      <Text style={{ color: rep ? "#B91C1C" : "#15803D" }} className="font-sansBold text-[12px]">{rep ? "Alerta" : "Recomienda"}</Text>
    </View>
  );
}

function ActivityCard({ a, driverName, country, myAvatar }: { a: Activity; driverName?: string; country: CountryCode; myAvatar?: string }) {
  const rep = a.kind === "rep";
  // Foto subida o avatar ilustrado de la autora; si es mía y la base aún no la trae, la de mi perfil. Sin foto: inicial.
  const avatar = a.who ? a.whoAvatar ?? (a.mine ? myAvatar : undefined) : undefined;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/driver/${a.plate}`)}
      accessibilityLabel={`${rep ? "Alerta" : "Recomendación"} sobre la placa ${a.plate}${driverName ? `, conductor ${driverName}` : ""}: ${a.quote}. ${a.who ?? "Anónima"}, ${a.when}`}
      style={CARD_SHADOW}
      className={`mb-3.5 rounded-[20px] border p-4 active:opacity-90 ${rep ? "border-[#FAD1E6] bg-[#FFF8FB] dark:border-bad/40 dark:bg-night-card" : "border-[#F1E6EC] bg-white dark:border-night-line dark:bg-night-card"}`}>
      {/* Fila 1: placa + conductor · estado */}
      <View className="flex-row items-center gap-2.5">
        <MiniPlate plate={a.plate} country={country} />
        <Text numberOfLines={1} className="flex-1 font-sansSemi text-[14px] text-[#1F2937] dark:text-night-text">{driverName || "Conductor"}</Text>
        <KindPill kind={a.kind} />
      </View>

      {/* Fila 2: cita */}
      <View className={`mt-3 rounded-[12px] p-3 ${rep ? "bg-[#FFF1F5] dark:bg-night-bg" : "bg-[#F9FAFB] dark:bg-night-bg"}`}>
        <Text numberOfLines={4} className="font-sans text-[15px] leading-[23px] text-[#1F2937] dark:text-night-text">
          <Text className="font-display text-[17px] text-brandInk dark:text-pink300">“</Text>{a.quote}<Text className="font-display text-[17px] text-brandInk dark:text-pink300">”</Text>
        </Text>
      </View>

      {/* Fila 3: autora · tiempo | motivo o estrellas */}
      <View className="mt-3 flex-row items-center gap-2">
        {a.who ? <AvatarFace name={a.who} uri={avatar} size={28} /> : (
          <View className="h-7 w-7 items-center justify-center rounded-full bg-[#E5E7EB] dark:bg-night-line"><EyeOff size={14} color="#6B7280" /></View>
        )}
        <Text numberOfLines={1} className="flex-1 font-sans text-[12.5px] text-[#6B7280] dark:text-night-text2">
          <Text className="font-sansSemi text-[#374151] dark:text-night-text">{a.who ?? "Anónima"}</Text>  ·  {a.when}
        </Text>
        {rep ? (
          <View className="max-w-[50%] flex-row items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-1">
            <AlertTriangle size={11} color="#B91C1C" strokeWidth={2.5} />
            <Text numberOfLines={1} className="shrink font-sansSemi text-[12px] text-[#B91C1C]">{a.tag}</Text>
          </View>
        ) : (
          <View className="flex-row gap-0.5" accessibilityLabel={`${a.stars ?? 5} de 5 estrellas`}>
            {[1, 2, 3, 4, 5].map((i) => {
              const on = i <= Math.round(a.stars ?? 5);
              return <Star key={i} size={14} color={on ? STAR : "#E5E7EB"} fill={on ? STAR : "#E5E7EB"} />;
            })}
          </View>
        )}
      </View>
    </Pressable>
  );
}

/** Actividad reciente de Inicio: filtros Todo / Alertas / Recomendaciones, máximo 6 por pestaña. */
export function RecentActivity({ items, country, driverNames, myAvatar }: { items: Activity[]; country: CountryCode; driverNames: Record<string, string>; myAvatar?: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  // `items` llega ordenado del más reciente al más antiguo.
  const lists = useMemo(() => ({
    all: items.slice(0, LIMIT),
    rep: items.filter((a) => a.kind === "rep").slice(0, LIMIT),
    rec: items.filter((a) => a.kind === "rec").slice(0, LIMIT),
  }), [items]);
  const list = lists[filter];
  const counts = { all: lists.all.length, rep: lists.rep.length, rec: lists.rec.length };

  return (
    <View>
      <FilterChips value={filter} onChange={setFilter} counts={counts} />
      {!list.length ? (
        <View className="items-center rounded-card border border-line bg-white px-4 py-6 dark:border-night-line dark:bg-night-card">
          <Text className="text-center font-sans text-[14px] text-ink2 dark:text-night-text2">{EMPTY[filter]}</Text>
        </View>
      ) : list.map((a) => <ActivityCard key={a.id} a={a} country={country} myAvatar={myAvatar} driverName={a.driverName ?? driverNames[a.driverId]} />)}
    </View>
  );
}
