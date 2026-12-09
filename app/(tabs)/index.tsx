import { useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, type ScrollViewInstance, type ViewStyle } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import { Bell, ChevronRight, Navigation, Plus } from "lucide-react-native";
import { AvatarEditorSheet } from "@/components/profile";
import { ActiveTripCard } from "@/components/trips";
import { Avatar, Card, Logo, Plate, SectionTitle, Tag, VerifiedBadge, VerifiedSeal } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";

/** Sombra del header al desplazarse (en línea: ver la nota de Segmented sobre shadow-* dinámico). */
const HEADER_SHADOW: ViewStyle = { shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 3 };
const VIVID = "#E91E8C";

/** Inicio: header fijo, saludo, mi viaje en curso, viajes activos de la red y actividad reciente. */
export default function Home() {
  const { user, trip, watching, toggleWatch, networkTrips: trips, activity } = useApp();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme().colorScheme === "dark";
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const activityY = useRef(0);

  const first = user.name.split(" ")[0];
  const alertTrip = trips.find((t) => t.status === "alert");
  const n = trips.length;
  // Campana: punto rojo si alguien de tu red tiene una alerta; al tocarla abre ese viaje o la actividad reciente.
  const openBell = () => {
    if (alertTrip) router.push({ pathname: "/trip/[id]", params: { id: alertTrip.id } });
    else scroll.current?.scrollTo({ y: activityY.current, animated: true });
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-night-bg">
      {/* Header fijo fuera del ScrollView */}
      <View style={[{ paddingTop: insets.top }, scrolled ? HEADER_SHADOW : null]}
        className={`z-10 border-b bg-white dark:bg-night-card ${scrolled ? "border-line dark:border-night-line" : "border-transparent"}`}>
        <View className="h-14 flex-row items-center gap-2 px-5">
          <Logo size={20} />
          {user.verified ? <View className="ml-1"><VerifiedBadge /></View> : null}
          <View className="flex-1" />
          <Pressable accessibilityRole="button" onPress={openBell} hitSlop={6}
            accessibilityLabel={alertTrip ? `Notificaciones: ${alertTrip.who} tiene una alerta activa` : "Notificaciones: ver actividad reciente"}
            className="h-11 w-11 items-center justify-center rounded-full active:opacity-70">
            <Bell size={22} color={dark ? colors.night.text : colors.ink} />
            {alertTrip ? <View className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-bad dark:border-night-card" /> : null}
          </Pressable>
          <Avatar name={user.name} uri={user.avatarUrl} size={36} verified={user.verified} ring accessibilityLabel="Editar foto o avatar" onPress={() => setEditingAvatar(true)} />
        </View>
      </View>

      <ScrollView ref={scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}
        scrollEventThrottle={16} onScroll={(e) => { const s = e.nativeEvent.contentOffset.y > 4; if (s !== scrolled) setScrolled(s); }}>
        {/* Saludo */}
        <View className="px-5 pt-5">
          <View className="flex-row items-center gap-2">
            <Text accessibilityRole="header" className="font-display text-[26px] text-ink dark:text-night-text">Hola, {first}</Text>
            {user.verified ? <VerifiedSeal size={20} /> : null}
          </View>
          <View className="mt-1 flex-row items-center gap-1.5">
            <View className={`h-2 w-2 rounded-full ${n ? "bg-ok" : "bg-muted"}`} />
            <Text className={`font-sansSemi text-[14px] ${n ? "text-okInk dark:text-ok" : "text-ink2 dark:text-night-text2"}`}>
              {n === 0 ? "Nadie de tu red en ruta ahora" : n === 1 ? "1 amiga en ruta ahora" : `${n} amigas en ruta ahora`} · {COUNTRIES[user.country].name}
            </Text>
          </View>
        </View>

        {/* Mi viaje: banner oscuro si está en curso; si no, compartir uno */}
        <View className="px-5">
          {trip ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Tu viaje está en curso, placa ${trip.plate}, hacia ${trip.to}. Ver seguimiento`}
              onPress={() => router.push("/(tabs)/trip")}
              className="mt-4 flex-row items-center gap-3 rounded-card bg-[#111827] p-4 active:opacity-90">
              <View style={{ backgroundColor: VIVID }} className="h-12 w-12 items-center justify-center rounded-full">
                <Navigation size={22} color="#fff" fill="#fff" />
              </View>
              <View className="flex-1">
                <Text className="font-sansBold text-[17px] text-white">Tu viaje está en curso</Text>
                <Text numberOfLines={1} className="mt-0.5 font-sans text-[14px] text-[#D1D5DB]">{trip.plate} · hacia {trip.to}</Text>
              </View>
              <ChevronRight size={22} color="#fff" />
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Compartir un viaje" onPress={() => router.push("/trip/share")}
              className="mt-4 flex-row items-center gap-3 rounded-card bg-brand p-5 active:opacity-90">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-white/20"><Plus size={26} color="#fff" /></View>
              <View className="flex-1">
                <Text className="font-sansBold text-[18px] text-white">Compartir un viaje</Text>
                <Text className="font-sans text-[14px] text-white">Pega el enlace de Uber, DiDi o InDrive</Text>
              </View>
            </Pressable>
          )}
        </View>

        <SectionTitle title="Viajes activos en la red" right={<Text className="font-sansSemi text-[13px] text-brandInk dark:text-pink300">{n} {n === 1 ? "viaje" : "viajes"}</Text>} />
        <View className="px-5">
          {trips.map((t) => <ActiveTripCard key={t.id} trip={t} watching={watching.includes(t.id)} onWatch={() => toggleWatch(t.id)} onOpen={() => router.push({ pathname: "/trip/[id]", params: { id: t.id } })} />)}
          {!n ? <Text className="py-4 text-center font-sans text-[14px] text-ink2 dark:text-night-text2">Nadie de tu red está viajando ahora.</Text> : null}
        </View>

        <View onLayout={(e) => { activityY.current = e.nativeEvent.layout.y; }}>
          <SectionTitle title="Actividad reciente" />
        </View>
        <View className="px-5">
          {!activity.length ? <Text className="py-4 text-center font-sans text-[14px] text-ink2 dark:text-night-text2">Aún no hay testimonios en tu país.</Text> : null}
          {activity.map((a) => (
            <Card key={a.id} tone={a.kind === "rep" ? "alert" : "default"} className="mb-3" accessibilityLabel={`${a.kind === "rep" ? "Reporte" : "Recomendación"} sobre la placa ${a.plate}: ${a.quote}`} onPress={() => router.push(`/driver/${a.plate}`)}>
              <View className="flex-row items-center justify-between"><Plate plate={a.plate} size="sm" /><Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">{a.when}</Text></View>
              <Text className="mt-2 font-sans text-[15px] leading-[22px] text-ink dark:text-night-text">“{a.quote}”</Text>
              <View className="mt-2 flex-row items-center justify-between"><Tag label={a.tag} /><Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">{a.who ?? "Anónima"}</Text></View>
            </Card>
          ))}
        </View>
      </ScrollView>
      <AvatarEditorSheet visible={editingAvatar} onClose={() => setEditingAvatar(false)} />
    </View>
  );
}
