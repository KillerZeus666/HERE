// Genera las páginas públicas (docs/) a partir de lib/legal.ts, para que la web diga exactamente lo mismo que la app.
// Uso: npm run legal:pages   (y publicar docs/ con GitHub Pages: Settings → Pages → rama main, carpeta /docs)
//
// Páginas: index.html, privacy.html (Política de Tratamiento de Datos), terms.html (Términos de uso) y
// delete-account.html (cómo eliminar la cuenta sin la app, exigida por Google Play).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "docs");

// lib/legal.ts no importa nada: se transpila a JS y se carga como módulo.
const source = readFileSync(join(root, "lib", "legal.ts"), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText;
const legal = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
const { RESPONSIBLE, LEGAL_UPDATED, PRIVACY, TERMS } = legal;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const page = (title, body) => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · HERE</title>
<style>
  :root { color-scheme: light dark; --ink: #111827; --ink2: #4B5563; --bg: #FFFFFF; --soft: #FDF2F8; --line: #FBCFE8; --brand: #BE185D; }
  @media (prefers-color-scheme: dark) { :root { --ink: #F9FAFB; --ink2: #D1D5DB; --bg: #1A1018; --soft: #2A1626; --line: #4A2440; --brand: #F9A8D4; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  header { background: var(--soft); border-bottom: 1px solid var(--line); }
  .wrap { max-width: 760px; margin: 0 auto; padding: 24px 20px; }
  .logo { font-weight: 800; font-size: 24px; letter-spacing: 1px; text-decoration: none; color: var(--brand); }
  nav { margin-top: 8px; display: flex; gap: 16px; flex-wrap: wrap; }
  nav a, main a { color: var(--brand); }
  h1 { font-size: 28px; line-height: 1.25; margin: 8px 0 4px; }
  h2 { font-size: 19px; margin: 28px 0 8px; }
  p, li { color: var(--ink2); }
  .updated { font-size: 14px; color: var(--ink2); }
  .card { background: var(--soft); border: 1px solid var(--line); border-radius: 16px; padding: 16px 20px; margin: 16px 0; }
  footer { border-top: 1px solid var(--line); margin-top: 40px; font-size: 14px; color: var(--ink2); }
</style>
</head>
<body>
<header><div class="wrap">
  <a class="logo" href="index.html">HERE</a>
  <nav aria-label="Documentos"><a href="privacy.html">Política de privacidad</a><a href="terms.html">Términos de uso</a><a href="delete-account.html">Eliminar mi cuenta</a></nav>
</div></header>
<main class="wrap">
${body}
</main>
<footer><div class="wrap">${esc(RESPONSIBLE.name)} · NIT ${esc(RESPONSIBLE.nit)} · ${esc(RESPONSIBLE.address)} · <a href="mailto:${esc(RESPONSIBLE.email)}">${esc(RESPONSIBLE.email)}</a></div></footer>
</body>
</html>
`;

const doc = (title, sections) => page(title, `<h1>${esc(title)}</h1>
<p class="updated">Última actualización: ${esc(LEGAL_UPDATED)}</p>
${sections.map((s) => `<h2>${esc(s.title)}</h2>\n${s.body.map((p) => `<p>${esc(p)}</p>`).join("\n")}`).join("\n")}`);

const deletion = page("Eliminar tu cuenta de HERE", `<h1>Eliminar tu cuenta de HERE</h1>
<p>Puedes eliminar tu cuenta y todos tus datos cuando quieras.</p>
<div class="card">
  <h2>Desde la app</h2>
  <p>Abre HERE → <strong>Mi perfil</strong> → <strong>Preferencias y privacidad</strong> → <strong>Eliminar mi cuenta</strong>, escribe ELIMINAR y confirma. Se borra al instante.</p>
</div>
<div class="card">
  <h2>Sin la app</h2>
  <p>Escríbenos a <a href="mailto:${esc(RESPONSIBLE.email)}?subject=${encodeURIComponent("Eliminar mi cuenta de HERE")}">${esc(RESPONSIBLE.email)}</a> desde el correo con el que te registraste, con el asunto «Eliminar mi cuenta de HERE». Confirmamos que eres la titular y la eliminamos en máximo 15 días hábiles (Ley 1581 de 2012).</p>
</div>
<h2>Qué se borra</h2>
<ul>
  <li>Tu cuenta, tu perfil y tu verificación de identidad, incluidas las fotos de tu documento y tu selfie.</li>
  <li>Tus viajes, ubicaciones, alertas y avisos.</li>
  <li>Tu círculo de confianza y las fotos de tus contactos.</li>
  <li>Tus reseñas de conductores.</li>
</ul>
<h2>Qué se conserva</h2>
<p>Solo una constancia, sin datos personales, de que atendimos tu solicitud. Si otra usuaria te tenía en su círculo, ella conserva el nombre y el número con que te agregó.</p>
<p>Más detalles en la <a href="privacy.html">Política de Tratamiento de Datos</a>.</p>`);

const index = page("HERE", `<h1>HERE</h1>
<p>Cada viaje acompañado. Cada conductor, verificado por otras mujeres.</p>
<ul>
  <li><a href="privacy.html">Política de Tratamiento de Datos Personales</a></li>
  <li><a href="terms.html">Términos de uso</a></li>
  <li><a href="delete-account.html">Eliminar tu cuenta</a></li>
</ul>`);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "index.html"), index);
writeFileSync(join(out, "privacy.html"), doc("Política de Tratamiento de Datos Personales", PRIVACY));
writeFileSync(join(out, "terms.html"), doc("Términos de uso", TERMS));
writeFileSync(join(out, "delete-account.html"), deletion);
writeFileSync(join(out, ".nojekyll"), "");
console.log("Páginas generadas en docs/: index, privacy, terms, delete-account");
if (/\[.*\]/.test(JSON.stringify(RESPONSIBLE))) console.warn("⚠️  RESPONSIBLE en lib/legal.ts todavía tiene marcadores: complétalo antes de publicar.");
