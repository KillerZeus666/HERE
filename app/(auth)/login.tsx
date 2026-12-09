import { Text, View } from "react-native";
import { router } from "expo-router";
import { BiometricButton } from "@/components/auth";
import { Avatar, BackButton, Logo, Screen } from "@/components/ui";
import { useApp } from "@/lib/store";

export default function Login() {
  const { user, signIn } = useApp();
  return (
    <Screen scroll={false} className="justify-between px-6 pb-6" edges={["top", "bottom"]}>
      <View className="flex-row items-center justify-between"><BackButton /><Logo size={20} /></View>
      <View className="items-center">
        <Avatar name={user.name} uri={user.photoUri} size={96} verified />
        <Text className="mt-4 font-display text-[26px] text-ink dark:text-night-text">Hola, {user.name.split(" ")[0]}</Text>
        <Text className="mt-1 text-center font-sans text-[15px] text-ink2">Para proteger tu cuenta solo entras con tu rostro o tu huella. Nunca con códigos SMS.</Text>
      </View>
      <BiometricButton onSuccess={() => { signIn(); router.replace("/(tabs)"); }} />
    </Screen>
  );
}
