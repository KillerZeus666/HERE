import Svg, { Circle, Path, Rect } from "react-native-svg";
import { vehicleColor } from "@/lib/rating";

export function VehicleArt({ vehicle, moto, size = 56 }: { vehicle: string; moto?: boolean; size?: number }) {
  const c = vehicleColor(vehicle);
  if (moto) return (
    <Svg width={size} height={size * 0.6} viewBox="0 0 60 36">
      <Circle cx={12} cy={26} r={8} fill="none" stroke="#1A161D" strokeWidth={3} />
      <Circle cx={48} cy={26} r={8} fill="none" stroke="#1A161D" strokeWidth={3} />
      <Path d="M12 26 L24 14 H36 L48 26 M30 14 L34 6 H40" stroke={c} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
  return (
    <Svg width={size} height={size * 0.6} viewBox="0 0 60 36">
      <Path d="M6 24 L10 14 Q12 9 18 9 H38 Q44 9 47 14 L54 20 Q56 22 56 25 V28 H4 V26 Q4 24 6 24Z" fill={c} stroke="#1A161D" strokeOpacity={0.15} />
      <Rect x={16} y={12} width={11} height={7} rx={2} fill="#CFE6F5" />
      <Rect x={30} y={12} width={11} height={7} rx={2} fill="#CFE6F5" />
      <Circle cx={16} cy={28} r={5.5} fill="#1A161D" /><Circle cx={45} cy={28} r={5.5} fill="#1A161D" />
    </Svg>
  );
}
