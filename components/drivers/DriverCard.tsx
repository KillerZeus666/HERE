import { Text, View } from "react-native";
import { AlertTriangle, Star } from "lucide-react-native";
import { Card, Plate, PlatformChip } from "@/components/ui";
import { VehicleArt } from "./VehicleArt";
import { fmtRating, rating, totalReviews } from "@/lib/rating";
import { colors } from "@/lib/theme";
import type { Driver } from "@/lib/types";

export function DriverCard({ driver, onPress }: { driver: Driver; onPress?: () => void }) {
  const flagged = driver.alerts >= 3;
  return (
    <Card onPress={onPress} accessibilityLabel={`Placa ${driver.plate}, ${driver.vehicle}${flagged ? `, ${driver.alerts} alertas` : ""}`} tone={flagged ? "alert" : "default"} className="mb-3 flex-row items-center gap-3">
      <View className="h-14 w-16 items-center justify-center rounded-2xl bg-canvas dark:bg-night-bg"><VehicleArt vehicle={driver.vehicle} moto={driver.type === "moto"} size={48} /></View>
      <View className="flex-1">
        <View className="flex-row items-center gap-2"><Plate plate={driver.plate} size="sm" /><PlatformChip platform={driver.platform} /></View>
        <Text numberOfLines={1} className="mt-1.5 font-sansBold text-[15px] text-ink dark:text-night-text">{driver.name}</Text>
        <Text numberOfLines={1} className="font-sans text-[13px] text-ink2 dark:text-night-text2">{driver.vehicle}</Text>
      </View>
      <View className="items-end">
        {flagged ? (
          <View className="flex-row items-center gap-1 rounded-full bg-badSoft px-2 py-1"><AlertTriangle size={12} color={colors.badInk} /><Text className="font-sansBold text-[12px] text-badInk">{driver.alerts}</Text></View>
        ) : (
          <View className="flex-row items-center gap-1"><Star size={14} color={colors.warn} fill={colors.warn} /><Text className="font-sansBold text-[15px] text-ink dark:text-night-text">{totalReviews(driver) ? fmtRating(rating(driver)) : "—"}</Text></View>
        )}
        <Text className="mt-0.5 font-sans text-[12px] text-ink2 dark:text-night-text2">{totalReviews(driver)} reseñas</Text>
      </View>
    </Card>
  );
}
