import { Text, View } from "react-native";
import { COUNTRIES } from "@/lib/plates";
import type { CountryCode } from "@/lib/types";

interface Props { plate: string; size?: "sm" | "md" | "lg"; country?: CountryCode; moto?: boolean }

const S = {
  sm: { h: 22, font: 12, strip: 12, tagFont: 6, px: 6 },
  md: { h: 28, font: 15, strip: 15, tagFont: 7, px: 8 },
  lg: { h: 44, font: 24, strip: 22, tagFont: 9, px: 12 },
};

/** Placa: siempre blanca con la franja amarilla del país (objeto físico, no cambia en modo oscuro). */
export function Plate({ plate, size = "md", country = "CO", moto }: Props) {
  const s = S[size];
  const parts = plate.split("-");
  const tag = COUNTRIES[country].tag;
  if (moto && size === "lg") {
    return (
      <View accessibilityLabel={`Placa de moto ${plate}`} className="items-center overflow-hidden rounded-[10px] border border-[#DCD3E0] bg-white">
        <Text className="w-full bg-plate py-0.5 text-center font-sansBold text-[9px] text-[#5A4500]">{tag} · MOTO</Text>
        <Text className="px-3 pt-1 font-displaySemi text-[22px] text-[#1A161D]">{parts[0]}</Text>
        <Text className="px-3 pb-1.5 font-displaySemi text-[22px] text-[#1A161D]/80">{parts.slice(1).join("")}</Text>
      </View>
    );
  }
  return (
    <View accessibilityLabel={`Placa ${plate}`} style={{ height: s.h }} className="flex-row overflow-hidden rounded-lg border border-[#DCD3E0] bg-white">
      <View style={{ width: s.strip }} className="items-center justify-center bg-plate">
        <Text style={{ fontSize: s.tagFont, transform: [{ rotate: "-90deg" }], width: s.h }} className="text-center font-sansBold text-[#5A4500]">{tag}</Text>
      </View>
      <View style={{ paddingHorizontal: s.px }} className="flex-row items-center gap-1.5">
        {parts.map((p, i) => <Text key={i} style={{ fontSize: s.font, letterSpacing: 1 }} className={`font-displaySemi ${i % 2 ? "text-[#1A161D]/80" : "text-[#1A161D]"}`}>{p}</Text>)}
      </View>
    </View>
  );
}
