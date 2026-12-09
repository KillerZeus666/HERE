import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";
import { ACCESSORIES, BACKGROUNDS, HAIR_COLORS, OUTFITS, SKIN, decodeAvatar, type AvatarSpec } from "@/lib/avatars";

/** Oscurece un color #RRGGBB (sombras de cuello y cabello). */
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, "0");
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

/** Cabello detrás de la cabeza. */
function HairBack({ style, color }: { style: number; color: string }) {
  switch (style) {
    case 0: return <Path d="M28 46 C26 22 40 17 50 17 C60 17 74 22 72 46 L75 88 C66 92 34 92 25 88 Z" fill={color} />;
    case 1: return <Path d="M27 50 C25 23 40 17 50 17 C60 17 75 23 73 50 L73 66 C66 69 34 69 27 66 Z" fill={color} />;
    case 2: return (
      <G fill={color}>
        {[[30, 30], [26, 44], [27, 58], [31, 70], [70, 30], [74, 44], [73, 58], [69, 70], [38, 20], [50, 16], [62, 20]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={10} />)}
      </G>
    );
    case 3: return <Circle cx={50} cy={17} r={10} fill={color} />;
    case 4: return <Path d="M64 28 C82 30 86 56 76 78 C73 62 70 46 62 36 Z" fill={color} />;
    case 6: return <Circle cx={50} cy={40} r={31} fill={color} />;
    default: return null;
  }
}

/** Cabello sobre la frente. */
function HairFront({ style, color }: { style: number; color: string }) {
  switch (style) {
    case 0: return <Path d="M30 45 C30 25 41 21 50 21 C61 21 70 27 70 45 C65 34 57 30 47 31 C40 32 34 37 30 45 Z" fill={color} />;
    case 1: return <Path d="M30 44 C29 25 41 20 50 20 C59 20 71 25 70 44 C69 38 67 35 64 34 C56 32 44 32 36 34 C33 35 31 38 30 44 Z" fill={color} />;
    case 2: return (
      <G fill={color}>
        {[[34, 30], [41, 25], [50, 23], [59, 25], [66, 30]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={7} />)}
      </G>
    );
    case 6: return <Path d="M31 42 C31 27 41 22 50 22 C59 22 69 27 69 42 C63 33 37 33 31 42 Z" fill={color} />;
    case 5: return <Path d="M30 47 C27 24 42 17 52 18 C64 19 72 28 70 45 C66 34 58 29 48 32 C40 35 34 40 30 47 Z" fill={color} />;
    default: return <Path d="M31 44 C30 26 41 22 50 22 C59 22 70 26 69 44 C64 32 36 32 31 44 Z" fill={color} />; // moño y cola: peinado hacia atrás
  }
}

function Accessory({ kind, hair }: { kind: number; hair: string }) {
  switch (ACCESSORIES[kind]) {
    case "Aretes": return <G fill="#F5C542"><Circle cx={31} cy={55} r={2.2} /><Circle cx={69} cy={55} r={2.2} /></G>;
    case "Gafas": return (
      <G stroke="#1A161D" strokeWidth={1.6} fill="#FFFFFF" fillOpacity={0.25}>
        <Circle cx={42.5} cy={48} r={5.2} /><Circle cx={57.5} cy={48} r={5.2} /><Path d="M47.7 48 H52.3" />
      </G>
    );
    case "Flor": return (
      <G>
        {[0, 72, 144, 216, 288].map((a) => <Circle key={a} cx={66 + Math.cos((a * Math.PI) / 180) * 3.6} cy={27 + Math.sin((a * Math.PI) / 180) * 3.6} r={3} fill="#F051A5" />)}
        <Circle cx={66} cy={27} r={2.2} fill="#FEF3C7" />
      </G>
    );
    case "Diadema": return <Path d="M31 38 C36 25 64 25 69 38" stroke={hair === "#B23A6E" ? "#FEF3C7" : "#F051A5"} strokeWidth={3.2} fill="none" strokeLinecap="round" />;
    default: return null;
  }
}

/** Dibuja un avatar ilustrado a partir de su código o de sus partes. */
export function IllustratedAvatar({ code, spec, size = 40 }: { code?: string; spec?: AvatarSpec; size?: number }) {
  const a = spec ?? decodeAvatar(code ?? "");
  const skin = SKIN[a.skin], hair = HAIR_COLORS[a.hairColor], outfit = OUTFITS[a.outfit];
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect width={100} height={100} fill={BACKGROUNDS[a.bg]} />
      <HairBack style={a.hair} color={hair} />
      <Path d="M16 104 C18 82 34 74 50 74 C66 74 82 82 84 104 Z" fill={outfit} />
      <Path d="M43 60 H57 V74 C57 78 43 78 43 74 Z" fill={shade(skin, 0.88)} />
      <Path d="M42 74 C45 80 55 80 58 74" stroke={shade(outfit, 0.8)} strokeWidth={2} fill="none" />
      <Circle cx={31} cy={49} r={4} fill={skin} />
      <Circle cx={69} cy={49} r={4} fill={skin} />
      <Ellipse cx={50} cy={46} rx={19} ry={22} fill={skin} />
      <HairFront style={a.hair} color={hair} />
      <Path d="M38.5 42 Q42.5 40 46 41.5 M54 41.5 Q57.5 40 61.5 42" stroke={shade(hair, 0.9)} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <Ellipse cx={42.5} cy={48} rx={1.8} ry={2.4} fill="#2B1B24" />
      <Ellipse cx={57.5} cy={48} rx={1.8} ry={2.4} fill="#2B1B24" />
      <Circle cx={38.5} cy={55} r={3.4} fill="#F59AD2" opacity={0.45} />
      <Circle cx={61.5} cy={55} r={3.4} fill="#F59AD2" opacity={0.45} />
      <Path d="M45.5 57.5 Q50 61.5 54.5 57.5" stroke="#B0476F" strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <Accessory kind={a.accessory} hair={hair} />
    </Svg>
  );
}
