import { readImage } from "@/lib/store";

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  const img = parts.length === 1 ? await readImage(parts[0]) : null;
  if (!img) return new Response("Không có ảnh này.", { status: 404 });
  return new Response(img.body, {
    headers: {
      "Content-Type": img.type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
    },
  });
}
