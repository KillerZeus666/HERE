import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { CheckCircle2, MapPin, MapPinned } from "lucide-react-native";
import { Input } from "@/components/ui";
import { colors } from "@/lib/theme";
import type { Place } from "@/lib/types";
import { newSessionToken, placeDetails, searchPlaces, type Suggestion } from "@/services/places";
import { MapPickerModal } from "./MapPickerModal";

interface Props {
  label: string;
  placeholder?: string;
  value: Place | null;
  onChange: (p: Place | null) => void;
  /** Texto escrito (aunque no se elija una sugerencia): el formulario lo ubica al guardar. */
  onTextChange?: (text: string) => void;
}

/** Dirección con autocompletado (Bogotá/Colombia) y opción de fijarla con un pin en el mapa. */
export function PlaceInput({ label, placeholder, value, onChange, onTextChange }: Props) {
  const [text, setText] = useState(value?.label ?? "");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(false);
  const token = useRef(newSessionToken());
  const reqId = useRef(0);

  // Búsqueda con espera de 300 ms entre teclas; ignora respuestas viejas.
  useEffect(() => {
    if (value && text === value.label) { setItems([]); return; }
    const q = text.trim();
    if (q.length < 3) { setItems([]); setLoading(false); return; }
    const id = ++reqId.current;
    setLoading(true);
    const t = setTimeout(() => {
      searchPlaces(q, token.current)
        .then((r) => { if (id === reqId.current) { setItems(r); setError(r.length ? "" : "Sin resultados. Prueba otra dirección o fíjala en el mapa."); } })
        .catch(() => { if (id === reqId.current) setError("No pudimos buscar. Revisa tu conexión o fíjala en el mapa."); })
        .finally(() => { if (id === reqId.current) setLoading(false); });
    }, 300);
    return () => clearTimeout(t);
  }, [text, value]);

  const type = (v: string) => {
    setText(v); setError(""); onTextChange?.(v);
    if (value) onChange(null); // al volver a escribir, la selección anterior deja de valer
  };

  const choose = async (s: Suggestion) => {
    setItems([]); setLoading(true);
    try {
      const p = await placeDetails(s, token.current);
      token.current = newSessionToken();
      setText(p.label); onTextChange?.(p.label); onChange(p);
    } catch {
      setError("No pudimos ubicar ese lugar. Elige otro o fíjalo en el mapa.");
    } finally { setLoading(false); }
  };

  const pinned = (p: Place) => { setPicking(false); setItems([]); setError(""); setText(p.label); onTextChange?.(p.label); onChange(p); };

  return (
    <View>
      <Input label={label} placeholder={placeholder} value={text} onChangeText={type} autoCorrect={false}
        valid={!!value} error={error}
        left={<MapPin size={18} color={colors.ink2} style={{ marginRight: 8 }} />}
        right={loading ? <ActivityIndicator color={colors.brand} /> : value ? <CheckCircle2 size={20} color={colors.ok} /> : null} />
      {items.length ? (
        <View className="mt-1.5 overflow-hidden rounded-xl border border-line bg-white dark:border-night-line dark:bg-night-card">
          {items.map((s, i) => (
            <Pressable key={`${s.id}-${i}`} accessibilityRole="button" onPress={() => { void choose(s); }}
              className={`min-h-[52px] justify-center px-3.5 py-2 active:opacity-70 ${i ? "border-t border-line dark:border-night-line" : ""}`}>
              <Text numberOfLines={1} className="font-sansSemi text-[15px] text-ink dark:text-night-text">{s.title}</Text>
              {s.subtitle ? <Text numberOfLines={1} className="font-sans text-[12px] text-ink2 dark:text-night-text2">{s.subtitle}</Text> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
      <Pressable accessibilityRole="button" onPress={() => setPicking(true)} className="mt-1.5 min-h-[40px] flex-row items-center gap-1.5 self-start active:opacity-70">
        <MapPinned size={16} color={colors.brandInk} />
        <Text className="font-sansSemi text-[13px] text-brandInk">Fijar en el mapa</Text>
      </Pressable>
      <MapPickerModal visible={picking} title={label} initial={value} onClose={() => setPicking(false)} onConfirm={pinned} />
    </View>
  );
}
