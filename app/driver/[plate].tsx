import { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { MessageSquarePlus } from "lucide-react-native";
import { ReviewForm, ReviewList, VehicleArt } from "@/components/drivers";
import { BackButton, Button, Card, Plate, PlatformChip, Screen, SectionTitle, Sheet, Stars, Tag } from "@/components/ui";
import { fmtRating, rating, totalReviews } from "@/lib/rating";
import { useApp } from "@/lib/store";

/** Detalle del conductor: resumen, etiquetas, testimonios y formulario. */
export default function DriverDetail() {
  const { plate } = useLocalSearchParams<{ plate: string }>();
  const { drivers, reviews, addReview, loadReviews, user } = useApp();
  const [open, setOpen] = useState(false);
  const d = drivers.find((x) => x.plate === plate);
  const driverId = d?.id;
  useEffect(() => { if (driverId) loadReviews(driverId).catch(() => {}); }, [driverId, loadReviews]);
  if (!d) return <Screen><View className="p-5"><BackButton /><Text className="mt-6 font-sans text-ink2 dark:text-night-text2">No encontramos la placa {plate}.</Text></View></Screen>;
  const list = reviews.filter((r) => r.driverId === d.id);
  const flagged = d.alerts >= 3;
  return (
    <Screen>
      <View className={`mx-5 mt-2 rounded-sheet px-5 pb-5 pt-4 ${flagged ? "bg-badSoft" : "bg-pink100"}`}>
        <BackButton />
        <View className="mt-3 items-center">
          <VehicleArt vehicle={d.vehicle} moto={d.type === "moto"} size={120} />
          <View className="mt-3"><Plate plate={d.plate} size="lg" moto={d.type === "moto"} /></View>
          <Text className="mt-3 font-display text-[22px] text-ink">{d.name}</Text>
          <View className="mt-1 flex-row items-center gap-2"><PlatformChip platform={d.platform} /><Text className="font-sans text-[13px] text-ink2 dark:text-night-text2">{d.vehicle}</Text></View>
        </View>
      </View>
      <View className="mt-4 flex-row gap-3 px-5">
        <Card className="flex-1 items-center"><Text className="font-display text-[26px] text-ink dark:text-night-text">{totalReviews(d) ? fmtRating(rating(d)) : "—"}</Text><Stars value={rating(d)} size={12} /><Text className="mt-1 font-sans text-[12px] text-ink2 dark:text-night-text2">{totalReviews(d)} reseñas</Text></Card>
        <Card className="flex-1 items-center" tone={flagged ? "alert" : "default"}><Text className={`font-display text-[26px] ${flagged ? "text-badInk" : "text-ink dark:text-night-text"}`}>{d.alerts}</Text><Text className="mt-1 font-sans text-[12px] text-ink2 dark:text-night-text2">alertas</Text><Text className="font-sans text-[12px] text-ink2 dark:text-night-text2">desde {d.since}</Text></Card>
      </View>
      {Object.keys(d.tags).length ? <View className="mt-4 flex-row flex-wrap gap-1.5 px-5">{Object.entries(d.tags).sort((a, b) => b[1] - a[1]).map(([t, c]) => <Tag key={t} label={t} count={c} />)}</View> : null}
      <SectionTitle title="Testimonios" />
      <View className="px-5">
        <ReviewList reviews={list} />
        <Button title="Escribir testimonio" icon={MessageSquarePlus} onPress={() => setOpen(true)} />
      </View>
      <Sheet visible={open} title={`Testimonio · ${d.plate}`} onClose={() => setOpen(false)}>
        <ReviewForm plate={d.plate} author={user.name.split(" ")[0] + " " + user.name.split(" ")[1]?.[0] + "."} onSubmit={(r) => {
          addReview({ ...r, driverId: d.id }).then(() => setOpen(false)).catch((e) => Alert.alert("No pudimos publicar", e?.message ?? "Intenta de nuevo."));
        }} />
      </Sheet>
    </Screen>
  );
}
