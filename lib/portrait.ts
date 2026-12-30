import { imageUrl, type Card } from "./card";

/*
 * Hình cầu thủ cho vòng tròn trên sân: vẽ lại từ mã gốc của thẻ, không khung, không chữ, thấy từ tóc tới số áo.
 * Khớp theo tệp ảnh thẻ chứ không theo người: đổi ảnh thẻ ở /quan-ly thì hình cũ tự thôi dùng, sân quay về cắt từ ảnh thẻ mới.
 */
const FIRST = [
  "anh-khoa", "au-long-khanh", "bun", "chau-lam", "doanh", "duong-gia-huy", "duy-bao", "duy-long", "hoang",
  "hoang-anh", "hoang-nguyen", "hoang-phong", "hong-anh", "linh", "minh-chau", "nghia-hoang", "pham-bao", "phung-hieu",
  "phung-tuan", "thai-van", "thang", "thanh-nam", "ton-anh", "trung-hai", "tu-dam", "van-hieu", "van-tung",
];
const PORTRAITS = new Map([
  ...FIRST.map((id) => [`anh/${id}-nho.webp`, id] as const),
  // Bốn thẻ đã thay ảnh để sửa chỉ số hoặc vị trí, dáng người giữ nguyên.
  ["anh/thang-nho-9610925842.webp", "thang"],
  ["anh/van-hieu-nho-eebc616929.webp", "van-hieu"],
  ["anh/trung-hai-nho-f63c926020.webp", "trung-hai"],
  ["anh/phung-tuan-nho-bef00e111f.webp", "phung-tuan"],
]);

/** `whole`: hình đã cắt sẵn vừa vòng tròn. Không có thì trả về ảnh thẻ nhỏ. */
export function portrait(c: Card) {
  const id = PORTRAITS.get(c.thumb);
  return id ? { src: `/nguoi/${id}.webp`, whole: true } : { src: imageUrl(c.thumb), whole: false };
}
