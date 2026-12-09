import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Switch, Text, TextInput, View, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import { AlertTriangle, Check, EyeOff, Heart, Sparkles, Star, ThumbsUp, X } from "lucide-react-native";
import { success, tap, warning } from "@/lib/haptics";
import { COUNTRIES } from "@/lib/plates";
import { NEG_TAGS, POS_TAGS } from "@/lib/rating";
import { colors } from "@/lib/theme";
import type { CountryCode, PlatformName } from "@/lib/types";

export interface Experience { type: "rec" | "rep"; stars: number; tags: string[]; text: string; anon: boolean }

interface Props {
  visible: boolean;
  /** trip: al confirmar la llegada · driver: desde Ver conductor. Cambia la píldora y el texto de "Omitir". */
  source?: "trip" | "driver";
  plate: string;
  driverName: string;
  platform?: PlatformName;
  country: CountryCode;
  /** Nombre corto con el que se publica ("Sara M."). */
  author: string;
  /** La X: cierra sin publicar (en el viaje, sin terminarlo). */
  onClose: () => void;
  /** "Omitir por ahora": en el viaje lo termina sin reseña y vuelve al Inicio. Sin valor: igual que cerrar. */
  onSkip?: () => void;
  /** Guarda la reseña. Si lanza error, la vista sigue abierta para reintentar. */
  onPublish: (e: Experience) => Promise<void>;
}

const PINK = "#E91E8C";
const STAR = "#F59E0B";
const MIN_TEXT = 8; // reviews.text exige al menos 8 caracteres
const MAX_TEXT = 500;
const STAR_LABEL = ["", "Muy malo", "Regular", "Aceptable", "Muy buen viaje", "¡Excelente y seguro!"];

// Sombras siempre en línea y fijas (ver components/ui/Segmented.tsx).
const SOFT: ViewStyle = { shadowColor: "#7A2150", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.06, shadowRadius: 10, elevation: 1 };
const FOOTER: ViewStyle = { shadowColor: "#000", shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 8 };

/**
 * Texto que se guarda. En un reporte es lo que escribió (mínimo 8 caracteres).
 * En una recomendación el comentario es opcional: si es corto o está vacío se completa
 * con las etiquetas elegidas o "Viaje seguro." para cumplir la regla de la base.
 */
export function reviewText(type: "rec" | "rep", text: string, tags: string[]) {
  const t = text.trim();
  if (type === "rep" || t.length >= MIN_TEXT) return t;
  const joined = [t.replace(/[.\s]+$/, ""), tags.join(", ")].filter(Boolean).join(" · ");
  return joined.length >= MIN_TEXT ? `${joined}.` : [joined, "Viaje seguro."].filter(Boolean).join(" · ");
}

