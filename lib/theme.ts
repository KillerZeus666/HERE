// Colores del design system para usar donde NativeWind no llega (SVG, íconos, gradientes).
export const colors = {
  brand: "#F051A5",
  brand2: "#F077B5",
  brandInk: "#C21A72",
  pink300: "#F59AD2",
  pink200: "#F8B4DF",
  pink100: "#FBD0EB",
  ink: "#1A161D",
  ink2: "#635B68",
  canvas: "#F9F8FA",
  line: "#EFEAF1",
  muted: "#E3DDE6",
  deep: "#2A0E25",
  ok: "#10B981",
  okInk: "#047857",
  warn: "#F59E0B",
  warnInk: "#92400E",
  bad: "#EF4444",
  badInk: "#B91C1C",
  plate: "#FFD84D",
  white: "#FFFFFF",
  night: { bg: "#151118", card: "#231D27", line: "#382F3D", text: "#F5EFF4", text2: "#BBB1C1" },
} as const;

export const brandGradient = ["#FF7EC2", "#F051A5", "#9E0F5A"] as const;
