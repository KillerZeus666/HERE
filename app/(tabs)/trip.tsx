import { Text, View } from "react-native";
import { router } from "expo-router";
import { Navigation } from "lucide-react-native";
import { TripDetail } from "@/components/trips";
import { Button, Screen, ScreenHeader } from "@/components/ui";
import { useApp } from "@/lib/store";

/** Mi viaje: sin viaje activo invita a compartir uno; con viaje, la vista de seguimiento de la dueña. */
export default function TripScreen() {
  const { trip } = useApp();

  if (!trip) return (
    <Screen>
      <ScreenHeader title="Mi viaje" subtitle="Comparte tu viaje y tu círculo te acompaña en tiempo real." />
      <View className="items-center px-5 py-10">
        <View className="h-20 w-20 items-center justify-center rounded-full bg-pink100"><Navigation size={36} color="#F051A5" /></View>
        <Text className="mt-4 font-sans text-[15px] text-ink2 dark:text-night-text2">No tienes un viaje activo.</Text>
        <View className="mt-6 w-full"><Button title="Compartir un viaje" onPress={() => router.push("/trip/share")} /></View>
      </View>
    </Screen>
  );

  return <TripDetail id={trip.id} inTab />;
}
