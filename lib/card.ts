export const POSITIONS = ["WS", "MB", "OP", "Li", "S"] as const;
export const RARITIES = ["UR", "SSR", "SR", "R"] as const;
export type Position = (typeof POSITIONS)[number];
export type Rarity = (typeof RARITIES)[number];

export const POSITION_NAME: Record<Position, string> = {
  WS: "Chủ công",
  MB: "Phụ công",
  OP: "Đối chuyền",
  Li: "Libero",
  S: "Chuyền hai",
};

export const POSITION_HELP: Record<Position, string> = {
  WS: "Tấn công chính ở biên trái, nhận nhiều bóng nhất đội. Ngoài đập bóng còn phải đỡ phát bóng và phòng thủ khi xuống hàng sau.",
  MB: "Đứng giữa lưới, lo chắn bóng và đánh nhanh sát lưới. Khi xuống hàng sau thường được Libero vào thay.",
  OP: "Đứng đối diện chuyền hai trong đội hình, thường đánh ở biên phải. Ghi điểm từ cả hàng trước lẫn hàng sau, và chắn chủ công đối phương.",
  Li: "Chuyên đỡ bóng và phòng thủ ở hàng sau, mặc áo khác màu với đồng đội. Không được chắn bóng hay đập bóng cao hơn mép lưới.",
  S: "Người chạm bóng thứ hai, tổ chức tấn công cho cả đội: chọn ai sẽ đánh rồi chuyền bóng đến đúng tầm.",
};

export type Card = {
  id: string;
  name: string;
  /** Tên phiên bản, dùng khi một người có nhiều thẻ. */
  variant: string;
  /** Chuỗi, vì có số áo như 0910. */
  number: string;
  rating: number;
  position: Position;
  rarity: Rarity;
  /** Đường dẫn trong kho, ví dụ anh/bun.webp */
  image: string;
  thumb: string;
  /** Có giá trị khi thẻ đang nằm trong thùng rác. */
  deletedAt?: string;
};

export type CardFields = Pick<Card, "name" | "variant" | "number" | "rating" | "position" | "rarity">;

export function parseFields(form: FormData): { fields: CardFields } | { error: string } {
  const text = (k: string) => String(form.get(k) ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
  const name = text("name");
  const variant = text("variant");
  const number = text("number");
  const rating = Number(text("rating") || NaN);
  const position = text("position") as Position;
  const rarity = text("rarity") as Rarity;
  if (!name || name.length > 40) return { error: "Tên cần từ 1 đến 40 ký tự." };
  if (variant.length > 40) return { error: "Tên phiên bản dài tối đa 40 ký tự." };
  if (!/^\d{0,4}$/.test(number)) return { error: "Số áo chỉ gồm chữ số, tối đa 4 số." };
  if (!Number.isInteger(rating) || rating < 0 || rating > 100) return { error: "Chỉ số là số nguyên từ 0 đến 100." };
  if (!POSITIONS.includes(position)) return { error: "Hãy chọn vị trí." };
  if (!RARITIES.includes(rarity)) return { error: "Hãy chọn hạng thẻ." };
  return { fields: { name, variant, number, rating, position, rarity } };
}

/** Bỏ dấu để tìm "au long" vẫn ra "Âu Long Khánh". */
export function plain(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
}

export function slug(s: string) {
  return plain(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "the";
}

export function byRank(a: Card, b: Card) {
  return (
    RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity) ||
    b.rating - a.rating ||
    a.name.localeCompare(b.name, "vi")
  );
}

export const imageUrl = (path: string) => `/${path}`;
