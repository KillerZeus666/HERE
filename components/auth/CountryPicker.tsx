import { Pressable, Text, View } from "react-native";
import { Check } from "lucide-react-native";
import { COUNTRIES } from "@/lib/plates";
import { colors } from "@/lib/theme";
import type { CountryCode } from "@/lib/types";

export function CountryPicker({ value, onChange }: { value: CountryCode; onChange: (c: CountryCode) => void }) {
  return (
    <View className="gap-2">
      {(Object.keys(COUNTRIES) as CountryCode[]).map((cc) => {
        const on = cc === value;
        return (
          <Pressable key={cc} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${COUNTRIES[cc].name}, ${COUNTRIES[cc].dial}`} onPress={() => onChange(cc)} className={`min-h-[56px] flex-row items-center rounded-xl border px-4 ${on ? "border-brand bg-pink100/40" : "border-line bg-white dark:border-night-line dark:bg-night-card"}`}>
            <Text className="w-12 font-sansBold text-[13px] text-ink2 dark:text-night-text2">{COUNTRIES[cc].tag}</Text>
            <Text className="flex-1 font-sansSemi text-[16px] text-ink dark:text-night-text">{COUNTRIES[cc].name}</Text>
            <Text className="mr-2 font-sans text-[13px] text-ink2 dark:text-night-text2">{COUNTRIES[cc].dial}</Text>
            {on ? <Check size={20} color={colors.brand} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
