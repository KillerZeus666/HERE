import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { Clock } from "lucide-react-native";
import { DocumentCapture, SelfieCapture } from "@/components/auth";
import { Button, Screen, ScreenHeader, VerifiedSeal } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";

const STEPS = ["Frente", "Reverso", "Rostro", "Listo"];
type Photos = [string, string, string];

/**
 * Verificación KYC: cédula (frente y reverso) + selfie. Las fotos se suben al bucket
 * privado y la cuenta queda "en revisión" hasta que se aprueba desde el panel de Supabase.
 */
export default function Verify() {
  const { user, submitVerification, refreshProfile, signOut } = useApp();
  const status = user.verificationStatus;
  const waiting = status === "in_review" || status === "approved";
  const [step, setStep] = useState(waiting ? 3 : 0);
  const [photos, setPhotos] = useState<Photos>(["", "", ""]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mark = (i: number) => (b64: string) => setPhotos((p) => p.map((v, j) => (j === i ? b64 : v)) as Photos);
  const doc = COUNTRIES[user.country].docShort;

  useEffect(() => { if (waiting) setStep(3); }, [waiting]);

  const send = async () => {
    setBusy(true); setError("");
    try { await submitVerification({ front: photos[0], back: photos[1], selfie: photos[2] }); setStep(3); }
    catch (e) { setError(e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "No pudimos subir las fotos."); }
    finally { setBusy(false); }
  };

  const approved = status === "approved";
  const title = step < 3 ? (status === "rejected" ? `Repite la foto de tu ${doc}` : `Verifica tu ${doc}`) : approved ? "¡Bienvenida a HERE!" : "Estamos revisando tu documento";
  const subtitle = step < 3
    ? status === "rejected" ? "No pudimos confirmar tu identidad con las fotos anteriores." : "Así garantizamos que todas en HERE somos mujeres reales."
    : approved ? "Tu cuenta quedó verificada." : "Te avisamos aquí apenas te aprobemos.";

  return (
    <Screen>
      <ScreenHeader back={step > 0 && step < 3} onBack={() => setStep(step - 1)} title={title} subtitle={subtitle} />
      <View className="mb-5 flex-row gap-1.5 px-5">{STEPS.map((s, i) => <View key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-brand" : "bg-line"}`} />)}</View>
      <View className="px-5">
        {step === 0 && <DocumentCapture side="front" done={!!photos[0]} onCapture={mark(0)} />}
        {step === 1 && <DocumentCapture side="back" done={!!photos[1]} onCapture={mark(1)} />}
        {step === 2 && <SelfieCapture done={!!photos[2]} onCapture={mark(2)} />}
        {step === 3 && (
          <View className="items-center py-8">
            {approved ? <VerifiedSeal size={96} /> : (
              <View className="h-24 w-24 items-center justify-center rounded-full bg-pink100"><Clock size={44} color={colors.brand} /></View>
            )}
            <Text className="mt-4 text-center font-sans text-[15px] text-ink2 dark:text-night-text2">
              {approved ? "Desde ahora entras solo con tu rostro o huella." : "Puedes cerrar la app: la revisión sigue y al volver te dejamos entrar."}
            </Text>
          </View>
        )}
        {error ? <Text className="mt-3 text-center font-sansSemi text-[13px] text-badInk">{error}</Text> : null}
        <View className="mt-6 gap-3">
          {step < 2 && <Button title="Continuar" disabled={!photos[step]} onPress={() => setStep(step + 1)} />}
          {step === 2 && <Button title="Enviar a revisión" disabled={!photos[2]} loading={busy} onPress={send} />}
          {step === 3 && approved && <Button title="Empezar" onPress={() => router.replace("/(tabs)")} />}
          {step === 3 && !approved && (
            <>
              <Button title="Revisar de nuevo" variant="outline" onPress={() => { refreshProfile().catch(() => {}); }} />
              <Button title="Cerrar sesión" variant="ghost" onPress={() => { void signOut(); }} />
            </>
          )}
        </View>
      </View>
    </Screen>
  );
}
