import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** null mientras no haya credenciales: los servicios usan los datos de prueba. */
export const supabase = url && anonKey ? createClient(url, anonKey) : null;
