import { Pressable, Text, View, type ViewStyle } from "react-native";
import { tap } from "@/lib/haptics";

interface Props<T extends string> { options: [T, string][]; value: T; onChange: (v: T) => void }

/**
 * Sombra de la opción elegida como estilo en línea, no como `shadow-sm`:
 * esa clase define variables CSS y, si aparece después del primer render
 * (al tocar "Moto"), react-native-css-interop "actualiza" el componente y su
 * aviso de desarrollo falla con "Couldn't find a LinkingContext context".
 */
const SELECTED_SHADOW: ViewStyle = { shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 };

export function Segmented<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <View className="flex-row rounded-xl bg-canvas p-1 dark:bg-night-bg">
      {options.map(([k, label]) => (
        <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: value === k }} onPress={() => { tap(); onChange(k); }}
          style={value === k ? SELECTED_SHADOW : undefined}
          className={`min-h-[44px] flex-1 items-center justify-center rounded-[10px] ${value === k ? "bg-white dark:bg-night-card" : ""}`}>
          <Text className={`font-sansSemi text-[14px] ${value === k ? "text-ink dark:text-night-text" : "text-ink2 dark:text-night-text2"}`}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={() => { tap(); onPress?.(); }} className={`h-10 justify-center rounded-full px-4 ${active ? "bg-ink dark:bg-night-text" : "bg-canvas dark:bg-night-card"}`}>
      <Text className={`font-sansSemi text-[14px] ${active ? "text-white dark:text-ink" : "text-ink dark:text-night-text"}`}>{label}</Text>
    </Pressable>
  );
}
