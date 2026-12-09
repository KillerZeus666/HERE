import { Text, View } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, LogoMark, Wordmark } from "@/components/ui";

export default function Welcome() {
  return (
    <LinearGradient colors={["#2A0E25", "#151118"]} style={{ flex: 1 }}>
      <SafeAreaView className="flex-1 justify-between px-6 pb-4">
        <View className="mt-20 items-center">
          <LogoMark size={88} />
          <View className="mt-4"><Wordmark size={44} dark /></View>
          <Text className="mt-4 text-center font-sans text-[17px] leading-[25px] text-night-text2">Cada viaje acompañado.{"\n"}Cada conductor, verificado por otras mujeres.</Text>
        </View>
        <View className="gap-3">
          <Button title="Crear mi cuenta" onPress={() => router.push("/(auth)/register")} />
          <Button title="Ya tengo cuenta" variant="ghost" onPress={() => router.push("/(auth)/login")} />
          <Text className="mt-1 text-center font-sans text-[12px] text-night-text2">Solo para mujeres verificadas con documento y rostro.</Text>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}
