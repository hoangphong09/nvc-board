import type { Metadata } from "next";
import Admin from "@/components/Admin";
import Login from "@/components/Login";
import { isAdmin, isConfigured } from "@/lib/auth";
import { readCards } from "@/lib/store";

export const metadata: Metadata = { title: "Quản lý thẻ, NVC Board", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!(await isAdmin())) return <Login configured={isConfigured()} />;
  return <Admin initial={await readCards()} />;
}
