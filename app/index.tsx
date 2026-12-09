import { Redirect } from "expo-router";
import { useApp } from "@/lib/store";

export default function Index() {
  const { ready, hasSession, unlocked, profileLoaded, user } = useApp();
  if (!ready || (hasSession && unlocked && !profileLoaded)) return null;
  if (!hasSession) return <Redirect href="/(auth)/welcome" />;
  if (!unlocked) return <Redirect href="/(auth)/login" />;
  return <Redirect href={user.verificationStatus === "approved" ? "/(tabs)" : "/(auth)/verify"} />;
}
