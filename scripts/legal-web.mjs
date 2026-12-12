// Genera las páginas públicas de docs/ (GitHub Pages) a partir de lib/legal.ts, para que la web
// y la app muestren siempre el mismo texto. Uso: npm run legal:web
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "docs");

// lib/legal.ts no importa nada: basta con transpilarlo a JS e importarlo.
const src = readFileSync(join(root, "lib", "legal.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const tmp = join(tmpdir(), `here-legal-${process.pid}.mjs`);
writeFileSync(tmp, js);
const { PRIVACY, TERMS, RESPONSIBLE, LEGAL_UPDATED } = await import(pathToFileURL(tmp).href);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const CSS = `
:root{--bg:#FDF2F8;--card:#fff;--ink:#111827;--ink2:#4B5563;--line:#FBCFE8;--brand:#E91E8C;--brandInk:#C21A72;--warn:#FEF3C7;--warnInk:#92400E}
@media (prefers-color-scheme:dark){:root{--bg:#0F0A0D;--card:#1C1418;--ink:#F9FAFB;--ink2:#D1D5DB;--line:#3B2531;--brandInk:#F9A8D4;--warn:#3A2A0A;--warnInk:#FCD34D}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:760px;margin:0 auto;padding:32px 20px 64px}
header{display:flex;align-items:center;gap:10px;margin-bottom:24px}
.logo{font-weight:800;font-size:22px;letter-spacing:.04em;color:var(--brandInk);text-decoration:none}
nav{margin-left:auto;display:flex;gap:16px;flex-wrap:wrap}
nav a,a{color:var(--brandInk)}
nav a{font-weight:600;text-decoration:none;padding:10px 0}
nav a[aria-current]{text-decoration:underline}
.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:24px;box-shadow:0 4px 16px rgba(233,30,140,.06)}
h1{font-size:28px;line-height:1.2;margin:0 0 4px}
h2{font-size:18px;margin:28px 0 8px}
.muted{color:var(--ink2);font-size:14px}
.note{background:var(--warn);color:var(--warnInk);border-radius:14px;padding:12px 16px;font-size:14px;margin-top:16px}
ol,ul{padding-left:22px}li{margin:6px 0}
footer{margin-top:24px;text-align:center}
`;

function page({ file, title, body }) {
  const links = [["privacidad.html", "Privacidad"], ["terminos.html", "Términos"], ["eliminar-cuenta.html", "Eliminar cuenta"]];
  const nav = links.map(([href, label]) => `<a href="${href}"${href === file ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  return `<!DOCTYPE html>
<html lang="es-CO">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · HERE</title>
<meta name="description" content="${esc(title)} de HERE, la app de seguridad para mujeres en Colombia.">
<style>${CSS}</style>
</head>
<body>
<main>
<header><a class="logo" href="index.html">HERE</a><nav aria-label="Documentos">${nav}</nav></header>
<article class="card">
${body}
</article>
<footer class="muted">${esc(RESPONSIBLE.name)} · NIT ${esc(RESPONSIBLE.nit)} · <a href="mailto:${esc(RESPONSIBLE.email)}">${esc(RESPONSIBLE.email)}</a></footer>
</main>
</body>
</html>
`;
}

const sections = (list) => list.map((s) => `<h2>${esc(s.title)}</h2>\n${s.body.map((p) => `<p>${esc(p)}</p>`).join("\n")}`).join("\n");

const pages = [
  {
    file: "privacidad.html",
    title: "Política de Tratamiento de Datos Personales",
    body: `<h1>Política de Tratamiento de Datos Personales</h1>\n<p class="muted">Ley 1581 de 2012 · Actualizada el ${esc(LEGAL_UPDATED)}</p>\n${sections(PRIVACY)}`,
  },
  {
    file: "terminos.html",
    title: "Términos de uso",
    body: `<h1>Términos de uso</h1>\n<p class="muted">Actualizados el ${esc(LEGAL_UPDATED)}</p>\n${sections(TERMS)}`,
  },
  {
    file: "eliminar-cuenta.html",
    title: "Eliminar tu cuenta",
    body: `<h1>Eliminar tu cuenta de HERE</h1>
<p class="muted">Derecho de supresión · Ley 1581 de 2012</p>
<h2>Desde la app</h2>
<ol>
<li>Abre HERE y entra a <strong>Mi perfil</strong>.</li>
<li>En <strong>Preferencias y privacidad</strong>, toca <strong>Eliminar mi cuenta</strong>.</li>
<li>Escribe <strong>ELIMINAR</strong> para confirmar. Si tienes un viaje en curso, termínalo primero.</li>
</ol>
<h2>Sin la app</h2>
<p>Escríbenos a <a href="mailto:${esc(RESPONSIBLE.email)}?subject=${encodeURIComponent("Eliminar mi cuenta de HERE")}">${esc(RESPONSIBLE.email)}</a> desde el correo con el que te registraste, con el asunto «Eliminar mi cuenta de HERE». Respondemos en máximo 15 días hábiles.</p>
<h2>Qué se borra</h2>
<ul>
<li>Tu perfil, tu foto y tu verificación de identidad (fotos del documento y selfie).</li>
<li>Tus viajes, ubicaciones, nivel de batería y alertas.</li>
<li>Tu círculo de confianza, sus fotos y tus notificaciones.</li>
</ul>
<h2>Qué se conserva</h2>
<ul>
<li>Tus reseñas de conductores quedan <strong>anónimas</strong>, sin ningún dato que te identifique, para que sigan protegiendo a la comunidad.</li>
<li>Solo la fecha de la eliminación, sin datos tuyos, como constancia de que atendimos tu solicitud.</li>
</ul>
<p class="note">La eliminación es inmediata y no se puede deshacer.</p>`,
  },
  {
    file: "index.html",
    title: "Documentos legales",
    body: `<h1>HERE</h1>
<p>App de seguridad para mujeres en Colombia: comparte tus viajes en vivo con tu círculo de confianza, consulta placas de conductores y activa alertas.</p>
<ul>
<li><a href="privacidad.html">Política de Tratamiento de Datos Personales</a></li>
<li><a href="terminos.html">Términos de uso</a></li>
<li><a href="eliminar-cuenta.html">Eliminar tu cuenta</a></li>
</ul>`,
  },
];

mkdirSync(out, { recursive: true });
for (const p of pages) writeFileSync(join(out, p.file), page(p));
// Sin Jekyll: GitHub Pages sirve los archivos tal cual.
writeFileSync(join(out, ".nojekyll"), "");
console.log(`Listo: ${pages.length} páginas en docs/`);
if (/\[/.test(JSON.stringify(RESPONSIBLE))) console.warn("⚠️  RESPONSIBLE en lib/legal.ts todavía tiene marcadores: complétalo antes de publicar las páginas.");
