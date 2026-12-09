import { Text, View } from "react-native";
import type { PlatformName } from "@/lib/types";

const P: Record<PlatformName, [string, string]> = {
  Uber: ["bg-[#1A161D]", "text-white"],
  DiDi: ["bg-[#FFE7D6]", "text-[#8A3300]"],
  InDrive: ["bg-[#E9F8C2]", "text-[#3B4A00]"],
  Taxi: ["bg-[#FFF3C4]", "text-[#5A4500]"],
  Picap: ["bg-line", "text-ink"],
};

export function PlatformChip({ platform }: { platform: PlatformName }) {
  const [bg, fg] = P[platform];
  return <View className={`rounded-full px-2 py-0.5 ${bg}`}><Text className={`font-sansSemi text-[12px] ${fg}`}>{platform}</Text></View>;
}
