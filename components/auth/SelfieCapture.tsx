import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { CameraView } from "expo-camera";
import { CheckCircle2, ScanFace } from "lucide-react-native";
import { colors } from "@/lib/theme";
import { useCapture } from "./useCapture";

/** Selfie con la cámara frontal dentro del óvalo. Se compara a mano con la cédula desde el panel. */
export function SelfieCapture({ done, onCapture }: { done: boolean; onCapture: (base64: string) => void }) {
  const { cam, live, busy, error, open, shoot } = useCapture(onCapture);
  return (
    <View className="items-center">
      {live ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Tomar la selfie" onPress={shoot} className="h-[220px] w-[180px] overflow-hidden rounded-[110px] border-4 border-brand">
          <CameraView ref={cam} facing="front" style={{ flex: 1 }} />
          {busy ? <View className="absolute inset-0 items-center justify-center"><ActivityIndicator color="#fff" /></View> : null}
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={done ? "Repetir la selfie" : "Abrir la cámara frontal para la selfie"} accessibilityState={{ checked: done }} onPress={open} className={`h-[220px] w-[180px] items-center justify-center rounded-[110px] border-4 ${done ? "border-ok bg-okSoft" : "border-brand bg-pink100/40"}`}>
          {done ? <CheckCircle2 size={48} color={colors.ok} /> : <ScanFace size={56} color={colors.brand} />}
        </Pressable>
      )}
      <Text className="mt-4 text-center font-sansSemi text-[15px] text-ink dark:text-night-text">
        {live ? "Ubica tu cara en el óvalo y toca para tomar la foto" : done ? "Foto lista · toca para repetirla" : "Toca el óvalo para abrir la cámara"}
      </Text>
      {error ? <Text className="mt-2 text-center font-sansSemi text-[13px] text-badInk">{error}</Text> : null}
    </View>
  );
}
