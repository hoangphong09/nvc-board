import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "nvc_admin";
const DAYS = 30;

const password = () => {
  const p = process.env.ADMIN_PASSWORD ?? "";
  return p.length >= 10 ? p : null;
};
const sign = (value: string, key: string) => createHmac("sha256", key).update(value).digest("hex");
const same = (a: string, b: string) => {
  const x = Buffer.from(sign(a, "cmp"));
  const y = Buffer.from(sign(b, "cmp"));
  return timingSafeEqual(x, y);
};

export const isConfigured = () => password() !== null;

export async function isAdmin() {
  const key = password();
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!key || !raw) return false;
  const [exp, sig] = raw.split(".");
  return Boolean(sig) && same(sig, sign(`admin:${exp}`, key)) && Number(exp) > Date.now();
}

export async function signIn(input: string) {
  const key = password();
  if (!key || !same(input, key)) return false;
  const exp = String(Date.now() + DAYS * 864e5);
  (await cookies()).set(COOKIE, `${exp}.${sign(`admin:${exp}`, key)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production" && Boolean(process.env.VERCEL),
    path: "/",
    maxAge: DAYS * 86400,
  });
  return true;
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}
