"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { imageUrl, POSITION_NAME, POSITIONS, type Card, type Position } from "@/lib/card";
import { portrait } from "@/lib/portrait";
import { ZONES, type Ball, type XY } from "@/lib/tactics";
import { ATTACKS, RIVALS, rivalsAt, type Attack } from "@/lib/defense";

/* Mặt sân, danh sách cầu thủ và thanh tab, dùng chung cho cả ba tab của trang Chiến thuật. */
export type Mode = "attack" | "defense" | "custom";
export const MODES = [
  { value: "attack", label: "Tấn công", tab: "" },
  { value: "defense", label: "Phòng thủ", tab: "phong-thu" },
  { value: "custom", label: "Tuỳ chỉnh", tab: "tuy-chinh" },
] as const satisfies { value: Mode; label: string; tab: string }[];
export type Tab = (typeof MODES)[number];

// Khung nhìn: 1 m lề hai bên, 3 m sân đối phương phía trên, nửa mét lề dưới.
export const VIEW = { left: -1, top: -3, width: 11, height: 12.5 };
export const place = ([x, y]: XY) => ({
  left: `${((x - VIEW.left) / VIEW.width) * 100}%`,
  top: `${((y - VIEW.top) / VIEW.height) * 100}%`,
});

/** Bảng tên trên sân chỉ đủ chỗ cho hai chữ cuối: "Dương Gia Huy" thành "Gia Huy". */
export const shortName = (c: Card) => c.name.split(" ").slice(-2).join(" ");
/** Chạy một hoạt ảnh theo giây; gọi lần nữa thì hoạt ảnh cũ dừng. */
export function useAnimation() {
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (seconds: number, draw: (t: number) => void, end?: () => void) => {
    cancelAnimationFrame(raf.current);
    let t0 = 0;
    const tick = (now: number) => {
      t0 ||= now;
      const t = Math.min((now - t0) / 1000, seconds);
      draw(t);
      if (t < seconds) raf.current = requestAnimationFrame(tick);
      else end?.();
    };
    raf.current = requestAnimationFrame(tick);
  };
}

export function ModeBar({ mode, running, wipe, onOpen }: { mode: Mode; running: boolean; wipe: (() => void) | null; onOpen: (m: Tab) => void }) {
  return (
    <div className="modes">
      <div role="group" aria-label="Tình huống">
        {MODES.map((m) => (
          <button key={m.value} aria-pressed={m.value === mode} disabled={running} onClick={() => onOpen(m)}>{m.label}</button>
        ))}
      </div>
      <button className="wipe" hidden={!wipe} disabled={running} onClick={() => wipe?.()} aria-label="Xóa đội hình, xếp lại từ đầu" title="Xếp lại từ đầu">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.5 4.5v5h5M4 9.5A8.5 8.5 0 1 1 3.6 14" />
        </svg>
      </button>
    </div>
  );
}

export type Panel = { open: boolean; set: (open: boolean) => void };
const FOLDED = "nvc-an-the";
/** Đóng, mở danh sách cầu thủ. Đóng thì sân lớn hết chỗ trống; lựa chọn được nhớ trong trình duyệt. */
export function usePanel(): Panel {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(FOLDED)) setOpen(false);
    } catch {}
  }, []);
  const set = (next: boolean) => {
    if (next === open) return;
    try {
      if (next) localStorage.removeItem(FOLDED);
      else localStorage.setItem(FOLDED, "1");
    } catch {}
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return setOpen(next);
    document.startViewTransition(() => flushSync(() => setOpen(next)));
  };
  return { open, set };
}

/** Nút đóng, mở danh sách. Máy tính: cạnh hàng vòng xoay. Điện thoại: ngay trên thanh cầu thủ. */
export function PanelToggle({ panel: { open, set }, low }: { panel: Panel; low?: boolean }) {
  const label = open ? "Ẩn danh sách thẻ, sân rộng hơn" : "Hiện danh sách thẻ";
  return (
    <button className={low ? "fold low" : "fold"} aria-expanded={open} aria-label={label} title={label} onClick={() => set(!open)}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {low ? <path d={open ? "M5 9l7 7 7-7" : "M5 15l7-7 7 7"} /> : <><path d="M3.5 5h17v14h-17zM14.5 5v14" /><path d={open ? "M7.5 9.5 10 12l-2.5 2.5" : "M10 9.5 7.5 12l2.5 2.5"} /></>}
      </svg>
      {!low && <span aria-hidden="true">{open ? "Ẩn thẻ" : "Hiện thẻ"}</span>}
    </button>
  );
}

