import Board from "@/components/Board";
import { byRank } from "@/lib/card";
import { readCards } from "@/lib/store";

// Trang được dựng sẵn; mỗi lần lưu thẻ sẽ dựng lại ngay (revalidatePath).
export const revalidate = 3600;

export default async function Page() {
  const cards = (await readCards()).filter((c) => !c.deletedAt).sort(byRank);
  return <Board cards={cards} />;
}
