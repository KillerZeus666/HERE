// Recibe los avisos de Truora (Digital Identity → Web Processes) y guarda el resultado de la verificación.
//
// Seguridad: el aviso solo se acepta si trae la cabecera secreta configurada en la regla de Truora
// (y, si se configura, si su JWT está firmado con la clave compartida). Aun así no se confía en el contenido:
// solo se toma el process_id y el resultado se vuelve a pedir a la API de Truora con nuestra clave.
//
// Secretos (supabase secrets set …):
//   TRUORA_API_KEY            clave de API de Truora
//   TRUORA_WEBHOOK_SECRET     valor de la cabecera x-here-webhook-secret que se configura en la regla del webhook
//   TRUORA_WEBHOOK_JWT_SECRET opcional: clave HS256 con la que Truora firma el cuerpo, si la cuenta la entrega
//
// Se despliega sin verificación de JWT de Supabase: `supabase functions deploy kyc-webhook --no-verify-jwt`.
import { createClient } from "jsr:@supabase/supabase-js@2";

const TRUORA_RESULT_URL = (id: string) => `https://api.identity.truora.com/v1/processes/${encodeURIComponent(id)}/result`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROCESS_ID = /^IDP[A-Za-z0-9]+$/;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const reply = (status: number, message: string) => new Response(JSON.stringify({ message }), { status, headers: { "Content-Type": "application/json" } });

/** Comparación en tiempo constante para no filtrar el secreto por tiempos de respuesta. */
function safeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

const b64urlToBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));

async function verifyHs256(token: string, secret: string) {
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, b64urlToBytes(s), new TextEncoder().encode(`${h}.${p}`));
}

/** El cuerpo llega como JWT (según la guía de Truora) o como JSON. */
function decodeBody(raw: string): Json {
  const text = raw.trim();
  if (/^[\w-]+\.[\w-]+\.[\w-]*$/.test(text)) return JSON.parse(new TextDecoder().decode(b64urlToBytes(text.split(".")[1])));
  return JSON.parse(text);
}

/** Primer valor de texto cuya clave cumple `keyTest` (recorre objetos y listas anidadas). */
function findString(v: Json, keyTest: (k: string) => boolean, valueTest: (s: string) => boolean = () => true): string | undefined {
  if (Array.isArray(v)) { for (const x of v) { const r = findString(x, keyTest, valueTest); if (r) return r; } return; }
  if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) if (typeof x === "string" && keyTest(k) && valueTest(x)) return x;
    for (const x of Object.values(v)) { const r = findString(x, keyTest, valueTest); if (r) return r; }
  }
}

function findNumber(v: Json, keyTest: (k: string) => boolean): number | undefined {
  if (Array.isArray(v)) { for (const x of v) { const r = findNumber(x, keyTest); if (r != null) return r; } return; }
  if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) if (typeof x === "number" && keyTest(k)) return x;
    for (const x of Object.values(v)) { const r = findNumber(x, keyTest); if (r != null) return r; }
  }
}

/** Resultado de Truora → estado de la solicitud. Un error del sistema queda pendiente para revisión manual. */
function mapResult(result: Json): { status: "pending" | "approved" | "rejected"; providerStatus: string; note: string | null } {
  const providerStatus = (findString(result, (k) => k === "status") ?? "pending").toLowerCase();
  if (providerStatus === "success") return { status: "approved", providerStatus, note: null };
  if (providerStatus !== "failure") return { status: "pending", providerStatus, note: null };

  const failure = (findString(result, (k) => k === "failure_status" || k === "validation_failure_status") ?? "declined").toLowerCase();
  const reason = findString(result, (k) => k === "declined_reason");
  if (failure.includes("system")) return { status: "pending", providerStatus: `failure:${failure}`, note: "Error del proveedor: requiere revisión manual" };
  if (failure.includes("expired") || failure.includes("cancel")) {
    return { status: "rejected", providerStatus: `failure:${failure}`, note: "No terminaste la verificación a tiempo. Inténtalo de nuevo." };
  }
  return { status: "rejected", providerStatus: `failure:${failure}`, note: reason ? `Truora: ${reason}` : "No pudimos confirmar tu identidad." };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, "Método no permitido");

  const secret = Deno.env.get("TRUORA_WEBHOOK_SECRET");
  const apiKey = Deno.env.get("TRUORA_API_KEY");
  if (!secret || !apiKey) return reply(503, "Webhook sin configurar");
  if (!safeEqual(req.headers.get("x-here-webhook-secret") ?? "", secret)) return reply(401, "Firma inválida");

  const raw = await req.text();
  const jwtSecret = Deno.env.get("TRUORA_WEBHOOK_JWT_SECRET");
  if (jwtSecret && !(await verifyHs256(raw.trim(), jwtSecret).catch(() => false))) return reply(401, "Firma inválida");

  let body: Json;
  try { body = decodeBody(raw); } catch { return reply(400, "Cuerpo ilegible"); }
  const processId = findString(body, (k) => /process_id$/i.test(k), (s) => PROCESS_ID.test(s))
    ?? findString(body, () => true, (s) => PROCESS_ID.test(s));
  if (!processId) return reply(200, "Sin proceso de identidad: se ignora");

  // Fuente de verdad: el resultado consultado directamente a Truora.
  const res = await fetch(TRUORA_RESULT_URL(processId), { headers: { "Truora-API-Key": apiKey } });
  if (!res.ok) {
    console.error("Truora result", processId, res.status, await res.text());
    return reply(502, "No se pudo consultar el resultado"); // Truora reintenta el aviso
  }
  const result = (await res.json()) as Json;
  const userId = findString(result, (k) => k === "account_id");
  if (!userId || !UUID.test(userId)) return reply(422, "account_id inválido");

  const { status, providerStatus, note } = mapResult(result);
  const score = findNumber(result, (k) => /score|similarity/i.test(k)) ?? null;
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const fields = { provider_status: providerStatus, score, raw_result: result };

  const find = () => admin.from("verification_submissions").select("id, status").eq("provider", "truora").eq("provider_ref", processId).maybeSingle();
  let { data: row, error } = await find();
  if (error) { console.error(error); return reply(500, "Error de base de datos"); }

  if (!row) {
    // Se crea pendiente (el perfil pasa a "en revisión") y luego se aplica el resultado final.
    const ins = await admin.from("verification_submissions")
      .insert({ user_id: userId, provider: "truora", provider_ref: processId, status: "pending", ...fields })
      .select("id, status").single();
    if (ins.error?.code === "23505") ({ data: row } = await find()); // otro aviso del mismo proceso llegó primero
    else if (ins.error) { console.error(ins.error); return reply(500, "Error de base de datos"); }
    else row = ins.data;
  }
  if (!row) return reply(500, "Error de base de datos");

  // Truora puede sobrescribir un resultado (Overwritten Success/Failure): siempre manda el último consultado.
  const update = status === row.status ? fields : { ...fields, status, reviewer_notes: note };
  const upd = await admin.from("verification_submissions").update(update).eq("id", row.id);
  if (upd.error) { console.error(upd.error); return reply(500, "Error de base de datos"); }

  return reply(200, `Proceso ${processId}: ${status}`);
});
