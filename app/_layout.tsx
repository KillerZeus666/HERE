import "../global.css";
import { useEffect } from "react";
import { Stack, router, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { useFonts, Outfit_600SemiBold, Outfit_700Bold } from "@expo-google-fonts/outfit";
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold } from "@expo-google-fonts/figtree";
import { CormorantGaramond_700Bold_Italic } from "@expo-google-fonts/cormorant-garamond";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppProvider, useApp } from "@/lib/store";
// Define la tarea de ubicación en segundo plano al arrancar (el sistema puede despertar la app solo para ella).
import "@/lib/backgroundLocation";

SplashScreen.preventAutoHideAsync();

/**
 * Lleva a cada usuaria a donde le toca según su sesión:
 * sin sesión → bienvenida · sesión bloqueada → biometría · sin aprobar → verificación · aprobada → app.
 */
function AuthGate() {
  const { ready, hasSession, unlocked, profileLoaded, user } = useApp();
  const seg = useSegments() as string[];
  const where = seg[0] === "(auth)" ? seg[1] ?? "welcome" : seg[0] ?? "index";
  useEffect(() => {
    // Legales y 404 se pueden ver con o sin sesión (p. ej. desde el registro).
    if (!ready || ["index", "legal", "+not-found"].includes(where)) return;
    const entry = ["welcome", "login", "register", "auth-callback"];
    if (!hasSession) { if (!entry.includes(where)) router.replace("/(auth)/welcome"); return; }
    if (!unlocked) { if (!["login", "register", "auth-callback"].includes(where)) router.replace("/(auth)/login"); return; }
    if (!profileLoaded) return;
    if (user.verificationStatus !== "approved") { if (where !== "verify") router.replace("/(auth)/verify"); return; }
    if (entry.includes(where)) router.replace("/(tabs)");
  }, [ready, hasSession, unlocked, profileLoaded, user.verificationStatus, where]);
  return null;
}

export default function RootLayout() {
  const [loaded] = useFonts({ Outfit_600SemiBold, Outfit_700Bold, Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, CormorantGaramond_700Bold_Italic });
  useEffect(() => { if (loaded) SplashScreen.hideAsync(); }, [loaded]);
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="trip/share" options={{ presentation: "modal" }} />
          <Stack.Screen name="trip/[id]" />
          <Stack.Screen name="driver/[plate]" />
          <Stack.Screen name="contact/[id]" />
          <Stack.Screen name="auth-callback" />
          <Stack.Screen name="legal" />
          <Stack.Screen name="+not-found" />
        </Stack>
        <AuthGate />
      </AppProvider>
    </SafeAreaProvider>
  );
}
