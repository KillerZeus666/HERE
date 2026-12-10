// Elimina la cuenta de la usuaria autenticada y todos sus datos (Ley 1581: derecho de supresión).
//
// 1. Borra sus archivos de Storage: avatars/{uid}/… (su foto y las fotos que puso a sus contactos) y
//    verification-docs/{uid}/… (cédula y selfie de la revisión manual).
// 2. Borra el usuario de auth (auth.admin.deleteUser). Las tablas se borran en cascada (ver la migración
//    account_deletion), incluidas sus reseñas.
// 3. Deja constancia en account_deletions (sin datos personales).
//
// Idempotente: si falla a mitad, volver a llamarla termina el trabajo (Storage ya vacío, usuario aún presente).
// Exige el JWT de la usuaria (verificación de JWT de Supabase activa) y { "confirm": "ELIMINAR" } en el cuerpo.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type Admin = ReturnType<typeof createClient>;

/** Borra todo lo que hay bajo `prefix/` en un bucket (incluidas subcarpetas), por páginas. Devuelve cuántos borró. */
async function emptyFolder(admin: Admin, bucket: string, prefix: string): Promise<number> {
  let removed = 0;
  const walk = async (path: string): Promise<void> => {
    for (;;) {
      const { data, error } = await admin.storage.from(bucket).list(path, { limit: 1000 });
      if (error) throw error;
      if (!data?.length) return;
      const files = data.filter((o) => o.id).map((o) => `${path}/${o.name}`);
      const folders = data.filter((o) => !o.id).map((o) => `${path}/${o.name}`);
      for (const f of folders) await walk(f);
      if (!files.length) return;
      const { error: rmError } = await admin.storage.from(bucket).remove(files);
      if (rmError) throw rmError;
      removed += files.length;
      if (data.length < 1000) return;
    }
  };
  await walk(prefix);
  return removed;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const { confirm } = await req.json().catch(() => ({ confirm: null }));
  if (confirm !== "ELIMINAR") return json({ error: "Falta confirmar la eliminación." }, 400);

  // Quién es: siempre del JWT, nunca del cuerpo.
  const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user }, error: authError } = await asUser.auth.getUser();
  if (authError || !user) return json({ error: "Tu sesión expiró. Vuelve a entrar." }, 401);
  const uid = user.id;

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  // El registro es evidencia, no una condición: si falta la migración, la eliminación sigue.
  await admin.from("account_deletions").upsert({ user_id: uid }, { onConflict: "user_id", ignoreDuplicates: true });

  let files = 0;
  try {
    files += await emptyFolder(admin, "avatars", uid);
    files += await emptyFolder(admin, "verification-docs", uid);
  } catch (e) {
    console.error("delete-account storage", uid, e);
    return json({ error: "No pudimos borrar tus archivos. Intenta de nuevo en un momento." }, 500);
  }

  const { error: delError } = await admin.auth.admin.deleteUser(uid);
  if (delError) {
    console.error("delete-account auth", uid, delError);
    return json({ error: "No pudimos eliminar tu cuenta. Intenta de nuevo en un momento." }, 500);
  }

  await admin.from("account_deletions").update({ completed_at: new Date().toISOString(), files_removed: files }).eq("user_id", uid);
  return json({ ok: true });
});
