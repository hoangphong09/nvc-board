import "server-only";
import { NextResponse } from "next/server";
import { isAdmin } from "./auth";
import { StoreError } from "./store";

export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Bọc các route ghi dữ liệu: phải đăng nhập, lỗi trả về câu dễ hiểu. */
export async function adminOnly(work: () => Promise<Response>) {
  if (!(await isAdmin())) return fail("Phiên đăng nhập đã hết. Hãy đăng nhập lại.", 401);
  try {
    return await work();
  } catch (e) {
    if (e instanceof StoreError) return fail(e.message, 400);
    console.error(e);
    return fail("Kho dữ liệu đang lỗi, thay đổi chưa được lưu. Hãy thử lại.", 500);
  }
}

export const MAX_UPLOAD = 4_000_000;
export const fileFrom = (form: FormData, key: string) => {
  const f = form.get(key);
  return f instanceof File && f.size > 0 ? f : null;
};
