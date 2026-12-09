import { useState } from "react";
import { Text, View } from "react-native";
import { CheckCircle2 } from "lucide-react-native";
import { Button, Sheet, Stars } from "@/components/ui";
import { success } from "@/lib/haptics";

interface Props { visible: boolean; plate: string; onClose: () => void; onDone: (stars: number) => void }

/** Confirmación de llegada segura + calificación rápida del conductor. */
export function ArrivalConfirm({ visible, plate, onClose, onDone }: Props) {
  const [stars, setStars] = useState(5);
  return (
    <Sheet visible={visible} title="¿Llegaste bien?" onClose={onClose}
      footer={<Button variant="ok" title="Confirmar llegada segura" icon={CheckCircle2} onPress={() => { success(); onDone(stars); }} />}>
      <Text className="font-sans text-[15px] leading-[22px] text-ink2">Tu círculo recibirá un aviso de que estás a salvo. ¿Cómo calificas al conductor de {plate}?</Text>
      <View className="mt-4 items-center"><Stars value={stars} size={32} onChange={setStars} /></View>
    </Sheet>
  );
}
