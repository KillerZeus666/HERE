import { Image, Pressable, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { isAvatarCode } from "@/lib/avatars";
import { VerifiedSeal } from "./Badge";
import { IllustratedAvatar } from "./IllustratedAvatar";

interface Props {
  name: string;
  /** Foto (URL) o avatar ilustrado ("here-avatar:v1:…"). Sin valor: la inicial. */
  uri?: string;
  size?: number;
  verified?: boolean;
  /** Anillo rosa aunque la cuenta no esté verificada. */
  ring?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}

/** Cara sin marco: foto, avatar ilustrado o inicial. */
export function AvatarFace({ name, uri, size = 40 }: Pick<Props, "name" | "uri" | "size">) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2 }} className="items-center justify-center overflow-hidden bg-pink100">
      {isAvatarCode(uri) ? <IllustratedAvatar code={uri} size={size} />
        : uri ? <Image source={{ uri }} style={{ width: size, height: size }} />
        : <Text style={{ fontSize: size * 0.4 }} className="font-display text-ink">{(name || "?")[0]}</Text>}
    </View>
  );
}

/** Avatar con marco degradado y sello cuando la cuenta está verificada. */
export function Avatar({ name, uri, size = 40, verified, ring, onPress, accessibilityLabel }: Props) {
  const face = <AvatarFace name={name} uri={uri} size={size} />;
  const body = verified || ring ? (
    <View>
      <LinearGradient colors={["#C21A72", "#F051A5", "#F59AD2"]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ padding: 2.5, borderRadius: 999 }}>
        <View className="rounded-full bg-white p-[2px] dark:bg-night-card">{face}</View>
      </LinearGradient>
      {verified && size >= 34 ? <View className="absolute -bottom-0.5 -right-1 rounded-full bg-white p-[1.5px]"><VerifiedSeal size={Math.max(14, Math.round(size * 0.3))} /></View> : null}
    </View>
  ) : face;
  if (!onPress) return body;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? `Ver perfil de ${name}`} onPress={onPress} className="active:opacity-80">{body}</Pressable>;
}
