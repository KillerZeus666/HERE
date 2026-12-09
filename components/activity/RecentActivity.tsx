import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { AlertTriangle, EyeOff, ThumbsUp } from "lucide-react-native";
import { AvatarFace, Card, Plate, Stars } from "@/components/ui";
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

function KindPill({ kind }: { kind: Activity["kind"] }) {
  const rep = kind === "rep";
  return (
    <View style={{ backgroundColor: rep ? "#FEE2E2" : "#D1FAE5" }} className="flex-row items-center gap-1 rounded-full px-2.5 py-1">
      {rep ? <AlertTriangle size={12} color="#B91C1C" /> : <ThumbsUp size={12} color="#047857" />}
      <Text style={{ color: rep ? "#B91C1C" : "#047857" }} className="font-sansBold text-[12px]">{rep ? "Alerta" : "Recomienda"}</Text>
    </View>
  );
}

function ActivityCard({ a, driverName, country }: { a: Activity; driverName?: string; country: CountryCode }) {
  const rep = a.kind === "rep";
  return (
    <Card className="mb-3" onPress={() => router.push(`/driver/${a.plate}`)}
      accessibilityLabel={`${rep ? "Alerta" : "Recomendación"} sobre la placa ${a.plate}${driverName ? `, conductor ${driverName}` : ""}: ${a.quote}. ${a.who ?? "Anónima"}, ${a.when}`}>
      {/* Placa, conductor y estado */}
      <View className="flex-row items-center gap-2.5">
        <Plate plate={a.plate} size="sm" country={country} />
        <Text numberOfLines={1} className="flex-1 font-sansSemi text-[14px] text-ink dark:text-night-text">{driverName || "Conductor"}</Text>
        <KindPill kind={a.kind} />
      </View>

      {/* Comentario */}
      <Text numberOfLines={4} className="mt-3 font-sans text-[15px] leading-[22px] text-ink dark:text-night-text">“{a.quote}”</Text>

      {/* Autora, tiempo y motivo o estrellas */}
      <View className="mt-3 flex-row items-center gap-2 border-t border-line pt-3 dark:border-night-line">
        {a.who ? <AvatarFace name={a.who} uri={a.whoAvatar} size={26} /> : (
          <View className="h-[26px] w-[26px] items-center justify-center rounded-full bg-canvas dark:bg-night-bg"><EyeOff size={13} color={colors.ink2} /></View>
        )}
        <Text numberOfLines={1} className="flex-1 font-sans text-[12px] text-ink2 dark:text-night-text2">
          <Text className="font-sansSemi text-ink dark:text-night-text">{a.who ?? "Anónima"}</Text> · {a.when}
        </Text>
        {rep ? (
          <View className="max-w-[48%] flex-row items-center gap-1 rounded-full bg-badSoft px-2.5 py-1">
            <AlertTriangle size={11} color="#B91C1C" />
            <Text numberOfLines={1} className="shrink font-sansSemi text-[12px] text-badInk">{a.tag}</Text>
          </View>
        ) : <Stars value={a.stars ?? 5} size={14} />}
      </View>
    </Card>
  );
}

/** Actividad reciente de Inicio: filtros Todo / Alertas / Recomendaciones, máximo 6 por pestaña. */
export function RecentActivity({ items, country, driverNames }: { items: Activity[]; country: CountryCode; driverNames: Record<string, string> }) {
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
      ) : list.map((a) => <ActivityCard key={a.id} a={a} country={country} driverName={a.driverName ?? driverNames[a.driverId]} />)}
    </View>
  );
}
