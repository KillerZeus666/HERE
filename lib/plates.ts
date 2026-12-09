import type { CountryCode, VehicleType } from "./types";

type Pattern = [string, number[]]; // L=letra N=número X=alfanumérico C=consonante · posiciones de guion

interface Country {
  name: string;
  dial: string;
  tag: string;
  doc: string;
  docShort: string;
  car: { pats?: Pattern[]; flex?: boolean; hint: string; ex: string };
  moto: { pats?: Pattern[]; flex?: boolean; hint: string; ex: string };
}

export const COUNTRIES: Record<CountryCode, Country> = {
  CO: { name: "Colombia", dial: "+57", tag: "COL", doc: "Cédula de ciudadanía", docShort: "cédula",
    car: { pats: [["LLLNNN", [3]]], hint: "3 letras y 3 números", ex: "ABC-123" },
    moto: { pats: [["LLLNNL", [3]]], hint: "3 letras, 2 números y 1 letra", ex: "ABC-12D" } },
  MX: { name: "México", dial: "+52", tag: "MEX", doc: "Credencial INE", docShort: "INE",
    car: { flex: true, hint: "6 o 7 letras y números; cambia según el estado", ex: "ABC-1234" },
    moto: { flex: true, hint: "5 a 7 letras y números", ex: "ABC-12" } },
  PE: { name: "Perú", dial: "+51", tag: "PER", doc: "DNI", docShort: "DNI",
    car: { pats: [["LXXNNN", [3]]], hint: "1 letra, 2 letras o números y 3 números", ex: "F5U-597" },
    moto: { pats: [["LLLNNNN", [3]], ["XXNNNN", [2]]], hint: "3 letras y 4 números", ex: "ABC-1234" } },
  CL: { name: "Chile", dial: "+56", tag: "CHL", doc: "Cédula de identidad", docShort: "cédula",
    car: { pats: [["CCCCNN", [2, 4]], ["LLNNNN", [2]]], hint: "4 letras y 2 números", ex: "BC-DF-12" },
    moto: { flex: true, hint: "5 o 6 letras y números", ex: "BCD-12" } },
  AR: { name: "Argentina", dial: "+54", tag: "ARG", doc: "DNI", docShort: "DNI",
    car: { pats: [["LLNNNLL", [2, 5]], ["LLLNNN", [3]]], hint: "2 letras, 3 números y 2 letras", ex: "AB-123-CD" },
    moto: { pats: [["LNNNLLL", [1, 4]], ["NNNLLL", [3]]], hint: "1 letra, 3 números y 3 letras", ex: "A-123-BCD" } },
  EC: { name: "Ecuador", dial: "+593", tag: "ECU", doc: "Cédula de identidad", docShort: "cédula",
    car: { pats: [["LLLNNNN", [3]], ["LLLNNN", [3]]], hint: "3 letras y 4 números", ex: "PBC-1234" },
    moto: { flex: true, hint: "5 a 7 letras y números", ex: "ABC-12" } },
  ES: { name: "España", dial: "+34", tag: "ESP", doc: "DNI o NIE", docShort: "DNI",
    car: { pats: [["NNNNCCC", [4]]], hint: "4 números y 3 consonantes", ex: "1234-BCD" },
    moto: { pats: [["NNNNCCC", [4]]], hint: "4 números y 3 consonantes", ex: "1234-BCD" } },
};

const CLS: Record<string, RegExp> = { L: /[A-Z]/, N: /[0-9]/, X: /[A-Z0-9]/, C: /[BCDFGHJKLMNPRSTVWXYZ]/ };
export const CLS_TXT: Record<string, string> = { L: "una letra", N: "un número", X: "una letra o un número", C: "una consonante" };

export const rawOf = (p: string) => p.toUpperCase().replace(/[^A-Z0-9]/g, "");
const fits = (raw: string, pat: string) => raw.length <= pat.length && [...raw].every((ch, i) => CLS[pat[i]].test(ch));
const fmtWith = (raw: string, dashes: number[]) => [...raw].map((ch, i) => (dashes.includes(i) ? "-" : "") + ch).join("");

export interface PlateCheck { prefix: boolean; full: boolean; formatted: string; next: string | null }

export function plateCheck(cc: CountryCode, raw: string, type: VehicleType = "car"): PlateCheck {
  const spec = COUNTRIES[cc][type];
  if (spec.flex) {
    const prefix = raw.length <= 7;
    const full = prefix && raw.length >= (type === "moto" ? 5 : 6) && /[A-Z]/.test(raw) && /[0-9]/.test(raw);
    return { prefix, full, formatted: raw.length > 3 ? raw.slice(0, 3) + "-" + raw.slice(3) : raw, next: raw.length >= 7 ? null : "X" };
  }
  const pats = spec.pats ?? [];
  const pre = pats.filter(([p]) => fits(raw, p));
  const full = pre.find(([p]) => p.length === raw.length);
  const nexts = [...new Set(pre.map(([p]) => p[raw.length]).filter(Boolean))];
  return {
    prefix: pre.length > 0,
    full: !!full,
    formatted: fmtWith(raw, (full ?? pre[0] ?? pats[0])[1]),
    next: nexts.length === 1 ? nexts[0] : nexts.length ? "X" : null,
  };
}

/** Aplica la máscara del país: deja pasar solo caracteres válidos y devuelve el error si se rechazó alguno. */
export function maskPlate(cc: CountryCode, input: string, type: VehicleType) {
  const raw = rawOf(input);
  let ok = "";
  let error = "";
  for (const ch of raw) {
    if (plateCheck(cc, ok + ch, type).prefix) ok += ch;
    else {
      const nx = plateCheck(cc, ok, type).next;
      error = nx ? `Aquí va ${CLS_TXT[nx]}` : "La placa ya está completa";
      break;
    }
  }
  const check = plateCheck(cc, ok, type);
  return { value: check.formatted, complete: check.full, error, next: check.next };
}
