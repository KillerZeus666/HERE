import { ScrollView, View, type ScrollViewProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface Props extends ScrollViewProps { scroll?: boolean; className?: string; edges?: ("top" | "bottom")[] }

/** Contenedor base de cada pantalla: respeta la Dynamic Island y el indicador de inicio. */
export function Screen({ children, scroll = true, className = "", edges = ["top"], ...rest }: Props) {
  return (
    <SafeAreaView edges={edges} className="flex-1 bg-canvas dark:bg-night-bg">
      {scroll ? (
        <ScrollView className={className} contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false} {...rest}>
          {children}
        </ScrollView>
      ) : (
        <View className={"flex-1 " + className}>{children}</View>
      )}
    </SafeAreaView>
  );
}
