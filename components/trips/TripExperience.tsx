import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Switch, Text, TextInput, View, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CheckCircle2, X } from "lucide-react-native";
import { Button, Chip, Segmented, Stars } from "@/components/ui";
import { success, warning } from "@/lib/haptics";
import { COUNTRIES } from "@/lib/plates";
import { NEG_TAGS, POS_TAGS } from "@/lib/rating";
import { colors } from "@/lib/theme";
import type { CountryCode } from "@/lib/types";

export interface Experience { type: "rec" | "rep"; stars: number; tags: string[]; text: string; anon: boolean }

interface Props {
  visible: boolean;
  plate: string;
  driverName: string;
  country: CountryCode;
  /** La X: cierra sin terminar el viaje (por si tocaron "Confirmar llegada segura" sin querer). */
  onClose: () => void;
  /** Guarda la reseña y termina el viaje. Si lanza error, la vista sigue abierta para reintentar. */
  onPublish: (e: Experience) => Promise<void>;
}

const MIN_TEXT = 8; // reviews.text exige al menos 8 caracteres
const STAR_LABEL = ["", "Muy mala", "Mala", "Regular", "Buena", "Excelente"];

// Sombras siempre en línea y fijas: una clase `shadow-*` que aparece después del primer
// render hace que react-native-css-interop rehaga el componente (ver components/ui/Segmented.tsx).
const SOFT_SHADOW: ViewStyle = { shadowColor: "#2A0E25", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 2 };
const PLATE_SHADOW: ViewStyle = { shadowColor: "#000", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.16, shadowRadius: 6, elevation: 4 };
const FOOTER_SHADOW: ViewStyle = { shadowColor: "#000", shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 8 };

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

/** "Tu experiencia": calificación del conductor al confirmar la llegada segura. */
export function TripExperience({ visible, plate, driverName, country, onClose, onPublish }: Props) {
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
  const toggle = (t: string) => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  const changeType = (t: "rec" | "rep") => { setType(t); setTags([]); setStars(t === "rec" ? 5 : 1); setError(""); };
  const len = text.trim().length;
  const blocked = isReport && len < MIN_TEXT;

  const publish = async () => {
    if (blocked) return;
    setBusy(true); setError("");
    try {
      await onPublish({ type, stars, tags, text: reviewText(type, text, tags), anon });
      success();
    } catch (e) {
      warning();
      setError(e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "No pudimos publicar. Intenta de nuevo.");
    } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle={Platform.OS === "ios" ? "fullScreen" : undefined} onRequestClose={onClose}>
      <SafeAreaView edges={["top"]} className="flex-1 bg-canvas dark:bg-night-bg">
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1">
          {/* Encabezado */}
          <View className="flex-row items-start justify-between px-5 pb-1 pt-3">
            <View className="flex-1 pr-3">
              <View className="flex-row items-center gap-1.5">
                <CheckCircle2 size={16} color={colors.okInk} />
                <Text className="font-sansSemi text-[13px] text-okInk">Llegaste a tu destino</Text>
              </View>
              <Text className="mt-1 font-display text-[30px] leading-[36px] text-ink dark:text-night-text">Tu experiencia</Text>
              <Text className="mt-1 font-sans text-[15px] leading-[21px] text-ink2 dark:text-night-text2">Tu calificación ayuda a otras mujeres a viajar más seguras.</Text>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar sin terminar el viaje" hitSlop={8}
              style={SOFT_SHADOW} className="h-11 w-11 items-center justify-center rounded-full bg-white active:opacity-80 dark:bg-night-card">
              <X size={20} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 28, gap: 14 }}
            keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
            {/* 1. Placa y conductor */}
            <Section className="items-center py-6">
              <ColombianPlate plate={plate} tag={COUNTRIES[country].tag} />
              <Text className="mt-4 font-sans text-[12px] uppercase tracking-[1.5px] text-ink2 dark:text-night-text2">Conductor</Text>
              <Text numberOfLines={2} className="mt-0.5 text-center font-sansBold text-[18px] text-ink dark:text-night-text">{driverName.trim() || "Sin nombre"}</Text>
            </Section>

            {/* 2. Tipo */}
            <Segmented options={[["rec", "Recomendación"], ["rep", "Reporte de alerta"]]} value={type} onChange={changeType} />

            {/* 3. Calificación */}
            <Section>
              <SectionHead title="Calificación" />
              <View className="items-center">
                <Stars value={stars} size={34} onChange={setStars} />
                <Text className="mt-1 font-sansSemi text-[14px] text-ink2 dark:text-night-text2">{STAR_LABEL[stars]}</Text>
              </View>
            </Section>

            {/* 4. Destaca algo */}
            <Section>
              <SectionHead title={isReport ? "¿Qué pasó?" : "Destaca algo"} hint="Puedes elegir varias" />
              <View className="flex-row flex-wrap gap-2.5">
                {pool.map((t) => <Chip key={t} label={t} active={tags.includes(t)} onPress={() => toggle(t)} />)}
              </View>
            </Section>

            {/* 5. Comentario */}
            <Section>
              <SectionHead title="Comentario" hint={isReport ? "Obligatorio" : "Opcional"} strong={isReport} />
              <TextInput multiline value={text} onChangeText={setText} maxLength={2000} textAlignVertical="top"
                placeholder="Cuenta brevemente lo que pasó. No incluyas datos personales del conductor." placeholderTextColor={colors.ink2}
                style={{ minHeight: 116 }}
                className="rounded-2xl border border-line bg-canvas px-4 pb-3.5 pt-3.5 font-sans text-[16px] leading-[22px] text-ink dark:border-night-line dark:bg-night-bg dark:text-night-text" />
              <Text className={`mt-2 font-sans text-[12px] ${blocked && len > 0 ? "text-badInk" : "text-ink2 dark:text-night-text2"}`}>
                {isReport
                  ? (len < MIN_TEXT ? `Escribe al menos ${MIN_TEXT} caracteres (${len}/${MIN_TEXT}).` : `${len}/2000`)
                  : (len ? `${len}/2000` : "Si lo dejas vacío, publicamos las etiquetas que elegiste.")}
              </Text>
            </Section>

            {/* 6. Anónima */}
            <Section className="flex-row items-center gap-3">
              <View className="flex-1">
                <Text className="font-sansSemi text-[16px] text-ink dark:text-night-text">Publicar como anónima</Text>
                <Text className="mt-0.5 font-sans text-[13px] text-ink2 dark:text-night-text2">Se verá “Anónima · verificada”</Text>
              </View>
              <Switch value={anon} onValueChange={setAnon} trackColor={{ true: colors.brand, false: colors.muted }} ios_backgroundColor={colors.muted} />
            </Section>
          </ScrollView>

          {/* 7. Publicar */}
          <SafeAreaView edges={["bottom"]} style={FOOTER_SHADOW} className="border-t border-line bg-white px-5 pt-3 dark:border-night-line dark:bg-night-card">
            {error ? <Text className="mb-2 text-center font-sansSemi text-[13px] text-badInk">{error}</Text> : null}
            <View className="pb-2">
              <Button title="Publicar calificación" variant={isReport ? "dark" : "primary"} disabled={blocked} loading={busy} onPress={() => { void publish(); }} />
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

