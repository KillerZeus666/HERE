/** Formatos de fecha en español usados en toda la app (hora local del teléfono). */
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const two = (n: number) => String(n).padStart(2, "0");
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export const minutesSince = (iso: string | number) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));

/** "hace 25 min" · "hace 2 h" · "hoy 7:10" · "ayer" · "02 dic" */
export function ago(iso: string) {
  const d = new Date(iso);
  const m = minutesSince(iso);
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${m} min`;
  if (m < 6 * 60) return `hace ${Math.round(m / 60)} h`;
  if (sameDay(d, new Date())) return `hoy ${d.getHours()}:${two(d.getMinutes())}`;
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (sameDay(d, y)) return "ayer";
  return `${two(d.getDate())} ${MONTHS[d.getMonth()]}`;
}

/** Fecha de un testimonio: "Hoy · hace 2 h" o "02 dic 2026". */
export function reviewDate(iso: string) {
  const d = new Date(iso);
  if (sameDay(d, new Date())) {
    const m = minutesSince(iso);
    return m < 1 ? "Ahora" : m < 6 * 60 ? `Hoy · ${ago(iso)}` : `Hoy · ${d.getHours()}:${two(d.getMinutes())}`;
  }
  return `${two(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "mar 2025" */
export const monthYear = (iso: string) => { const d = new Date(iso); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

/** "21:42" */
export const clock = (iso: string) => { const d = new Date(iso); return `${two(d.getHours())}:${two(d.getMinutes())}`; };

/** Segundos promedio de respuesta → "1 min" · "45 s" · "—" */
export const responseTime = (secs: number | null | undefined) =>
  secs == null ? "—" : secs < 60 ? `${secs} s` : secs < 3600 ? `${Math.round(secs / 60)} min` : `${Math.round(secs / 3600)} h`;
