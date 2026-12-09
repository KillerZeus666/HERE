import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Eye } from "lucide-react-native";
import { LiveTripMap } from "@/components/trips";
import { BackButton, Button, Card, Plate, PlatformChip, Screen } from "@/components/ui";
import { useApp } from "@/lib/store";
import { ago } from "@/lib/time";
import type { Position, Trip } from "@/lib/types";
import * as api from "@/services/api";

/**
 * Acompañar a otra usuaria: su ruta y su ubicación en vivo.
 * La posición solo llega si eres de su círculo o la acompañas (RLS de trip_positions / trip_locations).
 */
export default function FollowTrip() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { watching, toggleWatch, networkTrips } = useApp();
  const [trip, setTrip] = useState<(Trip & { status: string }) | null>(null);
  const [pos, setPos] = useState<Position | null>(null);
  const [loading, setLoading] = useState(true);
  const isWatching = !!id && watching.includes(id);
  const who = networkTrips.find((t) => t.id === id)?.who ?? "";

  useEffect(() => {
    if (!id) return;
    let alive = true;
    setLoading(true);
    Promise.all([api.fetchTrip(id), api.fetchTripPosition(id).catch(() => null)])
      .then(([t, p]) => { if (alive) { setTrip(t); setPos(p); } })
      .catch(() => { if (alive) setTrip(null); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [id, isWatching]); // al empezar a acompañar se vuelve a leer: la RLS ya deja ver la posición

  useEffect(() => {
    if (!id) return;
    return api.subscribeTripLocations(id, (p) => setPos((prev) => (!prev || p.at >= prev.at ? p : prev)));
  }, [id, isWatching]);

  const live = trip && (trip.status === "route" || trip.status === "alert");
  const alert = trip?.status === "alert";

  return (
    <Screen>
      <View className="px-5 pb-2 pt-2"><BackButton /></View>
      {loading ? <View className="items-center py-16"><ActivityIndicator color="#F051A5" /></View> : !trip ? (
        <Text className="px-5 py-10 text-center font-sans text-[15px] text-ink2 dark:text-night-text2">Este viaje ya no está disponible.</Text>
      ) : (
        <View className="gap-3 px-5">
          <Text className="font-display text-[26px] text-ink dark:text-night-text">{who ? `Viaje de ${who}` : "Viaje en curso"}</Text>
          <LiveTripMap origin={trip.fromCoords} destination={trip.toCoords} current={pos} alert={alert} />
          <Card tone={alert ? "alert" : "default"}>
            <Text className={`font-sansBold text-[13px] ${alert ? "text-badInk" : live ? "text-okInk" : "text-ink2 dark:text-night-text2"}`}>
              {alert ? "ALERTA ACTIVA" : live ? "En camino" : "Viaje terminado"}
            </Text>
            <Text className="mt-1 font-sans text-[14px] text-ink2 dark:text-night-text2">{trip.from} → {trip.to}</Text>
            <Text className="mt-1 font-sans text-[12px] text-ink2 dark:text-night-text2">
              {pos ? `Ubicación actualizada ${ago(new Date(pos.at).toISOString())}` : isWatching ? "Aún no comparte ubicación." : "Acompáñala para ver su ubicación en vivo."}
            </Text>
            <View className="mt-3 flex-row items-center gap-2">
              <Plate plate={trip.plate} />
              <PlatformChip platform={trip.platform} />
              <Text numberOfLines={1} className="flex-1 font-sansSemi text-[14px] text-ink dark:text-night-text">{trip.driverName}</Text>
            </View>
          </Card>
          {live && id ? (
            <Button variant={isWatching ? "ghost" : "primary"} icon={Eye} title={isWatching ? "Dejar de acompañar" : "Acompañar"} onPress={() => toggleWatch(id)} />
          ) : null}
        </View>
      )}
    </Screen>
  );
}
