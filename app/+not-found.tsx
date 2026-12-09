import { Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { MapPinOff } from "lucide-react-native";
import { Button, Logo, Screen } from "@/components/ui";
import { colors } from "@/lib/theme";

/** 404: una ruta que no existe (enlace viejo o mal escrito). "/" decide a dónde ir según la sesión. */
export default function NotFound() {
  return (
    <Screen scroll={false} className="justify-between px-6 pb-6" edges={["top", "bottom"]}>
      <Stack.Screen options={{ title: "No encontrada" }} />
      <View className="items-center pt-2"><Logo size={20} /></View>
      <View className="items-center">
        <View className="h-24 w-24 items-center justify-center rounded-full bg-pink100 dark:bg-night-card">
          <MapPinOff size={44} color={colors.brandInk} accessibilityElementsHidden importantForAccessibility="no" />
        </View>
        <Text accessibilityRole="header" className="mt-6 font-display text-[28px] text-ink dark:text-night-text">Esta ruta no existe</Text>
        <Text className="mt-2 text-center font-sans text-[16px] leading-[23px] text-ink2 dark:text-night-text2">
          Parece que el enlace está roto o la página se movió. Tranquila: tu cuenta y tus viajes siguen a salvo.
        </Text>
      </View>
      <Button title="Volver al inicio" accessibilityHint="Te lleva a la pantalla principal" onPress={() => router.replace("/")} />
    </Screen>
  );
}
