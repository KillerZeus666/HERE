import { Text, View } from "react-native";
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";

const PIN = "M32 8.5c-8.2 0-14.8 6.4-14.8 14.5 0 10.6 12.5 22.6 14 24a1.2 1.2 0 0 0 1.6 0c1.5-1.4 14-13.4 14-24 0-8.1-6.6-14.5-14.8-14.5Z";
const HEART = "M32 29.8l-1-.9c-3.4-3.1-5.6-5.1-5.6-7.6a3.6 3.6 0 0 1 3.6-3.6c1.2 0 2.3.6 3 1.5.7-.9 1.8-1.5 3-1.5a3.6 3.6 0 0 1 3.6 3.6c0 2.5-2.2 4.5-5.6 7.6Z";

/** Ícono de la app: pin con corazón sobre ondas de ubicación. */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FF7EC2" /><Stop offset=".5" stopColor="#F051A5" /><Stop offset="1" stopColor="#9E0F5A" /></LinearGradient>
        <RadialGradient id="hl" cx=".22" cy=".12" r=".75"><Stop offset="0" stopColor="#fff" stopOpacity=".42" /><Stop offset=".55" stopColor="#fff" stopOpacity="0" /></RadialGradient>
      </Defs>
      <Rect width={64} height={64} rx={18} fill="url(#lg)" />
      <Rect width={64} height={64} rx={18} fill="url(#hl)" />
      <Ellipse cx={32} cy={50.5} rx={20} ry={6} fill="none" stroke="#fff" strokeOpacity={0.28} strokeWidth={1.6} />
      <Ellipse cx={32} cy={50.5} rx={11} ry={3.4} fill="none" stroke="#fff" strokeOpacity={0.6} strokeWidth={2} />
      <Path d={PIN} fill="#6D0B40" opacity={0.35} translateY={2} />
      <Path d={PIN} fill="#fff" />
      <Path d={HEART} fill="#F051A5" />
    </Svg>
  );
}

/** Wordmark: HER en rosado + E en vino (o blanca sobre fondos oscuros). */
export function Wordmark({ size = 26, dark = false }: { size?: number; dark?: boolean }) {
  return (
    <Text accessibilityLabel="HERE" style={{ fontSize: size * 1.3, lineHeight: size * 1.45 }} className="font-brand">
      <Text style={{ color: dark ? "#FF8FC8" : "#E0449A" }}>HER</Text>
      <Text style={{ color: dark ? "#FFFFFF" : "#2A0E25" }}>E</Text>
    </Text>
  );
}

export function Logo({ size = 24, dark = false }: { size?: number; dark?: boolean }) {
  return (
    <View className="flex-row items-center gap-2">
      <LogoMark size={Math.round(size * 1.3)} />
      <Wordmark size={Math.round(size * 0.9)} dark={dark} />
    </View>
  );
}
