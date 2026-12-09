import { useId } from "react";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import type { VehicleType } from "@/lib/types";

const PINK = "#E91E8C";
const PINK_LIGHT = "#F472B6";
const PINK_DEEP = "#BE185D";
const DARK = "#1F2937";

/** Placa de moto en Colombia: 3 letras, 2 números y 1 letra al final (ABC 12D). */
const MOTO_PLATE = /^[A-Z]{3}\d{2}[A-Z]$/;

/** Tipo de vehículo: el registrado si lo hay; si no, se deduce de la placa (moto si termina en letra tipo ABC 12D). */
export function vehicleTypeOf(plate?: string | null, registered?: VehicleType | null): VehicleType {
  if (registered) return registered;
  const raw = (plate ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return MOTO_PLATE.test(raw) ? "moto" : "car";
}

/** Rin moderno: llanta oscura, rin claro con cinco radios y centro claro. */
function Wheel({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const rim = r * 0.6;
  return (
    <G>
      <Circle cx={cx} cy={cy} r={r} fill={DARK} />
      <Circle cx={cx} cy={cy} r={r - 2.2} fill="none" stroke="#374151" strokeWidth={1.2} />
      <Circle cx={cx} cy={cy} r={rim} fill="#F3F4F6" />
      {[18, 90, 162, 234, 306].map((a) => {
        const t = (a * Math.PI) / 180;
        return <Path key={a} d={`M${cx} ${cy} L${cx + Math.cos(t) * (rim - 1.2)} ${cy + Math.sin(t) * (rim - 1.2)}`} stroke="#CBD5E1" strokeWidth={2.4} strokeLinecap="round" />;
      })}
      <Circle cx={cx} cy={cy} r={rim * 0.36} fill="#FFFFFF" stroke="#9CA3AF" strokeWidth={1} />
    </G>
  );
}

interface Props {
  type: VehicleType;
  /** compact: tarjetas de la lista · hero: cabecera de Ver conductor (con vía y destello del faro). */
  variant?: "compact" | "hero";
  /** Ancho en px (alto proporcional 220×120). */
  width?: number;
}

/** Ilustración vectorial de perfil (carro o moto) en rosa de la marca. Decorativa. */
export function VehicleIllustration({ type, variant = "compact", width }: Props) {
  const hero = variant === "hero";
  const w = width ?? (hero ? 240 : 54);
  const h = (w * 120) / 220;
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const body = `vb${id}`;
  const glass = `vg${id}`;
  const common = { width: w, height: h, viewBox: "0 0 220 120", accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" as const };

  const defs = (
    <Defs>
      <LinearGradient id={body} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={PINK_LIGHT} />
        <Stop offset="0.45" stopColor={PINK} />
        <Stop offset="1" stopColor={PINK_DEEP} />
      </LinearGradient>
      <LinearGradient id={glass} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.95} />
        <Stop offset="1" stopColor="#FBCFE8" stopOpacity={0.85} />
      </LinearGradient>
    </Defs>
  );
  const road = hero ? <Path d="M8 115 H212" stroke="#F9A8D4" strokeWidth={2.5} strokeLinecap="round" strokeDasharray="14 10" opacity={0.8} /> : null;

  if (type === "moto") return (
    <Svg {...common}>
      {defs}
      <Ellipse cx={111} cy={108} rx={84} ry={5} fill="#831843" opacity={0.13} />
      {road}

      {/* Destello del faro */}
      {hero ? <Path d="M176 36 L206 26 L206 52 L176 44 Z" fill="#FEF3C7" opacity={0.45} /> : null}

      <Wheel cx={52} cy={90} r={18} />
      <Wheel cx={170} cy={90} r={18} />

      {/* Horquilla y guardabarros delantero */}
      <Path d="M164 34 L170 90" stroke={DARK} strokeWidth={5} strokeLinecap="round" />
      <Path d="M148 86 A23 23 0 0 1 192 80" stroke={`url(#${body})`} strokeWidth={6} fill="none" strokeLinecap="round" />

      {/* Piso y escudo frontal */}
      <Rect x={104} y={76} width={44} height={8} rx={4} fill={DARK} />
      <Path d="M134 82 C138 64 146 46 156 32 L166 27 C170 26 173 29 171 33 C163 48 157 64 153 84 L139 84 C136 84 134 83 134 82 Z" fill={`url(#${body})`} />

      {/* Carenado trasero */}
      <Path d="M22 76 C22 60 36 52 58 52 L104 54 C110 54 114 58 114 64 L114 80 L80 80 C76 70 66 66 54 66 C42 66 34 72 32 80 L26 80 C24 80 22 78 22 76 Z" fill={`url(#${body})`} />
      <Path d="M42 58 C60 56 80 56 100 58" stroke="#FFFFFF" strokeOpacity={0.5} strokeWidth={2.2} strokeLinecap="round" fill="none" />
      <Rect x={22.5} y={62} width={5} height={8} rx={2.2} fill="#FB7185" />

      {/* Asiento ergonómico */}
      <Path d="M42 53 C42 45 52 41 68 41 L94 42 C103 42 108 46 108 51 L108 54 L42 54 Z" fill={DARK} />
      <Path d="M52 45 C62 43.5 78 43.5 92 44.5" stroke="#FFFFFF" strokeOpacity={0.18} strokeWidth={1.8} strokeLinecap="round" fill="none" />

      {/* Manillar, puño y espejo */}
      <Path d="M166 30 L161 18" stroke={DARK} strokeWidth={5} strokeLinecap="round" />
      <Path d="M150 18 L174 18" stroke={DARK} strokeWidth={5} strokeLinecap="round" />
      <Path d="M157 18 L151 8" stroke={DARK} strokeWidth={2.4} strokeLinecap="round" />
      <Ellipse cx={149.5} cy={6.5} rx={5.5} ry={3.2} fill={DARK} />

      {/* Faro */}
      <Ellipse cx={172} cy={40} rx={4.2} ry={6} fill="#FFF7D6" stroke="#F59E0B" strokeOpacity={0.45} strokeWidth={0.8} />
    </Svg>
  );

  return (
    <Svg {...common}>
      {defs}
      <Ellipse cx={112} cy={105} rx={92} ry={6} fill="#831843" opacity={0.13} />
      {road}

      {/* Destello del faro */}
      {hero ? <Path d="M204 64 L218 58 L218 80 L204 74 Z" fill="#FEF3C7" opacity={0.5} /> : null}

      {/* Carrocería con arcos de rueda y brillo en el techo */}
      <Path d="M16 78 C16 69 21 63 31 61 L56 57 C67 44 80 37 98 36 L132 36 C146 36 156 42 168 54 L192 58 C202 60 208 66 208 74 L208 80 C208 85 205 88 200 88 L182 88 A20 20 0 0 0 142 88 L84 88 A20 20 0 0 0 44 88 L24 88 C19 88 16 85 16 80 Z"
        fill={`url(#${body})`} />
      <Path d="M82 41.5 C92 39.5 104 39 128 39.2" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={2.4} strokeLinecap="round" fill="none" />

      {/* Ventanas */}
      <Path d="M66 56 C74 47 84 41.5 98 41.5 L116 41.5 L116 56 Z" fill={`url(#${glass})`} />
      <Path d="M122 41.5 L131 41.5 C141 41.5 149 46 158 55 L122 56 Z" fill={`url(#${glass})`} />
      <Path d="M74 52 C79 47 85 44.5 92 44" stroke="#FFFFFF" strokeWidth={1.8} strokeLinecap="round" fill="none" />

      {/* Línea de cintura, puerta, manijas y espejo */}
      <Path d="M30 65 L198 67" stroke="#831843" strokeOpacity={0.18} strokeWidth={1.2} />
      <Path d="M119 41.5 L119 86" stroke="#831843" strokeOpacity={0.2} strokeWidth={1.2} />
      <Rect x={98} y={70} width={11} height={2.8} rx={1.4} fill="#831843" opacity={0.3} />
      <Rect x={140} y={71} width={11} height={2.8} rx={1.4} fill="#831843" opacity={0.3} />
      <Path d="M155 52 L163 50 L164 55.5 L157.5 56.5 Z" fill={PINK_DEEP} />

      {/* Faros */}
      <Path d="M195 63.5 C201 63.5 205.5 66.5 207 71 L197.5 71 C195.8 69 195 66.5 195 63.5 Z" fill="#FFF7D6" stroke="#F59E0B" strokeOpacity={0.45} strokeWidth={0.8} />
      <Rect x={16.5} y={66} width={6} height={8.5} rx={2.5} fill="#FB7185" />

      <Wheel cx={64} cy={88} r={17} />
      <Wheel cx={162} cy={88} r={17} />
    </Svg>
  );
}
