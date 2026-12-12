import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View, type ViewStyle } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import Svg, { Path } from "react-native-svg";
import { Bell, Camera, ChevronRight, FileText, LogOut, Moon, Pencil, Plus, Shield, ShieldAlert, ShieldCheck, Star, Trash2, Users } from "lucide-react-native";
import { NotificationCenter } from "@/components/notifications";
import { AvatarEditorSheet } from "@/components/profile";
import { AvatarFace, Button, Input, Sheet, VerifiedSeal } from "@/components/ui";
import { prettyPhone } from "@/lib/phone";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";
import { monthYear } from "@/lib/time";
import { fetchMyStats } from "@/services/api";

const PINK = "#E91E8C";
const MAX_CIRCLE = 5;
const CARD: ViewStyle = { shadowColor: "#7A2150", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.07, shadowRadius: 12, elevation: 2 };
const SOFT: ViewStyle = { shadowColor: "#7A2150", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 1 };
type Mode = "light" | "dark" | "system";

/** Mi perfil: identidad verificada, métricas, círculo de confianza, preferencias y sesión. */
export default function Profile() {
  const { user, userId, contacts, addContact, signOut, deleteAccount, trip, saveName, unreadCount } = useApp();
  const { colorScheme, setColorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>("system");
  const [adding, setAdding] = useState(false);
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [n, setN] = useState(""); const [rel, setRel] = useState(""); const [ph, setPh] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [stats, setStats] = useState<{ trips: number; reviews: number } | null>(null);

  // Métricas reales: se vuelven a leer cada vez que se entra al perfil.
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let live = true;
    fetchMyStats(userId).then((s) => { if (live) setStats(s); }).catch(() => {});
    return () => { live = false; };
  }, [userId]));

  const full = contacts.length >= MAX_CIRCLE;
  const phone = prettyPhone(user.phone, user.country);
  const since = user.memberSince ? monthYear(user.memberSince) : null;
  const pending = user.verificationStatus === "pending" || user.verificationStatus === "in_review";
  const iconInk = dark ? colors.pink300 : PINK;

  const saveNameNow = async () => {
    if (nameDraft == null || savingName) return;
    setSavingName(true);
    try { await saveName(nameDraft); setNameDraft(null); }
    catch (e) { Alert.alert("No pudimos guardar tu nombre", e instanceof Error ? e.message : "Intenta de nuevo."); }
    finally { setSavingName(false); }
  };

  const confirmSignOut = () => Alert.alert("Cerrar sesión", "Tendrás que volver a entrar con tu correo para usar HERE.", [
    { text: "Cancelar", style: "cancel" },
    { text: "Cerrar sesión", style: "destructive", onPress: () => { void signOut().then(() => router.replace("/(auth)/welcome")); } },
  ]);

  const closeDelete = () => { if (!deleteBusy) { setDeleting(false); setConfirmText(""); } };
  const deleteNow = async () => {
    if (deleteBusy) return;
    setDeleteBusy(true);
    try {
      await deleteAccount();
      setDeleting(false);
      router.replace("/(auth)/welcome");
      Alert.alert("Tu cuenta fue eliminada", "Borramos tus datos de HERE. Gracias por haber sido parte de la red.");
    } catch (e) {
      Alert.alert("No pudimos eliminar tu cuenta", e instanceof Error ? e.message : "Revisa tu conexión e intenta de nuevo.");
    } finally {
      setDeleteBusy(false);
    }
  };
  const confirmed = confirmText.trim().toUpperCase() === "ELIMINAR";

  return (
    <View className="flex-1 bg-canvas dark:bg-night-bg">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        {/* ── 1. Cabecera */}
        <LinearGradient colors={dark ? ["#3A1730", "#2A1626", colors.night.bg] : ["#FCE7F3", "#FDF2F8", "#FFFFFF"]} locations={[0, 0.5, 1]}
          style={{ paddingTop: insets.top + 6, paddingBottom: 58, overflow: "hidden" }}>
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
            <Svg width="100%" height="100%" viewBox="0 0 400 400" preserveAspectRatio="none">
              <Path d="M250 0 C320 50 340 120 400 130 L400 0 Z" fill={dark ? colors.brand : "#FBCFE8"} opacity={dark ? 0.08 : 0.45} />
              <Path d="M0 300 C80 260 160 330 260 300 C320 285 360 310 400 330 L400 400 L0 400 Z" fill={dark ? colors.brand : "#FBCFE8"} opacity={dark ? 0.05 : 0.25} />
            </Svg>
          </View>

          <View className="h-12 flex-row items-center justify-between px-5">
            <Text accessibilityRole="header" className="font-display text-[22px] text-[#111827] dark:text-night-text">Mi perfil</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Editar perfil" onPress={() => setNameDraft(user.name)} style={SOFT}
              className="h-10 w-10 items-center justify-center rounded-full bg-white active:opacity-80 dark:bg-night-card">
              <Pencil size={17} color={dark ? colors.night.text : "#374151"} />
            </Pressable>
          </View>

          <View className="mt-2 items-center px-5">
            {/* Avatar con anillo doble (blanco + halo rosa), sello y cámara */}
            <Pressable accessibilityRole="button" accessibilityLabel="Editar foto o avatar" onPress={() => setEditingAvatar(true)} className="active:opacity-90">
              <View style={{ borderColor: PINK, borderWidth: 2.5, borderRadius: 999, padding: 3 }}>
                <View style={CARD} className="rounded-full border-4 border-white dark:border-night-card">
                  <AvatarFace name={user.name} uri={user.avatarUrl} size={96} />
                </View>
              </View>
              {user.verified ? (
                <View className="absolute right-1 top-1.5 rounded-full bg-white p-[2px] dark:bg-night-card"><VerifiedSeal size={22} /></View>
              ) : null}
              <View className="absolute bottom-1 right-1 h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#111827] dark:border-night-card">
                <Camera size={16} color="#fff" />
              </View>
            </Pressable>

            <Pressable accessibilityRole="button" accessibilityLabel={`${user.name}. Editar nombre visible`} onPress={() => setNameDraft(user.name)}
              className="mt-3.5 flex-row items-center gap-1.5 active:opacity-70">
              <Text numberOfLines={2} className="shrink text-center font-display text-[24px] leading-[30px] text-[#111827] dark:text-night-text">{user.name}</Text>
              <Pencil size={14} color={dark ? colors.night.text2 : "#9CA3AF"} />
            </Pressable>

            <View className="mt-2 flex-row flex-wrap items-center justify-center gap-2">
              {phone ? <Text style={{ fontVariant: ["tabular-nums"] }} className="font-sans text-[14px] text-[#6B7280] dark:text-night-text2">{phone}</Text> : null}
              {user.verified ? (
                <View className="flex-row items-center gap-1 rounded-full bg-[#D1FAE5] px-2.5 py-1 dark:bg-[#064E3B]">
                  <ShieldCheck size={13} color={dark ? "#A7F3D0" : "#065F46"} strokeWidth={2.5} />
                  <Text className="font-sansBold text-[12px] text-[#065F46] dark:text-[#A7F3D0]">Identidad verificada</Text>
                </View>
              ) : (
                <Pressable accessibilityRole="link" accessibilityLabel={pending ? "Verificación en revisión. Ver estado" : "Completar verificación de identidad"}
                  onPress={() => router.push("/(auth)/verify")} className="flex-row items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 active:opacity-80">
                  <ShieldAlert size={13} color="#92400E" strokeWidth={2.5} />
                  <Text className="font-sansBold text-[12px] text-[#92400E]">{pending ? "Verificación en revisión" : "Completar verificación"}</Text>
                  <ChevronRight size={13} color="#92400E" />
                </Pressable>
              )}
            </View>
            {since ? <Text className="mt-2 font-sans text-[12.5px] text-[#9CA3AF] dark:text-night-text2">En HERE desde {since}</Text> : null}
          </View>
        </LinearGradient>

        {/* ── 2. Métricas */}
        <View style={CARD} className="mx-5 -mt-10 flex-row rounded-[20px] bg-white py-4 dark:bg-night-card">
          <Metric value={stats?.trips} label="viajes seguros" />
          <View className="my-1 w-px bg-[#F1E6EC] dark:bg-night-line" />
          <Metric value={contacts.length} label="en tu círculo" />
          <View className="my-1 w-px bg-[#F1E6EC] dark:bg-night-line" />
          <Metric value={stats?.reviews} label="aportes a la red" />
        </View>

        {/* ── 3. Círculo de confianza */}
        <View className="mb-3 mt-8 flex-row items-center px-5">
          <Text accessibilityRole="header" className="font-display text-[18px] text-[#111827] dark:text-night-text">Mi círculo de confianza</Text>
          <Text style={{ fontVariant: ["tabular-nums"] }} className="ml-2 font-sansSemi text-[13px] text-[#9CA3AF]">{contacts.length}/{MAX_CIRCLE}</Text>
          <View className="flex-1" />
          <Pressable accessibilityRole="button" accessibilityLabel="Agregar contacto" accessibilityState={{ disabled: full }} disabled={full} onPress={() => setAdding(true)} hitSlop={6}
            className={`flex-row items-center gap-1 rounded-full px-2.5 py-1.5 active:opacity-70 ${full ? "opacity-40" : ""}`}>
            <Plus size={16} color={iconInk} strokeWidth={2.6} />
            <Text style={{ color: iconInk }} className="font-sansBold text-[14px]">Agregar</Text>
          </Pressable>
        </View>
        <View style={CARD} className="mx-5 rounded-[20px] bg-white dark:bg-night-card">
          {!contacts.length ? (
            <View className="items-center px-6 py-7">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-[#FCE7F3] dark:bg-[#4A1534]"><Users size={22} color={iconInk} /></View>
              <Text className="mt-3 text-center font-sansBold text-[15px] text-[#111827] dark:text-night-text">Arma tu círculo de confianza</Text>
              <Text className="mt-1 text-center font-sans text-[13.5px] leading-[19px] text-[#6B7280] dark:text-night-text2">Agrega hasta {MAX_CIRCLE} personas que reciban tu ruta y tus alertas.</Text>
              <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={{ backgroundColor: PINK }} className="mt-4 h-11 flex-row items-center gap-1.5 rounded-full px-5 active:opacity-85">
                <Plus size={16} color="#fff" strokeWidth={2.6} /><Text className="font-sansBold text-[14px] text-white">Agregar contacto</Text>
              </Pressable>
            </View>
          ) : contacts.map((c, i) => {
            const main = c.role === "main";
            return (
              <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`${c.name}, ${c.rel}${main ? ", contacto principal" : ""}${c.isHereUser ? ", en HERE" : ""}. Ver perfil`}
                onPress={() => router.push(`/contact/${c.id}`)}
                className={`flex-row items-center gap-3 px-4 py-3.5 active:bg-[#FDF2F8] dark:active:bg-night-bg ${i ? "border-t border-[#F3F4F6] dark:border-night-line" : ""}`}>
                <View>
                  <AvatarFace name={c.name} uri={c.avatarUrl ?? c.hereAvatarUrl} size={46} />
                  {c.isHereUser ? <View className="absolute -bottom-0.5 -right-0.5 rounded-full bg-white p-[1.5px] dark:bg-night-card"><VerifiedSeal size={15} /></View> : null}
                </View>
                <View className="min-w-0 flex-1">
                  <Text numberOfLines={1} className="font-sansBold text-[15.5px] text-[#111827] dark:text-night-text">{c.name}</Text>
                  <View className="mt-1 flex-row items-center gap-1.5">
                    <Text numberOfLines={1} className="shrink font-sans text-[13px] text-[#6B7280] dark:text-night-text2">{c.rel}</Text>
                    {main ? (
                      <View className="flex-row items-center gap-0.5 rounded-full bg-[#FCE7F3] px-2 py-[2px] dark:bg-[#4A1534]">
                        <Star size={10} color="#BE185D" fill="#BE185D" />
                        <Text className="font-sansBold text-[11px] text-[#9D174D] dark:text-pink300">Principal</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <ChevronRight size={19} color={dark ? colors.night.text2 : "#C4C4CC"} />
              </Pressable>
            );
          })}
        </View>
        {full ? <Text className="mt-2 px-6 font-sans text-[12px] text-[#9CA3AF]">Tu círculo está completo. Quita a alguien para agregar a otra persona.</Text> : null}

        {/* ── Preferencias y privacidad */}
        <Text accessibilityRole="header" className="mb-3 mt-8 px-5 font-display text-[18px] text-[#111827] dark:text-night-text">Preferencias y privacidad</Text>
        <View style={CARD} className="mx-5 rounded-[20px] bg-white dark:bg-night-card">
          <View className="px-4 py-3.5">
            <View className="flex-row items-center gap-3">
              <IconBox bg="#EDE9FE"><Moon size={18} color="#6D28D9" /></IconBox>
              <View className="flex-1">
                <Text className="font-sansSemi text-[15px] text-[#111827] dark:text-night-text">Apariencia</Text>
                <Text className="font-sans text-[12.5px] text-[#6B7280] dark:text-night-text2">Tema actual: {dark ? "oscuro" : "claro"}</Text>
              </View>
            </View>
            <View accessibilityRole="radiogroup" className="ml-[48px] mt-3 flex-row rounded-[12px] bg-[#F3F4F6] p-1 dark:bg-night-bg">
              {([["light", "Claro"], ["dark", "Oscuro"], ["system", "Automático"]] as [Mode, string][]).map(([k, l]) => {
                const on = mode === k;
                return (
                  <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { setMode(k); setColorScheme(k); }}
                    style={on ? SOFT : undefined} className={`h-8 flex-1 items-center justify-center rounded-[9px] ${on ? "bg-white dark:bg-night-card" : ""}`}>
                    <Text className={`font-sansSemi text-[13px] ${on ? "text-[#111827] dark:text-night-text" : "text-[#6B7280] dark:text-night-text2"}`}>{l}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <PrefRow icon={<Bell size={18} color={PINK} />} bg="#FCE7F3" title="Notificaciones y alertas"
            sub={unreadCount ? `${unreadCount} sin leer` : "Viajes, acompañantes y alertas de tu red"} onPress={() => setBellOpen(true)} />
          <PrefRow icon={<Shield size={18} color="#047857" />} bg="#D1FAE5" title="Privacidad y datos (Ley 1581)"
            sub="Cómo cuidamos tu información" onPress={() => router.push("/legal?doc=privacy")} link />
          <PrefRow icon={<FileText size={18} color="#B45309" />} bg="#FEF3C7" title="Términos de uso"
            sub="Reglas de la comunidad HERE" onPress={() => router.push("/legal?doc=terms")} link />
          <PrefRow icon={<Trash2 size={18} color="#DC2626" />} bg="#FEE2E2" title="Eliminar mi cuenta"
            sub="Borra tu cuenta y tus datos de HERE" onPress={() => setDeleting(true)} />
        </View>

        {/* ── Cerrar sesión */}
        <View style={CARD} className="mx-5 mt-6 rounded-[20px] bg-white dark:bg-night-card">
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar sesión" onPress={confirmSignOut} className="min-h-[56px] flex-row items-center justify-center gap-2 px-4 active:opacity-70">
            <LogOut size={18} color="#DC2626" />
            <Text className="font-sansBold text-[15px] text-[#DC2626]">Cerrar sesión</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Sheet visible={adding} title="Nuevo contacto" onClose={() => setAdding(false)}
        footer={<Button title="Agregar al círculo" disabled={!n || ph.length < 7 || full} onPress={() => { addContact({ name: n, rel: rel || "Contacto", phone: ph }); setN(""); setRel(""); setPh(""); setAdding(false); }} />}>
        <View className="gap-3">
          <Input label="Nombre" value={n} onChangeText={setN} />
          <Input label="Relación" value={rel} onChangeText={setRel} placeholder="Mamá, amiga, roomie…" />
          <Input label="WhatsApp" value={ph} onChangeText={setPh} keyboardType="phone-pad" />
        </View>
      </Sheet>

      <Sheet visible={nameDraft != null} title="Nombre visible" onClose={() => setNameDraft(null)}
        footer={<Button title="Guardar" loading={savingName} disabled={!nameDraft || nameDraft.trim().length < 2 || nameDraft.trim() === user.name} onPress={() => { void saveNameNow(); }} />}>
        <TextInput value={nameDraft ?? ""} onChangeText={setNameDraft} autoFocus maxLength={60} autoCapitalize="words" accessibilityLabel="Nombre visible"
          returnKeyType="done" onSubmitEditing={() => { void saveNameNow(); }} placeholder="Tu nombre" placeholderTextColor="#9CA3AF"
          className="h-12 rounded-[14px] border border-[#E5E7EB] bg-white px-3.5 font-sans text-[16px] text-[#111827] dark:border-night-line dark:bg-night-bg dark:text-night-text" />
        <Text className="mt-2 font-sans text-[12.5px] text-[#6B7280] dark:text-night-text2">En la red se muestra como nombre e inicial del apellido.</Text>
      </Sheet>

      <Sheet visible={deleting} title="Eliminar mi cuenta" onClose={closeDelete}
        footer={trip ? undefined : <Button variant="danger" title="Eliminar mi cuenta" loading={deleteBusy} disabled={!confirmed}
          accessibilityHint="Borra tu cuenta y tus datos para siempre" onPress={() => { void deleteNow(); }} />}>
        {trip ? (
          <Text className="font-sans text-[15px] leading-[21px] text-[#374151] dark:text-night-text2">
            Tienes un viaje en curso. Termínalo con «Ya llegué» antes de eliminar tu cuenta.
          </Text>
        ) : (
          <View className="gap-3">
            <Text className="font-sansSemi text-[15px] leading-[21px] text-[#111827] dark:text-night-text">Esto no se puede deshacer. Borraremos:</Text>
            {["Tu perfil, tu foto y tu verificación de identidad (cédula y selfie).", "Tus viajes, ubicaciones y alertas.", "Tu círculo de confianza, sus fotos y tus notificaciones."].map((t) => (
              <View key={t} className="flex-row gap-2">
                <Text className="font-sans text-[14px] text-[#DC2626]">•</Text>
                <Text className="flex-1 font-sans text-[14px] leading-[20px] text-[#374151] dark:text-night-text2">{t}</Text>
              </View>
            ))}
            <Text className="font-sans text-[14px] leading-[20px] text-[#374151] dark:text-night-text2">
              Tus reseñas de conductores quedarán anónimas, sin ningún dato tuyo, para que las demás sigan protegidas.
            </Text>
            <Text className="mt-1 font-sansSemi text-[14px] text-[#111827] dark:text-night-text">Escribe ELIMINAR para confirmar</Text>
            <TextInput value={confirmText} onChangeText={setConfirmText} autoCapitalize="characters" autoCorrect={false} editable={!deleteBusy}
              accessibilityLabel="Escribe ELIMINAR para confirmar" placeholder="ELIMINAR" placeholderTextColor="#9CA3AF"
              className="h-12 rounded-[14px] border border-[#E5E7EB] bg-white px-3.5 font-sans text-[16px] text-[#111827] dark:border-night-line dark:bg-night-bg dark:text-night-text" />
          </View>
        )}
      </Sheet>

      <AvatarEditorSheet visible={editingAvatar} onClose={() => setEditingAvatar(false)} />
      <NotificationCenter visible={bellOpen} onClose={() => setBellOpen(false)} />
    </View>
  );
}

function Metric({ value, label }: { value?: number; label: string }) {
  return (
    <View accessible accessibilityLabel={`${value ?? "…"} ${label}`} className="flex-1 items-center px-1">
      <Text style={{ fontVariant: ["tabular-nums"] }} className="font-display text-[22px] text-[#111827] dark:text-night-text">{value == null ? "–" : value.toLocaleString("es-CO")}</Text>
      <Text numberOfLines={1} className="mt-0.5 font-sans text-[12px] text-[#6B7280] dark:text-night-text2">{label}</Text>
    </View>
  );
}

function IconBox({ bg, children }: { bg: string; children: React.ReactNode }) {
  return <View style={{ backgroundColor: bg, width: 36, height: 36, borderRadius: 10 }} className="items-center justify-center">{children}</View>;
}

function PrefRow({ icon, bg, title, sub, onPress, link }: { icon: React.ReactNode; bg: string; title: string; sub: string; onPress: () => void; link?: boolean }) {
  return (
    <Pressable accessibilityRole={link ? "link" : "button"} accessibilityLabel={`${title}. ${sub}`} onPress={onPress}
      className="min-h-[64px] flex-row items-center gap-3 border-t border-[#F3F4F6] px-4 py-3 active:bg-[#FDF2F8] dark:border-night-line dark:active:bg-night-bg">
      <IconBox bg={bg}>{icon}</IconBox>
      <View className="flex-1">
        <Text className="font-sansSemi text-[15px] text-[#111827] dark:text-night-text">{title}</Text>
        <Text numberOfLines={1} className="font-sans text-[12.5px] text-[#6B7280] dark:text-night-text2">{sub}</Text>
      </View>
      <ChevronRight size={18} color="#C4C4CC" />
    </Pressable>
  );
}
