import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { BiometricButton } from "@/components/auth";
import { Avatar, Button, Input, Logo, Screen, ScreenHeader } from "@/components/ui";
import { useApp } from "@/lib/store";
import { useCooldown } from "@/lib/useCooldown";
import { CodeRateLimitError } from "@/services/api";

/**
 * Con sesión guardada en este teléfono: solo rostro o huella.
 * Sin sesión (teléfono nuevo o cerró sesión): una vez el código del correo.
 * AuthGate la lleva a la app o a la verificación al entrar.
 */
export default function Login() {
  const { user, hasSession, signIn, signOut } = useApp();
  // Olvida la sesión guardada (y su bloqueo biométrico) y muestra el ingreso por correo.
  const useEmail = () => { void signOut().then(() => router.replace("/(auth)/login")); };
  if (hasSession) return (
    <Screen scroll={false} className="justify-between px-6 pb-6" edges={["top", "bottom"]}>
      {/* Sin BackButton: tras el bloqueo no hay pantalla a la que volver. */}
      <View className="flex-row items-center justify-end"><Logo size={20} /></View>
      <View className="items-center">
        <Avatar name={user.name || "HERE"} uri={user.avatarUrl} size={96} verified={user.verified} />
        <Text className="mt-4 font-display text-[26px] text-ink dark:text-night-text">Hola{user.name ? `, ${user.name.split(" ")[0]}` : ""}</Text>
        <Text className="mt-1 text-center font-sans text-[15px] text-ink2 dark:text-night-text2">Para proteger tu cuenta entras con tu rostro, tu huella o el código de tu celular. Nunca con códigos SMS.</Text>
      </View>
      {/* Si falla o se cancela, BiometricButton muestra "Iniciar sesión con correo". */}
      <BiometricButton onSuccess={signIn} onUseEmail={useEmail} />
    </Screen>
  );
  return <EmailLogin />;
}

function EmailLogin() {
  const { sendCode, verifyCode } = useApp();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 60 s entre envíos, igual que el intervalo mínimo de Supabase Auth: evita llenar el buzón y gastar el límite por hora.
  const cooldown = useCooldown(60);

  const send = async () => {
    if (cooldown.active) return;
    setBusy(true); setError("");
    try { await sendCode(email, "login"); setSent(true); cooldown.start(); }
    catch (e) {
      if (e instanceof CodeRateLimitError) { cooldown.start(e.retryAfter); setError(e.message); return; }
      const m = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "";
      setError(/signups not allowed|not found/i.test(m) ? "No hay una cuenta con ese correo. Crea tu cuenta primero." : m || "Intenta de nuevo.");
    } finally { setBusy(false); }
  };
  const confirm = async () => {
    setBusy(true); setError("");
    try { await verifyCode(email, code); }
    catch { setError("El código no es válido o ya venció."); }
    finally { setBusy(false); }
  };

  return (
    <Screen keyboardShouldPersistTaps="handled">
      <ScreenHeader back title={sent ? "Revisa tu correo" : "Entra a tu cuenta"}
        subtitle={sent ? `Te enviamos un código de 6 dígitos a ${email.trim()}.` : "Es nuevo este teléfono: confirma tu correo una sola vez. Después entras con tu rostro o huella."} />
      <View className="gap-4 px-5">
        {!sent ? (
          <>
            <Input label="Correo" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" error={error} />
            <Button title={cooldown.active ? `Espera ${cooldown.left} s para reenviar` : "Enviarme el código"} disabled={!/^\S+@\S+\.\S+$/.test(email.trim()) || cooldown.active} loading={busy} onPress={send} />
          </>
        ) : (
          <>
            <Input label="Código" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" autoFocus
              error={error} hint="Si en vez de un código te llegó un enlace, ábrelo desde este celular." inputClassName="font-displaySemi tracking-widest" />
            <Button title="Entrar" disabled={code.length !== 6} loading={busy} onPress={confirm} />
            <Button title={cooldown.active ? `Reenviar código en ${cooldown.left} s` : "Reenviar código"} variant="ghost" disabled={busy || cooldown.active} onPress={send} />
          </>
        )}
      </View>
    </Screen>
  );
}
