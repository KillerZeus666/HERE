import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { tap } from "@/lib/haptics";

type Variant = "primary" | "ok" | "ghost" | "outline" | "dark" | "danger";

const styles: Record<Variant, { box: string; text: string; icon: string }> = {
  primary: { box: "bg-brand", text: "text-white", icon: "#FFFFFF" },
  ok: { box: "bg-okInk", text: "text-white", icon: "#FFFFFF" },
  ghost: { box: "bg-canvas dark:bg-night-card", text: "text-ink dark:text-night-text", icon: "#1A161D" },
  outline: { box: "bg-white border border-line dark:bg-night-card dark:border-night-line", text: "text-ink dark:text-night-text", icon: "#1A161D" },
  dark: { box: "bg-ink dark:bg-night-text", text: "text-white dark:text-ink", icon: "#FFFFFF" },
  danger: { box: "bg-white border-2 border-bad dark:bg-night-card", text: "text-badInk", icon: "#B91C1C" },
};

interface Props {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: LucideIcon;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  /** Por defecto el lector de pantalla lee `title`; úsalo si el título solo no basta. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

/** Botón principal: 56 px de alto (zona del pulgar) y texto de 19 px en negrita. */
export function Button({ title, onPress, variant = "primary", icon: Icon, disabled, loading, className = "", accessibilityLabel, accessibilityHint }: Props) {
  const s = styles[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      disabled={disabled || loading}
      onPress={() => { tap(); onPress?.(); }}
      className={`min-h-[56px] flex-row items-center justify-center rounded-2xl px-5 active:opacity-85 ${s.box} ${disabled ? "opacity-40" : ""} ${className}`}
    >
      {loading ? <ActivityIndicator color={s.icon} /> : (
        <View className="flex-row items-center gap-2">
          {Icon ? <Icon size={22} color={s.icon} accessibilityElementsHidden importantForAccessibility="no" /> : null}
          <Text className={`font-sansBold text-[19px] ${s.text}`}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}
