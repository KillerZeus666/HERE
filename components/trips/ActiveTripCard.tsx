import { Pressable, Text, View } from "react-native";
import { Eye } from "lucide-react-native";
import { Card, Plate, PlatformChip, StatusBadge } from "@/components/ui";
import type { NetworkTrip } from "@/lib/types";
import { colors } from "@/lib/theme";

export function ActiveTripCard({ trip, watching, onWatch, onOpen }: { trip: NetworkTrip; watching?: boolean; onWatch?: () => void; onOpen?: () => void }) {
  return (
    <Card className="mb-3" onPress={onOpen}>
      <View className="flex-row items-center justify-between">
        <Text className="font-sansBold text-[16px] text-ink dark:text-night-text">{trip.who}</Text>
        <StatusBadge status={trip.status} />
      </View>
      <Text className="mt-1 font-sans text-[14px] text-ink2 dark:text-night-text2">{trip.from} → {trip.to}</Text>
      <View className="mt-3 h-1.5 overflow-hidden rounded-full bg-line dark:bg-night-line">
        <View style={{ width: `${trip.progress * 100}%` }} className={`h-full rounded-full ${trip.status === "ok" ? "bg-ok" : "bg-brand"}`} />
      </View>
      <View className="mt-3 flex-row items-center gap-2">
        <Plate plate={trip.plate} size="sm" />
        <PlatformChip platform={trip.platform} />
        <Text className="flex-1 text-right font-sans text-[12px] text-ink2">{trip.left}</Text>
      </View>
      {trip.status === "route" && onWatch ? (
        <Pressable onPress={onWatch} className={`mt-3 min-h-[44px] flex-row items-center justify-center gap-2 rounded-xl ${watching ? "bg-pink100" : "bg-canvas dark:bg-night-bg"}`}>
          <Eye size={18} color={watching ? colors.brandInk : colors.ink} />
          <Text className={`font-sansSemi text-[14px] ${watching ? "text-brandInk" : "text-ink dark:text-night-text"}`}>{watching ? `Acompañando · ${trip.watch + 1}` : `Acompañar · ${trip.watch} la siguen`}</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}
