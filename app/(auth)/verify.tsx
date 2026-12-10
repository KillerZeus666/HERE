import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Clock, ScanFace } from "lucide-react-native";
import { DocumentCapture, SelfieCapture } from "@/components/auth";
import { Button, Screen, ScreenHeader, VerifiedSeal } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";
import { fetchLastVerificationNote, KycError, startKycSession } from "@/services/api";

// En web, Truora vuelve a esta pantalla dentro de la ventana emergente: esto la cierra y devuelve el control.
WebBrowser.maybeCompleteAuthSession();

const STEPS = ["Frente", "Reverso", "Rostro", "Listo"];
type Photos = [string, string, string];
/** auto: Truora (cédula + prueba de vida) · manual: fotos propias que revisa el equipo (respaldo). */
type Mode = "auto" | "manual";

const messageOf = (e: unknown, fallback: string) => (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : fallback);

/**
 * Verificación KYC. Primero intenta la verificación automática con Truora (valida la cédula con la Registraduría
 * y hace prueba de vida); el resultado llega por webhook y el perfil se actualiza en vivo. Si no está disponible,
 * o si ella lo prefiere, envía fotos de la cédula y una selfie para revisión manual.
 */
export default function Verify() {
  const { user, submitVerification, refreshProfile, signOut } = useApp();
  const status = user.verificationStatus;
  const waiting = status === "in_review" || status === "approved";
  const [mode, setMode] = useState<Mode>("auto");
  const [step, setStep] = useState(waiting ? 3 : 0);
  const [photos, setPhotos] = useState<Photos>(["", "", ""]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const mark = (i: number) => (b64: string) => setPhotos((p) => p.map((v, j) => (j === i ? b64 : v)) as Photos);
  const doc = COUNTRIES[user.country].docShort;

  // El estado llega en vivo (Realtime): en revisión o aprobada → pantalla de espera; rechazada → volver a intentar.
  useEffect(() => { if (waiting) setStep(3); else if (status === "rejected") setStep(0); }, [waiting, status]);
  // Si la rechazaron, mostramos el motivo para que sepa qué corregir.
  useEffect(() => {
    if (status !== "rejected") { setNote(null); return; }
    fetchLastVerificationNote().then(setNote).catch(() => {});
  }, [status]);

  const startAuto = async () => {
    setBusy(true); setError("");
    try {
      const redirect = Linking.createURL("/verify");
      const url = await startKycSession(redirect);
      const result = await WebBrowser.openAuthSessionAsync(url, redirect);
      // Si terminó el flujo, Truora la devuelve a la app: el resultado llega por webhook y el perfil cambia en vivo.
      if (result.type === "success") setStep(3);
      await refreshProfile().catch(() => null);
    } catch (e) {
      if (e instanceof KycError && e.unavailable) {
        setMode("manual"); setStep(0);
        setError("La verificación automática no está disponible ahora. Puedes enviar tus fotos para revisión.");
      } else setError(messageOf(e, "No pudimos abrir la verificación."));
    } finally { setBusy(false); }
  };

  const send = async () => {
    setBusy(true); setError("");
    try { await submitVerification({ front: photos[0], back: photos[1], selfie: photos[2] }); setStep(3); }
    catch (e) { setError(messageOf(e, "No pudimos subir las fotos.")); }
    finally { setBusy(false); }
  };

  const approved = status === "approved";
  const rejected = status === "rejected";
  const done = step === 3;
  const auto = mode === "auto" && !done;
  const title = done
    ? approved ? "¡Bienvenida a HERE!" : "Estamos revisando tu identidad"
    : auto
      ? rejected ? "Intentémoslo de nuevo" : "Verifica tu identidad"
      : rejected ? `Repite la foto de tu ${doc}` : `Verifica tu ${doc}`;
  const subtitle = done
    ? approved ? "Tu cuenta quedó verificada." : "Te avisamos aquí apenas terminemos."
    : rejected ? "No pudimos confirmar tu identidad la vez anterior." : "Así garantizamos que todas en HERE somos mujeres reales.";

  return (
    <Screen>
      <ScreenHeader back={mode === "manual" && !done} onBack={() => (step > 0 ? setStep(step - 1) : setMode("auto"))} title={title} subtitle={subtitle} />
      {mode === "manual" && !done ? (
        <View className="mb-5 flex-row gap-1.5 px-5">{STEPS.map((s, i) => <View key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-brand" : "bg-line"}`} />)}</View>
      ) : null}
      <View className="px-5">
        {auto && (
          <View className="items-center py-6">
            <View className="h-24 w-24 items-center justify-center rounded-full bg-pink100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <ScanFace size={44} color={colors.brand} />
            </View>
            <Text className="mt-4 text-center font-sans text-[15px] text-ink2 dark:text-night-text2">
              {`Te pediremos una foto de tu ${doc} y un video corto de tu rostro. Lo hace Truora, nuestro aliado de verificación, y tarda unos 2 minutos.`}
            </Text>
            {note ? <Text className="mt-3 text-center font-sansSemi text-[13px] text-badInk">{note}</Text> : null}
          </View>
        )}
        {!auto && !done && step === 0 && <DocumentCapture side="front" done={!!photos[0]} onCapture={mark(0)} />}
        {!auto && !done && step === 1 && <DocumentCapture side="back" done={!!photos[1]} onCapture={mark(1)} />}
        {!auto && !done && step === 2 && <SelfieCapture done={!!photos[2]} onCapture={mark(2)} />}
        {done && (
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
          {auto && (
            <>
              <Button title={rejected ? "Verificarme de nuevo" : "Verificar mi identidad"} loading={busy} onPress={() => { void startAuto(); }} />
              <Button title="Prefiero enviar fotos para revisión" variant="ghost" disabled={busy} onPress={() => { setError(""); setMode("manual"); setStep(0); }} />
            </>
          )}
          {!auto && !done && step < 2 && <Button title="Continuar" disabled={!photos[step]} onPress={() => setStep(step + 1)} />}
          {!auto && !done && step === 2 && <Button title="Enviar a revisión" disabled={!photos[2]} loading={busy} onPress={send} />}
          {done && approved && <Button title="Empezar" onPress={() => router.replace("/(tabs)")} />}
          {done && !approved && (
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
