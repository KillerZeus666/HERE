import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import { Car, MapPin } from "lucide-react-native";
import { colors } from "@/lib/theme";
import type { LatLng, Position } from "@/lib/types";
import { fetchRoute } from "@/services/places";
import { TripMap } from "./TripMap";

const ll = (c: LatLng) => ({ latitude: c.lat, longitude: c.lng });
const PAD = { top: 48, right: 40, bottom: 40, left: 40 };

// Las rutas se piden una vez por par origen-destino (Google/OSRM tienen límites).
const routeCache = new Map<string, Promise<LatLng[]>>();
const routeFor = (a: LatLng, b: LatLng) => {
  const k = `${a.lat.toFixed(5)},${a.lng.toFixed(5)}>${b.lat.toFixed(5)},${b.lng.toFixed(5)}`;
  let p = routeCache.get(k);
  if (!p) { p = fetchRoute(a, b); routeCache.set(k, p); }
  return p;
};

interface Props {
  origin?: LatLng;
  destination?: LatLng;
  current?: Position | null;
  alert?: boolean;
  height?: number;
  /** Mostrar el punto azul del propio GPS (solo en el viaje propio). */
  showsUserLocation?: boolean;
  /** Contenido flotante sobre el mapa (p. ej. el estado del GPS). */
  overlay?: React.ReactNode;
}

/** Rosa vibrante del vehículo en movimiento. */
const VIVID = "#E91E8C";

/** Mapa real del viaje: origen, destino, ruta y posición en vivo. Sin coordenadas, el dibujo de antes. */
export function LiveTripMap({ origin, destination, current, alert = false, height = 260, showsUserLocation = false, overlay }: Props) {
  const map = useRef<MapView>(null);
  const [route, setRoute] = useState<LatLng[]>([]);
  const [ready, setReady] = useState(false);

  const oLat = origin?.lat, oLng = origin?.lng, dLat = destination?.lat, dLng = destination?.lng;
  useEffect(() => {
    if (oLat == null || oLng == null || dLat == null || dLng == null) return;
    let alive = true;
    routeFor({ lat: oLat, lng: oLng }, { lat: dLat, lng: dLng }).then((r) => { if (alive) setRoute(r); }).catch(() => {});
    return () => { alive = false; };
  }, [oLat, oLng, dLat, dLng]);

  // Encuadra origen, destino y posición actual al cargar y cada vez que llega un punto nuevo.
  const points = useMemo(() => [origin, destination, current].filter((c): c is LatLng => !!c).map(ll), [origin, destination, current]);
  useEffect(() => {
    if (!ready || !points.length) return;
    if (points.length === 1) map.current?.animateToRegion({ ...points[0], latitudeDelta: 0.02, longitudeDelta: 0.02 }, 400);
    else map.current?.fitToCoordinates(points, { edgePadding: PAD, animated: true });
  }, [ready, points]);

  if (!origin && !destination && !current) {
    return (
      <View>
        <TripMap progress={0.4} alert={alert} height={height} />
        {overlay ? <View pointerEvents="box-none" className="absolute left-3 top-3">{overlay}</View> : null}
      </View>
    );
  }

  const dot = alert ? colors.bad : VIVID;
  return (
    <View style={{ height, overflow: "hidden", borderRadius: 20 }} className="bg-[#F3EEF4] dark:bg-night-card">
      <MapView ref={map} style={{ flex: 1 }} onMapReady={() => setReady(true)} showsUserLocation={showsUserLocation}
        showsCompass={false} toolbarEnabled={false} pitchEnabled={false}>
        {route.length > 1 ? <Polyline coordinates={route.map(ll)} strokeColor={colors.pink300} strokeWidth={5} /> : null}
        {origin ? (
          <Marker coordinate={ll(origin)} title="Salida" anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: colors.ink, borderWidth: 3, borderColor: "#fff" }} />
          </Marker>
        ) : null}
        {destination ? (
          <Marker coordinate={ll(destination)} title="Destino" anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false}>
            <MapPin size={34} color="#fff" fill={colors.brandInk} strokeWidth={1.5} />
          </Marker>
        ) : null}
        {current ? (
          <Marker key={dot} coordinate={ll(current)} title={alert ? "Alerta activa" : "Ubicación actual"} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: dot + "33", alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: dot, borderWidth: 2.5, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}>
                <Car size={15} color="#fff" />
              </View>
            </View>
          </Marker>
        ) : null}
      </MapView>
      {overlay ? <View pointerEvents="box-none" className="absolute left-3 top-3">{overlay}</View> : null}
    </View>
  );
}
