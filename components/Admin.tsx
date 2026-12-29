"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { byRank, imageUrl, plain, POSITION_NAME, POSITIONS, RARITIES, type Card } from "@/lib/card";
import { shrink } from "@/lib/shrink";

async function send(url: string, init: RequestInit): Promise<Card> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error("Không kết nối được. Kiểm tra mạng rồi thử lại.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Máy chủ đang lỗi, thay đổi chưa được lưu. Hãy thử lại.");
  return data;
}

export default function Admin({ initial }: { initial: Card[] }) {
  const router = useRouter();
  const [cards, setCards] = useState(initial);
  const [query, setQuery] = useState("");
  const [trash, setTrash] = useState(false);
  const [editing, setEditing] = useState<Card | "new" | null>(null);
  const [removing, setRemoving] = useState<Card | null>(null);
  const [note, setNote] = useState<{ text: string; undo?: Card; bad?: boolean } | null>(null);

  const put = (c: Card) => setCards((l) => [...l.filter((x) => x.id !== c.id), c]);
  const inTrash = cards.filter((c) => c.deletedAt);
  const q = plain(query.trim());
  const list = (trash ? inTrash : cards.filter((c) => !c.deletedAt))
    .filter((c) => !q || plain(`${c.name} ${c.variant}`).includes(q) || c.number === q)
    .sort(byRank);

  async function act(work: () => Promise<void>) {
    setNote(null);
    try {
      await work();
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true });
    }
  }
  const toTrash = (c: Card) =>
    act(async () => {
      const next = await send(`/api/cards/${c.id}`, { method: "DELETE" });
      put(next);
      setNote({ text: `Đã xóa thẻ ${c.name}.`, undo: next });
    });
  const restore = (c: Card) =>
    act(async () => {
      put(await send(`/api/cards/${c.id}`, { method: "PUT" }));
      setNote({ text: `Đã khôi phục thẻ ${c.name}.` });
    });
  const removeForever = (c: Card) =>
    act(async () => {
      setRemoving(null);
      await send(`/api/cards/${c.id}?vinhvien=1`, { method: "DELETE" });
      setCards((l) => l.filter((x) => x.id !== c.id));
      setNote({ text: `Đã xóa hẳn thẻ ${c.name}.` });
    });

  return (
    <>
      <header className="top">
        <h1>Quản lý thẻ</h1>
        <Link href="/">Xem trang thẻ</Link>
        <button
          className="plain"
          onClick={async () => {
            await fetch("/api/login", { method: "DELETE" });
            router.refresh();
          }}
        >
          Đăng xuất
        </button>
      </header>
      <div className="net" aria-hidden="true" />
      <main className="admin">
        <div className="tools">
          <button className="solid" onClick={() => setEditing("new")}>Thêm thẻ</button>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm tên hoặc số áo" aria-label="Tìm tên hoặc số áo" />
          <div className="tabs" role="group" aria-label="Danh sách đang xem">
            <button aria-pressed={!trash} onClick={() => setTrash(false)}>Đang dùng ({cards.length - inTrash.length})</button>
            <button aria-pressed={trash} onClick={() => setTrash(true)}>Thùng rác ({inTrash.length})</button>
          </div>
        </div>

        <ul className="rows">
          {list.map((c) => (
            <li key={c.id} data-rarity={c.rarity}>
              <img src={imageUrl(c.thumb)} alt="" width={480} height={660} loading="lazy" />
              <div className="who">
                <strong>{c.name}</strong>
                {c.variant && <span>{c.variant}</span>}
              </div>
              <span className="tint">{c.rarity}</span>
              <span className="num">{c.rating}</span>
              <span className="pos">{POSITION_NAME[c.position]}</span>
              <span className="shirt">{c.number ? `Số ${c.number}` : "Chưa có số"}</span>
              <div className="does">
                {trash ? (
                  <>
                    <button className="line" onClick={() => restore(c)} aria-label={`Khôi phục thẻ ${c.name}`}>Khôi phục</button>
                    <button className="line" onClick={() => setRemoving(c)} aria-label={`Xóa hẳn thẻ ${c.name}`}>Xóa hẳn</button>
                  </>
                ) : (
                  <>
                    <button className="line" onClick={() => setEditing(c)} aria-label={`Sửa thẻ ${c.name}`}>Sửa</button>
                    <button className="line" onClick={() => toTrash(c)} aria-label={`Xóa thẻ ${c.name}`}>Xóa</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
        {!list.length && (
          <div className="empty">
            <p>{q ? "Không có thẻ nào khớp tên này." : trash ? "Thùng rác đang trống." : "Chưa có thẻ nào. Bấm Thêm thẻ để bắt đầu."}</p>
          </div>
        )}
      </main>

      {note && (
        <div className={note.bad ? "note bad" : "note"} role={note.bad ? "alert" : "status"}>
          <span>{note.text}</span>
          {note.undo && <button className="plain" onClick={() => restore(note.undo!)}>Hoàn tác</button>}
          <button className="plain" onClick={() => setNote(null)}>Ẩn</button>
        </div>
      )}
      {editing && (
        <Editor
          card={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(c) => {
            put(c);
            setNote({ text: editing === "new" ? `Đã thêm thẻ ${c.name}.` : `Đã lưu thẻ ${c.name}.` });
            setEditing(null);
          }}
        />
      )}
      {removing && (
        <Modal label="Xóa hẳn thẻ" onClose={() => setRemoving(null)}>
          <div className="confirm">
            <h2>Xóa hẳn thẻ {removing.name}?</h2>
            <p>Thông tin và ảnh của thẻ sẽ mất, không khôi phục được.</p>
            <div className="steps">
              <button className="line" autoFocus onClick={() => setRemoving(null)}>Giữ lại</button>
              <button className="danger" onClick={() => removeForever(removing)}>Xóa hẳn</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className="modal" aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      {children}
    </dialog>
  );
}

function Editor({ card, onClose, onSaved }: { card: Card | null; onClose: () => void; onSaved: (c: Card) => void }) {
  const [picked, setPicked] = useState<{ image: Blob; thumb: Blob; url: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const [over, setOver] = useState(false);

  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url); }, [picked]);

  async function pick(file?: File | null) {
    if (!file) return;
    setReading(true);
    setError("");
    setHint("");
    try {
      const { image, thumb, ratio } = await shrink(file);
      setPicked({ image, thumb, url: URL.createObjectURL(image) });
      if (Math.abs(ratio - 8 / 11) > 0.03) setHint("Ảnh này khác khổ thẻ 8:11 nên sẽ có khoảng trống quanh ảnh.");
    } catch {
      setError("Không đọc được tệp này. Hãy chọn ảnh PNG, JPG hoặc WebP.");
    }
    setReading(false);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.delete("file");
    if (picked) {
      form.set("image", picked.image, "image");
      form.set("thumb", picked.thumb, "thumb");
    } else if (!card) {
      return setError("Hãy chọn ảnh thẻ.");
    }
    setBusy(true);
    setError("");
    try {
      onSaved(await send(card ? `/api/cards/${card.id}` : "/api/cards", { method: card ? "PATCH" : "POST", body: form }));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const src = picked?.url ?? (card && imageUrl(card.image));
  return (
    <Modal label={card ? `Sửa thẻ ${card.name}` : "Thêm thẻ"} onClose={onClose}>
      <form className="editor" onSubmit={submit}>
        <label
          className={over ? "drop over" : "drop"}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}
        >
          {src ? <img src={src} alt="Ảnh thẻ đang chọn" /> : <span className="hole">Kéo ảnh thẻ vào đây</span>}
          <span className="line as-button">{reading ? "Đang đọc ảnh" : src ? "Đổi ảnh" : "Chọn ảnh"}</span>
          <input type="file" name="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        <div className="fields">
          <h2>{card ? `Sửa thẻ ${card.name}` : "Thêm thẻ"}</h2>
          <label>Tên cầu thủ<input name="name" defaultValue={card?.name} required maxLength={40} autoFocus /></label>
          <label>Tên phiên bản (nếu một người có nhiều thẻ)<input name="variant" defaultValue={card?.variant} maxLength={40} /></label>
          <div className="pair">
            <label>Số áo<input name="number" defaultValue={card?.number} inputMode="numeric" pattern="\d{0,4}" title="Tối đa 4 chữ số" /></label>
            <label>Chỉ số<input name="rating" type="number" min={0} max={100} defaultValue={card?.rating} required /></label>
          </div>
          <div className="pair">
            <label>Vị trí
              <select name="position" defaultValue={card?.position ?? ""} required>
                <option value="" disabled>Chọn vị trí</option>
                {POSITIONS.map((p) => <option key={p} value={p}>{POSITION_NAME[p]} ({p})</option>)}
              </select>
            </label>
            <label>Hạng thẻ
              <select name="rarity" defaultValue={card?.rarity ?? ""} required>
                <option value="" disabled>Chọn hạng</option>
                {RARITIES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
          </div>
          {hint && <p className="hint">{hint}</p>}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="steps">
            <button type="button" className="line" onClick={onClose}>Hủy</button>
            <button className="solid" disabled={busy || reading}>{busy ? "Đang lưu" : card ? "Lưu thẻ" : "Thêm thẻ"}</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
