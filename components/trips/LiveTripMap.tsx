import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import Svg, { Circle, G, Path } from "react-native-svg";
import { Car, MapPin } from "lucide-react-native";
import { pointAlong } from "@/lib/geo";
import { colors } from "@/lib/theme";
import type { LatLng, Position } from "@/lib/types";
import { fetchRoute } from "@/services/places";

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
  /** Avance estimado 0..1: sin GPS, el vehículo se dibuja en ese punto del recorrido. */
  progress?: number;
}

/** Rosa vibrante del vehículo en movimiento. */
const VIVID = "#E91E8C";

/** Marcador del vehículo: círculo rosa con el carro y halo. */
function VehicleDot({ color, estimated }: { color: string; estimated?: boolean }) {
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color + "33", alignItems: "center", justifyContent: "center", opacity: estimated ? 0.9 : 1 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color, borderWidth: 2.5, borderColor: "#fff", borderStyle: estimated ? "dashed" : "solid", alignItems: "center", justifyContent: "center" }}>
        <Car size={15} color="#fff" />
      </View>
    </View>
  );
}

// Ruta simulada (sin coordenadas): curva cúbica de salida a destino en un lienzo de 340×200.
const P0 = { x: 42, y: 158 }, P1 = { x: 140, y: 176 }, P2 = { x: 196, y: 44 }, P3 = { x: 298, y: 46 };
const bez = (t: number) => {
  const u = 1 - t;
  return {
    x: u * u * u * P0.x + 3 * u * u * t * P1.x + 3 * u * t * t * P2.x + t * t * t * P3.x,
    y: u * u * u * P0.y + 3 * u * u * t * P1.y + 3 * u * t * t * P2.y + t * t * t * P3.y,
  };
};
const CURVE = `M${P0.x} ${P0.y} C${P1.x} ${P1.y} ${P2.x} ${P2.y} ${P3.x} ${P3.y}`;

/** Recorrido dibujado con el vehículo avanzando hasta `progress` y un halo que late. */
function SimulatedRoute({ progress, alert, height }: { progress: number; alert: boolean; height: number }) {
  const [t, setT] = useState(0);
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const v = new Animated.Value(0);
    const id = v.addListener(({ value }) => setT(value));
    Animated.timing(v, { toValue: Math.max(0.04, Math.min(0.96, progress)), duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [progress]);
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const c = bez(t);
  const tint = alert ? colors.bad : VIVID;
  // Tramo recorrido: la curva hasta t (subdivisión de De Casteljau).
  const done = (() => {
    const lerp = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const a = lerp(P0, P1), e = lerp(a, lerp(P1, P2));
    return `M${P0.x} ${P0.y} C${a.x} ${a.y} ${e.x} ${e.y} ${c.x} ${c.y}`;
  })();
  return (
    <View style={{ height, borderRadius: 20 }} className="overflow-hidden bg-[#F6EEF4] dark:bg-night-card">
      <Svg width="100%" height="100%" viewBox="0 0 340 200" preserveAspectRatio="xMidYMid slice">
        {[34, 92, 150].map((y) => <Path key={`h${y}`} d={`M0 ${y} H340`} stroke="#fff" strokeWidth={10} opacity={0.75} />)}
        {[70, 170, 260].map((x) => <Path key={`v${x}`} d={`M${x} 0 V200`} stroke="#fff" strokeWidth={10} opacity={0.75} />)}
        <Path d={CURVE} stroke={colors.pink200} strokeWidth={6} fill="none" strokeLinecap="round" strokeDasharray="2 10" />
        <Path d={done} stroke={tint} strokeWidth={6} fill="none" strokeLinecap="round" />
        <Circle cx={P0.x} cy={P0.y} r={7} fill={colors.ink} stroke="#fff" strokeWidth={3} />
        <G x={P3.x - 12} y={P3.y - 26}>
          <Path d="M12 2C7.6 2 4 5.5 4 9.9 4 15.5 12 24 12 24s8-8.5 8-14.1C20 5.5 16.4 2 12 2z" fill={colors.brandInk} stroke="#fff" strokeWidth={1.5} />
          <Circle cx={12} cy={10} r={3} fill="#fff" />
        </G>
      </Svg>
      {/* Vehículo (vista nativa sobre el SVG para animar el halo) */}
      <SimVehicle x={c.x} y={c.y} tint={tint} pulse={pulse} />
    </View>
  );
}

/** Posiciona el vehículo en coordenadas del lienzo 340×200 (preserveAspectRatio slice). */
function SimVehicle({ x, y, tint, pulse }: { x: number; y: number; tint: string; pulse: Animated.Value }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  return (
    <View pointerEvents="none" className="absolute inset-0" onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {box ? (() => {
        const k = Math.max(box.w / 340, box.h / 200);
        const left = (box.w - 340 * k) / 2 + x * k, top = (box.h - 200 * k) / 2 + y * k;
        return (
          <View style={{ position: "absolute", left: left - 20, top: top - 20, width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
            <Animated.View style={{ position: "absolute", width: 40, height: 40, borderRadius: 20, backgroundColor: tint,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.6] }) }] }} />
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: tint, borderWidth: 2.5, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}>
              <Car size={15} color="#fff" />
            </View>
          </View>
        );
      })() : null}
    </View>
  );
}

