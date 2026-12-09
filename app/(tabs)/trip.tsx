import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { Navigation, ShieldCheck } from "lucide-react-native";
import { BiometricButton } from "@/components/auth";
import { SOSButton, TripExperience, TripMonitor } from "@/components/trips";
import { Button, Card, Screen, ScreenHeader, Sheet } from "@/components/ui";
import { useApp } from "@/lib/store";

/** Viaje activo: monitoreo en vivo, SOS (mantener 2 s) y confirmación de llegada. */
export default function TripScreen() {
  const { trip, myPosition, setAlert, endTrip, addReview, user } = useApp();
  const [arrive, setArrive] = useState(false);
  const [cancel, setCancel] = useState(false);
  // Llegada segura: cierra el viaje (avisa al círculo) y vuelve al inicio.
  const finish = () => { setArrive(false); endTrip(); router.replace("/(tabs)"); };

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

  return (
    <Screen>
      <ScreenHeader title="Viaje en curso" subtitle={trip.alert ? "Tu círculo recibió tu ubicación en vivo." : "Te estamos acompañando."} />
      <View className="gap-3 px-5">
        <TripMonitor trip={trip} position={myPosition} />
        {trip.alert ? (
          <Card tone="alert">
            <Text className="font-sansBold text-[16px] text-badInk">Alerta activa</Text>
            <Text className="mt-1 font-sans text-[14px] text-ink2 dark:text-night-text2">Para apagarla, confirma que eres tú.</Text>
            <View className="mt-3"><Button variant="danger" title="Estoy bien, apagar alerta" onPress={() => setCancel(true)} /></View>
          </Card>
        ) : <SOSButton onTrigger={() => setAlert(true)} />}
        <Button variant="ok" title="Confirmar llegada segura" icon={ShieldCheck} onPress={() => setArrive(true)} />
      </View>
      <TripExperience visible={arrive} plate={trip.plate} driverName={trip.driverName} country={user.country}
        onClose={() => setArrive(false)}
        onPublish={async (e) => {
          // Primero la reseña: si falla, el viaje sigue abierto y la vista muestra el error.
          await addReview({ plate: trip.plate, driverId: trip.driverId, tripId: trip.id, type: e.type, stars: e.stars, text: e.text, tags: e.tags, anon: e.anon, platform: trip.platform, vehicleType: trip.vehicleType, driverName: trip.driverName, author: e.anon ? "" : user.name.split(" ")[0] });
          finish();
        }} />
      <Sheet visible={cancel} title="Apagar alerta" onClose={() => setCancel(false)}>
        <Text className="mb-4 font-sans text-[15px] text-ink2 dark:text-night-text2">Solo tú puedes apagarla. Usa tu rostro o huella.</Text>
        <BiometricButton title="Confirmar con biometría" reason="Apagar alerta" onSuccess={() => { setAlert(false); setCancel(false); }} />
      </Sheet>
    </Screen>
  );
}
