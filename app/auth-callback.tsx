import { useEffect } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";

/** Destino del enlace del correo. El store lee el token y AuthGate redirige. */
export default function AuthCallback() {
  const { hasSession } = useApp();
  useEffect(() => {
    if (hasSession) return;
    const t = setTimeout(() => router.replace("/(auth)/welcome"), 10_000);
    return () => clearTimeout(t);
  }, [hasSession]);
  return (
    <View className="flex-1 items-center justify-center bg-canvas dark:bg-night-bg">
      <ActivityIndicator color={colors.brand} />
      <Text className="mt-3 font-sans text-[15px] text-ink2 dark:text-night-text2">Entrando…</Text>
    </View>
  );
}
