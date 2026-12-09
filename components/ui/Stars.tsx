import { Pressable, View } from "react-native";
import { Star } from "lucide-react-native";
import { colors } from "@/lib/theme";

export function Stars({ value, size = 14, onChange }: { value: number; size?: number; onChange?: (v: number) => void }) {
  return (
    <View className="flex-row" accessibilityLabel={`${value} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const on = i <= Math.round(value);
        const star = <Star size={size} color={on ? colors.warn : colors.muted} fill={on ? colors.warn : colors.muted} />;
        return onChange
          ? <Pressable key={i} onPress={() => onChange(i)} accessibilityRole="button" accessibilityState={{ selected: i === value }} accessibilityLabel={i === 1 ? "1 estrella" : `${i} estrellas`} className="h-12 w-12 items-center justify-center">{star}</Pressable>
          : <View key={i}>{star}</View>;
      })}
    </View>
  );
}
