import { useState } from "react";
import { Switch, Text, TextInput, View } from "react-native";
import { Button, Chip, Segmented, Stars } from "@/components/ui";
import { NEG_TAGS, POS_TAGS } from "@/lib/rating";
import { colors } from "@/lib/theme";
import type { Review } from "@/lib/types";

interface Props { plate: string; author: string; onSubmit: (r: Omit<Review, "id" | "date">) => void }

/** Formulario de testimonio: recomendar o reportar, estrellas, etiquetas y opción anónima. */
export function ReviewForm({ plate, author, onSubmit }: Props) {
  const [type, setType] = useState<"rec" | "rep">("rec");
  const [stars, setStars] = useState(5);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [anon, setAnon] = useState(false);
  const pool = type === "rec" ? POS_TAGS : NEG_TAGS;
  const toggle = (t: string) => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
  return (
    <View className="gap-4">
      <Segmented options={[["rec", "Recomendar"], ["rep", "Reportar"]]} value={type} onChange={(t) => { setType(t); setTags([]); setStars(t === "rec" ? 5 : 1); }} />
      <View className="items-center"><Stars value={stars} size={30} onChange={setStars} /></View>
      <View className="flex-row flex-wrap gap-2">{pool.map((t) => <Chip key={t} label={t} active={tags.includes(t)} onPress={() => toggle(t)} />)}</View>
      <TextInput multiline value={text} onChangeText={setText} placeholder="Cuéntale a otras mujeres cómo fue" placeholderTextColor={colors.ink2}
        className="min-h-[110px] rounded-xl border border-line bg-white p-3.5 font-sans text-[16px] text-ink dark:border-night-line dark:bg-night-bg dark:text-night-text" textAlignVertical="top" />
      <View className="flex-row items-center justify-between">
        <Text className="font-sansSemi text-[15px] text-ink dark:text-night-text">Publicar como anónima</Text>
        <Switch value={anon} onValueChange={setAnon} trackColor={{ true: colors.brand, false: colors.muted }} />
      </View>
      <Button title="Publicar testimonio" variant={type === "rep" ? "dark" : "primary"} disabled={text.trim().length < 8}
        onPress={() => onSubmit({ plate, type, author: anon ? "" : author, anon, stars, text: text.trim(), tags })} />
    </View>
  );
}
