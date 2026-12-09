import { useEffect, useRef, useState } from "react";
import { Modal, Platform, Text, View, type ViewStyle } from "react-native";
import MapView, { type Region } from "react-native-maps";
import * as Location from "expo-location";
import { MapPin } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BackButton, Button } from "@/components/ui";
import { colors } from "@/lib/theme";
import type { LatLng, Place } from "@/lib/types";
import { BOGOTA, reverseGeocode } from "@/services/places";

const DELTA = { latitudeDelta: 0.01, longitudeDelta: 0.01 };
const toRegion = (c: LatLng): Region => ({ latitude: c.lat, longitude: c.lng, ...DELTA });
// Sombra en línea (no `shadow-*`): ver components/ui/Segmented.tsx.
const CARD_SHADOW: ViewStyle = { shadowColor: "#000", shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 6 };

interface Props {
  visible: boolean;
  title: string;
  initial?: LatLng | null;
  onClose: () => void;
  onConfirm: (p: Place) => void;
}

/** Mueve el mapa bajo el pin fijo del centro y confirma: guardamos esa dirección. */
export function MapPickerModal({ visible, title, initial, onClose, onConfirm }: Props) {
  const map = useRef<MapView>(null);
  const [center, setCenter] = useState<LatLng>(initial ?? BOGOTA);
  const [busy, setBusy] = useState(false);

  // Al abrir: el lugar ya elegido, o el GPS actual, o Bogotá.
  useEffect(() => {
    if (!visible) return;
    if (initial) { setCenter(initial); return; }
    let cancelled = false;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted" || cancelled) return;
      const last = await Location.getLastKnownPositionAsync();
      const pos = last ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (cancelled || !pos) return;
      const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setCenter(c);
      map.current?.animateToRegion(toRegion(c), 400);
    })().catch(() => {});
    return () => { cancelled = true; };
  }, [visible, initial]);

  const confirm = async () => {
    setBusy(true);
    try { onConfirm(await reverseGeocode(center)); }
    finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle={Platform.OS === "ios" ? "fullScreen" : undefined} onRequestClose={onClose}>
      <View className="flex-1 bg-canvas dark:bg-night-bg">
        {visible ? (
          <MapView ref={map} style={{ flex: 1 }} initialRegion={toRegion(center)} showsUserLocation showsMyLocationButton
            onRegionChangeComplete={(r) => setCenter({ lat: r.latitude, lng: r.longitude })} />
        ) : null}
        {/* Pin fijo: la punta marca el centro del mapa. */}
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
          <View style={{ marginBottom: 40 }}><MapPin size={40} color={colors.brand} fill={colors.white} /></View>
        </View>
        <SafeAreaView edges={["top"]} style={{ position: "absolute", left: 16, top: 0 }}>
          <View className="mt-2"><BackButton onPress={onClose} /></View>
        </SafeAreaView>
        <SafeAreaView edges={["bottom"]} style={CARD_SHADOW} className="rounded-t-3xl bg-white px-5 pt-4 dark:bg-night-card">
          <Text className="font-display text-[18px] text-ink dark:text-night-text">{title}</Text>
          <Text className="mb-3 mt-1 font-sans text-[14px] text-ink2 dark:text-night-text2">Mueve el mapa hasta que el pin quede sobre el lugar exacto.</Text>
          <View className="mb-3"><Button title="Usar este punto" loading={busy} onPress={() => { void confirm(); }} /></View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
