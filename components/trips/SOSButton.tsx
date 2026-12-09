import { useRef, useState } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { ShieldAlert } from "lucide-react-native";
import { heavy, tap } from "@/lib/haptics";

/** Mantener 2 s para enviar la alerta (evita toques accidentales). */
export function SOSButton({ onTrigger, holdMs = 2000 }: { onTrigger: () => void; holdMs?: number }) {
  const prog = useRef(new Animated.Value(0)).current;
  const [holding, setHolding] = useState(false);
  const start = () => {
    tap(); setHolding(true);
    Animated.timing(prog, { toValue: 1, duration: holdMs, useNativeDriver: false }).start(({ finished }) => {
      if (finished) { heavy(); onTrigger(); }
      prog.setValue(0); setHolding(false);
    });
  };
  const cancel = () => { prog.stopAnimation(); prog.setValue(0); setHolding(false); };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Mantén presionado para enviar alerta" onPressIn={start} onPressOut={cancel}
      className="min-h-[64px] overflow-hidden rounded-2xl bg-bad">
      <Animated.View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: prog.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }} className="bg-badInk" />
      <View className="flex-1 flex-row items-center justify-center gap-2 py-4">
        <ShieldAlert size={24} color="#fff" />
        <Text className="font-sansBold text-[19px] text-white">{holding ? "Sigue presionando…" : "Mantén para SOS"}</Text>
      </View>
    </Pressable>
  );
}
