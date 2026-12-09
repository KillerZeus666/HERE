import { useEffect, useState } from "react";
import { Alert, Image, Linking, Pressable, ScrollView, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Camera, Check, ImageIcon, Shuffle } from "lucide-react-native";
import { Button, IllustratedAvatar, Sheet } from "@/components/ui";
import {
  ACCESSORIES, BACKGROUNDS, HAIR_COLORS, HAIRSTYLES, OUTFITS, PRESETS, SKIN,
  decodeAvatar, encodeAvatar, isAvatarCode, randomAvatar, type AvatarSpec,
} from "@/lib/avatars";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";

type Draft =
  | { kind: "photo"; uri: string; base64: string; mime?: string }
  | { kind: "preset"; spec: AvatarSpec }
  | null;

/** Lado máximo de la foto de perfil: se muestra a 112 px como mucho, 512 basta incluso en pantallas 3x. */
const AVATAR_MAX = 512;

/** Reduce la foto a 512×512 como máximo y la recomprime en JPEG (0.7) antes de subirla. */
async function shrinkPhoto(a: ImagePicker.ImagePickerAsset) {
  const big = Math.max(a.width, a.height);
  const ctx = ImageManipulator.manipulate(a.uri);
  if (big > AVATAR_MAX) ctx.resize(a.width >= a.height ? { width: AVATAR_MAX } : { height: AVATAR_MAX });
  const img = await ctx.renderAsync();
  try {
    return await img.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
  } finally {
    img.release(); ctx.release();
  }
}

const sameSpec = (a: AvatarSpec, b: AvatarSpec) => encodeAvatar(a) === encodeAvatar(b);

/** Fila de opciones del personalizador. */
function OptionRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View className="mt-4">
      <Text className="mb-2 font-sansSemi text-[13px] text-ink2 dark:text-night-text2">{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 8 }}>{children}</ScrollView>
    </View>
  );
}

function Swatch({ color, selected, onPress, label }: { color: string; selected: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress}
      className={`h-10 w-10 items-center justify-center rounded-full border-2 ${selected ? "border-brand" : "border-transparent"}`}>
      <View style={{ backgroundColor: color }} className="h-8 w-8 rounded-full border border-black/10" />
    </Pressable>
  );
}

function Thumb({ spec, selected, onPress, label, size = 52 }: { spec: AvatarSpec; selected: boolean; onPress: () => void; label: string; size?: number }) {
  return (
    <Pressable accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} className="items-center">
      <View className={`rounded-full border-2 p-[2px] ${selected ? "border-brand" : "border-transparent"}`}>
        <View style={{ width: size, height: size, borderRadius: size / 2 }} className="overflow-hidden"><IllustratedAvatar spec={spec} size={size} /></View>
      </View>
    </Pressable>
  );
}

type Saved = { kind: "photo"; base64: string; mime?: string } | { kind: "preset"; code: string };

/** Para editar la foto de otra persona (un contacto del círculo) en lugar de la propia. */
export interface AvatarTarget {
  name: string;
  current?: string;
  caption?: string;
  onSave: (a: Saved) => Promise<void>;
  /** Si existe, muestra "Quitar foto" cuando ya tiene una. */
  onRemove?: () => Promise<void>;
}

/**
 * Editar foto o avatar: tomar foto, elegir de la galería (recorte 1:1) o crear un avatar ilustrado.
 * Al guardar se persiste en Supabase (bucket "avatars" + profiles.avatar_url, o el contacto si hay `target`).
 */
