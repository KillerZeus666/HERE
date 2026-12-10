import "react-native-url-polyfill/auto";
import { AppState, Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !anonKey) throw new Error("Faltan EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en .env");

/**
 * Sesión guardada en el llavero cifrado (Keychain / Keystore) con expo-secure-store.
 * SecureStore admite ~2 KB por valor y la sesión pesa más, así que se parte en trozos.
 */
const CHUNK = 1800;
const safeKey = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, "_");
// "Después del primer desbloqueo": el rastreo en segundo plano necesita leer la sesión con la pantalla
// bloqueada durante un viaje. Sigue cifrado y ligado al dispositivo (no viaja en copias de seguridad).
const KEYCHAIN = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

const secureStorage = {
  async getItem(key: string) {
    const k = safeKey(key);
    const n = Number(await SecureStore.getItemAsync(`${k}.n`));
    if (!n) return null;
    let out = "";
    for (let i = 0; i < n; i++) {
      const part = await SecureStore.getItemAsync(`${k}.${i}`);
      if (part == null) return null;
      out += part;
    }
    return out;
  },
  async setItem(key: string, value: string) {
    const k = safeKey(key);
    const old = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0;
    const n = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK), KEYCHAIN);
    for (let i = n; i < old; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
    await SecureStore.setItemAsync(`${k}.n`, String(n), KEYCHAIN);
  },
  async removeItem(key: string) {
    const k = safeKey(key);
    const n = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0;
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
    await SecureStore.deleteItemAsync(`${k}.n`);
  },
};

const webStorage = {
  getItem: async (k: string) => (typeof localStorage === "undefined" ? null : localStorage.getItem(k)),
  setItem: async (k: string, v: string) => { if (typeof localStorage !== "undefined") localStorage.setItem(k, v); },
  removeItem: async (k: string) => { if (typeof localStorage !== "undefined") localStorage.removeItem(k); },
};

/** Almacenamiento local del teléfono (llavero cifrado; localStorage en web) para datos pequeños de la app. */
export const localStore = Platform.OS === "web" ? webStorage : secureStorage;

export const supabase = createClient(url, anonKey, {
  auth: {
    storage: Platform.OS === "web" ? webStorage : secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/**
 * Vuelve a guardar la sesión con la accesibilidad de arriba. Las sesiones guardadas antes de esta versión
 * solo se pueden leer con el teléfono desbloqueado; se llama al empezar el rastreo en segundo plano.
 */
export async function keepSessionReadableWhileLocked() {
  if (Platform.OS !== "ios") return;
  const key = `sb-${new URL(url!).hostname.split(".")[0]}-auth-token`;
  const value = await secureStorage.getItem(key);
  if (!value) return;
  // Se borra antes de escribir para que el llavero cree el elemento con la nueva accesibilidad.
  await secureStorage.removeItem(key);
  await secureStorage.setItem(key, value);
}

// Renueva el token solo con la app en primer plano.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (s) => {
    if (s === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Entra con el enlace del correo (here://auth-callback#access_token=…&refresh_token=…). */
export async function sessionFromUrl(link: string) {
  const frag = link.split("#")[1] ?? link.split("?")[1] ?? "";
  const p = new URLSearchParams(frag);
  const err = p.get("error_description");
  if (err) throw new Error(err.replace(/\+/g, " "));
  const access_token = p.get("access_token");
  const refresh_token = p.get("refresh_token");
  if (!access_token || !refresh_token) return false;
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) throw error;
  return true;
}
