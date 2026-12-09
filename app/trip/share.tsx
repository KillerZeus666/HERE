import { router } from "expo-router";
import { View } from "react-native";
import { ShareTripForm } from "@/components/trips";
import { Screen, ScreenHeader } from "@/components/ui";
import { useApp } from "@/lib/store";

export default function ShareTrip() {
  const { user, startTrip } = useApp();
  return (
    <Screen keyboardShouldPersistTaps="handled">
      <ScreenHeader back title="Compartir viaje" subtitle="Tu círculo verá la ruta y la placa en tiempo real." />
      <View className="px-5"><ShareTripForm country={user.country} onSubmit={(t) => { startTrip(t); router.replace("/(tabs)/trip"); }} /></View>
    </Screen>
  );
}