type BenchProps = {
  panel: Panel;
  cards: Card[];
  running: boolean;
  story: string;
  action?: ReactNode;
  picked?: string;
  onCourt: (c: Card) => boolean;
  onGrab: (e: ReactPointerEvent<HTMLElement>, c: Card) => void;
  onPress: (c: Card, byKey: boolean) => void;
};
export function Bench({ panel, cards, running, story, action, picked, onCourt, onGrab, onPress }: BenchProps) {
  const [role, setRole] = useState<Position | null>(null);
  return (
    <section className="bench" aria-label="Danh sách cầu thủ" data-running={running || undefined}>
      <h2 hidden={Boolean(story)}>Cầu thủ</h2>
      <p className="story" role="status">{story}</p>
      <div className="bench-in">
        <div className="bar">
        <div className="roles" inert={running} role="group" aria-label="Lọc theo vị trí">
          <button aria-pressed={!role} onClick={() => setRole(null)}>Tất cả</button>
          {POSITIONS.map((p) => (
            <button key={p} aria-pressed={role === p} title={POSITION_NAME[p]} aria-label={POSITION_NAME[p]} onClick={() => setRole(role === p ? null : p)}>
              {p}
            </button>
          ))}
        </div>
        {action && <div className="acts">{action}</div>}
        </div>
        <ul inert={running}>
          {cards.filter((c) => !role || c.position === role).map((c) => {
            const on = onCourt(c);
            return (
              <li key={c.id}>
                <button
                  data-on={on || undefined}
                  aria-pressed={picked === c.id}
                  aria-label={`${c.name}${c.variant ? ` (${c.variant})` : ""}, ${POSITION_NAME[c.position]}, chỉ số ${c.rating}${on ? ", đang trên sân" : ""}`}
                  onPointerDown={(e) => onGrab(e, c)}
                  onClick={(e) => onPress(c, e.detail === 0)}
                >
                  <img src={imageUrl(c.thumb)} alt="" width={480} height={660} draggable={false} loading="lazy" />
                  <b data-rarity={c.rarity} aria-hidden="true">{shortName(c)}</b>
                  <i aria-hidden="true">{c.position}</i>
                  {on && <span>Trên sân</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <PanelToggle panel={panel} low />
    </section>
  );
}

/** Thẻ bay theo con trỏ khi kéo từ danh sách. */
export const Ghost = ({ card, x, y }: { card: Card; x: number; y: number }) => (
  <img className="ghost" src={imageUrl(card.thumb)} alt="" width={480} height={660} style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(-3deg)` }} />
);

export function Face({ card }: { card: Card }) {
  const { src, whole } = portrait(card);
  return <img key={src} className={whole ? "whole" : undefined} src={src} alt="" width={whole ? 360 : 480} height={whole ? 360 : 660} draggable={false} />;
}

export function BallDot({ ball: { at, lift, seen } }: { ball: Ball }) {
  return (
    <>
      <i className="shade" style={{ ...place([at[0], at[1] + 0.25 + lift * 0.7]), opacity: seen * 0.45 }} />
      <svg className="ball" viewBox="0 0 24 24" style={{ ...place(at), opacity: seen, transform: `translate(-50%, -50%) scale(${1 + lift * 0.55}) rotate(${at[1] * 70}deg)` }}>
        <circle cx="12" cy="12" r="11" fill="#ffd23f" stroke="#0a2621" strokeWidth="1.5" />
        <path d="M12 12C9 8 9 4 11 1M12 12c5-1 8 1 10 4M12 12c-2 5-5 7-9 6" fill="none" stroke="#1c5fae" strokeWidth="2" />
      </svg>
    </>
  );
}

/** Đội bên kia lưới: chuyền hai và ba người đập. */
export function Rivals({ chosen, time, running, enabled, onHit }: { chosen: Attack | null; time: number; running: boolean; enabled: boolean; onHit: (a: Attack) => void }) {
  const { hitters, setter } = rivalsAt(chosen, time);
  return (
    <>
      {running && <span className="rival" style={place(setter)}>S</span>}
      {ATTACKS.map((a) => (
        <button key={a} className="rival" style={place(hitters[a])} disabled={!enabled} data-chosen={chosen === a || undefined} aria-label={`${RIVALS[a].label}: xem đập bóng`} onClick={() => onHit(a)}>
          {RIVALS[a].role}
        </button>
      ))}
    </>
  );
}

/** Mặt sân và số vùng; đường chạy vẽ ở giữa, dưới lưới. */
export function Surface({ children }: { children?: ReactNode }) {
  return (
    <svg className="lines" viewBox={`${VIEW.left} ${VIEW.top} ${VIEW.width} ${VIEW.height}`} aria-hidden="true">
      <rect x="0" y="-3" width="9" height="3" fill="#124d40" />
      <rect width="9" height="9" fill="#17614f" />
      <rect width="9" height="3" fill="#1f7a63" />
      {Object.entries(ZONES).map(([n, [x, y]]) => (
        <text key={n} x={x} y={y + 0.55}>{n}</text>
      ))}
      <path className="split" d="M3 0V9M6 0V9" />
      <path className="chalk" d="M0-3V9H9V-3M0 3H9" />
      {children}
      <path className="mesh" d="M-.35 0H9.35" />
      <path className="post" d="M-.35-.3V.3M9.35-.3V.3" />
    </svg>
  );
}

const ICONS = {
  pause: <path d="M7 4.5h3.5v15H7zM13.5 4.5H17v15h-3.5z" fill="currentColor" />,
  play: <path d="M7 4.2v15.6L19.5 12z" fill="currentColor" />,
  again: <path d="M3.5 4.5v5h5M4 9.5A8.5 8.5 0 1 1 3.6 14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />,
};
export const IconButton = ({ icon, quiet, onClick, children }: { icon: keyof typeof ICONS; quiet?: boolean; onClick: () => void; children: string }) => (
  <button className={`serve with-icon${quiet ? " next" : ""}`} onClick={onClick}>
    <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[icon]}</svg>
    {children}
  </button>
);
