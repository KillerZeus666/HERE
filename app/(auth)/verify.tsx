import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { DocumentCapture, SelfieCapture } from "@/components/auth";
import { Button, Screen, ScreenHeader, VerifiedSeal } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";

const STEPS = ["Frente", "Reverso", "Rostro", "Listo"];

/** Verificación KYC: documento (frente y reverso) + selfie con prueba de vida. */
export default function Verify() {
  const { user, signIn, updateUser } = useApp();
  const [step, setStep] = useState(0);
  const [done, setDone] = useState([false, false, false]);
  const mark = (i: number) => setDone((d) => d.map((v, j) => (j === i ? true : v)));
  const doc = COUNTRIES[user.country].docShort;

  return (
    <Screen>
      <ScreenHeader back title={step < 3 ? `Verifica tu ${doc}` : "¡Bienvenida a HERE!"} subtitle={step < 3 ? "Así garantizamos que todas en HERE somos mujeres reales." : "Tu cuenta quedó verificada."} />
      <View className="mb-5 flex-row gap-1.5 px-5">{STEPS.map((s, i) => <View key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-brand" : "bg-line"}`} />)}</View>
      <View className="px-5">
        {step === 0 && <DocumentCapture side="front" done={done[0]} onCapture={() => mark(0)} />}
        {step === 1 && <DocumentCapture side="back" done={done[1]} onCapture={() => mark(1)} />}
        {step === 2 && <SelfieCapture done={done[2]} onCapture={() => mark(2)} />}
        {step === 3 && (
          <View className="items-center py-8">
            <VerifiedSeal size={96} />
            <Text className="mt-4 text-center font-sans text-[15px] text-ink2">Desde ahora entras solo con tu rostro o huella.</Text>
          </View>
        )}
        <View className="mt-6">
          {step < 3
            ? <Button title="Continuar" disabled={!done[step]} onPress={() => setStep(step + 1)} />
            : <Button title="Empezar" onPress={() => { updateUser({ verified: true }); signIn(); router.replace("/(tabs)"); }} />}
        </View>
      </View>
    </Screen>
  );
}
