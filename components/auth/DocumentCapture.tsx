import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { CameraView } from "expo-camera";
import { CheckCircle2, IdCard } from "lucide-react-native";
import { colors } from "@/lib/theme";
import { useCapture } from "./useCapture";

/**
 * Captura de documento (frente / reverso) con la cámara trasera.
 * La foto va al bucket privado verification-docs y se revisa a mano desde el panel.
 */
export function DocumentCapture({ side, done, onCapture }: { side: "front" | "back"; done: boolean; onCapture: (base64: string) => void }) {
  const { cam, live, busy, error, open, shoot } = useCapture(onCapture);
  if (live) return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Tomar la foto del ${side === "front" ? "frente" : "reverso"} del documento`} onPress={shoot} className="h-[180px] overflow-hidden rounded-card border-2 border-brand">
      <CameraView ref={cam} facing="back" style={{ flex: 1 }} />
      <View className="absolute bottom-0 left-0 right-0 items-center bg-black/40 py-2">
        {busy ? <ActivityIndicator color="#fff" /> : <Text className="font-sansBold text-[14px] text-white">Toca para tomar la foto</Text>}
      </View>
    </Pressable>
  );
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={done ? `Repetir la foto del ${side === "front" ? "frente" : "reverso"} del documento` : `Abrir la cámara para el ${side === "front" ? "frente" : "reverso"} del documento`} accessibilityState={{ checked: done }} onPress={open} className={`h-[180px] items-center justify-center rounded-card border-2 border-dashed ${done ? "border-ok bg-okSoft" : "border-pink300 bg-pink100/40"}`}>
        {done ? <CheckCircle2 size={40} color={colors.ok} /> : <IdCard size={40} color={colors.brand} />}
        <Text className="mt-2 font-sansBold text-[16px] text-ink">{done ? "Listo" : side === "front" ? "Toma foto del frente" : "Toma foto del reverso"}</Text>
        {!done ? <Text className="mt-1 font-sans text-[13px] text-ink2">Sobre una superficie oscura y sin reflejos</Text> : <Text className="mt-1 font-sans text-[13px] text-ink2">Toca para repetirla</Text>}
      </Pressable>
      {error ? <Text className="mt-2 text-center font-sansSemi text-[13px] text-badInk">{error}</Text> : null}
    </View>
  );
}
