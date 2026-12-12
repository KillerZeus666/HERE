import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "nativewind";
import { BadgeCheck, BellOff, CheckCircle2, HeartHandshake, Hourglass, Navigation, ShieldAlert, Trash2, X, type LucideIcon } from "lucide-react-native";
import { AvatarFace } from "@/components/ui";
import { tap } from "@/lib/haptics";
import { useApp } from "@/lib/store";
import { colors } from "@/lib/theme";
import { ago } from "@/lib/time";
import type { AppNotification, NotificationKind } from "@/lib/types";

/** Ícono pastel por tipo (se usa cuando no hay foto de quien la origina, y como insignia sobre el avatar). */
const KIND: Record<NotificationKind, { icon: LucideIcon; bg: string; fg: string }> = {
  companion: { icon: HeartHandshake, bg: "#FBD0EB", fg: "#C21A72" },
  trip_started: { icon: Navigation, bg: "#FEF3C7", fg: "#92400E" },
  alert: { icon: ShieldAlert, bg: "#FEE2E2", fg: "#B91C1C" },
  arrival: { icon: CheckCircle2, bg: "#D1FAE5", fg: "#047857" },
  verification: { icon: BadgeCheck, bg: "#EDE4FF", fg: "#6D28D9" },
  overdue: { icon: Hourglass, bg: "#FEF3C7", fg: "#92400E" },
};

function Leading({ n }: { n: AppNotification }) {
  const k = KIND[n.kind];
  const Icon = k.icon;
  if (!n.actorName) {
    return <View style={{ backgroundColor: k.bg }} className="h-11 w-11 items-center justify-center rounded-full"><Icon size={20} color={k.fg} /></View>;
  }
  return (
    <View>
      <AvatarFace name={n.actorName} uri={n.actorAvatar} size={44} />
      <View style={{ backgroundColor: k.bg }} className="absolute -bottom-1 -right-1 h-6 w-6 items-center justify-center rounded-full border-2 border-white dark:border-night-card">
        <Icon size={12} color={k.fg} />
      </View>
    </View>
  );
}

function Row({ n, isNew, onOpen, onDelete }: { n: AppNotification; isNew: boolean; onOpen?: () => void; onDelete: () => void }) {
  const alert = n.kind === "alert";
  return (
    <Pressable accessibilityRole={onOpen ? "button" : undefined} accessibilityLabel={`${n.title}. ${n.body}. ${ago(new Date(n.at).toISOString())}`}
      onPress={onOpen} disabled={!onOpen}
      className={`mb-2.5 flex-row items-start gap-3 rounded-card border p-3.5 active:opacity-90 ${alert ? "border-badSoft bg-badFaint dark:border-bad/40 dark:bg-night-bg" : "border-line bg-white dark:border-night-line dark:bg-night-bg"}`}>
      <Leading n={n} />
      <View className="flex-1">
        <Text className={`font-sansBold text-[15px] leading-[20px] ${alert ? "text-badInk" : "text-ink dark:text-night-text"}`}>{n.title}</Text>
        {n.body ? <Text className="mt-0.5 font-sans text-[13px] leading-[18px] text-ink2 dark:text-night-text2">{n.body}</Text> : null}
        <View className="mt-1.5 flex-row items-center gap-1.5">
          {isNew ? <View className="h-2 w-2 rounded-full bg-brand" /> : null}
          <Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">{ago(new Date(n.at).toISOString())}</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Eliminar notificación" hitSlop={8} onPress={() => { tap(); onDelete(); }}
        className="-mr-1 -mt-1 h-9 w-9 items-center justify-center rounded-full active:bg-canvas dark:active:bg-night-card">
        <X size={18} color={colors.ink2} />
      </Pressable>
    </Pressable>
  );
}

