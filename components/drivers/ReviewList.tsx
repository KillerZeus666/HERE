import { Text, View } from "react-native";
import { Card, Stars, Tag } from "@/components/ui";
import type { Review } from "@/lib/types";

export function ReviewList({ reviews }: { reviews: Review[] }) {
  if (!reviews.length) return <Text className="py-6 text-center font-sans text-[14px] text-ink2 dark:text-night-text2">Aún no hay testimonios. Sé la primera.</Text>;
  return (
    <View>
      {reviews.map((r) => (
        <Card key={r.id} className={`mb-3 rounded-[20px] bg-white dark:bg-night-card ${r.type === "rep" ? "border-[#F3E8EE]" : "border-[#ECEEF2]"}`}>
          <View className="flex-row items-center justify-between">
            <Text className="font-sansBold text-[14px] text-ink dark:text-night-text">{r.anon ? "Anónima" : r.author}</Text>
            <Stars value={r.stars} size={12} />
          </View>
          <Text className="mt-0.5 font-sans text-[12px] text-ink2 dark:text-night-text2">{r.date}</Text>
          <Text className="mt-2 font-sans text-[15px] leading-[22px] text-[#1F2937] dark:text-night-text">{r.text}</Text>
          {r.tags.length ? <View className="mt-2.5 flex-row flex-wrap gap-1.5">{r.tags.map((t) => <Tag key={t} label={t} />)}</View> : null}
        </Card>
      ))}
    </View>
  );
}
