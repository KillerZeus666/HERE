import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View, type ViewStyle } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import { Bell, ChevronRight, Navigation, Plus } from "lucide-react-native";
import { RecentActivity } from "@/components/activity";
import { NotificationCenter } from "@/components/notifications";
import { AvatarEditorSheet } from "@/components/profile";
import { ActiveTripCard } from "@/components/trips";
import { Avatar, Logo, SectionTitle, VerifiedBadge, VerifiedSeal } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";

/** Sombra del header al desplazarse (en línea: ver la nota de Segmented sobre shadow-* dinámico). */
const HEADER_SHADOW: ViewStyle = { shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 3 };
const VIVID = "#E91E8C";

/** Inicio: header fijo, saludo, mi viaje en curso, viajes activos de la red y actividad reciente. */
export default function Home() {
  const { user, trip, watching, toggleWatch, networkTrips: trips, activity, drivers, unreadCount, refreshNetwork } = useApp();

  // Respaldo silencioso del tiempo real: con Inicio enfocada, cada 9 s se releen los viajes de la red y la bandeja.
  // Así un viaje nuevo de otra usuaria (o su llegada) aparece/desaparece aunque se pierda un evento de Realtime.
  useFocusEffect(useCallback(() => {
    refreshNetwork().catch(() => {});
    const t = setInterval(() => { refreshNetwork().catch(() => {}); }, 9_000);
    return () => clearInterval(t);
  }, [refreshNetwork]));
  const insets = useSafeAreaInsets();
  const dark = useColorScheme().colorScheme === "dark";
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // Nombre del conductor para la Actividad reciente si la base aún no lo trae en reviews_feed.
  const driverNames = useMemo(() => Object.fromEntries(drivers.map((d) => [d.id, d.name])), [drivers]);

  const first = user.name.split(" ")[0];
  const n = trips.length;

  return (
    <View className="flex-1 bg-canvas dark:bg-night-bg">
      {/* Header fijo fuera del ScrollView */}
      <View style={[{ paddingTop: insets.top }, scrolled ? HEADER_SHADOW : null]}
        className={`z-10 border-b bg-white dark:bg-night-card ${scrolled ? "border-line dark:border-night-line" : "border-transparent"}`}>
        <View className="h-14 flex-row items-center gap-2 px-5">
          <Logo size={20} />
          {user.verified ? <View className="ml-1"><VerifiedBadge /></View> : null}
          <View className="flex-1" />
          <Pressable accessibilityRole="button" onPress={() => setBellOpen(true)} hitSlop={6}
            accessibilityLabel={unreadCount ? `Notificaciones: ${unreadCount} sin leer` : "Notificaciones"}
            className="h-11 w-11 items-center justify-center rounded-full active:opacity-70">
            <Bell size={22} color={dark ? colors.night.text : colors.ink} />
            {unreadCount ? <View className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-bad dark:border-night-card" /> : null}
          </Pressable>
          <Avatar name={user.name} uri={user.avatarUrl} size={36} verified={user.verified} ring accessibilityLabel="Editar foto o avatar" onPress={() => setEditingAvatar(true)} />
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}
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
              onPress={() => router.push({ pathname: "/trip/[id]", params: { id: trip.id } })}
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

        <SectionTitle title="Actividad reciente" />
        <View className="px-5">
          <RecentActivity items={activity} country={user.country} driverNames={driverNames} myAvatar={user.avatarUrl} />
        </View>
      </ScrollView>
      <AvatarEditorSheet visible={editingAvatar} onClose={() => setEditingAvatar(false)} />
      <NotificationCenter visible={bellOpen} onClose={() => setBellOpen(false)} />
    </View>
  );
}
