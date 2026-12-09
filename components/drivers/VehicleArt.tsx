import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { vehicleColor } from "@/lib/rating";

/** Llanta con rin de cinco radios. */
function Wheel({ cx, cy }: { cx: number; cy: number }) {
  return (
    <G>
      <Circle cx={cx} cy={cy} r={15} fill="#1F2937" />
      <Circle cx={cx} cy={cy} r={9} fill="#E5E7EB" />
      {[0, 72, 144, 216, 288].map((a) => {
        const r = (a * Math.PI) / 180;
        return <Path key={a} d={`M${cx} ${cy} L${cx + Math.cos(r) * 8} ${cy + Math.sin(r) * 8}`} stroke="#9CA3AF" strokeWidth={2} strokeLinecap="round" />;
      })}
      <Circle cx={cx} cy={cy} r={2.6} fill="#4B5563" />
    </G>
  );
}

/**
 * Ilustración del vehículo (vista lateral) en el color registrado; rosa de la marca si no hay color.
 * Incluye sombra y una línea de vía suave debajo.
 */
export function VehicleArt({ vehicle, moto, size = 56, road = false }: { vehicle: string; moto?: boolean; size?: number; road?: boolean }) {
  const c = vehicleColor(vehicle);
  const h = size * (road ? 0.5 : 0.42);
  if (moto) return (
    <Svg width={size} height={h} viewBox={`0 0 220 ${road ? 110 : 92}`}>
      <Ellipse cx={110} cy={88} rx={80} ry={5} fill="#000" opacity={0.08} />
      {road ? <Path d="M10 102 H210" stroke="#F8B4DF" strokeWidth={3} strokeLinecap="round" strokeDasharray="14 10" /> : null}
      <Circle cx={58} cy={70} r={17} fill="none" stroke="#1F2937" strokeWidth={6} />
      <Circle cx={162} cy={70} r={17} fill="none" stroke="#1F2937" strokeWidth={6} />
      <Path d="M58 70 L92 40 H130 L162 70" stroke={c} strokeWidth={9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M120 40 L132 20 H150" stroke="#1F2937" strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Rect x={86} y={30} width={36} height={9} rx={4.5} fill="#1F2937" />
    </Svg>
  );
  return (
    <Svg width={size} height={h} viewBox={`0 0 220 ${road ? 110 : 92}`} accessibilityLabel="Ilustración del vehículo">
      <Defs>
        <LinearGradient id="body" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.35} />
          <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="1" stopColor="#000000" stopOpacity={0.12} />
        </LinearGradient>
        <LinearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#EAF4FC" />
          <Stop offset="1" stopColor="#BBD7EE" />
        </LinearGradient>
      </Defs>

      {/* Sombra y vía */}
      <Ellipse cx={110} cy={89} rx={94} ry={5.5} fill="#000" opacity={0.08} />
      {road ? <Path d="M6 102 H214" stroke="#F8B4DF" strokeWidth={3} strokeLinecap="round" strokeDasharray="14 10" /> : null}

      {/* Carrocería (sedán) con arcos de rueda */}
      <Path
        d="M14 66 C14 58 18 52 28 50 L52 47 C62 36 74 29 92 28 L126 28 C140 28 150 34 162 45 L188 49 C198 51 204 56 205 63 L205 68 C205 72 202 74 198 74 L178 74 A18 18 0 0 0 142 74 L80 74 A18 18 0 0 0 44 74 L22 74 C17 74 14 71 14 66 Z"
        fill={c} />
      <Path
        d="M14 66 C14 58 18 52 28 50 L52 47 C62 36 74 29 92 28 L126 28 C140 28 150 34 162 45 L188 49 C198 51 204 56 205 63 L205 68 C205 72 202 74 198 74 L178 74 A18 18 0 0 0 142 74 L80 74 A18 18 0 0 0 44 74 L22 74 C17 74 14 71 14 66 Z"
        fill="url(#body)" stroke="#111827" strokeOpacity={0.12} strokeWidth={1} />

      {/* Ventanas */}
      <Path d="M60 47 C68 38 78 33 92 33 L111 33 L111 47 Z" fill="url(#glass)" />
      <Path d="M117 33 L126 33 C136 33 144 38 153 46 L117 47 Z" fill="url(#glass)" />
      <Path d="M66 44 C72 39 78 36 86 35" stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={1.6} strokeLinecap="round" fill="none" />

      {/* Líneas de puerta, manijas y espejo */}
      <Path d="M30 55 L192 57" stroke="#111827" strokeOpacity={0.12} strokeWidth={1.2} />
      <Path d="M114 33 L114 72" stroke="#111827" strokeOpacity={0.15} strokeWidth={1.2} />
      <Rect x={94} y={58} width={10} height={2.6} rx={1.3} fill="#111827" opacity={0.25} />
      <Rect x={136} y={59} width={10} height={2.6} rx={1.3} fill="#111827" opacity={0.25} />
      <Path d="M150 44 L157 42 L158 47 L152 48 Z" fill={c} stroke="#111827" strokeOpacity={0.2} strokeWidth={0.8} />

      {/* Luces */}
      <Path d="M192 54 C198 54 202 57 203 61 L195 61 C193 59 192 57 192 54 Z" fill="#FFF3C4" stroke="#F59E0B" strokeOpacity={0.5} strokeWidth={0.8} />
      <Rect x={14.5} y={56} width={6} height={7} rx={2} fill="#EF4444" />

      <Wheel cx={62} cy={74} />
      <Wheel cx={160} cy={74} />
    </Svg>
  );
}
