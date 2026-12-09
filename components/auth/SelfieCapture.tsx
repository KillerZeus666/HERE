import { Pressable, Text, View } from "react-native";
import { CheckCircle2, ScanFace } from "lucide-react-native";
import { colors } from "@/lib/theme";

/** Selfie con prueba de vida. Producción: expo-camera + liveness del proveedor KYC. */
export function SelfieCapture({ done, onCapture }: { done: boolean; onCapture: () => void }) {
  return (
    <View className="items-center">
      <Pressable onPress={onCapture} className={`h-[220px] w-[180px] items-center justify-center rounded-[110px] border-4 ${done ? "border-ok bg-okSoft" : "border-brand bg-pink100/40"}`}>
        {done ? <CheckCircle2 size={48} color={colors.ok} /> : <ScanFace size={56} color={colors.brand} />}
      </Pressable>
      <Text className="mt-4 text-center font-sansSemi text-[15px] text-ink dark:text-night-text">{done ? "Rostro verificado" : "Ubica tu cara en el óvalo y parpadea"}</Text>
    </View>
  );
}
