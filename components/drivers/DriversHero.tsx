import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, Text, View, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";
import { AlertTriangle, Car, MessageSquare, Users } from "lucide-react-native";
import { colors } from "@/lib/theme";

const PINK = "#E91E8C";
const CARD_SHADOW: ViewStyle = { shadowColor: "#7A2150", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 2 };
const PILL_SHADOW: ViewStyle = { shadowColor: "#7A2150", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6, elevation: 1 };

// Todas las capas de la ilustración comparten el mismo viewBox para quedar alineadas.
const VB = "0 -26 160 136";
const ART_W = 150;
const ART_H = Math.round((ART_W * 136) / 160);

/** Bucle suave 0 → 1 → 0 (con desfase opcional), con el driver nativo. */
function useLoop(duration: number, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let anim: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || cancelled) return;
      const ease = Easing.inOut(Easing.sin);
      anim = Animated.loop(Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: duration / 2, easing: ease, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: duration / 2, easing: ease, useNativeDriver: true }),
      ]));
      anim.start();
    }).catch(() => {});
    return () => { cancelled = true; anim?.stop(); };
  }, [v, duration, delay]);
  return v;
}

/** Carro rosa mirando a la izquierda, con pasajera, sello verificado, pin con corazón y líneas de velocidad. */
function CarArt({ dark }: { dark: boolean }) {
  const bounce = useLoop(1800);
  const float = useLoop(2400, 300);
  const pulse = useLoop(1600, 150);
  const layer = { position: "absolute" as const, top: 0, left: 0 };

  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: ART_W, height: ART_H }}>
      {/* Líneas de velocidad detrás del carro */}
      <Animated.View style={[layer, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.85] }) }]}>
        <Svg width={ART_W} height={ART_H} viewBox={VB}>
          {[[132, 156, 48], [138, 159, 60], [134, 154, 72]].map(([x1, x2, y]) => (
            <Path key={y} d={`M${x1} ${y} H${x2}`} stroke={dark ? colors.pink300 : "#F472B6"} strokeWidth={3} strokeLinecap="round" />
          ))}
        </Svg>
      </Animated.View>

      {/* Sombra fija bajo las llantas */}
      <Svg width={ART_W} height={ART_H} viewBox={VB} style={layer}>
        <Ellipse cx={74} cy={100} rx={60} ry={5} fill={dark ? "#000000" : "#9D174D"} opacity={dark ? 0.4 : 0.14} />
      </Svg>

      {/* Carro con suspensión */}
      <Animated.View style={[layer, { transform: [{ translateY: bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -2.5] }) }] }]}>
        <Svg width={ART_W} height={ART_H} viewBox={VB}>
          {/* Carrocería */}
          <Path d="M18 70 Q18 58 30 56 L44 54 L58 34 Q61 30 66 30 L102 30 Q108 30 111 35 L122 54 Q130 56 130 66 L130 80 Q130 86 124 86 L22 86 Q16 86 16 80 Z" fill={PINK} />
          {/* Sombra inferior de la carrocería */}
          <Path d="M16 74 L130 74 L130 80 Q130 86 124 86 L22 86 Q16 86 16 80 Z" fill="#9D174D" opacity={0.28} />
          {/* Brillo del techo */}
          <Path d="M64 33.5 L102 33.5" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" opacity={0.35} />
          {/* Ventanas */}
          <Path d="M50 54 L62 37.5 Q63.5 35 66.5 35 L80 35 L80 54 Z" fill="#FFF1F7" />
          <Path d="M85 54 L85 35 L100 35 Q104 35 106 38 L116 54 Z" fill="#FFF1F7" />
          {/* Pasajera en el asiento trasero */}
          <Circle cx={101.5} cy={38.5} r={3} fill="#9D174D" opacity={0.75} />
          <Circle cx={98} cy={43} r={5} fill="#9D174D" opacity={0.75} />
          <Path d="M89 54 Q89 48.5 98 48.5 Q107 48.5 107 54 Z" fill="#9D174D" opacity={0.75} />
          {/* Puerta y manija */}
          <Path d="M82.5 56 L82.5 78" stroke="#B0136A" strokeWidth={1.5} strokeLinecap="round" />
          <Rect x={88} y={60} width={8} height={2.5} rx={1.25} fill="#B0136A" />
          {/* Faro delantero y luz trasera */}
          <Rect x={17} y={63} width={8} height={4.5} rx={2.25} fill="#FEF3C7" />
          <Rect x={125} y={61} width={5} height={7} rx={2} fill="#9D174D" />
          {/* Sello verificado sobre la puerta */}
          <Circle cx={66} cy={66} r={8.5} fill={colors.ok} stroke="#FFFFFF" strokeWidth={2} />
          <Path d="M62 66.2 L65 69.2 L70.2 63.4" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Llantas */}
          {[42, 106].map((cx) => (
            <G key={cx}>
              <Circle cx={cx} cy={86} r={11} fill="#1F2937" />
              <Circle cx={cx} cy={86} r={5} fill="#E5E7EB" />
            </G>
          ))}
        </Svg>
      </Animated.View>

      {/* Pin con corazón flotando sobre el techo */}
      <Animated.View style={[layer, { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }]}>
        <Svg width={ART_W} height={ART_H} viewBox={VB}>
          <Path d="M82 24 C82 24 69 11 69 2 A13 13 0 0 1 95 2 C95 11 82 24 82 24 Z" fill="#9D174D" opacity={0.12} />
          <Path d="M80 22 C80 22 67 9 67 0 A13 13 0 0 1 93 0 C93 9 80 22 80 22 Z" fill="#FFFFFF" />
          <Path d="M80 5.5 C72.5 0.5 72 -5.5 76 -6.8 C78 -7.4 79.4 -6.4 80 -5 C80.6 -6.4 82 -7.4 84 -6.8 C88 -5.5 87.5 0.5 80 5.5 Z" fill={PINK} />
        </Svg>
      </Animated.View>
    </View>
  );
}

