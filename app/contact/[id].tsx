import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Share, Switch, Text, TextInput, View, type ViewStyle } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import * as Location from "expo-location";
import {
  BatteryMedium, Camera, Check, ChevronLeft, Clock, Eye, EyeOff, Heart, HeartHandshake, KeyRound, Lock, MapPin, MessageCircle,
  Moon, Navigation, Pencil, Phone, Send, ShieldAlert, ShieldCheck, Star, Trash2, UserPlus,
} from "lucide-react-native";
import { AvatarEditorSheet } from "@/components/profile";
import { AvatarFace, BackButton, Button, Screen, Sheet, VerifiedSeal, goBack } from "@/components/ui";
import { COUNTRIES } from "@/lib/plates";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";
import { fetchContactHistory } from "@/services/api";
import type { Contact, ContactEvent, CountryCode } from "@/lib/types";

const PINK = "#E91E8C";
const CARD: ViewStyle = { shadowColor: "#7A2150", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.06, shadowRadius: 10, elevation: 2 };
const RELATIONS = ["Mamá", "Papá", "Amiga", "Hermana", "Pareja", "Prima", "Tía", "Compañera"];
const QUICK = ["Ya me subí al carro", "Ya llegué, gracias", "Llámame porfa"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Número internacional solo con dígitos: si el guardado ya trae el indicativo, se respeta. */
function intlDigits(phone: string, country: CountryCode) {
  const d = phone.replace(/\D/g, "");
  const dial = COUNTRIES[country].dial.replace(/\D/g, "");
  if (phone.trim().startsWith("+") || (d.startsWith(dial) && d.length > 10)) return d;
  return dial + d;
}

/** "+57 310 123 4567". */
function prettyPhone(phone: string, country: CountryCode) {
  const all = intlDigits(phone, country);
  const dial = COUNTRIES[country].dial.replace(/\D/g, "");
  const local = all.startsWith(dial) ? all.slice(dial.length) : all;
  const g = local.length === 10 ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : local.replace(/(\d{3})(?=\d)/g, "$1 ");
  return `+${all.startsWith(dial) ? dial : ""} ${g}`.replace("+ ", "+");
}

/** "9 dic · 8:42 p. m." (hoy: "Hoy · 8:42 p. m."). */
function when(ms: number) {
  const d = new Date(ms), now = new Date();
  const h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0");
  const time = `${h % 12 || 12}:${m} ${h < 12 ? "a. m." : "p. m."}`;
  const same = d.toDateString() === now.toDateString();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  const day = same ? "Hoy" : d.toDateString() === y.toDateString() ? "Ayer" : `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ""}`;
  return `${day} · ${time}`;
}

const EVENT: Record<ContactEvent["kind"], { label: (n: string) => string; color: string; bg: string; icon: typeof Navigation }> = {
  start: { label: (n) => `${n} recibió tu ruta`, color: PINK, bg: "#FCE7F3", icon: Navigation },
  watch: { label: (n) => `${n} te acompañó en el viaje`, color: "#7C3AED", bg: "#EDE9FE", icon: HeartHandshake },
  arrival: { label: (n) => `${n} supo que llegaste bien`, color: "#047857", bg: "#D1FAE5", icon: Check },
  alert: { label: (n) => `${n} recibió tu alerta`, color: "#DC2626", bg: "#FEE2E2", icon: ShieldAlert },
};

/** Perfil privado de un contacto del círculo: acciones rápidas, avisos, palabra clave e historial juntas. */
export default function ContactProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { contacts, updateContact, removeContact, setContactAvatar, user, trip, myPosition } = useApp();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme().colorScheme === "dark";
  const c = contacts.find((x) => x.id === id);

  const [editingAvatar, setEditingAvatar] = useState(false);
  const [editingRel, setEditingRel] = useState(false);
  const [relDraft, setRelDraft] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState<string | null>(null);
  const [history, setHistory] = useState<ContactEvent[] | null>(null);
  const [locating, setLocating] = useState(false);

  const loadHistory = useCallback(() => {
    if (!id) return;
    fetchContactHistory(id).then(setHistory).catch(() => setHistory([]));
  }, [id]);
  useEffect(loadHistory, [loadHistory]);

  if (!c) return <Screen><View className="p-5"><BackButton /></View></Screen>;

  const first = c.name.trim().split(/\s+/)[0] || c.name;
  const set = (p: Partial<Contact>) => updateContact(c.id, p);
  const num = intlDigits(c.phone, user.country);
  const wa = (text?: string) => Linking.openURL(`https://wa.me/${num}${text ? `?text=${encodeURIComponent(text)}` : ""}`)
    .catch(() => Alert.alert("No pudimos abrir WhatsApp", "Revisa que esté instalado."));
  const call = () => Linking.openURL(`tel:+${num}`).catch(() => {});
  const isMain = c.role === "main";
  const face = c.avatarUrl ?? c.hereAvatarUrl;

  /** Ubicación actual (o la del viaje en curso) por WhatsApp; si no hay permiso, se comparte solo el viaje. */
  const shareLocation = async () => {
    if (locating) return;
    setLocating(true);
    try {
      let pos = myPosition ? { lat: myPosition.lat, lng: myPosition.lng } : null;
      if (!pos) {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.granted) {
          const p = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
          if (p) pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        }
      }
      const parts = [
        pos ? `📍 Estoy aquí: https://maps.google.com/?q=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}` : null,
        trip ? `🚗 Voy de ${trip.from} a ${trip.to} en ${trip.platform}, placa ${trip.plate}.` : null,
        trip?.link ? `Enlace del viaje: ${trip.link}` : null,
      ].filter(Boolean);
      if (!parts.length) {
        Alert.alert("Sin ubicación", "Activa la ubicación del teléfono para compartirla.");
        return;
      }
      await wa(parts.join("\n"));
    } catch {
      Alert.alert("No pudimos obtener tu ubicación", "Intenta de nuevo en unos segundos.");
    } finally { setLocating(false); }
  };

  const invite = () => Share.share({
    message: `Hola ${first} 💗 Te agregué a mi círculo de confianza en HERE para que me acompañes en mis viajes. Descárgala y regístrate con este número para ver mi ruta en vivo.`,
  }).catch(() => {});

  const remove = () => Alert.alert("Quitar del círculo", `${first} dejará de recibir tus viajes y alertas.`, [
    { text: "Cancelar", style: "cancel" },
    { text: "Quitar", style: "destructive", onPress: () => { removeContact(c.id); goBack("/(tabs)/profile"); } },
  ]);

  const saveKey = () => {
    if (keyDraft == null) return;
    set({ keyword: keyDraft.trim() });
    setKeyDraft(null);
    setShowKey(false);
  };

  const iconInk = dark ? colors.pink300 : PINK;
  const responds = c.responds !== "—" ? c.responds : c.isHereUser ? "En red" : "—";

  return (
    <View className="flex-1 bg-canvas dark:bg-night-bg">
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 48 + insets.bottom }}>
        {/* ── 1. Cabecera */}
        <LinearGradient colors={dark ? ["#3A1730", colors.night.bg] : ["#FCE7F3", "#FFFFFF"]} style={{ paddingTop: insets.top + 8, paddingBottom: 22, overflow: "hidden" }}>
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
            <View style={{ position: "absolute", top: insets.top + 58, left: 26, transform: [{ rotate: "-14deg" }], opacity: dark ? 0.18 : 0.5 }}><Heart size={30} color="#F9A8D4" fill="#FBCFE8" /></View>
            <View style={{ position: "absolute", top: insets.top + 118, right: 30, transform: [{ rotate: "12deg" }], opacity: dark ? 0.18 : 0.5 }}><Heart size={22} color="#F9A8D4" fill="#FBCFE8" /></View>
            <View style={{ position: "absolute", top: insets.top + 196, left: 46, opacity: dark ? 0.14 : 0.4 }}><Heart size={16} color="#F9A8D4" fill="#FBCFE8" /></View>
            <View style={{ position: "absolute", top: -60, right: -40, width: 180, height: 180, borderRadius: 90, backgroundColor: dark ? "rgba(240,81,165,0.08)" : "rgba(251,207,232,0.45)" }} />
          </View>

          <View className="flex-row items-center justify-between px-5">
            <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={() => goBack("/(tabs)/profile")} style={CARD}
              className="h-11 w-11 items-center justify-center rounded-full bg-white active:opacity-80 dark:bg-night-card">
              <ChevronLeft size={24} color={dark ? colors.night.text : colors.ink} />
            </Pressable>
            <View style={CARD} className="flex-row items-center gap-1.5 rounded-full bg-white px-3 py-2 dark:bg-night-card">
              <Lock size={13} color={dark ? colors.night.text2 : "#4B5563"} />
              <Text className="font-sansSemi text-[12.5px] text-[#4B5563] dark:text-night-text2">Solo tú ves este perfil</Text>
            </View>
          </View>

          <View className="mt-3 items-center px-5">
            <View>
              <View style={CARD} className="rounded-full border-4 border-white dark:border-night-card">
                <AvatarFace name={c.name} uri={face} size={100} />
              </View>
              {c.hereVerified ? <View className="absolute left-0.5 top-1 rounded-full bg-white p-[2px] dark:bg-night-card"><VerifiedSeal size={20} /></View> : null}
              <Pressable accessibilityRole="button" accessibilityLabel={`Elegir foto o avatar para ${first}`} onPress={() => setEditingAvatar(true)} hitSlop={6}
                className="absolute bottom-0.5 right-0.5 h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#111827] active:opacity-80 dark:border-night-card">
                <Camera size={16} color="#fff" />
              </Pressable>
            </View>

            <Text accessibilityRole="header" numberOfLines={2} className="mt-3 text-center font-display text-[24px] leading-[30px] text-[#111827] dark:text-night-text">{c.name}</Text>

            <View className="mt-2.5 flex-row flex-wrap items-center justify-center gap-2">
              <Pressable accessibilityRole="button" accessibilityLabel={`Relación: ${c.rel}. Cambiar`} onPress={() => { setRelDraft(c.rel); setEditingRel(true); }}
                className="flex-row items-center gap-1 rounded-full border border-[#F3E8EE] bg-white px-3 py-1.5 active:opacity-80 dark:border-night-line dark:bg-night-card">
                <Text className="font-sansSemi text-[13px] text-[#374151] dark:text-night-text">{c.rel}</Text>
                <Pencil size={11} color={dark ? colors.night.text2 : "#9CA3AF"} />
              </Pressable>
              <Pressable accessibilityRole="switch" accessibilityState={{ checked: isMain }} accessibilityLabel="Contacto principal"
                onPress={() => set({ role: isMain ? "backup" : "main" })}
                className={`flex-row items-center gap-1 rounded-full border px-3 py-1.5 active:opacity-80 ${isMain ? "border-[#FBCFE8] bg-[#FCE7F3] dark:border-pink300/40 dark:bg-[#4A1534]" : "border-dashed border-[#E5E7EB] bg-white dark:border-night-line dark:bg-night-card"}`}>
                <Star size={12} color={isMain ? "#BE185D" : "#9CA3AF"} fill={isMain ? "#BE185D" : "transparent"} />
                <Text className={`font-sansSemi text-[13px] ${isMain ? "text-[#9D174D] dark:text-pink300" : "text-[#6B7280] dark:text-night-text2"}`}>{isMain ? "Contacto principal" : "Hacer principal"}</Text>
              </Pressable>
              <View className="flex-row items-center gap-1 rounded-full bg-[#F3F4F6] px-3 py-1.5 dark:bg-night-card">
                {c.isHereUser ? <ShieldCheck size={12} color="#4B5563" /> : <MessageCircle size={12} color="#4B5563" />}
                <Text className="font-sansSemi text-[13px] text-[#4B5563] dark:text-night-text2">{c.isHereUser ? "En HERE" : "Avisos por WhatsApp"}</Text>
              </View>
            </View>

            <Text style={{ fontVariant: ["tabular-nums"] }} className="mt-2.5 font-sans text-[15px] text-[#6B7280] dark:text-night-text2">{prettyPhone(c.phone, user.country)}</Text>
          </View>
        </LinearGradient>

        {/* ── 2. Acciones rápidas */}
        <View className="mt-2 flex-row justify-between px-6">
          <QuickAction label="WhatsApp" onPress={() => wa()} solid><MessageCircle size={24} color="#fff" /></QuickAction>
          <QuickAction label="Llamar" onPress={call}><Phone size={22} color={iconInk} /></QuickAction>
          <QuickAction label={locating ? "Ubicando…" : "Ubicación"} onPress={() => { void shareLocation(); }}><MapPin size={23} color={iconInk} /></QuickAction>
          <QuickAction label="Llegué bien" onPress={() => wa("Ya llegué bien, gracias 💕")}><HeartHandshake size={23} color={iconInk} /></QuickAction>
        </View>

        {/* Métricas */}
        <View style={CARD} className="mx-5 mt-5 flex-row rounded-[18px] bg-white py-3.5 dark:bg-night-card">
          <Metric value={String(c.trips)} label={c.trips === 1 ? "viaje juntas" : "viajes juntas"} />
          <View className="my-1 w-px bg-[#F1E6EC] dark:bg-night-line" />
          <Metric value={String(c.alerts)} label={c.alerts === 1 ? "alerta enviada" : "alertas enviadas"} bad={c.alerts > 0} />
          <View className="my-1 w-px bg-[#F1E6EC] dark:bg-night-line" />
          <Metric value={responds} label="responde en" />
        </View>

        {/* ── 3. Mensajes rápidos */}
        <SectionLabel title="Mensajes rápidos" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
          {QUICK.map((m) => (
            <Pressable key={m} accessibilityRole="button" accessibilityLabel={`Enviar por WhatsApp: ${m}`} onPress={() => wa(m)}
              className="h-10 flex-row items-center gap-2 rounded-full bg-[#DCFCE7] px-4 active:opacity-80 dark:bg-[#0B3B2E]">
              <Text className="font-sansSemi text-[14px] text-[#166534] dark:text-[#A7F3D0]">{m}</Text>
              <Send size={14} color={dark ? "#A7F3D0" : "#166534"} />
            </Pressable>
          ))}
        </ScrollView>

        {/* ── 4. Avisos */}
        <SectionLabel title={`Avisos para ${first}`} />
        <View style={CARD} className="mx-5 rounded-[18px] bg-white px-4 dark:bg-night-card">
          <SettingRow icon={<Navigation size={17} color={PINK} />} bg="#FCE7F3" title="Aviso al iniciar viaje" sub="Le llega tu ruta en vivo."
            value={c.autoNotify} onChange={(v) => set({ autoNotify: v })} />
          <SettingRow icon={<Clock size={17} color="#B45309" />} bg="#FEF3C7" title="Si no confirmo mi llegada" sub="Le avisamos 15 min después de tu hora estimada."
            value={c.checkin} onChange={(v) => set({ checkin: v })} />
          <SettingRow icon={<Moon size={17} color="#6D28D9" />} bg="#EDE9FE" title="Solo de noche" sub="Entre 9 p. m. y 6 a. m."
            value={c.nightOnly} onChange={(v) => set({ nightOnly: v })} />
          <SettingRow icon={<BatteryMedium size={17} color="#047857" />} bg="#D1FAE5" title="Ver mi batería" sub="Si tu celular se apaga, sabrá por qué."
            value={c.battery} onChange={(v) => set({ battery: v })} last />
        </View>

        {/* ── 5. Palabra clave */}
        <SectionLabel title="Palabra clave" />
        <View style={CARD} className="mx-5 rounded-[18px] bg-white p-4 dark:bg-night-card">
          <View className="flex-row gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-[12px] bg-[#FCE7F3] dark:bg-[#4A1534]"><KeyRound size={18} color={iconInk} /></View>
            <Text className="flex-1 font-sans text-[13.5px] leading-[19px] text-[#4B5563] dark:text-night-text2">
              Si le escribes o dices esta palabra, <Text className="font-sansBold text-[#111827] dark:text-night-text">{first}</Text> sabrá que estás en peligro sin que nadie más lo note.
            </Text>
          </View>
          {keyDraft == null ? (
            <View className="mt-3.5 flex-row items-center gap-2">
              <View className="h-12 flex-1 flex-row items-center rounded-[14px] border border-[#F3E8EE] bg-[#FFF8FB] px-3.5 dark:border-night-line dark:bg-night-bg">
                <Text numberOfLines={1} style={{ letterSpacing: showKey ? 0.5 : 3 }} className="flex-1 font-sansSemi text-[16px] text-[#111827] dark:text-night-text">
                  {c.keyword ? (showKey ? c.keyword : "•".repeat(Math.max(6, c.keyword.length))) : <Text className="font-sans text-[14px] tracking-normal text-[#9CA3AF]">Sin palabra clave</Text>}
                </Text>
                {c.keyword ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={showKey ? "Ocultar palabra clave" : "Mostrar palabra clave"} onPress={() => setShowKey((s) => !s)} hitSlop={8}>
                    {showKey ? <EyeOff size={19} color="#6B7280" /> : <Eye size={19} color="#6B7280" />}
                  </Pressable>
                ) : null}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={c.keyword ? "Cambiar palabra clave" : "Crear palabra clave"} onPress={() => setKeyDraft(c.keyword)}
                className="h-12 items-center justify-center rounded-[14px] bg-[#FCE7F3] px-4 active:opacity-80 dark:bg-[#4A1534]">
                <Text className="font-sansBold text-[14px] text-[#9D174D] dark:text-pink300">{c.keyword ? "Cambiar" : "Crear"}</Text>
              </Pressable>
            </View>
          ) : (
            <View className="mt-3.5">
              <TextInput value={keyDraft} onChangeText={setKeyDraft} autoFocus autoCapitalize="none" autoCorrect={false} maxLength={40}
                placeholder="Ej: girasol" placeholderTextColor="#9CA3AF" returnKeyType="done" onSubmitEditing={saveKey} accessibilityLabel="Nueva palabra clave"
                className="h-12 rounded-[14px] border border-[#E91E8C] bg-white px-3.5 font-sansSemi text-[16px] text-[#111827] dark:bg-night-bg dark:text-night-text" />
              <View className="mt-2.5 flex-row gap-2">
                <Pressable accessibilityRole="button" onPress={() => setKeyDraft(null)} className="h-11 flex-1 items-center justify-center rounded-[14px] bg-[#F3F4F6] active:opacity-80 dark:bg-night-bg">
                  <Text className="font-sansSemi text-[14px] text-[#374151] dark:text-night-text">Cancelar</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={saveKey} style={{ backgroundColor: PINK }} className="h-11 flex-1 items-center justify-center rounded-[14px] active:opacity-85">
                  <Text className="font-sansBold text-[14px] text-white">Guardar</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        {/* ── 6. Historial juntas */}
        <SectionLabel title="Historial juntas" />
        <View style={CARD} className="mx-5 rounded-[18px] bg-white p-4 dark:bg-night-card">
          {history == null ? (
            <Text className="py-2 text-center font-sans text-[13.5px] text-[#9CA3AF]">Cargando…</Text>
          ) : !history.length ? (
            <Text className="py-2 text-center font-sans text-[13.5px] leading-[19px] text-[#6B7280] dark:text-night-text2">
              Aún no hay historial. Cuando inicies un viaje con avisos activos, aparecerá aquí.
            </Text>
          ) : history.map((e, i) => {
            const k = EVENT[e.kind] ?? EVENT.start;
            const Icon = k.icon;
            const last = i === history.length - 1;
            return (
              <View key={e.id} className="flex-row gap-3">
                <View className="items-center">
                  <View style={{ backgroundColor: dark ? colors.night.bg : k.bg }} className="h-8 w-8 items-center justify-center rounded-full"><Icon size={15} color={k.color} strokeWidth={2.4} /></View>
                  {!last ? <View className="w-[2px] flex-1 bg-[#F1E6EC] dark:bg-night-line" /> : null}
                </View>
                <View className={`flex-1 ${last ? "" : "pb-4"}`}>
                  <Text className="font-sansSemi text-[14.5px] text-[#111827] dark:text-night-text">{k.label(first)}</Text>
                  {e.from || e.to ? (
                    <Text numberOfLines={1} className="mt-0.5 font-sans text-[13px] text-[#4B5563] dark:text-night-text2">{e.from ?? "—"} → {e.to ?? "—"}</Text>
                  ) : null}
                  <Text className="mt-0.5 font-sans text-[12px] text-[#9CA3AF]">{when(e.at)}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Acciones finales */}
        <View style={CARD} className="mx-5 mt-6 rounded-[18px] bg-white dark:bg-night-card">
          {c.isHereUser ? (
            <View className="flex-row items-center gap-3 px-4 py-4">
              <View className="h-10 w-10 items-center justify-center rounded-[12px] bg-[#D1FAE5]"><ShieldCheck size={18} color="#047857" /></View>
              <Text className="flex-1 font-sansSemi text-[15px] text-[#111827] dark:text-night-text">{c.hereVerified ? "Verificada en HERE" : "Ya está en HERE"}</Text>
              {c.hereVerified ? <VerifiedSeal size={18} /> : null}
            </View>
          ) : (
            <Pressable accessibilityRole="button" onPress={invite} className="flex-row items-center gap-3 px-4 py-4 active:opacity-70">
              <View className="h-10 w-10 items-center justify-center rounded-[12px] bg-[#FCE7F3] dark:bg-[#4A1534]"><UserPlus size={18} color={iconInk} /></View>
              <View className="flex-1">
                <Text className="font-sansSemi text-[15px] text-[#111827] dark:text-night-text">Invitarla a HERE</Text>
                <Text className="font-sans text-[12.5px] text-[#6B7280] dark:text-night-text2">Así podrá ver tu ruta en vivo y acompañarte.</Text>
              </View>
            </Pressable>
          )}
          <View className="mx-4 h-px bg-[#F3F4F6] dark:bg-night-line" />
          <Pressable accessibilityRole="button" onPress={remove} className="flex-row items-center gap-3 px-4 py-4 active:opacity-70">
            <View className="h-10 w-10 items-center justify-center rounded-[12px] bg-[#FEE2E2]"><Trash2 size={18} color="#DC2626" /></View>
            <Text className="flex-1 font-sansSemi text-[15px] text-[#DC2626]">Quitar del círculo</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Relación */}
      <Sheet visible={editingRel} title="Relación" onClose={() => setEditingRel(false)}
        footer={<Button title="Guardar" disabled={!relDraft.trim()} onPress={() => { set({ rel: relDraft.trim() }); setEditingRel(false); }} />}>
        <View className="flex-row flex-wrap gap-2">
          {RELATIONS.map((r) => {
            const on = relDraft === r;
            return (
              <Pressable key={r} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setRelDraft(r)} style={{ borderRadius: 999 }}
                className={`border px-3.5 py-2 ${on ? "border-[#E91E8C] bg-[#FCE7F3]" : "border-[#E5E7EB] bg-white dark:border-night-line dark:bg-night-bg"}`}>
                <Text className={`font-sansSemi text-[14px] ${on ? "text-[#9D174D]" : "text-[#374151] dark:text-night-text"}`}>{r}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput value={relDraft} onChangeText={setRelDraft} maxLength={30} placeholder="U otra: Vecina, Jefa…" placeholderTextColor="#9CA3AF" accessibilityLabel="Relación"
          className="mt-4 h-12 rounded-[14px] border border-[#E5E7EB] bg-white px-3.5 font-sans text-[16px] text-[#111827] dark:border-night-line dark:bg-night-bg dark:text-night-text" />
      </Sheet>

      <AvatarEditorSheet visible={editingAvatar} onClose={() => setEditingAvatar(false)}
        target={{
          name: c.name, current: face,
          caption: c.hereAvatarUrl && !c.avatarUrl ? "Es la foto de su cuenta HERE. Puedes elegirle otra: solo tú la verás." : "Solo tú la ves.",
          onSave: (a) => setContactAvatar(c.id, a),
          onRemove: c.avatarUrl ? () => setContactAvatar(c.id, null) : undefined,
        }} />
    </View>
  );
}

function QuickAction({ label, onPress, solid, children }: { label: string; onPress: () => void; solid?: boolean; children: React.ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="w-[72px] items-center active:opacity-80">
      <View style={[CARD, solid ? { backgroundColor: "#22C55E" } : null]} className={`h-14 w-14 items-center justify-center rounded-full ${solid ? "" : "bg-white dark:bg-night-card"}`}>{children}</View>
      <Text numberOfLines={1} className="mt-1.5 font-sansSemi text-[12.5px] text-[#374151] dark:text-night-text">{label}</Text>
    </Pressable>
  );
}

function Metric({ value, label, bad }: { value: string; label: string; bad?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} className="flex-1 items-center px-1">
      <Text style={{ fontVariant: ["tabular-nums"] }} numberOfLines={1}
        className={`font-display text-[20px] ${bad ? "text-[#DC2626] dark:text-[#F87171]" : "text-[#111827] dark:text-night-text"}`}>{value}</Text>
      <Text numberOfLines={1} className="mt-0.5 font-sans text-[12px] text-[#6B7280] dark:text-night-text2">{label}</Text>
    </View>
  );
}

function SectionLabel({ title }: { title: string }) {
  return <Text accessibilityRole="header" className="mb-2.5 mt-7 px-5 font-display text-[17px] text-[#111827] dark:text-night-text">{title}</Text>;
}

function SettingRow({ icon, bg, title, sub, value, onChange, last }: { icon: React.ReactNode; bg: string; title: string; sub: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  return (
    <View className={`min-h-[68px] flex-row items-center gap-3 py-3 ${last ? "" : "border-b border-[#F3F4F6] dark:border-night-line"}`}>
      <View style={{ backgroundColor: bg }} className="h-10 w-10 items-center justify-center rounded-[12px]">{icon}</View>
      <View className="flex-1">
        <Text className="font-sansSemi text-[15px] text-[#111827] dark:text-night-text">{title}</Text>
        <Text className="mt-0.5 font-sans text-[12.5px] leading-[17px] text-[#6B7280] dark:text-night-text2">{sub}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={title}
        trackColor={{ true: PINK, false: "#E5E7EB" }} thumbColor="#FFFFFF" ios_backgroundColor="#E5E7EB" />
    </View>
  );
}
