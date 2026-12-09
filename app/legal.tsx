import { useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Card, Screen, ScreenHeader, Segmented } from "@/components/ui";
import { LEGAL_UPDATED, PRIVACY, RESPONSIBLE, TERMS, type LegalDoc } from "@/lib/legal";

/**
 * Política de privacidad y Términos de uso, dentro de la app (sin abrir el navegador).
 * Se abre con /legal?doc=privacy o /legal?doc=terms; se puede ver con o sin sesión.
 */
export default function Legal() {
  const params = useLocalSearchParams<{ doc?: string }>();
  const [doc, setDoc] = useState<LegalDoc>(params.doc === "terms" ? "terms" : "privacy");
  const sections = doc === "privacy" ? PRIVACY : TERMS;

  return (
    <Screen>
      <ScreenHeader back title={doc === "privacy" ? "Política de privacidad" : "Términos de uso"}
        subtitle={`Última actualización: ${LEGAL_UPDATED}`} />
      <View className="px-5 pt-2">
        <Segmented options={[["privacy", "Privacidad"], ["terms", "Términos"]]} value={doc} onChange={setDoc} />
      </View>

      {doc === "privacy" ? (
        <View className="mx-5 mt-4 rounded-card border border-pink200 bg-white p-4 dark:border-night-line dark:bg-night-card">
          <Text className="font-sansBold text-[15px] text-brandInk dark:text-pink300">En resumen</Text>
          <Text className="mt-1 font-sans text-[14px] leading-[21px] text-ink dark:text-night-text">
            Usamos tu ubicación solo mientras tienes un viaje activo. Tu documento y tu selfie sirven solo para verificar que eres tú. No vendemos tus datos y puedes pedir que los borremos cuando quieras.
          </Text>
        </View>
      ) : null}

      <View className="mt-2 px-5">
        {sections.map((s) => (
          <View key={s.title} className="mt-5">
            <Text accessibilityRole="header" className="font-display text-[17px] text-ink dark:text-night-text">{s.title}</Text>
            {s.body.map((p, i) => (
              <Text key={i} className="mt-2 font-sans text-[15px] leading-[23px] text-ink2 dark:text-night-text2">{p}</Text>
            ))}
          </View>
        ))}
        <Card tone="soft" className="mt-8">
          <Text className="font-sansSemi text-[14px] text-ink dark:text-night-text">{RESPONSIBLE.name} · NIT {RESPONSIBLE.nit}</Text>
          <Text className="mt-1 font-sans text-[13px] leading-[19px] text-ink2 dark:text-night-text2">
            {RESPONSIBLE.address} · {RESPONSIBLE.email}{"\n"}Autoridad de control: Superintendencia de Industria y Comercio (www.sic.gov.co).
          </Text>
        </Card>
      </View>
    </Screen>
  );
}
