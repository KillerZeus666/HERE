import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";
import { AlertTriangle, Link2, ShieldCheck, UserCheck } from "lucide-react-native";
import { Button, Chip, Input, Segmented } from "@/components/ui";
import { COUNTRIES, maskPlate, rawOf } from "@/lib/plates";
import { rating, totalReviews } from "@/lib/rating";
import { tap } from "@/lib/haptics";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";
import type { CountryCode, Driver, LatLng, Place, PlatformName, Trip, VehicleType, Visibility } from "@/lib/types";
import { resolvePlace } from "@/services/places";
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
  // Lo escrito en cada campo: si no se eligió una sugerencia, se ubica al iniciar el viaje.
  const [fromText, setFromText] = useState("");
  const [toText, setToText] = useState("");
  const [visibility, setVis] = useState<Visibility>("both"); // por defecto visible para su círculo y la red verificada
  const [notify, setNotify] = useState(true);

  const [busy, setBusy] = useState(false);

  // ── Sugerencia por placa: al completarla se busca en los conductores cargados y, si no está, en Supabase.
  const { drivers, lookupDriver } = useApp();
  const [match, setMatch] = useState<Driver | null>(null);
  /** Nombre que pusimos nosotras desde HERE: si sigue igual, se puede reemplazar al cambiar de placa. */
  const autoName = useRef("");
  const plateRaw = plate.complete ? rawOf(plate.value) : "";
  useEffect(() => {
    if (!plateRaw) {
      setMatch(null);
      // Si el nombre venía de la placa anterior, se limpia para no arrastrarlo a otra placa.
      if (autoName.current) { setDriver((n) => (n === autoName.current ? "" : n)); autoName.current = ""; }
      return;
    }
    let live = true;
    const apply = (d: Driver | null) => {
      if (!live) return;
      setMatch(d);
      const name = d && d.name !== "Sin nombre" ? d.name.trim() : "";
      if (!name) return;
      // Autocompleta solo si el campo está vacío o tenía el nombre de otra placa.
      setDriver((n) => {
        if (n.trim() && n !== autoName.current) return n;
        autoName.current = name;
        return name;
      });
    };
    const local = drivers.find((d) => rawOf(d.plate) === plateRaw);
    if (local) apply(local);
    else lookupDriver(plateRaw).then(apply).catch(() => apply(null)); // sin coincidencia: se escribe el nombre normal
    return () => { live = false; };
    // `drivers` cambia al cargar la ficha encontrada; basta con buscar cuando cambia la placa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plateRaw]);
  // Uber, DiDi e InDrive no ofrecen una API para leer el viaje: guardamos el enlace y detectamos la app.
  const readLink = (v: string) => {
    setLink(v);
    const host = v.trim().toLowerCase();
    const found: PlatformName | undefined = host.includes("uber") ? "Uber" : host.includes("didi") ? "DiDi" : host.includes("indrive") || host.includes("indriver") ? "InDrive" : host.includes("picap") ? "Picap" : undefined;
    if (found) setPlatform(found);
  };
  const spec = COUNTRIES[country][type];
  const hasFrom = !!from || fromText.trim().length >= 4, hasTo = !!to || toText.trim().length >= 4;
  const ok = plate.complete && hasFrom && hasTo;

  /** Lugar elegido, o el texto escrito ubicado con el geocodificador (Photon / Nominatim, sesgado a Bogotá). */
  const place = async (p: Place | null, text: string): Promise<{ label: string; coords: LatLng; exact: boolean }> => {
    if (p) return { label: p.label, coords: { lat: p.lat, lng: p.lng }, exact: true };
    const r = await resolvePlace(text);
    return { label: text.trim(), coords: { lat: r.lat, lng: r.lng }, exact: r.precision === "exact" };
  };

  return (
    <View className="gap-4">
      <Input label="Enlace del viaje" placeholder="Pega el enlace de Uber, DiDi o InDrive" value={link} onChangeText={readLink} autoCapitalize="none" left={<Link2 size={18} color={colors.ink2} style={{ marginRight: 8 }} />} hint="Tu círculo podrá abrirlo. Completa la placa y la ruta abajo." />
      <Segmented options={[["car", "Carro"], ["moto", "Moto"]]} value={type} onChange={(t) => { setType(t); setPlate({ value: "", complete: false, error: "" }); }} />
      <Input label="Placa" placeholder={spec.ex} value={plate.value} autoCapitalize="characters" valid={plate.complete} error={plate.error}
        hint={`${COUNTRIES[country].name}: ${spec.hint}`} onChangeText={(v) => { const m = maskPlate(country, v, type); setPlate(m); }} inputClassName="font-displaySemi tracking-widest" />
      <View className="flex-row flex-wrap gap-2">{PLATFORMS.map((p) => <Chip key={p} label={p} active={platform === p} onPress={() => setPlatform(p)} />)}</View>
      {match ? (
        <DriverMatch driver={match} current={driverName} autoFilled={!!autoName.current && driverName === autoName.current}
          onUse={(name) => { tap(); autoName.current = name; setDriver(name); }} />
      ) : null}
      <Input label="Conductor (opcional)" value={driverName} onChangeText={setDriver} placeholder="Nombre como aparece en la app" />
      <PlaceInput label="Desde" value={from} onChange={setFrom} onTextChange={setFromText} placeholder="Busca la dirección de salida" />
      <PlaceInput label="Hacia" value={to} onChange={setTo} onTextChange={setToText} placeholder="Busca la dirección de destino" />
      <View>
        <Text className="mb-1.5 font-sansSemi text-[13px] text-ink2 dark:text-night-text2">¿Quién puede verlo?</Text>
        <Segmented options={[["both", "Ambos"], ["circle", "Mi círculo"], ["net", "Red HERE"]]} value={visibility} onChange={setVis} />
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="flex-1 font-sansSemi text-[15px] text-ink dark:text-night-text">Avisar a mi círculo por WhatsApp</Text>
        <Switch value={notify} onValueChange={setNotify} trackColor={{ true: colors.brand, false: colors.muted }} />
      </View>
      <Button title="Iniciar viaje" disabled={!ok} loading={busy} onPress={async () => {
        if (!ok) return;
        setBusy(true);
        try {
          const [a, b] = await Promise.all([place(from, fromText), place(to, toText)]);
          const go = () => onSubmit({
            plate: plate.value, driverName, platform, vehicleType: type, visibility, notify, link: link.trim() || undefined,
            from: a.label, to: b.label, fromCoords: a.coords, toCoords: b.coords,
          });
          if (a.exact && b.exact) { await go(); return; }
          // Ubicación aproximada: se avisa, pero el viaje no se bloquea.
          await new Promise<void>((done) => Alert.alert("Ubicamos la ruta de forma aproximada",
            "No encontramos la dirección exacta. Tu círculo verá la zona aproximada. Para más precisión, elige una sugerencia o fíjala en el mapa.",
            [{ text: "Corregir", style: "cancel", onPress: () => done() },
             { text: "Iniciar igual", onPress: () => { Promise.resolve(go()).finally(done); } }]));
        }
        finally { setBusy(false); }
      }} />
    </View>
  );
}

/** Tarjeta de coincidencia: nombre registrado, vehículo y estado en HERE, con "Usar este nombre". */
function DriverMatch({ driver, current, autoFilled, onUse }: { driver: Driver; current: string; autoFilled: boolean; onUse: (name: string) => void }) {
  const name = driver.name !== "Sin nombre" ? driver.name.trim() : "";
  // "Vehículo sin registrar" / "Moto sin registrar" vienen de la base cuando no hay modelo: no se muestran.
  const vehicle = /sin registrar/i.test(driver.vehicle ?? "") ? "" : driver.vehicle?.replace(/^[\s·]+|[\s·]+$/g, "") ?? "";
  const total = totalReviews(driver);
  const state = driver.alerts > 0 ? "bad" : total > 0 && rating(driver) >= 4 ? "ok" : "new";
  const using = !!name && current.trim() === name;
  return (
    <View accessible={!name || using} accessibilityLabel={`Placa en HERE${name ? `: ${name}` : ""}${vehicle ? `, ${vehicle}` : ""}`}
      className="-mt-1 rounded-[16px] border border-[#F3E8EE] bg-[#FFF8FB] p-3.5 dark:border-night-line dark:bg-night-card">
      <View className="flex-row items-center gap-2">
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="font-sansBold text-[15px] text-[#111827] dark:text-night-text">{name || "Placa conocida en HERE"}</Text>
          {vehicle ? <Text numberOfLines={1} className="mt-0.5 font-sans text-[13px] text-[#6B7280] dark:text-night-text2">{vehicle}</Text> : null}
        </View>
        {state === "bad" ? (
          <View className="flex-row items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-1">
            <AlertTriangle size={12} color="#B91C1C" strokeWidth={2.5} />
            <Text className="font-sansBold text-[12px] text-[#B91C1C]">Tiene reportes de alerta</Text>
          </View>
        ) : state === "ok" ? (
          <View className="flex-row items-center gap-1 rounded-full bg-[#D1FAE5] px-2.5 py-1">
            <ShieldCheck size={12} color="#065F46" strokeWidth={2.5} />
            <Text className="font-sansBold text-[12px] text-[#065F46]">Recomendado en HERE</Text>
          </View>
        ) : (
          <View className="rounded-full bg-[#F3F4F6] px-2.5 py-1 dark:bg-night-bg">
            <Text className="font-sansSemi text-[12px] text-[#4B5563] dark:text-night-text2">Sin reseñas aún</Text>
          </View>
        )}
      </View>
      {name ? (
        using ? (
          <View className="mt-2.5 flex-row items-center gap-1.5">
            <UserCheck size={14} color="#047857" />
            <Text className="flex-1 font-sans text-[12.5px] text-[#4B5563] dark:text-night-text2">
              {autoFilled ? "Completamos el nombre. Si hoy conduce otra persona, edítalo abajo." : "Usarás este nombre."}
            </Text>
          </View>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={`Usar el nombre ${name}`} onPress={() => onUse(name)}
            className="mt-2.5 h-9 flex-row items-center justify-center gap-1.5 self-start rounded-full border border-[#E91E8C] bg-white px-3.5 active:opacity-80 dark:bg-night-bg">
            <UserCheck size={14} color="#E91E8C" />
            <Text className="font-sansSemi text-[13px] text-[#E91E8C]">Usar este nombre</Text>
          </Pressable>
        )
      ) : null}
    </View>
  );
}
