import { useState } from "react";
import { Text, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { Fingerprint } from "lucide-react-native";
import { Button } from "@/components/ui";
import { success, warning } from "@/lib/haptics";

/** Desbloqueo con Face ID / huella. Es la única forma de entrar (sin SMS). */
export function BiometricButton({ onSuccess, title = "Entrar con mi rostro o huella", reason = "Confirma que eres tú" }: { onSuccess: () => void; title?: string; reason?: string }) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const run = async () => {
    setError(""); setLoading(true);
    try {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!has || !enrolled) {
        if (__DEV__) { success(); onSuccess(); return; } // simulador / web: solo en desarrollo
        warning(); setError("Activa Face ID o tu huella en los ajustes del celular para usar HERE."); return;
      }
      const res = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: "Cancelar", disableDeviceFallback: true });
      if (res.success) { success(); onSuccess(); } else { warning(); setError("No pudimos reconocerte. Intenta de nuevo."); }
    } finally { setLoading(false); }
  };
  return (
    <View>
      <Button title={title} icon={Fingerprint} loading={loading} onPress={run} />
      {error ? <Text className="mt-2 text-center font-sansSemi text-[13px] text-badInk">{error}</Text> : null}
    </View>
  );
}
