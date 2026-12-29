"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function Login({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [error, setError] = useState(configured ? "" : "Trang chưa có mật khẩu. Hãy đặt biến ADMIN_PASSWORD (ít nhất 10 ký tự) rồi chạy lại.");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const password = new FormData(e.currentTarget).get("password");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) return router.refresh();
      setError((await res.json()).error);
    } catch {
      setError("Không kết nối được. Kiểm tra mạng rồi thử lại.");
    }
    setBusy(false);
  }

  return (
    <main className="login">
      <h1>Quản lý thẻ</h1>
      <form onSubmit={submit}>
        <label>
          Mật khẩu
          <input name="password" type="password" autoComplete="current-password" required autoFocus />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="solid" disabled={busy}>{busy ? "Đang vào" : "Đăng nhập"}</button>
      </form>
      <Link href="/">Về trang thẻ</Link>
    </main>
  );
}
