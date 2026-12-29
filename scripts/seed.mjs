// Nạp bộ thẻ trong thư mục seed/ vào kho Vercel Blob, chỉ khi kho chưa có dữ liệu.
// Chạy tự động trước mỗi lần build; kho đã có thẻ thì không đụng vào gì cả.
import { readFile } from "node:fs/promises";
import { BlobNotFoundError, head, put } from "@vercel/blob";

const MANIFEST = "data/cards.json";
const root = new URL("../seed/", import.meta.url);

if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN) {
  console.log("[seed] Chưa nối kho Blob, bỏ qua.");
  process.exit(0);
}

try {
  await head(MANIFEST);
  console.log("[seed] Kho đã có dữ liệu, giữ nguyên.");
  process.exit(0);
} catch (e) {
  if (!(e instanceof BlobNotFoundError)) throw e;
}

const cards = JSON.parse(await readFile(new URL("cards.json", root), "utf8"));
for (const key of cards.flatMap((c) => [c.image, c.thumb])) {
  await put(key, await readFile(new URL(key, root)), {
    access: "private",
    contentType: "image/webp",
    allowOverwrite: true,
  });
}
// Ghi danh sách sau cùng: nếu đứt giữa chừng thì lần build sau nạp lại từ đầu.
await put(MANIFEST, JSON.stringify(cards, null, 1), {
  access: "private",
  contentType: "application/json",
  allowOverwrite: false,
});
console.log(`[seed] Đã nạp ${cards.length} thẻ vào kho Blob.`);
