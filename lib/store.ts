import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { BlobNotFoundError, BlobPreconditionFailedError, del, get, head, put } from "@vercel/blob";
import type { Card } from "./card";

/*
 * Toàn bộ thẻ nằm trong một tệp data/cards.json, ảnh nằm ở anh/*.
 * Trên Vercel cả hai ở trong kho Blob. Chạy trên máy thì ở thư mục .data/.
 */
const MANIFEST = "data/cards.json";
const LOCAL = path.join(process.cwd(), ".data");
const SEED = path.join(process.cwd(), "seed");

const hasBlob = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
const onVercel = () => Boolean(process.env.VERCEL);

export class StoreError extends Error {}

async function seedCards(): Promise<Card[]> {
  return JSON.parse(await readFile(path.join(SEED, "cards.json"), "utf8"));
}

/**
 * ETag phải lấy bằng head(): bản nén mà get() trả về có thể mang ETag yếu (W/...), kho không chấp nhận.
 * Lấy trước khi đọc nội dung, nên nếu có ai ghi xen vào giữa thì lần ghi sau sẽ bị từ chối và làm lại.
 */
async function currentEtag() {
  if (!hasBlob()) return undefined;
  try {
    return (await head(MANIFEST)).etag;
  } catch (e) {
    if (e instanceof BlobNotFoundError) return undefined;
    throw e;
  }
}

async function load(): Promise<Card[]> {
  if (hasBlob()) {
    const res = await get(MANIFEST, { access: "private", useCache: false });
    if (res?.statusCode !== 200) return seedCards();
    return new Response(res.stream).json();
  }
  try {
    return JSON.parse(await readFile(path.join(LOCAL, MANIFEST), "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    return seedCards();
  }
}

async function save(cards: Card[], etag?: string) {
  const body = JSON.stringify(cards, null, 1);
  if (hasBlob()) {
    await put(MANIFEST, body, {
      access: "private",
      contentType: "application/json",
      ...(etag ? { ifMatch: etag, allowOverwrite: true } : { allowOverwrite: false }),
    });
    return;
  }
  const file = path.join(LOCAL, MANIFEST);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file + ".tmp", body);
  await rename(file + ".tmp", file);
}

function assertWritable() {
  if (!hasBlob() && onVercel()) throw new StoreError("Dự án chưa nối kho Vercel Blob nên chưa lưu được.");
}

export const readCards = load;

let queue: Promise<unknown> = Promise.resolve();

/** Đọc, sửa, ghi. Nếu nơi khác vừa ghi trước thì đọc lại và làm lại. Lỗi thì dọn các ảnh vừa tải lên. */
export function updateCards<T>(change: (cards: Card[]) => T, uploaded: string[] = []): Promise<T> {
  assertWritable();
  const run = async () => {
    for (let attempt = 0; ; attempt++) {
      const etag = await currentEtag();
      const cards = await load();
      const result = change(cards);
      try {
        await save(cards, etag);
        return result;
      } catch (e) {
        if (!(e instanceof BlobPreconditionFailedError) || attempt >= 3) {
          if (uploaded.length) await removeImages(uploaded);
          throw e;
        }
      }
    }
  };
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}

const TYPES: Record<string, string> = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" };

function sniff(b: Buffer) {
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  return null;
}

export async function saveImage(file: File, name: string) {
  assertWritable();
  const data = Buffer.from(await file.arrayBuffer());
  const type = sniff(data);
  if (!type) throw new StoreError("Ảnh phải là PNG, JPG hoặc WebP.");
  // Tên mới cho mỗi lần tải lên, nhờ vậy ảnh được cache vĩnh viễn.
  const key = `anh/${name}-${randomBytes(5).toString("hex")}.${TYPES[type]}`;
  if (hasBlob()) {
    await put(key, data, { access: "private", contentType: type });
  } else {
    await mkdir(path.join(LOCAL, "anh"), { recursive: true });
    await writeFile(path.join(LOCAL, key), data);
  }
  return key;
}

export async function removeImages(keys: string[]) {
  try {
    if (hasBlob()) await del(keys);
    else await Promise.all(keys.map((k) => rm(path.join(LOCAL, k), { force: true })));
  } catch (e) {
    // Dữ liệu thẻ đã lưu xong; ảnh thừa trong kho không ảnh hưởng gì.
    console.error("Không xóa được ảnh cũ", keys, e);
  }
}

export async function readImage(name: string): Promise<{ body: BodyInit; type: string } | null> {
  const m = /^[a-z0-9-]+\.(webp|png|jpg)$/.exec(name);
  if (!m) return null;
  const type = Object.keys(TYPES).find((t) => TYPES[t] === m[1])!;
  if (hasBlob()) {
    const res = await get(`anh/${name}`, { access: "private" });
    if (res?.statusCode === 200) return { body: res.stream, type };
  }
  for (const dir of [LOCAL, SEED]) {
    try {
      return { body: new Uint8Array(await readFile(path.join(dir, "anh", name))), type };
    } catch {}
  }
  return null;
}
