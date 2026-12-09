import { Image, Pressable, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { VerifiedSeal } from "./Badge";

interface Props { name: string; uri?: string; size?: number; verified?: boolean; onPress?: () => void }

/** Avatar con marco degradado y sello cuando la cuenta está verificada. */
export function Avatar({ name, uri, size = 40, verified, onPress }: Props) {
  const face = (
    <View style={{ width: size, height: size, borderRadius: size / 2 }} className="items-center justify-center overflow-hidden bg-pink100">
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} /> : <Text style={{ fontSize: size * 0.4 }} className="font-display text-ink">{name[0]}</Text>}
    </View>
  );
  const body = verified ? (
    <View>
      <LinearGradient colors={["#C21A72", "#F051A5", "#F59AD2"]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ padding: 2.5, borderRadius: 999 }}>
        <View className="rounded-full bg-white p-[2px] dark:bg-night-card">{face}</View>
      </LinearGradient>
      {size >= 34 ? <View className="absolute -bottom-0.5 -right-1 rounded-full bg-white p-[1.5px]"><VerifiedSeal size={Math.max(14, Math.round(size * 0.3))} /></View> : null}
    </View>
  ) : face;
  if (!onPress) return body;
  return <Pressable accessibilityLabel={`Ver perfil de ${name}`} onPress={onPress} className="active:opacity-80">{body}</Pressable>;
}
