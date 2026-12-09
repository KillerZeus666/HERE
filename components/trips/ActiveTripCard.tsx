import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Car, Check, ChevronRight, HeartHandshake, MapPin, Star } from "lucide-react-native";
import { Avatar, AvatarFace, Card, Plate, VerifiedSeal } from "@/components/ui";
import { tap } from "@/lib/haptics";
import type { NetworkTrip, TripStatus } from "@/lib/types";
import { colors } from "@/lib/theme";

const STATUS: Record<TripStatus, { label: string; bg: string; dot: string; fg: string }> = {
  route: { label: "En ruta", bg: "#FEF3C7", dot: "#F59E0B", fg: "#92400E" },
  ok: { label: "Llegó bien", bg: "#D1FAE5", dot: "#10B981", fg: "#047857" },
  alert: { label: "Alerta", bg: "#FEE2E2", dot: "#EF4444", fg: "#B91C1C" },
};

function StatusPill({ status }: { status: TripStatus }) {
  const s = STATUS[status];
  return (
    <View style={{ backgroundColor: s.bg }} className="flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1">
      <View style={{ backgroundColor: s.dot }} className="h-2 w-2 rounded-full" />
      <Text style={{ color: s.fg }} className="font-sansBold text-[12px]">{s.label}</Text>
    </View>
  );
}

/** Barra de avance con el carro en la posición actual. */
function TripProgress({ progress, status }: { progress: number; status: TripStatus }) {
  const pct = `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%` as const;
  const tint = status === "alert" ? colors.bad : status === "ok" ? colors.ok : colors.brand;
  return (
    <View className="mt-4 h-8 justify-center px-3.5" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
      {/* El padding deja sitio al botón en los extremos; este contenedor interno mide igual que la barra. */}
      <View className="h-full justify-center">
        <View className="h-1.5 rounded-full bg-line dark:bg-night-line">
          <View style={{ width: pct, backgroundColor: tint }} className="h-full rounded-full" />
        </View>
        <View style={{ left: pct, marginLeft: -14, borderColor: tint }} className="absolute h-7 w-7 items-center justify-center rounded-full border-2 bg-white shadow-sm">
          <Car size={14} color={tint} />
        </View>
      </View>
    </View>
  );
}

const fmtRating = (r: number) => r.toFixed(1).replace(".", ",");

interface Props { trip: NetworkTrip; watching?: boolean; onWatch?: () => void; onOpen?: () => void }

export function ActiveTripCard({ trip, watching, onWatch, onOpen }: Props) {
  const done = trip.status === "ok";
  const total = trip.watch + (watching ? 1 : 0);
  const faces = trip.companions.slice(0, 3);
  const extra = total - faces.length;

  return (
    <Card className="mb-3" onPress={onOpen}>
      {/* Cabecera */}
      <View className="flex-row items-center gap-3">
        <Avatar name={trip.who} uri={trip.whoAvatar} size={44} ring verified={trip.whoVerified} />
        <View className="flex-1">
          <View className="flex-row items-center gap-1">
            <Text numberOfLines={1} className="shrink font-sansBold text-[16px] text-ink dark:text-night-text">{trip.who}</Text>
            {trip.whoVerified ? <VerifiedSeal size={15} /> : null}
          </View>
          <Text className="mt-0.5 font-sans text-[13px] text-ink2 dark:text-night-text2">{trip.left}</Text>
        </View>
        <StatusPill status={trip.status} />
      </View>

      {/* Ruta + ETA */}
      <View className="mt-4 flex-row items-stretch">
        <View className="w-4 items-center pt-[5px]">
          <View className="h-2 w-2 rounded-full bg-ink dark:bg-night-text" />
          <View className="my-1 w-px flex-1 bg-muted dark:bg-night-line" />
          <MapPin size={14} color={colors.brand} fill={colors.brand} stroke="#fff" />
        </View>
        <View className="ml-2 flex-1 justify-between gap-3">
          <Text numberOfLines={1} className="font-sans text-[14px] text-ink2 dark:text-night-text2">{trip.from}</Text>
          <Text numberOfLines={1} className="font-sansBold text-[16px] text-ink dark:text-night-text">{trip.to}</Text>
        </View>
        <View className="ml-3 items-end justify-center">
          {done ? (
            <>
              <Text className="font-sansBold text-[22px] text-okInk">Llegó</Text>
              <Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">a las {trip.eta}</Text>
            </>
          ) : (
            <>
              <Text className="font-sansBold text-[26px] leading-[30px] text-ink dark:text-night-text">{trip.etaMin} min</Text>
              <Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">llega {trip.arrival}</Text>
            </>
          )}
        </View>
      </View>

      <TripProgress progress={trip.progress} status={trip.status} />

      {/* Vehículo y conductor */}
      <View className="mt-3 flex-row flex-wrap items-center gap-2">
        <Plate plate={trip.plate} size="sm" />
        <View className="rounded-full bg-ink px-2.5 py-1 dark:bg-black"><Text className="font-sansSemi text-[12px] text-white">{trip.platform}</Text></View>
        <View className="flex-row items-center gap-0.5">
          <Star size={13} color="#F5B700" fill="#F5B700" />
          <Text className="font-sansSemi text-[13px] text-ink dark:text-night-text">{trip.rating == null ? "Nuevo" : fmtRating(trip.rating)}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ver conductor de la placa ${trip.plate}`}
          hitSlop={8}
          onPress={() => router.push(`/driver/${trip.plate}`)}
          className="ml-auto flex-row items-center active:opacity-70"
        >
          <Text className="font-sansSemi text-[13px] text-brandInk dark:text-brand">Ver conductor</Text>
          <ChevronRight size={16} color={colors.brand} />
        </Pressable>
      </View>

      {/* Acompañantes */}
      <View className="mt-4 flex-row items-center justify-between border-t border-line pt-3 dark:border-night-line">
        <View className="flex-1 flex-row items-center gap-2">
          {faces.length ? (
            <View className="flex-row">
              {faces.map((f, i) => (
                <View key={`${f.name}-${i}`} style={{ marginLeft: i ? -8 : 0, zIndex: 10 - i }} className="rounded-full border-2 border-white dark:border-night-card">
                  <AvatarFace name={f.name} uri={f.avatar} size={26} />
                </View>
              ))}
              {extra > 0 ? (
                <View style={{ marginLeft: -8 }} className="h-[30px] w-[30px] items-center justify-center rounded-full border-2 border-white bg-pink100 dark:border-night-card">
                  <Text className="font-sansBold text-[10px] text-brandInk">+{extra}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <Text className={`shrink text-[13px] ${total ? "font-sansBold text-ink dark:text-night-text" : "font-sans text-ink2 dark:text-night-text2"}`}>
            {total === 0 ? "Nadie la acompaña aún" : total === 1 ? "1 la acompaña" : `${total} la acompañan`}
          </Text>
        </View>
        {trip.status !== "ok" && onWatch ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: !!watching }}
            onPress={() => { tap(); onWatch(); }}
            className={`ml-2 h-10 flex-row items-center gap-1.5 rounded-full px-4 active:opacity-85 ${watching ? "border border-brand bg-pink100" : "bg-brand"}`}
          >
            {watching ? <Check size={16} color={colors.brandInk} /> : <HeartHandshake size={16} color="#fff" />}
            <Text className={`font-sansBold text-[14px] ${watching ? "text-brandInk" : "text-white"}`}>{watching ? "Acompañando" : "Acompañar"}</Text>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}
