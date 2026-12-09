import { Pressable, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { colors } from "@/lib/theme";

/**
 * Vuelve atrás solo si hay historial. Tras un router.replace (cerrar sesión,
 * bloqueo biométrico, AuthGate) no lo hay, y router.back() lanzaría
 * "GO_BACK was not handled": entonces va a `fallback` ("/" decide según la sesión).
 */
export function goBack(fallback: Href = "/") {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

export function BackButton({ onPress }: { onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={onPress ?? (() => goBack())} className="h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm active:opacity-80 dark:bg-night-card">
      <ChevronLeft size={24} color={colors.ink} />
    </Pressable>
  );
}

interface Props { title: string; subtitle?: string; back?: boolean; onBack?: () => void; right?: React.ReactNode }

export function ScreenHeader({ title, subtitle, back, onBack, right }: Props) {
  return (
    <View className="px-5 pb-2 pt-2">
      <View className="flex-row items-center justify-between">
        {back ? <BackButton onPress={onBack} /> : <View />}
        {right}
      </View>
      <Text className="mt-3 font-display text-[26px] text-ink dark:text-night-text">{title}</Text>
      {subtitle ? <Text className="mt-1 font-sans text-[15px] leading-[22px] text-ink2 dark:text-night-text2">{subtitle}</Text> : null}
    </View>
  );
}

export function SectionTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View className="mb-2.5 mt-6 flex-row items-baseline justify-between px-5">
      <Text className="font-display text-[17px] text-ink dark:text-night-text">{title}</Text>
      {right}
    </View>
  );
}