/** Tarjeta suave: fondo blanco, borde sutil y sombra fija en línea. */
function Section({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <View style={SOFT_SHADOW} className={`rounded-3xl border border-line bg-white p-4 dark:border-night-line dark:bg-night-card ${className}`}>
      {children}
    </View>
  );
}

function SectionHead({ title, hint, strong }: { title: string; hint?: string; strong?: boolean }) {
  return (
    <View className="mb-3 flex-row items-baseline justify-between">
      <Text className="font-display text-[17px] text-ink dark:text-night-text">{title}</Text>
      {hint ? <Text className={`font-sansSemi text-[12px] ${strong ? "text-badInk" : "text-ink2 dark:text-night-text2"}`}>{hint}</Text> : null}
    </View>
  );
}

/** Placa amarilla estilo Colombia: marco negro, país arriba y la placa ("KLM-452" → "KLM 452"). */
function ColombianPlate({ plate, tag }: { plate: string; tag: string }) {
  return (
    <View accessibilityLabel={`Placa ${plate}`} style={[PLATE_SHADOW, { borderWidth: 3, borderColor: "#1A161D", borderRadius: 12, backgroundColor: colors.plate }]}>
      <View style={{ margin: 3, borderWidth: 1, borderColor: "rgba(26,22,29,0.35)", borderRadius: 8, paddingHorizontal: 18, paddingTop: 4, paddingBottom: 6, alignItems: "center", minWidth: 150 }}>
        <Text style={{ letterSpacing: 4 }} className="font-sansBold text-[11px] text-[#1A161D]">{tag}</Text>
        <Text style={{ letterSpacing: 3 }} className="font-displaySemi text-[32px] leading-[38px] text-[#1A161D]">{plate.replace(/[-\s]+/g, " ").trim()}</Text>
      </View>
    </View>
  );
}