/** Calificación y reseña del conductor: al cerrar un viaje o desde Ver conductor. */
export function TripExperience({ visible, source = "trip", plate, driverName, platform, country, author, onClose, onSkip, onPublish }: Props) {
  const dark = useColorScheme().colorScheme === "dark";
  const [type, setType] = useState<"rec" | "rep">("rec");
  const [stars, setStars] = useState(5);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Cada vez que se abre empieza limpia.
  useEffect(() => {
    if (!visible) return;
    setType("rec"); setStars(5); setTags([]); setText(""); setAnon(false); setError(""); setBusy(false);
  }, [visible]);

  const isReport = type === "rep";
  const pool = isReport ? NEG_TAGS : POS_TAGS;
  const toggle = (t: string) => { tap(); setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t])); };
  const changeType = (t: "rec" | "rep") => { if (t === type) return; tap(); setType(t); setTags([]); setError(""); };
  const len = text.trim().length;
  const blocked = isReport && len < MIN_TEXT;

  const publish = async () => {
    if (blocked || busy) return;
    setBusy(true); setError("");
    try {
      // En un reporte no se piden estrellas: se guarda 1 (la base exige 1–5).
      await onPublish({ type, stars: isReport ? 1 : stars, tags, text: reviewText(type, text, tags), anon });
      success();
    } catch (e) {
      warning();
      setError(e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "No pudimos publicar. Intenta de nuevo.");
    } finally { setBusy(false); }
  };

  const fromTrip = source === "trip";
  const name = driverName.trim();

  return (
    <Modal visible={visible} animationType="slide" presentationStyle={Platform.OS === "ios" ? "fullScreen" : undefined} onRequestClose={onClose}>
      <SafeAreaView edges={["top"]} className="flex-1 bg-white dark:bg-night-bg">
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1">
          <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}>

            {/* 1. Cabecera de cierre */}
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5 rounded-full bg-[#D1FAE5] px-3 py-1.5 dark:bg-[#064E3B]">
                {fromTrip ? <Check size={14} color={dark ? "#A7F3D0" : "#065F46"} strokeWidth={3} /> : <Heart size={14} color={dark ? "#A7F3D0" : "#065F46"} strokeWidth={2.6} />}
                <Text className="font-sansBold text-[13px] text-[#065F46] dark:text-[#A7F3D0]">{fromTrip ? "¡Llegaste bien!" : "Tu experiencia cuenta"}</Text>
              </View>
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={fromTrip ? "Cerrar sin terminar el viaje" : "Cerrar"} hitSlop={8}
                className="h-10 w-10 items-center justify-center rounded-full bg-[#F3F4F6] active:opacity-70 dark:bg-night-card">
                <X size={19} color={dark ? colors.night.text : "#374151"} />
              </Pressable>
            </View>
            <Text accessibilityRole="header" className="mt-4 font-display text-[27px] leading-[33px] text-[#111827] dark:text-night-text">¿Cómo te fue en este viaje?</Text>
            <Text className="mt-1.5 font-sans text-[15px] leading-[21px] text-[#6B7280] dark:text-night-text2">Tu opinión ayuda a que otras mujeres viajen más seguras.</Text>

            {/* Resumen del vehículo */}
            <View accessible accessibilityLabel={`Placa ${plate}${platform ? `, ${platform}` : ""}${name ? `, conductor ${name}` : ""}`}
              className="mt-5 flex-row items-center gap-3 rounded-[18px] border border-[#F3E8EE] bg-white p-3.5 dark:border-night-line dark:bg-night-card">
              <View className="h-[30px] flex-row overflow-hidden rounded-[8px] border border-[#E5DCE2] bg-white">
                <View style={{ backgroundColor: "#FACC15" }} className="items-center justify-center px-1.5">
                  <Text className="font-sansBold text-[9px] tracking-[0.5px] text-[#422006]">{COUNTRIES[country].tag}</Text>
                </View>
                <View className="justify-center px-2.5">
                  <Text style={{ fontVariant: ["tabular-nums"], letterSpacing: 1.4 }} className="font-displaySemi text-[16px] text-[#111827]">{plate.replace(/[-\s]+/g, " ").trim()}</Text>
                </View>
              </View>
              <View className="min-w-0 flex-1">
                <Text numberOfLines={1} className={`text-[15px] ${name ? "font-sansBold text-[#111827] dark:text-night-text" : "font-sans text-[#6B7280] dark:text-night-text2"}`}>{name || "Conductor sin nombre"}</Text>
              </View>
              {platform ? <View className="rounded-full bg-[#111827] px-2.5 py-1 dark:bg-black"><Text className="font-sansBold text-[12px] text-white">{platform}</Text></View> : null}
            </View>

            {/* 2. Tipo de experiencia */}
            <View accessibilityRole="radiogroup" className="mt-6 flex-row gap-3">
              <KindCard on={!isReport} onPress={() => changeType("rec")} tone="ok" icon={<ThumbsUp size={20} color="#047857" strokeWidth={2.4} />}
                title="Recomendar viaje" subtitle="Fue seguro y amable" dark={dark} />
              <KindCard on={isReport} onPress={() => changeType("rep")} tone="bad" icon={<AlertTriangle size={20} color="#B91C1C" strokeWidth={2.4} />}
                title="Reportar alerta" subtitle="Hubo algo inseguro" dark={dark} />
            </View>

            {/* 3. Estrellas (solo recomendación) */}
            {!isReport ? (
              <View className="mt-6 items-center">
                <View accessibilityRole="adjustable" accessibilityLabel={`Calificación: ${stars} de 5, ${STAR_LABEL[stars]}`}
                  accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
                  onAccessibilityAction={(e) => setStars((s) => Math.max(1, Math.min(5, s + (e.nativeEvent.actionName === "increment" ? 1 : -1))))}
                  className="flex-row gap-2.5">
                  {[1, 2, 3, 4, 5].map((i) => {
                    const lit = i <= stars;
                    return (
                      <Pressable key={i} hitSlop={4} onPress={() => { tap(); setStars(i); }}>
                        <Star size={36} color={lit ? STAR : dark ? colors.night.line : "#E5E7EB"} fill={lit ? STAR : dark ? colors.night.line : "#E5E7EB"} />
                      </Pressable>
                    );
                  })}
                </View>
                <Text className="mt-2 font-sansSemi text-[15px] text-[#92400E] dark:text-[#FCD34D]">{STAR_LABEL[stars]}</Text>
              </View>
            ) : null}

            {/* 4. Etiquetas rápidas */}
            <Text className="mb-3 mt-6 font-sansBold text-[15px] text-[#111827] dark:text-night-text">{isReport ? "¿Qué pasó?" : "¿Qué destacas?"}</Text>
            <View className="flex-row flex-wrap gap-2">
              {pool.map((t) => {
                const on = tags.includes(t);
                const cls = on
                  ? isReport ? "border-[#EF4444] bg-[#FEF2F2] dark:bg-[#3B1418]" : "border-[#E91E8C] bg-[#FCE7F3] dark:bg-[#4A1534]"
                  : "border-[#E5E7EB] bg-white dark:border-night-line dark:bg-night-card";
                const txt = on ? (isReport ? "text-[#B91C1C] dark:text-[#FCA5A5]" : "text-[#9D174D] dark:text-pink300") : "text-[#374151] dark:text-night-text";
                return (
                  <Pressable key={t} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(t)}
                    style={{ borderRadius: 999 }} className={`min-h-[38px] flex-row items-center gap-1.5 border px-3.5 py-2 active:opacity-80 ${cls}`}>
                    {on ? <Check size={13} color={isReport ? "#B91C1C" : "#9D174D"} strokeWidth={3} /> : null}
                    <Text className={`font-sansSemi text-[13.5px] ${txt}`}>{t}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* 5. Comentario */}
            <View className="mb-2 mt-6 flex-row items-baseline justify-between">
              <Text className="font-sansBold text-[15px] text-[#111827] dark:text-night-text">Comentario</Text>
              <Text className={`font-sansSemi text-[12px] ${isReport ? "text-[#B91C1C] dark:text-[#FCA5A5]" : "text-[#9CA3AF]"}`}>{isReport ? "Obligatorio" : "Opcional"}</Text>
            </View>
            <TextInput multiline value={text} onChangeText={setText} maxLength={MAX_TEXT} textAlignVertical="top"
              placeholder="Cuéntale a la red cómo fue tu experiencia..." placeholderTextColor="#9CA3AF"
              accessibilityLabel="Comentario"
              style={{ minHeight: 96, borderRadius: 16 }}
              className="border border-[#E5E7EB] bg-white px-4 pb-3 pt-3 font-sans text-[15.5px] leading-[22px] text-[#1F2937] dark:border-night-line dark:bg-night-card dark:text-night-text" />
            <View className="mt-1.5 flex-row justify-between">
              <Text className={`flex-1 pr-2 font-sans text-[12px] ${blocked && len > 0 ? "text-[#B91C1C]" : "text-[#9CA3AF]"}`}>
                {isReport ? (len < MIN_TEXT ? `Escribe al menos ${MIN_TEXT} caracteres.` : "") : len ? "" : "Si lo dejas vacío, publicamos las etiquetas que elegiste."}
              </Text>
              <Text style={{ fontVariant: ["tabular-nums"] }} className="font-sans text-[12px] text-[#9CA3AF]">{len}/{MAX_TEXT}</Text>
            </View>

            {/* Anonimato */}
            <View className="mt-5 flex-row items-center gap-3 rounded-[16px] border border-[#F3E8EE] bg-[#FFF8FB] p-3.5 dark:border-night-line dark:bg-night-card">
              <View className="h-10 w-10 items-center justify-center rounded-full bg-[#FCE7F3] dark:bg-[#4A1534]">
                <EyeOff size={18} color={dark ? colors.pink300 : PINK} />
              </View>
              <View className="flex-1">
                <Text className="font-sansBold text-[15px] text-[#111827] dark:text-night-text">Publicar de forma anónima</Text>
                <Text className="mt-0.5 font-sans text-[13px] leading-[18px] text-[#6B7280] dark:text-night-text2">
                  {anon ? "Tu nombre y foto se ocultarán en el feed" : `Se mostrará como ${author || "tú"}`}
                </Text>
              </View>
              <Switch value={anon} onValueChange={(v) => { tap(); setAnon(v); }} accessibilityLabel="Publicar de forma anónima"
                trackColor={{ true: PINK, false: dark ? colors.night.line : "#E5E7EB" }} thumbColor="#FFFFFF" ios_backgroundColor={dark ? colors.night.line : "#E5E7EB"} />
            </View>
          </ScrollView>

          {/* 6. Acciones */}
          <SafeAreaView edges={["bottom"]} style={FOOTER} className="border-t border-[#F3F4F6] bg-white px-5 pt-3 dark:border-night-line dark:bg-night-card">
            {error ? <Text className="mb-2 text-center font-sansSemi text-[13px] text-[#B91C1C]">{error}</Text> : null}
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: blocked || busy, busy }} disabled={blocked || busy} onPress={() => { void publish(); }}
              style={{ borderRadius: 16, height: 52, backgroundColor: isReport ? "#DC2626" : PINK, opacity: blocked ? 0.45 : busy ? 0.75 : 1 }}
              className="flex-row items-center justify-center gap-2 active:opacity-85">
              {isReport ? <AlertTriangle size={18} color="#fff" strokeWidth={2.4} /> : <Sparkles size={18} color="#fff" strokeWidth={2.4} />}
              <Text className="font-sansBold text-[16px] text-white">{busy ? "Publicando…" : isReport ? "Enviar alerta" : "Publicar recomendación"}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onSkip ?? onClose} disabled={busy} hitSlop={6} className="items-center py-3 active:opacity-60">
              <Text className="font-sansSemi text-[14px] text-[#6B7280] dark:text-night-text2">Omitir por ahora</Text>
            </Pressable>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