function Stat({ icon, value, label, tone }: { icon: React.ReactNode; value: number; label: string; tone?: "bad" }) {
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={CARD_SHADOW} className="flex-1 rounded-[18px] bg-white px-3 py-3.5 dark:bg-night-card">
      {icon}
      <Text style={{ fontVariant: ["tabular-nums"] }}
        className={`mt-1.5 font-display text-[22px] ${tone === "bad" ? "text-[#DC2626] dark:text-[#F87171]" : "text-[#111827] dark:text-night-text"}`}>
        {value.toLocaleString("es-CO")}
      </Text>
      <Text numberOfLines={1} className="font-sans text-[12.5px] text-[#6B7280] dark:text-night-text2">{label}</Text>
    </View>
  );
}

/** Cabecera de Conductores: fondo rosa con curvas, título, ilustración animada y 3 tarjetas de resumen. */
export function DriversHero({ drivers, opinions, withAlerts }: { drivers: number; opinions: number; withAlerts: number }) {
  const insets = useSafeAreaInsets();
  const dark = useColorScheme().colorScheme === "dark";
  const iconColor = dark ? colors.pink300 : PINK;

  return (
    <View>
      <LinearGradient colors={dark ? ["#3A1730", "#2A1626", colors.night.bg] : ["#FCE7F3", "#FDF2F8", colors.canvas]}
        locations={[0, 0.55, 1]} style={{ paddingTop: insets.top + 16, paddingBottom: 56, overflow: "hidden" }}>
        {/* Curvas decorativas de fondo */}
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>
          <Svg width="100%" height="100%" viewBox="0 0 400 300" preserveAspectRatio="none">
            <Path d="M220 0 C300 40 330 110 400 120 L400 0 Z" fill={dark ? colors.brand : "#FBCFE8"} opacity={dark ? 0.1 : 0.55} />
            <Path d="M0 210 C90 170 170 240 270 215 C330 200 370 230 400 250 L400 300 L0 300 Z" fill={dark ? colors.brand : "#FBCFE8"} opacity={dark ? 0.06 : 0.3} />
          </Svg>
        </View>

        <View className="flex-row items-center px-5">
          <View className="flex-1 pr-2">
            <View style={PILL_SHADOW} className="flex-row items-center gap-1.5 self-start rounded-full bg-white px-3 py-1.5 dark:bg-night-card">
              <Car size={14} color={iconColor} strokeWidth={2.4} />
              <Text style={{ color: iconColor }} className="font-sansSemi text-[13px]">Directorio</Text>
            </View>
            <Text accessibilityRole="header" className="mt-3 font-display text-[31px] leading-[36px] text-[#111827] dark:text-night-text">Conductores</Text>
            <Text className="mt-1 font-sans text-[15px] leading-[21px] text-[#4B5563] dark:text-night-text2">Revisa la placa{"\n"}antes de subirte.</Text>
          </View>
          <CarArt dark={dark} />
        </View>
      </LinearGradient>

      {/* Resumen sobre el borde inferior del hero */}
      <View className="-mt-10 mb-4 flex-row gap-2.5 px-5">
        <Stat icon={<Users size={18} color={iconColor} />} value={drivers} label="conductores" />
        <Stat icon={<MessageSquare size={18} color={iconColor} />} value={opinions} label="opiniones" />
        <Stat icon={<AlertTriangle size={18} color={dark ? "#F87171" : "#DC2626"} />} value={withAlerts} label="con alertas" tone="bad" />
      </View>
    </View>
  );
}
