import { Pressable, Text, View } from "react-native";
import { tap } from "@/lib/haptics";

interface Props<T extends string> { options: [T, string][]; value: T; onChange: (v: T) => void }

export function Segmented<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <View className="flex-row rounded-xl bg-canvas p-1 dark:bg-night-bg">
      {options.map(([k, label]) => (
        <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: value === k }} onPress={() => { tap(); onChange(k); }}
          className={`min-h-[44px] flex-1 items-center justify-center rounded-[10px] ${value === k ? "bg-white shadow-sm dark:bg-night-card" : ""}`}>
          <Text className={`font-sansSemi text-[14px] ${value === k ? "text-ink dark:text-night-text" : "text-ink2"}`}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress?.(); }} className={`h-10 justify-center rounded-full px-4 ${active ? "bg-ink dark:bg-night-text" : "bg-canvas dark:bg-night-card"}`}>
      <Text className={`font-sansSemi text-[14px] ${active ? "text-white dark:text-ink" : "text-ink dark:text-night-text"}`}>{label}</Text>
    </Pressable>
  );
}
