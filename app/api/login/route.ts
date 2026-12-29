import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { isConfigured, signIn, signOut } from "@/lib/auth";

export async function POST(req: Request) {
  if (!isConfigured()) return fail("Chưa đặt ADMIN_PASSWORD (ít nhất 10 ký tự) cho trang.", 503);
  const body = await req.json().catch(() => null);
  if (typeof body?.password !== "string" || !(await signIn(body.password))) {
    await new Promise((r) => setTimeout(r, 800));
    return fail("Mật khẩu không đúng.", 401);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await signOut();
  return NextResponse.json({ ok: true });
}
