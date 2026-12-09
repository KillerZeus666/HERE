import { COUNTRIES } from "./plates";
import type { CountryCode } from "./types";

/** Número internacional solo con dígitos: si el guardado ya trae el indicativo, se respeta. */
export function intlDigits(phone: string, country: CountryCode) {
  const d = phone.replace(/\D/g, "");
  const dial = COUNTRIES[country].dial.replace(/\D/g, "");
  if (phone.trim().startsWith("+") || (d.startsWith(dial) && d.length > 10)) return d;
  return dial + d;
}

/** "+57 310 123 4567". */
export function prettyPhone(phone: string, country: CountryCode) {
  if (!phone.trim()) return "";
  const all = intlDigits(phone, country);
  const dial = COUNTRIES[country].dial.replace(/\D/g, "");
  const local = all.startsWith(dial) ? all.slice(dial.length) : all;
  const g = local.length === 10 ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : local.replace(/(\d{3})(?=\d)/g, "$1 ");
  return all.startsWith(dial) ? `+${dial} ${g}` : `+${g}`;
}
