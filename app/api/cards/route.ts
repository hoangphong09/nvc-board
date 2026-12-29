import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { adminOnly, fail, fileFrom, MAX_UPLOAD } from "@/lib/api";
import { byRank, parseFields, slug, type Card } from "@/lib/card";
import { readCards, saveImage, updateCards } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json((await readCards()).filter((c) => !c.deletedAt).sort(byRank));
}

export async function POST(req: Request) {
  return adminOnly(async () => {
    const form = await req.formData();
    const parsed = parseFields(form);
    if ("error" in parsed) return fail(parsed.error);
    const image = fileFrom(form, "image");
    const thumb = fileFrom(form, "thumb");
    if (!image || !thumb) return fail("Hãy chọn ảnh thẻ.");
    if (image.size + thumb.size > MAX_UPLOAD) return fail("Ảnh nặng quá 4 MB.");
    const base = slug(`${parsed.fields.name} ${parsed.fields.variant}`);
    const [imageKey, thumbKey] = await Promise.all([saveImage(image, base), saveImage(thumb, `${base}-nho`)]);
    const card = await updateCards((cards) => {
      const id = cards.some((c) => c.id === base) ? `${base}-${randomBytes(3).toString("hex")}` : base;
      const next: Card = { id, ...parsed.fields, image: imageKey, thumb: thumbKey };
      cards.push(next);
      return next;
    }, [imageKey, thumbKey]);
    revalidatePath("/");
    revalidatePath("/chien-thuat");
    return NextResponse.json(card, { status: 201 });
  });
}
