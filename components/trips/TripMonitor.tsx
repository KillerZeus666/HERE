import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Card, Plate, PlatformChip } from "@/components/ui";
import { TripMap } from "./TripMap";
import { mmss } from "@/lib/rating";
import type { Trip } from "@/lib/types";

/** Monitoreo en vivo del viaje propio: mapa, cronómetro y datos del conductor. */
export function TripMonitor({ trip }: { trip: Trip }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSecs(Math.floor((Date.now() - trip.startedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [trip.startedAt]);
  const progress = Math.min(0.95, secs / 1200);
  return (
    <View>
      <TripMap progress={progress} alert={trip.alert} />
      <Card className="mt-3" tone={trip.alert ? "alert" : "default"}>
        <View className="flex-row items-center justify-between">
          <Text className="font-display text-[28px] text-ink dark:text-night-text">{mmss(secs)}</Text>
          <Text className={`font-sansBold text-[13px] ${trip.alert ? "text-badInk" : "text-okInk"}`}>{trip.alert ? "ALERTA ENVIADA" : "Tu círculo te acompaña"}</Text>
        </View>
        <Text className="mt-1 font-sans text-[14px] text-ink2">{trip.from} → {trip.to}</Text>
        <View className="mt-3 flex-row items-center gap-2">
          <Plate plate={trip.plate} />
          <PlatformChip platform={trip.platform} />
          <Text numberOfLines={1} className="flex-1 font-sansSemi text-[14px] text-ink dark:text-night-text">{trip.driverName}</Text>
        </View>
      </Card>
    </View>
  );
}
