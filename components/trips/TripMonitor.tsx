import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Card, Plate, PlatformChip } from "@/components/ui";
import { LiveTripMap } from "./LiveTripMap";
import { mmss } from "@/lib/rating";
import type { Position, Trip } from "@/lib/types";

/** Monitoreo en vivo del viaje propio: mapa real, cronómetro y datos del conductor. */
export function TripMonitor({ trip, position }: { trip: Trip; position?: Position | null }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSecs(Math.floor((Date.now() - trip.startedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [trip.startedAt]);
  return (
    <View>
      <LiveTripMap origin={trip.fromCoords} destination={trip.toCoords} current={position} alert={trip.alert} showsUserLocation={false} />
      <Card className="mt-3" tone={trip.alert ? "alert" : "default"}>
        <View className="flex-row items-center justify-between">
          <Text className="font-display text-[28px] text-ink dark:text-night-text">{mmss(secs)}</Text>
          <Text className={`font-sansBold text-[13px] ${trip.alert ? "text-badInk" : "text-okInk"}`}>{trip.alert ? "ALERTA ENVIADA" : "Tu círculo te acompaña"}</Text>
        </View>
        <Text className="mt-1 font-sans text-[14px] text-ink2 dark:text-night-text2">{trip.from} → {trip.to}</Text>
        {!position ? <Text className="mt-1 font-sans text-[12px] text-ink2 dark:text-night-text2">Buscando tu ubicación… Mantén HERE abierta durante el viaje.</Text> : null}
        <View className="mt-3 flex-row items-center gap-2">
          <Plate plate={trip.plate} />
          <PlatformChip platform={trip.platform} />
          <Text numberOfLines={1} className="flex-1 font-sansSemi text-[14px] text-ink dark:text-night-text">{trip.driverName}</Text>
        </View>
      </Card>
    </View>
  );
}
