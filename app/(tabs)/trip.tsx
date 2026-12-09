import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { Navigation, ShieldCheck } from "lucide-react-native";
import { BiometricButton } from "@/components/auth";
import { ArrivalConfirm, SOSButton, TripMonitor } from "@/components/trips";
import { Button, Card, Screen, ScreenHeader, Sheet } from "@/components/ui";
import { useApp } from "@/lib/store";

/** Viaje activo: monitoreo en vivo, SOS (mantener 2 s) y confirmación de llegada. */
export default function TripScreen() {
  const { trip, setAlert, endTrip, addReview, user } = useApp();
  const [arrive, setArrive] = useState(false);
  const [cancel, setCancel] = useState(false);

  if (!trip) return (
    <Screen>
      <ScreenHeader title="Mi viaje" subtitle="Comparte tu viaje y tu círculo te acompaña en tiempo real." />
      <View className="items-center px-5 py-10">
        <View className="h-20 w-20 items-center justify-center rounded-full bg-pink100"><Navigation size={36} color="#F051A5" /></View>
        <Text className="mt-4 font-sans text-[15px] text-ink2">No tienes un viaje activo.</Text>
        <View className="mt-6 w-full"><Button title="Compartir un viaje" onPress={() => router.push("/trip/share")} /></View>
      </View>
    </Screen>
  );

  return (
    <Screen>
      <ScreenHeader title="Viaje en curso" subtitle={trip.alert ? "Tu círculo recibió tu ubicación en vivo." : "Te estamos acompañando."} />
      <View className="gap-3 px-5">
        <TripMonitor trip={trip} />
        {trip.alert ? (
          <Card tone="alert">
            <Text className="font-sansBold text-[16px] text-badInk">Alerta activa</Text>
            <Text className="mt-1 font-sans text-[14px] text-ink2">Para apagarla, confirma que eres tú.</Text>
            <View className="mt-3"><Button variant="danger" title="Estoy bien, apagar alerta" onPress={() => setCancel(true)} /></View>
          </Card>
        ) : <SOSButton onTrigger={() => setAlert(true)} />}
        <Button variant="ok" title="Confirmar llegada segura" icon={ShieldCheck} onPress={() => setArrive(true)} />
      </View>
      <ArrivalConfirm visible={arrive} plate={trip.plate} onClose={() => setArrive(false)} onDone={(stars) => {
        setArrive(false);
        const t = endTrip();
        if (t) addReview({ plate: t.plate, driverId: t.driverId, tripId: t.id, type: stars >= 3 ? "rec" : "rep", author: user.name.split(" ")[0], anon: false, stars, text: "Llegué bien.", tags: [] }).catch(() => {});
        router.replace("/(tabs)");
      }} />
      <Sheet visible={cancel} title="Apagar alerta" onClose={() => setCancel(false)}>
        <Text className="mb-4 font-sans text-[15px] text-ink2">Solo tú puedes apagarla. Usa tu rostro o huella.</Text>
        <BiometricButton title="Confirmar con biometría" reason="Apagar alerta" onSuccess={() => { setAlert(false); setCancel(false); }} />
      </Sheet>
    </Screen>
  );
}
