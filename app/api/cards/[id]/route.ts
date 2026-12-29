import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { adminOnly, fail, fileFrom, MAX_UPLOAD } from "@/lib/api";
import { parseFields, slug } from "@/lib/card";
import { removeImages, saveImage, updateCards } from "@/lib/store";

type Context = { params: Promise<{ id: string }> };
const missing = () => fail("Không tìm thấy thẻ này, có thể nó đã bị xóa ở nơi khác.", 404);

/** Sửa thông tin, thay ảnh nếu có gửi ảnh mới. */
export async function PATCH(req: Request, { params }: Context) {
  return adminOnly(async () => {
    const { id } = await params;
    const form = await req.formData();
    const parsed = parseFields(form);
    if ("error" in parsed) return fail(parsed.error);
    const image = fileFrom(form, "image");
    const thumb = fileFrom(form, "thumb");
    if (Boolean(image) !== Boolean(thumb)) return fail("Ảnh gửi lên bị thiếu. Hãy chọn lại ảnh.");
    let keys: string[] | null = null;
    if (image && thumb) {
      if (image.size + thumb.size > MAX_UPLOAD) return fail("Ảnh nặng quá 4 MB.");
      const base = slug(`${parsed.fields.name} ${parsed.fields.variant}`);
      keys = await Promise.all([saveImage(image, base), saveImage(thumb, `${base}-nho`)]);
    }
    const result = await updateCards((cards) => {
      const card = cards.find((c) => c.id === id);
      if (!card) return null;
      const old = [card.image, card.thumb];
      Object.assign(card, parsed.fields, keys ? { image: keys[0], thumb: keys[1] } : {});
      return { card, old };
    }, keys ?? []);
    if (!result) {
      if (keys) await removeImages(keys);
      return missing();
    }
    if (keys) await removeImages(result.old);
    revalidatePath("/");
    revalidatePath("/chien-thuat");
    return NextResponse.json(result.card);
  });
}

/** Lấy thẻ ra khỏi thùng rác. */
export async function PUT(_req: Request, { params }: Context) {
  return adminOnly(async () => {
    const { id } = await params;
    const card = await updateCards((cards) => {
      const c = cards.find((x) => x.id === id);
      if (c) delete c.deletedAt;
      return c;
    });
    if (!card) return missing();
    revalidatePath("/");
    revalidatePath("/chien-thuat");
    return NextResponse.json(card);
  });
}

/** Lần đầu chuyển vào thùng rác; thêm ?vinhvien=1 thì xóa hẳn cả ảnh. */
export async function DELETE(req: Request, { params }: Context) {
  return adminOnly(async () => {
    const { id } = await params;
    const forever = new URL(req.url).searchParams.get("vinhvien") === "1";
    const card = await updateCards((cards) => {
      const i = cards.findIndex((c) => c.id === id);
      if (i < 0) return null;
      if (!forever) cards[i].deletedAt = new Date().toISOString();
      else if (cards[i].deletedAt) return cards.splice(i, 1)[0];
      return cards[i];
    });
    if (!card) return missing();
    if (forever && !card.deletedAt) return fail("Hãy chuyển thẻ vào thùng rác trước.");
    if (forever) await removeImages([card.image, card.thumb]);
    revalidatePath("/");
    revalidatePath("/chien-thuat");
    return NextResponse.json(card);
  });
}
