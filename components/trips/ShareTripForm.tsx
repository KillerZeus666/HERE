import { useState } from "react";
import { Switch, Text, View } from "react-native";
import { Link2 } from "lucide-react-native";
import { Button, Chip, Input, Segmented } from "@/components/ui";
import { COUNTRIES, maskPlate } from "@/lib/plates";
import { colors } from "@/lib/theme";
import type { CountryCode, Place, PlatformName, Trip, VehicleType, Visibility } from "@/lib/types";
import { PlaceInput } from "./PlaceInput";

type Draft = Omit<Trip, "id" | "startedAt" | "alert">;
const PLATFORMS: PlatformName[] = ["Uber", "DiDi", "InDrive", "Taxi", "Picap"];

/** Compartir viaje: pegar enlace de la app o llenar a mano con máscara de placa por país. */
export function ShareTripForm({ country, onSubmit }: { country: CountryCode; onSubmit: (t: Draft) => Promise<unknown> | void }) {
  const [link, setLink] = useState("");
  const [type, setType] = useState<VehicleType>("car");
  const [plate, setPlate] = useState({ value: "", complete: false, error: "" });
  const [platform, setPlatform] = useState<PlatformName>("Uber");
  const [driverName, setDriver] = useState("");
  const [from, setFrom] = useState<Place | null>(null);
  const [to, setTo] = useState<Place | null>(null);
  const [visibility, setVis] = useState<Visibility>("both"); // por defecto visible para su círculo y la red verificada
  const [notify, setNotify] = useState(true);

  const [busy, setBusy] = useState(false);
  // Uber, DiDi e InDrive no ofrecen una API para leer el viaje: guardamos el enlace y detectamos la app.
  const readLink = (v: string) => {
    setLink(v);
    const host = v.trim().toLowerCase();
    const found: PlatformName | undefined = host.includes("uber") ? "Uber" : host.includes("didi") ? "DiDi" : host.includes("indrive") || host.includes("indriver") ? "InDrive" : host.includes("picap") ? "Picap" : undefined;
    if (found) setPlatform(found);
  };
  const spec = COUNTRIES[country][type];
  const ok = plate.complete && !!from && !!to;

  return (
    <View className="gap-4">
      <Input label="Enlace del viaje" placeholder="Pega el enlace de Uber, DiDi o InDrive" value={link} onChangeText={readLink} autoCapitalize="none" left={<Link2 size={18} color={colors.ink2} style={{ marginRight: 8 }} />} hint="Tu círculo podrá abrirlo. Completa la placa y la ruta abajo." />
      <Segmented options={[["car", "Carro"], ["moto", "Moto"]]} value={type} onChange={(t) => { setType(t); setPlate({ value: "", complete: false, error: "" }); }} />
      <Input label="Placa" placeholder={spec.ex} value={plate.value} autoCapitalize="characters" valid={plate.complete} error={plate.error}
        hint={`${COUNTRIES[country].name}: ${spec.hint}`} onChangeText={(v) => { const m = maskPlate(country, v, type); setPlate(m); }} inputClassName="font-displaySemi tracking-widest" />
      <View className="flex-row flex-wrap gap-2">{PLATFORMS.map((p) => <Chip key={p} label={p} active={platform === p} onPress={() => setPlatform(p)} />)}</View>
      <Input label="Conductor (opcional)" value={driverName} onChangeText={setDriver} placeholder="Nombre como aparece en la app" />
      <PlaceInput label="Desde" value={from} onChange={setFrom} placeholder="Busca la dirección de salida" />
      <PlaceInput label="Hacia" value={to} onChange={setTo} placeholder="Busca la dirección de destino" />
      <View>
        <Text className="mb-1.5 font-sansSemi text-[13px] text-ink2 dark:text-night-text2">¿Quién puede verlo?</Text>
        <Segmented options={[["both", "Ambos"], ["circle", "Mi círculo"], ["net", "Red HERE"]]} value={visibility} onChange={setVis} />
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="flex-1 font-sansSemi text-[15px] text-ink dark:text-night-text">Avisar a mi círculo por WhatsApp</Text>
        <Switch value={notify} onValueChange={setNotify} trackColor={{ true: colors.brand, false: colors.muted }} />
      </View>
      <Button title="Iniciar viaje" disabled={!ok} loading={busy} onPress={async () => {
        if (!from || !to) return;
        setBusy(true);
        try {
          await onSubmit({
            plate: plate.value, driverName, platform, vehicleType: type, visibility, notify, link: link.trim() || undefined,
            from: from.label, to: to.label, fromCoords: { lat: from.lat, lng: from.lng }, toCoords: { lat: to.lat, lng: to.lng },
          });
        }
        finally { setBusy(false); }
      }} />
    </View>
  );
}
