import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Check } from "lucide-react-native";
import { CountryPicker } from "@/components/auth";
import { Button, Input, Screen, ScreenHeader } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";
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

  const send = async () => {
    setBusy(true); setError("");
    try { await sendCode(email, "signup", { name, phone, country: cc }); setStep(2); }
    catch (e) { setError(errMsg(e)); }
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
        <Button title="Reenviar código" variant="ghost" disabled={busy} onPress={send} />
      </View>
    </Screen>
  );

  const ok = name.trim().length > 3 && phone.length >= 7 && /^\S+@\S+\.\S+$/.test(email.trim()) && terms;
  return (
    <Screen keyboardShouldPersistTaps="handled">
      <ScreenHeader back title="Tus datos" subtitle="Deben coincidir con tu documento." />
      <View className="gap-4 px-5">
        <Input label="Nombre completo" value={name} onChangeText={setName} />
        <Input label="Celular" value={phone} onChangeText={setPhone} keyboardType="phone-pad" left={<Text className="mr-2 font-sansSemi text-ink2">{COUNTRIES[cc].dial}</Text>} />
        <Input label="Correo" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" error={error} />
        <Pressable onPress={() => setTerms(!terms)} className="flex-row items-start gap-3 py-2">
          <View className={`mt-0.5 h-6 w-6 items-center justify-center rounded-md border-2 ${terms ? "border-brand bg-brand" : "border-muted"}`}>{terms ? <Check size={16} color="#fff" /> : null}</View>
          <Text className="flex-1 font-sans text-[14px] leading-[20px] text-ink2">Acepto los Términos y la Política de privacidad. Mis datos biométricos se usan solo para verificar mi identidad.</Text>
        </Pressable>
        <Button title="Verificar identidad" disabled={!ok} loading={busy} onPress={() => { updateUser({ name: name.trim(), phone: phone.trim(), email: email.trim() }); void send(); }} />
      </View>
    </Screen>
  );
}
