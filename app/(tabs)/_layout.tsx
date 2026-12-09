import { Tabs } from "expo-router";
import { Car, Home, Navigation, User } from "lucide-react-native";
import { useColorScheme } from "react-native";
import { colors } from "@/lib/theme";

export default function TabsLayout() {
  const dark = useColorScheme() === "dark";
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.brand,
      tabBarInactiveTintColor: dark ? colors.night.text2 : colors.ink2,
      tabBarStyle: { height: 84, paddingTop: 8, backgroundColor: dark ? colors.night.card : "#fff", borderTopColor: dark ? colors.night.line : colors.line },
      tabBarLabelStyle: { fontFamily: "Figtree_600SemiBold", fontSize: 12 },
    }}>
      <Tabs.Screen name="index" options={{ title: "Inicio", tabBarIcon: ({ color }) => <Home size={24} color={color} /> }} />
      <Tabs.Screen name="trip" options={{ title: "Mi viaje", tabBarIcon: ({ color }) => <Navigation size={24} color={color} /> }} />
      <Tabs.Screen name="drivers" options={{ title: "Conductores", tabBarIcon: ({ color }) => <Car size={24} color={color} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Perfil", tabBarIcon: ({ color }) => <User size={24} color={color} /> }} />
    </Tabs>
  );
}