/** Bandeja de la campana del header: lista en vivo, borrar una o todas. Al abrir, se marcan como leídas. */
export function NotificationCenter({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { notifications, markNotificationsRead, removeNotification, clearNotifications } = useApp();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme().colorScheme === "dark";
  const [confirming, setConfirming] = useState(false);
  // Al abrir se marcan como leídas (se apaga el punto de la campana); el panel recuerda cuáles eran nuevas para resaltarlas.
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!visible) { setConfirming(false); return; }
    setFresh(new Set(notifications.filter((n) => !n.read).map((n) => n.id)));
    markNotificationsRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  // Las que llegan con el panel abierto también se marcan.
  useEffect(() => {
    if (!visible || !notifications.some((n) => !n.read)) return;
    setFresh((f) => new Set([...f, ...notifications.filter((n) => !n.read).map((n) => n.id)]));
    markNotificationsRead();
  }, [visible, notifications, markNotificationsRead]);

  const open = (n: AppNotification) => {
    if (!n.tripId || n.kind === "arrival") return undefined;
    return () => { onClose(); router.push({ pathname: "/trip/[id]", params: { id: n.tripId! } }); };
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable className="absolute inset-0 bg-black/50" onPress={onClose} accessibilityLabel="Cerrar notificaciones" />
        <View style={{ paddingBottom: Math.max(insets.bottom, 16) }} className="max-h-[88%] min-h-[50%] rounded-t-sheet bg-canvas dark:bg-night-card">
          <View className="mt-2.5 h-1.5 w-10 self-center rounded-full bg-muted" />
          <View className="flex-row items-center gap-2 px-5 pb-3 pt-3">
            <Text accessibilityRole="header" className="flex-1 font-display text-[22px] text-ink dark:text-night-text">Notificaciones</Text>
            {notifications.length ? (
              confirming ? (
                <View className="flex-row items-center gap-1.5">
                  <Pressable accessibilityRole="button" onPress={() => setConfirming(false)} className="h-9 justify-center rounded-full px-3 active:opacity-70">
                    <Text className="font-sansSemi text-[13px] text-ink2 dark:text-night-text2">Cancelar</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Confirmar borrar todas las notificaciones"
                    onPress={() => { tap(); clearNotifications(); setConfirming(false); }}
                    className="h-9 justify-center rounded-full bg-bad px-3.5 active:opacity-85">
                    <Text className="font-sansBold text-[13px] text-white">Sí, borrar</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable accessibilityRole="button" accessibilityLabel="Borrar todas las notificaciones" onPress={() => setConfirming(true)}
                  className="h-9 flex-row items-center gap-1.5 rounded-full border border-line bg-white px-3 active:opacity-80 dark:border-night-line dark:bg-night-bg">
                  <Trash2 size={14} color={colors.badInk} />
                  <Text className="font-sansSemi text-[13px] text-badInk">Borrar todas</Text>
                </Pressable>
              )
            ) : null}
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" className="-mr-2 h-10 w-10 items-center justify-center">
              <X size={22} color={dark ? colors.night.text2 : colors.ink2} />
            </Pressable>
          </View>

          {notifications.length ? (
            <ScrollView className="px-5" showsVerticalScrollIndicator={false}>
              {notifications.map((n) => <Row key={n.id} n={n} isNew={fresh.has(n.id) || !n.read} onOpen={open(n)} onDelete={() => removeNotification(n.id)} />)}
              <View className="h-2" />
            </ScrollView>
          ) : (
            <View className="items-center px-8 pb-10 pt-8">
              <View className="h-16 w-16 items-center justify-center rounded-full bg-pink100"><BellOff size={28} color={colors.brandInk} /></View>
              <Text className="mt-3 font-sansBold text-[16px] text-ink dark:text-night-text">Estás al día</Text>
              <Text className="mt-1 text-center font-sans text-[14px] leading-[20px] text-ink2 dark:text-night-text2">
                Aquí verás cuando alguien te acompañe, cuando una amiga inicie un viaje o active una alerta.
              </Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
