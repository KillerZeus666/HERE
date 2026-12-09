import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { DriverCard, PlateSearch } from "@/components/drivers";
import { Chip, Screen, ScreenHeader } from "@/components/ui";
import { rating } from "@/lib/rating";
import { useApp } from "@/lib/store";

type Filter = "all" | "safe" | "alert" | "moto";

/** Buscador y reportes de placas. */
export default function Drivers() {
  const { drivers } = useApp();
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filter>("all");
  const list = useMemo(() => {
    const k = q.replace(/[^A-Z0-9 ]/gi, "").toUpperCase();
    return drivers
      .filter((d) => !k || d.plate.replace("-", "").includes(k.replace(/ /g, "")) || d.name.toUpperCase().includes(k))
      .filter((d) => f === "all" || (f === "safe" ? d.alerts < 3 && rating(d) >= 4.5 : f === "alert" ? d.alerts >= 3 : d.type === "moto"))
      .sort((a, b) => b.alerts - a.alerts || a.lastMin - b.lastMin);
  }, [drivers, q, f]);
  return (
    <Screen keyboardShouldPersistTaps="handled">
      <ScreenHeader title="Conductores" subtitle="Consulta una placa antes de subirte." />
      <View className="px-5"><PlateSearch value={q} onChange={setQ} /></View>
      <View className="flex-row gap-2 px-5 py-4">
        {([["all", "Todos"], ["safe", "Recomendados"], ["alert", "Con alertas"], ["moto", "Motos"]] as [Filter, string][]).map(([k, l]) => <Chip key={k} label={l} active={f === k} onPress={() => setF(k)} />)}
      </View>
      <View className="px-5">
        {list.map((d) => <DriverCard key={d.plate} driver={d} onPress={() => router.push(`/driver/${d.plate}`)} />)}
        {!list.length ? <Text className="py-10 text-center font-sans text-[15px] text-ink2 dark:text-night-text2">No encontramos esa placa. Si viajas con ese conductor, sé la primera en calificarlo.</Text> : null}
      </View>
    </Screen>
  );
}
