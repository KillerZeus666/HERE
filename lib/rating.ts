import type { Driver } from "./types";

export const totalReviews = (d: Driver) => d.dist.reduce((a, b) => a + b, 0);
export const rating = (d: Driver) => {
  const t = totalReviews(d);
  return t ? d.dist.reduce((a, c, i) => a + c * (5 - i), 0) / t : 0;
};
export const fmtRating = (n: number) => n.toFixed(1).replace(".", ",");
export const NEG_TAGS = ["Desvío de ruta", "Conducción imprudente", "Comentarios incómodos", "Vehículo no coincidía", "Cancela o cobra de más"];
export const POS_TAGS = ["Puntual", "Conducción segura", "Ruta respetada", "Muy amable", "Auto limpio"];
/** Etiquetas negativas de versiones anteriores: siguen marcándose en rojo en reseñas antiguas. */
const LEGACY_NEG_TAGS = ["Alerta de acoso", "Conducción brusca", "Cobro indebido"];
export const isNegTag = (t: string) => NEG_TAGS.includes(t) || LEGACY_NEG_TAGS.includes(t);

const CAR_COLORS: Record<string, string> = {
  rojo: "#E11D48", roja: "#E11D48", gris: "#8E8A93", blanco: "#F4F2F5", blanca: "#F4F2F5",
  negro: "#2A262D", negra: "#2A262D", azul: "#3B6CF6", amarillo: "#F7C325", verde: "#16A34A",
};
export const vehicleColor = (vehicle: string) => CAR_COLORS[(vehicle.split("·")[1] ?? "").trim().toLowerCase()] ?? "#F051A5";
export const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
