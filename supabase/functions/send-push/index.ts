// Envía como push (Expo Push API) un aviso de la bandeja (public.notifications) a los teléfonos de su destinataria.
// La llama el trigger private.push_notification() con pg_net justo después de crear el aviso.
//
// Secretos (supabase secrets set …):
//   PUSH_WEBHOOK_SECRET  mismo valor que el secreto push_webhook_secret de Vault (cabecera x-here-push-secret)
//   EXPO_ACCESS_TOKEN    opcional: solo si se activa "Enhanced push security" en expo.dev
//
// Se despliega sin verificación de JWT de Supabase: `supabase functions deploy send-push --no-verify-jwt`.
import { createClient } from "jsr:@supabase/supabase-js@2";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const reply = (status: number, message: string) => new Response(JSON.stringify({ message }), { status, headers: { "Content-Type": "application/json" } });

function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

type Ticket = { status: "ok"; id: string } | { status: "error"; message: string; details?: { error?: string } };

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, "Método no permitido");
  const secret = Deno.env.get("PUSH_WEBHOOK_SECRET");
  if (!secret) return reply(503, "Push sin configurar");
  if (!safeEqual(req.headers.get("x-here-push-secret") ?? "", secret)) return reply(401, "No autorizado");

  const { notification_id } = await req.json().catch(() => ({ notification_id: null }));
  if (typeof notification_id !== "string") return reply(400, "Falta notification_id");

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: n, error } = await admin.from("notifications")
    .select("id, user_id, kind, title, body, trip_id").eq("id", notification_id).maybeSingle();
  if (error) { console.error(error); return reply(500, "Error de base de datos"); }
  if (!n) return reply(200, "El aviso ya no existe");

  const { data: tokens } = await admin.from("push_tokens").select("token, platform").eq("user_id", n.user_id);
  if (!tokens?.length) return reply(200, "Sin teléfonos registrados");

  const sos = n.kind === "alert";
  const messages = tokens.map((t) => ({
    to: t.token,
    title: n.title,
    body: n.body || undefined,
    data: { notificationId: n.id, kind: n.kind, tripId: n.trip_id },
    sound: "default",
    priority: sos ? "high" : "default",
    // Android: el canal "alerts" (importancia máxima) lo crea la app en lib/push.ts.
    channelId: sos ? "alerts" : "default",
    // iOS: la alerta SOS rompe el modo concentración ("time-sensitive" necesita el permiso en el build).
    interruptionLevel: sos ? "time-sensitive" : "active",
  }));

  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  const expoToken = Deno.env.get("EXPO_ACCESS_TOKEN");
  if (expoToken) headers.Authorization = `Bearer ${expoToken}`;

  const res = await fetch(EXPO_PUSH_URL, { method: "POST", headers, body: JSON.stringify(messages) });
  if (!res.ok) {
    console.error("Expo push", res.status, await res.text());
    return reply(502, "Expo no aceptó el envío");
  }
  const { data: tickets } = (await res.json()) as { data: Ticket[] };

  // Tokens de teléfonos que desinstalaron la app o revocaron el permiso: se borran solos.
  const dead = (tickets ?? [])
    .map((t, i) => (t.status === "error" && t.details?.error === "DeviceNotRegistered" ? tokens[i].token : null))
    .filter((t): t is string => !!t);
  if (dead.length) await admin.from("push_tokens").delete().in("token", dead);
  const failed = (tickets ?? []).filter((t) => t.status === "error");
  if (failed.length) console.warn("Expo push errores", JSON.stringify(failed));

  return reply(200, `Enviado a ${tokens.length - failed.length} de ${tokens.length} teléfonos`);
});
