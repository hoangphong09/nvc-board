import type { Metadata } from "next";
import Tactics from "@/components/Tactics";
import { byRank } from "@/lib/card";
import { readCards } from "@/lib/store";

export const metadata: Metadata = {
  title: "Chiến thuật 5-1, NVC Board",
  description: "Kéo cầu thủ NVC vào sân, rồi giao bóng để xem từng người di chuyển trong đội hình 5-1.",
};
export const revalidate = 3600;

export default async function Page() {
  const cards = (await readCards()).filter((c) => !c.deletedAt).sort(byRank);
  return <Tactics cards={cards} />;
}