/** Mapa real del viaje: origen, destino, ruta y posición en vivo (o estimada). Sin coordenadas, una ruta simulada animada. */
export function LiveTripMap({ origin, destination, current, alert = false, height = 260, showsUserLocation = false, overlay, progress }: Props) {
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

  // Sin GPS: punto estimado del recorrido según el tiempo transcurrido.
  const estimated = useMemo(() => {
    if (current || progress == null || !origin || !destination) return null;
    return pointAlong(route.length > 1 ? route : [origin, destination], progress);
  }, [current, progress, origin, destination, route]);

  // Encuadra todo el recorrido (ruta completa + origen, destino y vehículo) apenas carga el mapa o la ruta,
  // y de nuevo cuando el vehículo avanza ~1 km. La clave usa coordenadas redondeadas: releer el viaje
  // (objetos nuevos con los mismos valores) o cada punto GPS pequeño no vuelve a mover la cámara.
  const car = current ?? estimated;
  const frame = useMemo(() => {
    const base = route.length > 1 ? route : [origin, destination].filter((c): c is LatLng => !!c);
    return [...base, ...(car ? [car] : [])];
  }, [route, origin, destination, car]);
  const r4 = (c?: LatLng | null) => (c ? `${c.lat.toFixed(4)},${c.lng.toFixed(4)}` : "-");
  const frameKey = `${r4(origin)}|${r4(destination)}|${route.length}|${car ? `${car.lat.toFixed(2)},${car.lng.toFixed(2)}` : "-"}`;
  const lastKey = useRef("");
  const fit = () => {
    if (!frame.length) return;
    if (frame.length === 1) map.current?.animateToRegion({ latitude: frame[0].lat, longitude: frame[0].lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 400);
    else map.current?.fitToCoordinates(frame.map(ll), { edgePadding: PAD, animated: true });
  };
  useEffect(() => {
    if (!ready || lastKey.current === frameKey) return;
    lastKey.current = frameKey;
    // Un instante para que el MapView tenga su tamaño final (si no, Android ignora el primer encuadre).
    const t = setTimeout(fit, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, frameKey]);

  if (!origin && !destination && !current) {
    return (
      <View>
        <SimulatedRoute progress={progress ?? 0.4} alert={alert} height={height} />
        {overlay ? <View pointerEvents="box-none" className="absolute left-3 top-3">{overlay}</View> : null}
      </View>
    );
  }

  const dot = alert ? colors.bad : VIVID;
  return (
    <View style={{ height, overflow: "hidden", borderRadius: 20 }} className="bg-[#F3EEF4] dark:bg-night-card">
      <MapView ref={map} style={{ flex: 1 }} onMapReady={() => setReady(true)} onLayout={() => { if (ready) fit(); }} showsUserLocation={showsUserLocation}
        showsCompass={false} toolbarEnabled={false} pitchEnabled={false}>
        {route.length > 1 ? <Polyline coordinates={route.map(ll)} strokeColor={VIVID} strokeWidth={5} lineCap="round" lineJoin="round" />
          : origin && destination ? <Polyline coordinates={[ll(origin), ll(destination)]} strokeColor={VIVID} strokeWidth={4} lineDashPattern={[8, 8]} /> : null}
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
            <VehicleDot color={dot} />
          </Marker>
        ) : estimated ? (
          <Marker key={`est-${dot}`} coordinate={ll(estimated)} title="Posición estimada" description="Según el tiempo de viaje" anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
            <VehicleDot color={dot} estimated />
          </Marker>
        ) : null}
      </MapView>
      {overlay ? <View pointerEvents="box-none" className="absolute left-3 top-3">{overlay}</View> : null}
    </View>
  );
}
