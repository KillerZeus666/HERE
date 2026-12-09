import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { Camera, ChevronRight, FileText, LogOut, Plus, Shield } from "lucide-react-native";
import { AvatarEditorSheet } from "@/components/profile";
import { Avatar, Badge, Button, Card, Input, Screen, SectionTitle, Segmented, Sheet, VerifiedBadge } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";

/** Perfil: datos verificados, círculo de confianza, apariencia y legales. */
export default function Profile() {
  const { user, contacts, addContact, signOut } = useApp();
  const { colorScheme, setColorScheme } = useColorScheme();
  const [mode, setMode] = useState<"light" | "dark" | "system">("system");
  const [adding, setAdding] = useState(false);
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [n, setN] = useState(""); const [rel, setRel] = useState(""); const [ph, setPh] = useState("");

  return (
    <Screen>
      <View className="mx-5 mt-2 items-center rounded-sheet bg-brand px-5 pb-6 pt-8">
        <Pressable accessibilityRole="button" accessibilityLabel="Editar foto o avatar" onPress={() => setEditingAvatar(true)} className="active:opacity-85">
          <Avatar name={user.name} uri={user.avatarUrl} size={88} verified={user.verified} />
          <View className="absolute -left-1 bottom-0 h-8 w-8 items-center justify-center rounded-full border-2 border-brand bg-white"><Camera size={15} color={colors.brandInk} /></View>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setEditingAvatar(true)} hitSlop={8}><Text className="mt-2 font-sansSemi text-[13px] text-white underline">Editar foto o avatar</Text></Pressable>
        <Text className="mt-3 font-display text-[24px] text-white">{user.name}</Text>
        <Text className="font-sans text-[14px] text-white/85">{COUNTRIES[user.country].dial} {user.phone}</Text>
        {user.verified ? <View className="mt-3"><VerifiedBadge /></View> : null}
      </View>

      <SectionTitle title="Mi círculo de confianza" right={<Text className="font-sans text-[13px] text-ink2 dark:text-night-text2">{contacts.length} personas</Text>} />
      <View className="px-5">
        {contacts.map((c) => (
          <Card key={c.id} accessibilityLabel={`${c.name}, ${c.rel}${c.role === "main" ? ", contacto principal" : ""}. Ver ajustes`} className="mb-2.5 flex-row items-center gap-3" onPress={() => router.push(`/contact/${c.id}`)}>
            <Avatar name={c.name} uri={c.avatarUrl ?? c.hereAvatarUrl} size={44} verified={c.hereVerified} />
            <View className="flex-1">
              <Text className="font-sansBold text-[16px] text-ink dark:text-night-text">{c.name}</Text>
              <Text className="font-sans text-[13px] text-ink2 dark:text-night-text2">{c.rel} · {c.autoNotify ? "Recibe tus viajes" : "Solo alertas manuales"}</Text>
            </View>
            {c.role === "main" ? <Badge label="Principal" /> : null}
            <ChevronRight size={20} color={colors.ink2} />
          </Card>
        ))}
        <Button variant="outline" title="Agregar contacto" icon={Plus} onPress={() => setAdding(true)} />
      </View>

      <SectionTitle title="Apariencia" />
      <View className="px-5">
        <Segmented options={[["light", "Claro"], ["dark", "Oscuro"], ["system", "Automático"]]} value={mode} onChange={(m) => { setMode(m); setColorScheme(m); }} />
        <Text className="mt-2 font-sans text-[12px] text-ink2 dark:text-night-text2">Tema actual: {colorScheme === "dark" ? "oscuro" : "claro"}</Text>
      </View>

      <SectionTitle title="Privacidad y legales" />
      <View className="px-5">
        <Card className="p-0">
          {([["Política de privacidad", Shield, "privacy"], ["Términos de uso", FileText, "terms"]] as const).map(([l, Icon, doc]) => (
            <Pressable key={doc} accessibilityRole="link" accessibilityLabel={l} onPress={() => router.push(`/legal?doc=${doc}`)} className="min-h-[56px] flex-row items-center gap-3 border-b border-line px-4 active:opacity-80 dark:border-night-line">
              <Icon size={20} color={colors.ink2} /><Text className="flex-1 font-sansSemi text-[15px] text-ink dark:text-night-text">{l}</Text><ChevronRight size={18} color={colors.ink2} />
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar sesión" onPress={() => { void signOut().then(() => router.replace("/(auth)/welcome")); }} className="min-h-[56px] flex-row items-center gap-3 px-4">
            <LogOut size={20} color={colors.badInk} /><Text className="font-sansSemi text-[15px] text-badInk">Cerrar sesión</Text>
          </Pressable>
        </Card>
      </View>

      <Sheet visible={adding} title="Nuevo contacto" onClose={() => setAdding(false)}
        footer={<Button title="Agregar al círculo" disabled={!n || ph.length < 7} onPress={() => { addContact({ name: n, rel: rel || "Contacto", phone: ph }); setN(""); setRel(""); setPh(""); setAdding(false); }} />}>
        <View className="gap-3">
          <Input label="Nombre" value={n} onChangeText={setN} />
          <Input label="Relación" value={rel} onChangeText={setRel} placeholder="Mamá, amiga, roomie…" />
          <Input label="WhatsApp" value={ph} onChangeText={setPh} keyboardType="phone-pad" />
        </View>
      </Sheet>
      <AvatarEditorSheet visible={editingAvatar} onClose={() => setEditingAvatar(false)} />
    </Screen>
  );
}
