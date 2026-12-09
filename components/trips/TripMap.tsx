import { View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { colors } from "@/lib/theme";

/** Mapa ilustrado (placeholder). Reemplazar por react-native-maps + Google Maps API. */
export function TripMap({ progress = 0.4, alert = false, height = 200 }: { progress?: number; alert?: boolean; height?: number }) {
  const x = 40 + progress * 260, y = 150 - progress * 100;
  return (
    <View style={{ height }} className="overflow-hidden rounded-card bg-[#F3EEF4] dark:bg-night-card">
      <Svg width="100%" height="100%" viewBox="0 0 340 200" preserveAspectRatio="xMidYMid slice">
        <Rect width={340} height={200} fill="transparent" />
        {[30, 80, 130, 180].map((yy) => <Path key={yy} d={`M0 ${yy} H340`} stroke="#fff" strokeWidth={8} opacity={0.7} />)}
        {[60, 150, 240].map((xx) => <Path key={xx} d={`M${xx} 0 V200`} stroke="#fff" strokeWidth={8} opacity={0.7} />)}
        <Path d="M40 150 C120 150 140 90 200 90 S280 60 300 50" stroke={colors.pink200} strokeWidth={6} fill="none" strokeLinecap="round" />
        <Circle cx={40} cy={150} r={7} fill={colors.ink} />
        <Circle cx={300} cy={50} r={8} fill={colors.brand} stroke="#fff" strokeWidth={3} />
        <Circle cx={x} cy={y} r={18} fill={alert ? colors.bad : colors.brand} opacity={0.2} />
        <Circle cx={x} cy={y} r={9} fill={alert ? colors.bad : colors.brand} stroke="#fff" strokeWidth={3} />
      </Svg>
    </View>
  );
}
