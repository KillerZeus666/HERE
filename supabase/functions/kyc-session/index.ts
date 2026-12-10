// Crea una sesión de verificación de Truora (Digital Identity, flujo web) para la usuaria autenticada.
// Devuelve la URL de identity.truora.com que la app abre en el navegador.
//
// Secretos (supabase secrets set …):
//   TRUORA_API_KEY        clave de API de Truora (nunca va en la app)
//   TRUORA_FLOW_ID        id del flujo creado en el panel de Truora (cédula colombiana + prueba de vida)
//   KYC_REDIRECT_PREFIXES opcional: prefijos permitidos para volver a la app, separados por coma
//                         (por defecto "here://,exp://"; agrega p. ej. "http://localhost:8081" para probar en web)
import { createClient } from "jsr:@supabase/supabase-js@2";

const TRUORA_KEYS_URL = "https://api.account.truora.com/v1/api-keys";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const apiKey = Deno.env.get("TRUORA_API_KEY");
  const flowId = Deno.env.get("TRUORA_FLOW_ID");
  if (!apiKey || !flowId) return json({ error: "La verificación automática no está configurada." }, 503);

  // La usuaria se identifica con su propio JWT: el account_id de Truora es su id y nunca viene del cliente.
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return json({ error: "Tu sesión expiró. Vuelve a entrar." }, 401);

  const { data: profile } = await supabase.from("profiles").select("verification_status").eq("id", user.id).single();
  if (profile?.verification_status === "approved") return json({ error: "Tu cuenta ya está verificada." }, 409);

  // Solo se vuelve a la app o a orígenes conocidos (evita usar Truora como redirección abierta).
  const { redirect } = await req.json().catch(() => ({ redirect: undefined }));
  const allowed = (Deno.env.get("KYC_REDIRECT_PREFIXES") ?? "here://,exp://").split(",").map((p) => p.trim()).filter(Boolean);
  const redirectUrl = typeof redirect === "string" && allowed.some((p) => redirect.startsWith(p)) ? redirect : "here://verify";

  const form = new URLSearchParams({
    key_type: "web",
    grant: "digital-identity",
    api_key_version: "1",
    country: "ALL",
    redirect_url: redirectUrl,
    flow_id: flowId,
    account_id: user.id,
    time_to_live_access_link: "30",
  });
  const res = await fetch(TRUORA_KEYS_URL, {
    method: "POST",
    headers: { "Truora-API-Key": apiKey, "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  if (!res.ok) {
    console.error("Truora api-keys", res.status, await res.text());
    return json({ error: "No pudimos iniciar la verificación. Intenta de nuevo en un momento." }, 502);
  }
  const { api_key } = await res.json();
  if (!api_key) return json({ error: "No pudimos iniciar la verificación." }, 502);

  return json({ url: `https://identity.truora.com/?token=${encodeURIComponent(api_key)}` });
});
