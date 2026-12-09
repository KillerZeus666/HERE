import { View } from "react-native";
import { Search } from "lucide-react-native";
import { Input } from "@/components/ui";
import { colors } from "@/lib/theme";

export function PlateSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Input value={value} onChangeText={(v) => onChange(v.toUpperCase())} placeholder="Busca una placa o nombre" autoCapitalize="characters"
      left={<View className="mr-2"><Search size={20} color={colors.ink2} /></View>} />
  );
}