export function AvatarEditorSheet({ visible, onClose, target }: { visible: boolean; onClose: () => void; target?: AvatarTarget }) {
  const { user, setAvatar } = useApp();
  const current = target ? target.current : user.avatarUrl;
  const who = target ? target.name : user.name;
  const [draft, setDraft] = useState<Draft>(null);
  const [saving, setSaving] = useState(false);

  // Al abrir: si ya usa un avatar ilustrado, el personalizador arranca desde él.
  useEffect(() => {
    if (!visible) return;
    setDraft(isAvatarCode(current) ? { kind: "preset", spec: decodeAvatar(current) } : null);
  }, [visible, current]);

  const spec = draft?.kind === "preset" ? draft.spec : null;
  const edit = (p: Partial<AvatarSpec>) => setDraft({ kind: "preset", spec: { ...(spec ?? PRESETS[0]), ...p } });

  const pick = async (source: "camera" | "library") => {
    const perm = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        source === "camera" ? "Necesitamos tu cámara" : "Necesitamos tus fotos",
        target ? "Actívalo en los ajustes del teléfono para elegir la foto." : "Actívalo en los ajustes del teléfono para cambiar tu foto de perfil.",
        perm.canAskAgain ? [{ text: "Entendido" }] : [{ text: "Cancelar", style: "cancel" }, { text: "Abrir ajustes", onPress: () => { void Linking.openSettings(); } }],
      );
      return;
    }
    // Sin base64 aquí: la foto original puede pesar varios MB; se codifica ya reducida.
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.7 };
    const res = source === "camera"
      ? await ImagePicker.launchCameraAsync({ ...opts, cameraType: target ? ImagePicker.CameraType.back : ImagePicker.CameraType.front })
      : await ImagePicker.launchImageLibraryAsync(opts);
    const a = res.canceled ? null : res.assets[0];
    if (!a) return;
    try {
      const small = await shrinkPhoto(a);
      if (!small.base64) throw new Error("sin base64");
      setDraft({ kind: "photo", uri: small.uri, base64: small.base64, mime: "image/jpeg" });
    } catch {
      Alert.alert("No pudimos leer la foto", "Intenta con otra imagen.");
    }
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const a: Saved = draft.kind === "photo" ? { kind: "photo", base64: draft.base64, mime: draft.mime } : { kind: "preset", code: encodeAvatar(draft.spec) };
      await (target ? target.onSave(a) : setAvatar(a));
      onClose();
    } catch (e) {
      Alert.alert(target ? "No pudimos guardar la foto" : "No pudimos guardar tu foto", e instanceof Error ? e.message : "Revisa tu conexión e intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  const preview = draft?.kind === "photo"
    ? <Image source={{ uri: draft.uri }} style={{ width: 112, height: 112 }} />
    : spec ? <IllustratedAvatar spec={spec} size={112} />
    : isAvatarCode(current) ? <IllustratedAvatar code={current} size={112} />
    : current ? <Image source={{ uri: current }} style={{ width: 112, height: 112 }} />
    : <Text className="font-display text-[44px] text-ink">{(who || "?")[0]}</Text>;

  return (
    <Sheet
      visible={visible}
      title="Editar foto o avatar"
      onClose={onClose}
      footer={<Button title={draft?.kind === "photo" ? "Usar esta foto" : "Guardar avatar"} icon={Check} disabled={!draft} loading={saving} onPress={save} />}
    >
      <View className="items-center pt-2">
        <View className="h-[120px] w-[120px] items-center justify-center overflow-hidden rounded-full border-4 border-pink100 bg-pink100">{preview}</View>
        <Text className="mt-2 text-center font-sans text-[13px] text-ink2 dark:text-night-text2">{target ? target.caption ?? "Solo tú la ves." : "Se verá en tu perfil, en tus viajes y cuando acompañes a otras."}</Text>
        {target?.onRemove && target.current ? (
          <Pressable accessibilityRole="button" onPress={() => { void target.onRemove?.().then(onClose).catch(() => Alert.alert("No pudimos quitar la foto", "Intenta de nuevo.")); }} hitSlop={6} className="mt-1 active:opacity-60">
            <Text className="font-sansSemi text-[13px] text-badInk">Quitar foto</Text>
          </Pressable>
        ) : null}
      </View>

      <View className="mt-4 flex-row gap-3">
        <Pressable accessibilityRole="button" accessibilityLabel="Tomar foto con la cámara" onPress={() => { void pick("camera"); }} className="min-h-[56px] flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-canvas active:opacity-80 dark:bg-night-bg">
          <Camera size={20} color={colors.brandInk} /><Text className="font-sansSemi text-[15px] text-ink dark:text-night-text">Tomar foto</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Elegir foto de la galería" onPress={() => { void pick("library"); }} className="min-h-[56px] flex-1 flex-row items-center justify-center gap-2 rounded-2xl bg-canvas active:opacity-80 dark:bg-night-bg">
          <ImageIcon size={20} color={colors.brandInk} /><Text className="font-sansSemi text-[15px] text-ink dark:text-night-text">Galería</Text>
        </Pressable>
      </View>

      <View className="mt-6 flex-row items-center justify-between">
        <Text className="font-display text-[17px] text-ink dark:text-night-text">{target ? "O elígele un avatar" : "O crea tu avatar"}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Avatar al azar" onPress={() => setDraft({ kind: "preset", spec: randomAvatar() })} className="flex-row items-center gap-1 rounded-full bg-pink100 px-3 py-1.5 active:opacity-80">
          <Shuffle size={14} color={colors.brandInk} /><Text className="font-sansBold text-[12px] text-brandInk">Sorpréndeme</Text>
        </Pressable>
      </View>

      <OptionRow label="Elige uno">
        {PRESETS.map((p, i) => <Thumb key={i} spec={p} label={`Avatar ${i + 1}`} selected={!!spec && sameSpec(spec, p)} onPress={() => setDraft({ kind: "preset", spec: p })} />)}
      </OptionRow>

      <Text className="mt-6 font-sansBold text-[14px] text-ink dark:text-night-text">Personalízalo</Text>
      <OptionRow label="Tono de piel">
        {SKIN.map((c, i) => <Swatch key={c} color={c} label={`Tono de piel ${i + 1}`} selected={spec?.skin === i} onPress={() => edit({ skin: i })} />)}
      </OptionRow>
      <OptionRow label="Peinado">
        {HAIRSTYLES.map((h, i) => (
          <View key={h} className="items-center">
            <Thumb size={44} spec={{ ...(spec ?? PRESETS[0]), hair: i }} label={`Peinado ${h}`} selected={spec?.hair === i} onPress={() => edit({ hair: i })} />
            <Text className="mt-1 font-sans text-[11px] text-ink2 dark:text-night-text2">{h}</Text>
          </View>
        ))}
      </OptionRow>
      <OptionRow label="Color de cabello">
        {HAIR_COLORS.map((c, i) => <Swatch key={c} color={c} label={`Color de cabello ${i + 1}`} selected={spec?.hairColor === i} onPress={() => edit({ hairColor: i })} />)}
      </OptionRow>
      <OptionRow label="Accesorios">
        {ACCESSORIES.map((a, i) => (
          <Pressable key={a} accessibilityRole="button" accessibilityLabel={`Accesorio ${a}`} accessibilityState={{ selected: spec?.accessory === i }} onPress={() => edit({ accessory: i })}
            className={`rounded-full px-3.5 py-2 ${spec?.accessory === i ? "bg-brand" : "bg-canvas dark:bg-night-bg"}`}>
            <Text className={`font-sansSemi text-[13px] ${spec?.accessory === i ? "text-white" : "text-ink dark:text-night-text"}`}>{a}</Text>
          </Pressable>
        ))}
      </OptionRow>
      <OptionRow label="Ropa">
        {OUTFITS.map((c, i) => <Swatch key={c} color={c} label={`Ropa ${i + 1}`} selected={spec?.outfit === i} onPress={() => edit({ outfit: i })} />)}
      </OptionRow>
      <OptionRow label="Fondo">
        {BACKGROUNDS.map((c, i) => <Swatch key={c} color={c} label={`Fondo ${i + 1}`} selected={spec?.bg === i} onPress={() => edit({ bg: i })} />)}
      </OptionRow>
    </Sheet>
  );
}
