"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { byRank, imageUrl, plain, POSITION_NAME, RARITIES, type Card, type Position, type Rarity } from "@/lib/card";

// Đứng từ lưới nhìn xuống: ba ô hàng trước, hai ô hàng sau.
const COURT: Position[] = ["WS", "MB", "OP", "Li", "S"];
type Sort = "rank" | "rating" | "name" | "number";

const SORTS: Record<Sort, (a: Card, b: Card) => number> = {
  rank: byRank,
  rating: (a, b) => b.rating - a.rating || byRank(a, b),
  name: (a, b) => a.name.localeCompare(b.name, "vi"),
  number: (a, b) => Number(a.number || Infinity) - Number(b.number || Infinity) || byRank(a, b),
};

export const cardLabel = (c: Card) =>
  `${c.name}${c.variant ? ` (${c.variant})` : ""}, ${POSITION_NAME[c.position]}, hạng ${c.rarity}, chỉ số ${c.rating}`;

export default function Board({ cards }: { cards: Card[] }) {
  const [position, setPosition] = useState<Position | null>(null);
  const [rarities, setRarities] = useState<Rarity[]>([]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("rank");
  const [openId, setOpenId] = useState<string | null>(null);

  const inOther = useMemo(() => {
    const q = plain(query.trim());
    return cards.filter(
      (c) =>
        (!rarities.length || rarities.includes(c.rarity)) &&
        (!q || plain(`${c.name} ${c.variant}`).includes(q) || c.number === q),
    );
  }, [cards, rarities, query]);
  const shown = useMemo(
    () => inOther.filter((c) => !position || c.position === position).sort(SORTS[sort]),
    [inOther, position, sort],
  );

  useEffect(() => {
    const read = () => setOpenId(new URLSearchParams(location.search).get("the"));
    read();
    addEventListener("popstate", read);
    return () => removeEventListener("popstate", read);
  }, []);
  const show = useCallback((id: string | null) => {
    setOpenId(id);
    history.replaceState(null, "", id ? `?the=${encodeURIComponent(id)}` : location.pathname);
  }, []);

  const filtered = Boolean(position || rarities.length || query.trim());
  const clear = () => {
    setPosition(null);
    setRarities([]);
    setQuery("");
  };

  const groups: [Rarity | null, Card[]][] =
    sort === "rank"
      ? RARITIES.map((r): [Rarity, Card[]] => [r, shown.filter((c) => c.rarity === r)]).filter(([, l]) => l.length)
      : [[null, shown]];
  const ordered = groups.flatMap(([, l]) => l);
  // Mở bằng đường dẫn thì thẻ có thể nằm ngoài bộ lọc.
  const open = cards.find((c) => c.id === openId) ?? null;

  return (
    <>
      <header className="top">
        <h1>NVC Board</h1>
        <p>{cards.length} thẻ cầu thủ</p>
        <Link href="/quan-ly">Quản lý thẻ</Link>
      </header>
      <div className="net" aria-hidden="true" />

      <main>
        <section className="court" aria-label="Lọc theo vị trí trên sân">
          {COURT.map((p) => {
            const here = inOther.filter((c) => c.position === p).sort(SORTS.rating);
            const on = position === p;
            return (
              <button key={p} className={`zone zone-${p}`} aria-pressed={on} onClick={() => setPosition(on ? null : p)}>
                <span className="zone-text">
                  <strong>{POSITION_NAME[p]}</strong>
                  <span>
                    {p}, {here.length} thẻ
                  </span>
                </span>
                <span className="fan" aria-hidden="true">
                  {here.slice(0, 3).reverse().map((c) => (
                    <img key={c.id} src={imageUrl(c.thumb)} alt="" width={480} height={660} />
                  ))}
                </span>
              </button>
            );
          })}
        </section>

        <div className="tools">
          <div className="ranks" role="group" aria-label="Lọc theo hạng thẻ">
            {RARITIES.map((r) => (
              <button
                key={r}
                className="rank"
                data-rarity={r}
                aria-pressed={rarities.includes(r)}
                onClick={() => setRarities((l) => (l.includes(r) ? l.filter((x) => x !== r) : [...l, r]))}
              >
                {r}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tên hoặc số áo"
            aria-label="Tìm tên hoặc số áo"
          />
          <label className="sort">
            Xếp theo
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="rank">Hạng thẻ</option>
              <option value="rating">Chỉ số</option>
              <option value="name">Tên</option>
              <option value="number">Số áo</option>
            </select>
          </label>
          <p className="found" role="status">
            {filtered && `Thấy ${shown.length} thẻ`}
          </p>
          {filtered && (
            <button className="plain" onClick={clear}>
              Bỏ lọc
            </button>
          )}
        </div>

        {groups.map(([rarity, list]) => (
          <section key={rarity ?? "all"} className="group" aria-label={rarity ? `Hạng ${rarity}` : "Các thẻ"}>
            {rarity && (
              <h2 data-rarity={rarity}>
                {rarity} <span>{list.length} thẻ</span>
              </h2>
            )}
            <ul className="cards">
              {list.map((c) => (
                <li key={c.id}>
                  <button onClick={() => show(c.id)}>
                    <img src={imageUrl(c.thumb)} alt={cardLabel(c)} width={480} height={660} loading="lazy" />
                    {c.variant && <span>{c.variant}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!shown.length && (
          <div className="empty">
            <p>{cards.length ? "Không có thẻ nào khớp bộ lọc này." : "Chưa có thẻ nào. Vào Quản lý thẻ để thêm."}</p>
            {filtered && (
              <button className="solid" onClick={clear}>
                Xem lại tất cả
              </button>
            )}
          </div>
        )}
      </main>
      {open && <Viewer card={open} list={ordered} onShow={show} />}
    </>
  );
}

function Viewer({ card, list, onShow }: { card: Card; list: Card[]; onShow: (id: string | null) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const i = list.findIndex((c) => c.id === card.id);
  const step = (d: number) => i >= 0 && list.length > 1 && onShow(list[(i + d + list.length) % list.length].id);
  const canStep = i >= 0 && list.length > 1;

  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = "";
      d.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="viewer"
      aria-label={card.name}
      onCancel={(e) => {
        e.preventDefault();
        onShow(null);
      }}
      onClick={(e) => e.target === ref.current && onShow(null)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
    >
      <div className="viewer-in" data-rarity={card.rarity}>
        <div className="big">
          <img key={card.id} src={imageUrl(card.image)} style={{ backgroundImage: `url(${imageUrl(card.thumb)})` }} alt={cardLabel(card)} width={1120} height={1540} />
        </div>
        <div className="info">
          <h2>{card.name}</h2>
          {card.variant && <p className="variant">{card.variant}</p>}
          <dl>
            <div><dt>Hạng</dt><dd className="tint">{card.rarity}</dd></div>
            <div><dt>Chỉ số</dt><dd>{card.rating}</dd></div>
            <div><dt>Số áo</dt><dd>{card.number || "Chưa có"}</dd></div>
            <div><dt>Vị trí</dt><dd>{POSITION_NAME[card.position]}</dd></div>
          </dl>
          <div className="steps">
            {canStep && <button className="line" onClick={() => step(-1)}>Thẻ trước</button>}
            {canStep && <button className="line" onClick={() => step(1)}>Thẻ sau</button>}
            <button className="solid" autoFocus onClick={() => onShow(null)}>Đóng</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
