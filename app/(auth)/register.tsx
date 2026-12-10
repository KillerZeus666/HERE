import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Check } from "lucide-react-native";
import { CountryPicker } from "@/components/auth";
import { Button, Input, Screen, ScreenHeader } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";
import { useCooldown } from "@/lib/useCooldown";
import { CodeRateLimitError } from "@/services/api";
import type { CountryCode } from "@/lib/types";

const errMsg = (e: unknown) => (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "Intenta de nuevo.");

export default function Register() {
  const { user, setCountry, updateUser, sendCode, verifyCode } = useApp();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [cc, setCc] = useState<CountryCode>(user.country);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [terms, setTerms] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 60 s entre envíos, igual que el intervalo mínimo de Supabase Auth.
  const cooldown = useCooldown(60);

  const send = async () => {
    if (cooldown.active) return;
    setBusy(true); setError("");
    try { await sendCode(email, "signup", { name, phone, country: cc }); setStep(2); cooldown.start(); }
    catch (e) {
      if (e instanceof CodeRateLimitError) cooldown.start(e.retryAfter);
      setError(errMsg(e));
    }
    finally { setBusy(false); }
  };
  // Al confirmar el código, AuthGate la lleva a verificar su documento.
  const confirm = async () => {
    setBusy(true); setError("");
    try { await verifyCode(email, code); }
    catch { setError("El código no es válido o ya venció."); }
    finally { setBusy(false); }
  };

  if (step === 0) return (
    <Screen>
      <ScreenHeader back title="¿Dónde vives?" subtitle="Lo usamos para validar placas y tu documento de identidad." />
      <View className="px-5"><CountryPicker value={cc} onChange={setCc} /></View>
      <View className="mt-6 px-5"><Button title="Continuar" onPress={() => { setCountry(cc); setStep(1); }} /></View>
    </Screen>
  );

  if (step === 2) return (
    <Screen keyboardShouldPersistTaps="handled">
      <ScreenHeader back onBack={() => { setStep(1); setCode(""); setError(""); }} title="Revisa tu correo" subtitle={`Te enviamos un código de 6 dígitos a ${email.trim()}.`} />
      <View className="gap-4 px-5">
        <Input label="Código" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" autoFocus
          error={error} hint="Si en vez de un código te llegó un enlace, ábrelo desde este celular." inputClassName="font-displaySemi tracking-widest" />
        <Button title="Confirmar" disabled={code.length !== 6} loading={busy} onPress={confirm} />
        <Button title={cooldown.active ? `Reenviar código en ${cooldown.left} s` : "Reenviar código"} variant="ghost" disabled={busy || cooldown.active} onPress={send} />
      </View>
    </Screen>
  );

  const ok = name.trim().length > 3 && phone.length >= 7 && /^\S+@\S+\.\S+$/.test(email.trim()) && terms;
  return (
    <Screen keyboardShouldPersistTaps="handled">
      <ScreenHeader back title="Tus datos" subtitle="Deben coincidir con tu documento." />
      <View className="gap-4 px-5">
        <Input label="Nombre completo" value={name} onChangeText={setName} />
        <Input label="Celular" value={phone} onChangeText={setPhone} keyboardType="phone-pad" left={<Text className="mr-2 font-sansSemi text-ink2 dark:text-night-text2">{COUNTRIES[cc].dial}</Text>} />
        <Input label="Correo" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" error={error} />
        <View className="flex-row items-start gap-3 py-2">
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: terms }} accessibilityLabel="Acepto los Términos de uso y la Política de privacidad"
            onPress={() => setTerms(!terms)} hitSlop={10}
            className={`mt-0.5 h-6 w-6 items-center justify-center rounded-md border-2 ${terms ? "border-brand bg-brand" : "border-ink2 dark:border-night-text2"}`}>
            {terms ? <Check size={16} color="#fff" /> : null}
          </Pressable>
          <Text className="flex-1 font-sans text-[14px] leading-[20px] text-ink2 dark:text-night-text2">
            <Text onPress={() => setTerms(!terms)}>Acepto los </Text>
            <Text accessibilityRole="link" onPress={() => router.push("/legal?doc=terms")} className="font-sansSemi text-brandInk underline dark:text-pink300">Términos de uso</Text>
            <Text onPress={() => setTerms(!terms)}> y la </Text>
            <Text accessibilityRole="link" onPress={() => router.push("/legal?doc=privacy")} className="font-sansSemi text-brandInk underline dark:text-pink300">Política de privacidad</Text>
            <Text onPress={() => setTerms(!terms)}>. Mis datos biométricos se usan solo para verificar mi identidad.</Text>
          </Text>
        </View>
        <Button title={cooldown.active ? `Espera ${cooldown.left} s` : "Verificar identidad"} disabled={!ok || cooldown.active} loading={busy} onPress={() => { updateUser({ name: name.trim(), phone: phone.trim(), email: email.trim() }); void send(); }} />
      </View>
    </Screen>
  );
}
