import { Pressable, Text, View } from "react-native";
import { CheckCircle2, IdCard } from "lucide-react-native";
import { colors } from "@/lib/theme";

/**
 * Captura de documento (frente / reverso).
 * Producción: usar expo-camera + un proveedor KYC (Truora, Metamap, Veriff) para OCR y autenticidad.
 */
export function DocumentCapture({ side, done, onCapture }: { side: "front" | "back"; done: boolean; onCapture: () => void }) {
  return (
    <Pressable onPress={onCapture} className={`h-[180px] items-center justify-center rounded-card border-2 border-dashed ${done ? "border-ok bg-okSoft" : "border-pink300 bg-pink100/40"}`}>
      {done ? <CheckCircle2 size={40} color={colors.ok} /> : <IdCard size={40} color={colors.brand} />}
      <Text className="mt-2 font-sansBold text-[16px] text-ink">{done ? "Listo" : side === "front" ? "Toma foto del frente" : "Toma foto del reverso"}</Text>
      {!done ? <Text className="mt-1 font-sans text-[13px] text-ink2">Sobre una superficie oscura y sin reflejos</Text> : null}
    </Pressable>
  );
}
