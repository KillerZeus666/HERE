import { useState } from "react";
import { Text, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { Fingerprint, Mail } from "lucide-react-native";
import { Button } from "@/components/ui";
import { success, warning } from "@/lib/haptics";

/** Mensaje claro para cada motivo por el que la biometría no pasó. */
function messageFor(error: string | undefined): string {
  switch (error) {
    case "user_cancel":
    case "system_cancel":
    case "app_cancel":
      return "Cancelaste la verificación. Intenta de nuevo o entra con tu correo.";
    case "lockout":
      return "Face ID / huella está bloqueado por muchos intentos. Usa el código de tu celular o entra con tu correo.";
    case "not_enrolled":
    case "passcode_not_set":
      return "Activa Face ID, tu huella o un código en los ajustes del celular, o entra con tu correo.";
    case "not_available":
      return "La biometría no está disponible ahora (revisa el permiso de Face ID en Ajustes). Puedes entrar con tu correo.";
    default:
      return "No pudimos reconocerte. Intenta de nuevo, usa el código de tu celular o entra con tu correo.";
  }
}

/**
 * Desbloqueo con Face ID / huella, con respaldo al código del dispositivo.
 * Si falla o se cancela y se pasa `onUseEmail`, muestra "Iniciar sesión con correo".
 */
export function BiometricButton({ onSuccess, onUseEmail, title = "Entrar con mi rostro o huella", reason = "Confirma que eres tú" }: {
  onSuccess: () => void; onUseEmail?: () => void; title?: string; reason?: string;
}) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const run = async () => {
    setError(""); setLoading(true);
    try {
      const has = await LocalAuthentication.hasHardwareAsync();
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      if (!has || level === LocalAuthentication.SecurityLevel.NONE) {
        if (__DEV__) { success(); onSuccess(); return; } // simulador / web: solo en desarrollo
        warning(); setError(messageFor("not_enrolled")); return;
      }
      // disableDeviceFallback: false → si Face ID / huella falla, iOS ofrece el código del celular.
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: reason, cancelLabel: "Cancelar", fallbackLabel: "Usar código", disableDeviceFallback: false,
      });
      if (res.success) { success(); onSuccess(); }
      else { warning(); setError(messageFor(res.error)); if (__DEV__) console.warn("[biometría]", res.error, "warning" in res ? res.warning : ""); }
    } catch (e) {
      warning(); setError(messageFor(undefined));
      if (__DEV__) console.warn("[biometría]", e);
    } finally { setLoading(false); }
  };
  return (
    <View className="gap-3">
      <Button title={title} icon={Fingerprint} loading={loading} onPress={run} />
      {error ? <Text className="text-center font-sansSemi text-[13px] text-badInk">{error}</Text> : null}
      {error && onUseEmail ? <Button title="Iniciar sesión con correo" variant="ghost" icon={Mail} onPress={onUseEmail} /> : null}
    </View>
  );
}
