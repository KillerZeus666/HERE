import { Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Polygon, Stop } from "react-native-svg";
import { AlertTriangle } from "lucide-react-native";
import { isNegTag } from "@/lib/rating";
import type { TripStatus } from "@/lib/types";

type Tone = "pink" | "ok" | "warn" | "bad" | "neutral";
const tones: Record<Tone, string> = {
  pink: "bg-pink100 text-brandInk",
  ok: "bg-okSoft text-okInk",
  warn: "bg-warnSoft text-warnInk",
  bad: "bg-badSoft text-badInk",
  neutral: "bg-canvas text-ink2",
};

export function Badge({ label, tone = "pink", icon }: { label: string; tone?: Tone; icon?: React.ReactNode }) {
  const [bg, fg] = tones[tone].split(" ");
  return (
    <View className={`flex-row items-center gap-1 self-start rounded-full px-2.5 py-1 ${bg}`}>
      {icon}
      <Text className={`font-sansBold text-[12px] ${fg}`}>{label}</Text>
    </View>
  );
}

const STATUS: Record<TripStatus, { label: string; tone: Tone; dot: string }> = {
  route: { label: "En ruta", tone: "warn", dot: "bg-warn" },
  ok: { label: "Llegó bien", tone: "ok", dot: "bg-ok" },
  alert: { label: "Alerta", tone: "bad", dot: "bg-bad" },
};
export function StatusBadge({ status }: { status: TripStatus }) {
  const s = STATUS[status];
  return <Badge label={s.label} tone={s.tone} icon={<View className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />} />;
}

/** Roseta de verificación (estilo Instagram) en el degradado magenta de la marca. */
export function VerifiedSeal({ size = 16 }: { size?: number }) {
  const pts = Array.from({ length: 24 }, (_, i) => {
    const r = i % 2 ? 9.3 : 11.2, a = (i / 24) * Math.PI * 2 - Math.PI / 2;
    return `${(12 + Math.cos(a) * r).toFixed(2)},${(12 + Math.sin(a) * r).toFixed(2)}`;
  }).join(" ");
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel="Cuenta verificada">
      <Defs><LinearGradient id="vb" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#F051A5" /><Stop offset="1" stopColor="#C21A72" /></LinearGradient></Defs>
      <Polygon points={pts} fill="url(#vb)" stroke="url(#vb)" strokeWidth={2.2} strokeLinejoin="round" />
      <Path d="M7.8 12.4l2.8 2.8 5.6-5.8" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function VerifiedBadge() {
  return <Badge label="Verificada" tone="pink" icon={<VerifiedSeal size={14} />} />;
}

export function Tag({ label, count }: { label: string; count?: number }) {
  const neg = isNegTag(label);
  return (
    <View className={`flex-row items-center gap-1 rounded-full px-2.5 py-1 ${neg ? "bg-badSoft" : "bg-pink100"}`}>
      {neg ? <AlertTriangle size={12} color="#B91C1C" /> : null}
      <Text className={`font-sansSemi text-[12px] ${neg ? "text-badInk" : "text-ink"}`}>{label}{count != null ? ` · ${count}` : ""}</Text>
    </View>
  );
}
