import { Alert, Linking, Switch, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { MessageCircle, Trash2 } from "lucide-react-native";
import { Avatar, BackButton, Button, Card, Input, Screen, SectionTitle, Segmented, goBack } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";
import type { Contact } from "@/lib/types";

/** Perfil de un contacto del círculo: estadísticas y ajustes de aviso. */
export default function ContactProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { contacts, updateContact, removeContact, user } = useApp();
  const c = contacts.find((x) => x.id === id);
  if (!c) return <Screen><View className="p-5"><BackButton /></View></Screen>;
  const set = (p: Partial<Contact>) => updateContact(c.id, p);
  const row = (label: string, sub: string, key: "autoNotify" | "checkin" | "nightOnly" | "battery") => (
    <View className="min-h-[60px] flex-row items-center gap-3 border-b border-line py-2 dark:border-night-line">
      <View className="flex-1"><Text className="font-sansSemi text-[15px] text-ink dark:text-night-text">{label}</Text><Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">{sub}</Text></View>
      <Switch value={c[key]} onValueChange={(v) => set({ [key]: v })} trackColor={{ true: colors.brand, false: colors.muted }} />
    </View>
  );
  return (
    <Screen keyboardShouldPersistTaps="handled">
      <View className="mx-5 mt-2 rounded-sheet bg-brand px-5 pb-6 pt-4">
        <BackButton />
        <View className="mt-2 items-center">
          <Avatar name={c.name} size={80} />
          <Text className="mt-3 font-display text-[22px] text-white">{c.name}</Text>
          <Text className="font-sans text-[14px] text-white/85">{c.rel} · {c.phone}</Text>
        </View>
      </View>
      <View className="mt-4 flex-row gap-2 px-5">
        {[["Viajes", c.trips], ["Alertas", c.alerts], ["Responde", c.responds]].map(([l, v]) => (
          <Card key={String(l)} className="flex-1 items-center p-3"><Text className="font-display text-[20px] text-ink dark:text-night-text">{v}</Text><Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">{l}</Text></Card>
        ))}
      </View>
      <View className="mt-4 px-5"><Button variant="ok" title="Escribir por WhatsApp" icon={MessageCircle} onPress={() => Linking.openURL(`https://wa.me/${COUNTRIES[user.country].dial.replace(/\D/g, "")}${c.phone.replace(/\D/g, "")}`)} /></View>
      <SectionTitle title="Rol" />
      <View className="px-5"><Segmented options={[["main", "Principal"], ["backup", "Respaldo"]]} value={c.role} onChange={(role) => set({ role })} /></View>
      <SectionTitle title="Avisos" />
      <View className="px-5">
        {row("Recibe mis viajes", "Aviso automático al iniciar", "autoNotify")}
        {row("Check-in al llegar", "Le avisamos cuando confirmas llegada", "checkin")}
        {row("Solo de noche", "Entre 8 p. m. y 6 a. m.", "nightOnly")}
        {row("Batería baja", "Si tu celular baja de 10 %", "battery")}
      </View>
      <SectionTitle title="Palabra clave" />
      <View className="px-5"><Input value={c.keyword} onChangeText={(keyword) => set({ keyword })} placeholder="Ej: girasol" hint="Si la escribes en el chat, ella sabe que necesitas ayuda." /></View>
      <View className="mt-6 px-5">
        <Button variant="danger" title="Quitar del círculo" icon={Trash2} onPress={() => Alert.alert("Quitar contacto", `¿Quitar a ${c.name}?`, [{ text: "Cancelar" }, { text: "Quitar", style: "destructive", onPress: () => { removeContact(c.id); goBack("/(tabs)/profile"); } }])} />
      </View>
    </Screen>
  );
}
