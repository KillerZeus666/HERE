import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Plus } from "lucide-react-native";
import { ActiveTripCard } from "@/components/trips";
import { Avatar, Card, Logo, Plate, Screen, SectionTitle, Tag } from "@/components/ui";
import { useApp } from "@/lib/store";

/** Inicio: viajes activos de la red + actividad reciente de placas. */
export default function Home() {
  const { user, trip, watching, toggleWatch, networkTrips: trips, activity } = useApp();

  return (
    <Screen>
      <View className="flex-row items-center justify-between px-5 pt-2">
        <Logo size={20} />
        <Avatar name={user.name} uri={user.photoUri} size={40} verified onPress={() => router.push("/(tabs)/profile")} />
      </View>
      <View className="px-5">
        <Text className="mt-5 font-display text-[26px] text-ink dark:text-night-text">Hola, {user.name.split(" ")[0]}</Text>
        <Pressable onPress={() => router.push(trip ? "/(tabs)/trip" : "/trip/share")} className="mt-4 flex-row items-center gap-3 rounded-card bg-brand p-5 active:opacity-90">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-white/20"><Plus size={26} color="#fff" /></View>
          <View className="flex-1">
            <Text className="font-sansBold text-[18px] text-white">{trip ? "Ver mi viaje en curso" : "Compartir un viaje"}</Text>
            <Text className="font-sans text-[14px] text-white/85">{trip ? `${trip.plate} · ${trip.to}` : "Pega el enlace de Uber, DiDi o InDrive"}</Text>
          </View>
        </Pressable>
      </View>
      <SectionTitle title="Viajes activos" />
      <View className="px-5">
        {trips.map((t) => <ActiveTripCard key={t.id} trip={t} watching={watching.includes(t.id)} onWatch={() => toggleWatch(t.id)} onOpen={() => router.push({ pathname: "/trip/[id]", params: { id: t.id } })} />)}
        {!trips.length ? <Text className="py-4 text-center font-sans text-[14px] text-ink2">Nadie de tu red está viajando ahora.</Text> : null}
      </View>
      <SectionTitle title="Actividad reciente" />
      <View className="px-5">
        {!activity.length ? <Text className="py-4 text-center font-sans text-[14px] text-ink2">Aún no hay testimonios en tu país.</Text> : null}
        {activity.map((a) => (
          <Card key={a.id} tone={a.kind === "rep" ? "alert" : "default"} className="mb-3" onPress={() => router.push(`/driver/${a.plate}`)}>
            <View className="flex-row items-center justify-between"><Plate plate={a.plate} size="sm" /><Text className="font-sans text-[12px] text-ink2">{a.when}</Text></View>
            <Text className="mt-2 font-sans text-[15px] leading-[22px] text-ink dark:text-night-text">“{a.quote}”</Text>
            <View className="mt-2 flex-row items-center justify-between"><Tag label={a.tag} /><Text className="font-sans text-[12px] text-ink2">{a.who ?? "Anónima"}</Text></View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