/** Tarjeta grande del tipo de experiencia (recomendar / reportar). */
function KindCard({ on, onPress, tone, icon, title, subtitle, dark }: { on: boolean; onPress: () => void; tone: "ok" | "bad"; icon: React.ReactNode; title: string; subtitle: string; dark: boolean }) {
  const ok = tone === "ok";
  const border = on ? (ok ? "#10B981" : "#EF4444") : dark ? colors.night.line : "#ECEEF2";
  const bg = on ? (dark ? (ok ? "#0B3B2E" : "#3B1418") : ok ? "#ECFDF5" : "#FEF2F2") : dark ? colors.night.card : "#FFFFFF";
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${title}. ${subtitle}`} onPress={onPress}
      style={[SOFT, { borderColor: border, backgroundColor: bg, borderWidth: on ? 2 : 1.5, borderRadius: 18 }]} className="flex-1 p-3.5 active:opacity-90">
      <View className="flex-row items-start justify-between">
        <View style={{ backgroundColor: ok ? "#D1FAE5" : "#FEE2E2" }} className="h-11 w-11 items-center justify-center rounded-full">{icon}</View>
        {on ? <View style={{ backgroundColor: ok ? "#10B981" : "#EF4444" }} className="h-5 w-5 items-center justify-center rounded-full"><Check size={12} color="#fff" strokeWidth={3.2} /></View> : null}
      </View>
      <Text className="mt-3 font-sansBold text-[15px] text-[#111827] dark:text-night-text">{title}</Text>
      <Text className="mt-0.5 font-sans text-[13px] text-[#6B7280] dark:text-night-text2">{subtitle}</Text>
    </Pressable>
  );
}
