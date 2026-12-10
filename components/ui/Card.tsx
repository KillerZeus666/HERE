import { Pressable, View, type ViewProps } from "react-native";

interface Props extends ViewProps { className?: string; onPress?: () => void; tone?: "default" | "alert" | "warn" | "soft" }

const tones = {
  default: "bg-white border border-line dark:bg-night-card dark:border-night-line",
  alert: "bg-badFaint border border-badSoft dark:bg-night-card dark:border-bad/40",
  warn: "bg-warnSoft border border-warn/40 dark:bg-night-card dark:border-warn/40",
  soft: "bg-canvas dark:bg-night-card",
};

export function Card({ className = "", onPress, tone = "default", children, ...rest }: Props) {
  const cls = `rounded-card p-4 ${tones[tone]} ${className}`;
  if (onPress) return <Pressable accessibilityRole="button" onPress={onPress} className={cls + " active:opacity-90"} {...rest}>{children}</Pressable>;
  return <View className={cls} {...rest}>{children}</View>;
}
