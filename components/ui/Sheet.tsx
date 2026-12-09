import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { X } from "lucide-react-native";
import { colors } from "@/lib/theme";

interface Props { visible: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }

/** Bottom sheet nativo (Modal) con agarradera, título y pie fijo. */
export function Sheet({ visible, title, onClose, children, footer }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1 justify-end">
        <Pressable className="absolute inset-0 bg-black/50" onPress={onClose} accessibilityLabel="Cerrar" />
        <View className="max-h-[90%] rounded-t-sheet bg-white dark:bg-night-card">
          <View className="mt-2.5 h-1.5 w-10 self-center rounded-full bg-muted" />
          <View className="flex-row items-center justify-between px-5 pb-2 pt-2">
            <Text className="font-display text-[20px] text-ink dark:text-night-text">{title}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" className="-mr-2 h-11 w-11 items-center justify-center"><X size={22} color={colors.ink2} /></Pressable>
          </View>
          <ScrollView className="px-5" keyboardShouldPersistTaps="handled">{children}<View className="h-4" /></ScrollView>
          {footer ? <View className="border-t border-line px-5 pb-8 pt-3 dark:border-night-line">{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
