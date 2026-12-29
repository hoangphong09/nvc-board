/** Thu ảnh ngay trên trình duyệt: ảnh gốc 5 MB thành hai bản nhẹ, một để xem to, một cho lưới thẻ. */
async function resize(bmp: ImageBitmap, width: number, quality: number) {
  const scale = Math.min(1, width / bmp.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", quality));
  if (!blob) throw new Error();
  return blob;
}

export async function shrink(file: File) {
  const bmp = await createImageBitmap(file);
  try {
    return { image: await resize(bmp, 1120, 0.88), thumb: await resize(bmp, 480, 0.84), ratio: bmp.width / bmp.height };
  } finally {
    bmp.close();
  }
}
