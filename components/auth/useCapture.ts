import { useRef, useState } from "react";
import { Linking } from "react-native";
import { useCameraPermissions, type CameraView } from "expo-camera";
import { success, warning } from "@/lib/haptics";

/** Abre la cámara dentro del marco y toma la foto en JPEG (base64) para subirla a Storage. */
export function useCapture(onCapture: (base64: string) => void) {
  const [perm, requestPerm] = useCameraPermissions();
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cam = useRef<CameraView>(null);

  const open = async () => {
    setError("");
    const p = perm?.granted ? perm : await requestPerm();
    if (p.granted) { setLive(true); return; }
    warning();
    setError("Permite el acceso a la cámara para verificarte.");
    if (!p.canAskAgain) Linking.openSettings().catch(() => {});
  };

  const shoot = async () => {
    if (!cam.current || busy) return;
    setBusy(true);
    try {
      const pic = await cam.current.takePictureAsync({ base64: true, quality: 0.4, skipProcessing: false });
      if (!pic?.base64) throw new Error("sin imagen");
      success(); setLive(false); onCapture(pic.base64);
    } catch {
      warning(); setError("No pudimos tomar la foto. Intenta de nuevo.");
    } finally { setBusy(false); }
  };

  return { cam, live, busy, error, open, shoot };
}
