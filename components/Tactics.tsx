"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { imageUrl, POSITION_NAME, POSITIONS, type Card, type Position } from "@/lib/card";
import {
  base, between, frameAt, moves, ROTATIONS, SLOT_ROLE, SLOTS, T, trail, ZONES,
  type Ball, type Frame, type Move, type Slot, type XY,
} from "@/lib/tactics";
import { ATTACKS, D, defenseAt, defenseMoves, explain, ready, RIVALS, rivalsAt, type Attack } from "@/lib/defense";
import Header from "./Header";

type Lineup = Partial<Record<Slot, string>>;
type Pick = { card: string } | { slot: Slot } | null;
type Mode = "attack" | "defense";
type Phase = "setup" | "ready" | "go" | "done";
type Drag = { card: Card; from: Slot | null; x: number; y: number; over: Slot | null; inside: boolean };

const MODES: { value: Mode; label: string; tab: string }[] = [
  { value: "attack", label: "Tấn công", tab: "" },
  { value: "defense", label: "Phòng thủ", tab: "phong-thu" },
];
const SAVED = "nvc-doi-hinh";
// Khung nhìn: 1 m lề hai bên, 3 m sân đối phương phía trên, nửa mét lề dưới.
const VIEW = { left: -1, top: -3, width: 11, height: 12.5 };
const place = ([x, y]: XY) => ({
  left: `${((x - VIEW.left) / VIEW.width) * 100}%`,
  top: `${((y - VIEW.top) / VIEW.height) * 100}%`,
});

/** Bảng tên trên sân chỉ đủ chỗ cho hai chữ cuối: "Dương Gia Huy" thành "Gia Huy". */
const shortName = (c: Card) => c.name.split(" ").slice(-2).join(" ");
/** Đứng gần biên thì đẩy bảng tên vào trong sân; đứng cụm ba người giữa lưới thì đẩy hai bảng tên ra hai phía. */
const near = (v: number, at: number, reach: number) => Math.max(0, 1 - Math.abs(v - at) / reach);
const tagShift = ([x, y]: XY, bunched: boolean) => {
  const edge = 28 * Math.min(1, Math.max(0, 2 - x)) - 28 * Math.min(1, Math.max(0, x - 7));
  const apart = bunched && y < 1.3 ? 20 * (near(x, 5.85, 0.8) - near(x, 3.15, 0.8)) : 0;
  return `${-50 + edge + apart}%`;
};

export default function Tactics({ cards }: { cards: Card[] }) {
  const [lineup, setLineup] = useState<Lineup>({});
  const [pick, setPick] = useState<Pick>(null);
  const [role, setRole] = useState<Position | null>(null);
  const [mode, setMode] = useState<Mode>("attack");
  const [rival, setRival] = useState<Attack | null>(null);
  const [rotation, setRotation] = useState(0);
  const [phase, setPhase] = useState<Phase>("setup");
  const [time, setTime] = useState(0);
  const [frame, setFrame] = useState<Frame>(() => ({ spots: base(0), ball: null }));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [said, setSaid] = useState("");
  const [wiped, setWiped] = useState<Lineup | null>(null);
  const raf = useRef(0);
  const court = useRef<HTMLDivElement>(null);

  const byId = (id?: string) => cards.find((c) => c.id === id);
  const defending = mode === "defense";
  const running = phase === "ready" || phase === "go";
  const filled = SLOTS.some((s) => lineup[s]);

  // Đội hình được nhớ trong trình duyệt; thẻ đã bị xóa thì bỏ qua.
  useEffect(() => {
    try {
      const old = JSON.parse(localStorage.getItem(SAVED) ?? "{}") as Lineup;
      setLineup(Object.fromEntries(SLOTS.filter((s) => cards.some((c) => c.id === old[s])).map((s) => [s, old[s]])));
    } catch {}
    if (new URLSearchParams(location.search).get("tab") === "phong-thu") {
      setMode("defense");
      setFrame({ spots: ready(0), ball: null });
    }
    return () => cancelAnimationFrame(raf.current);
  }, [cards]);
  const change = (next: Lineup) => {
    setLineup(next);
    setWiped(null);
    try {
      localStorage.setItem(SAVED, JSON.stringify(next));
    } catch {}
  };

  const animate = (seconds: number, draw: (t: number) => void, end?: () => void) => {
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

  const goTo = (r: number, m = mode) => {
    const [from, to] = [frame.spots, m === "defense" ? ready(r) : base(r)];
    setRotation(r);
    setMode(m);
    setRival(null);
    setPhase("setup");
    setTime(0);
    setSaid("");
    animate(0.8, (t) => setFrame({ spots: between(from, to, t / 0.8), ball: null }));
  };

  const wipe = () => {
    const old = lineup;
    change({});
    setPick(null);
    goTo(rotation);
    setWiped(old);
    setSaid("Đã xóa đội hình.");
  };

  const openTab = (m: (typeof MODES)[number]) => {
    if (m.value === mode) return;
    setPick(null);
    goTo(rotation, m.value);
    history.replaceState(null, "", m.tab ? `?tab=${m.tab}` : location.pathname);
  };

  const play = (seconds: number, goAt: number, at: (t: number) => Frame) => {
    setPick(null);
    setSaid("");
    setWiped(null);
    setPhase("ready");
    animate(
      seconds,
      (t) => {
        setTime(t);
        setFrame(at(t));
        if (t >= goAt) setPhase("go");
      },
      () => setPhase("done"),
    );
  };
  const serve = () => play(T.end, T.serve, (t) => frameAt(rotation, t));
  const defend = (a: Attack) => {
    setRival(a);
    play(D.end, D.set, (t) => defenseAt(rotation, a, t));
  };

  const put = (card: Card, slot: Slot) => {
    const from = SLOTS.find((s) => lineup[s] === card.id);
    if (from !== slot) {
      const next = { ...lineup, [slot]: card.id };
      // Kéo từ ô khác sang thì hai người đổi chỗ.
      if (from) {
        if (lineup[slot]) next[from] = lineup[slot];
        else delete next[from];
      }
      change(next);
    }
    const need = SLOT_ROLE[slot];
    setSaid(
      card.position === need
        ? `${card.name} đứng đúng vị trí ${POSITION_NAME[need].toLowerCase()}.`
        : `Trái vị trí: ${card.name} là ${POSITION_NAME[card.position].toLowerCase()}, đang đứng ô ${POSITION_NAME[need].toLowerCase()}.`,
    );
    setPick(null);
  };

  const takeOut = (slot: Slot) => {
    const next = { ...lineup };
    delete next[slot];
    change(next);
    setPick(null);
    setSaid("");
  };

  const pressCard = (card: Card) => {
    if (pick && "slot" in pick) return put(card, pick.slot);
    setPick(pick && "card" in pick && pick.card === card.id ? null : { card: card.id });
  };
  const pressSlot = (slot: Slot) => {
    if (!pick) return setPick({ slot });
    if ("card" in pick) return put(byId(pick.card)!, slot);
    if (pick.slot === slot) return setPick(null);
    const mover = byId(lineup[pick.slot]);
    const other = byId(lineup[slot]);
    if (mover) put(mover, slot);
    else if (other) put(other, pick.slot);
    else setPick({ slot });
  };

  /* Kéo thả bằng Pointer Events để chuột, bút và ngón tay dùng chung một cách. */
  const dragged = useRef(false);
  const slotUnder = (x: number, y: number) => {
    const box = court.current!.getBoundingClientRect();
    const inside = x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    let over: Slot | null = null;
    let best = box.width * 0.13;
    for (const s of SLOTS) {
      const [sx, sy] = frame.spots[s];
      const d = Math.hypot(
        x - box.left - ((sx - VIEW.left) / VIEW.width) * box.width,
        y - box.top - ((sy - VIEW.top) / VIEW.height) * box.height,
      );
      if (d < best) [best, over] = [d, s];
    }
    return { inside, over };
  };
  const grab = (e: ReactPointerEvent<HTMLElement>, card: Card | undefined, from: Slot | null) => {
    dragged.current = false;
    if (!card || running || e.button !== 0) return;
    const [x0, y0, id, el] = [e.clientX, e.clientY, e.pointerId, e.currentTarget];
    let live = false;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (!live) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
        live = dragged.current = true;
        el.setPointerCapture(id);
        setPick(null);
      }
      setDrag({ card, from, x: ev.clientX, y: ev.clientY, ...slotUnder(ev.clientX, ev.clientY) });
    };
    const stop = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", stop);
      removeEventListener("pointercancel", stop);
      if (!live) return;
      setDrag(null);
      setTimeout(() => (dragged.current = false));
      if (ev.type === "pointercancel") return;
      const { over, inside } = slotUnder(ev.clientX, ev.clientY);
      if (over) put(card, over);
      else if (from && !inside) takeOut(from);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", stop);
    addEventListener("pointercancel", stop);
  };
  // Trình duyệt vẫn bắn click sau khi thả, đừng tính là một lần chọn.
  const press = (f: () => void) => () => {
    if (!dragged.current) f();
  };

  const rot = ROTATIONS[rotation];
  const pickedSlot = pick && "slot" in pick ? pick.slot : null;
  const pickedCard = pick && "card" in pick ? byId(pick.card) : undefined;
  const live = phase === "go" || phase === "done";
  const story = defending && rival && phase !== "setup" ? explain(rotation, rival, time) : "";
  const caption =
    defending && running ? ""
    : phase === "ready" ? rot.ready
    : live && !defending ? rot.go
    : pickedCard ? `Chọn một ô trên sân cho ${pickedCard.name}.`
    : pickedSlot && lineup[pickedSlot] ? `Chọn ô khác để đổi chỗ ${byId(lineup[pickedSlot])!.name}, hoặc chọn người thay.`
    : pickedSlot ? `Chọn cầu thủ cho ô ${POSITION_NAME[SLOT_ROLE[pickedSlot]].toLowerCase()}.`
    : defending && phase === "done" && !said ? "Bấm người khác để xem tiếp."
    : said && !(defending && filled) ? said
    : defending ? (filled ? "Bấm một người để xem họ tấn công." : "Kéo cầu thủ vào một ô trên sân để bắt đầu.")
    : (filled ? "Bấm Giao bóng để xem cả đội di chuyển." : "Kéo cầu thủ vào một ô trên sân để bắt đầu.");

  // Nút trong nửa sân đối phương. Ở tab Phòng thủ, khi không có nút nào thì hiện ba người đập để bấm chọn.
  const action =
    phase === "done" && !defending && !pick ? (
      <>
        <button className="serve" onClick={serve}>Giao bóng lại</button>
        <button className="serve next" onClick={() => goTo((rotation + 1) % 6)}>Sang vòng {((rotation + 1) % 6) + 1}</button>
      </>
    ) : running ? null
    : pickedSlot && lineup[pickedSlot] ? <button className="serve next" onClick={() => takeOut(pickedSlot)}>Đưa ra khỏi sân</button>
    : filled ? !defending && <button className="serve" onClick={serve}>Giao bóng</button>
    : wiped && <button className="serve next" onClick={() => { change(wiped); setSaid(""); }}>Hoàn tác</button>;
  const paths = !live ? null : defending ? rival && defenseMoves(rotation, rival) : moves(rotation);

  return (
    <>
      <Header here="/chien-thuat" />
      <main className="tactics">
        <section className="play" aria-label="Sân bóng">
          <div className="modes">
            <div role="group" aria-label="Tình huống">
              {MODES.map((m) => (
                <button key={m.value} aria-pressed={m.value === mode} disabled={running} onClick={() => openTab(m)}>{m.label}</button>
              ))}
            </div>
            <button className="wipe" hidden={!filled} disabled={running} onClick={wipe} aria-label="Xóa đội hình, xếp lại từ đầu" title="Xếp lại từ đầu">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3.5 4.5v5h5M4 9.5A8.5 8.5 0 1 1 3.6 14" />
              </svg>
            </button>
          </div>
          <div className="rounds" role="group" aria-label="Vòng xoay">
            <span>Vòng</span>
            {ROTATIONS.map((_, r) => (
              <button key={r} aria-label={`Vòng ${r + 1}`} aria-pressed={r === rotation} disabled={running} onClick={() => goTo(r)}>
                {r + 1}
              </button>
            ))}
          </div>

          <div className="stage">
            <div className="pitch" ref={court} data-aim={Boolean(drag || pick) || undefined}>
              <Lines paths={paths} drawn={defending ? Math.min(1, Math.max(0, (time - D.set) / 0.8)) : trail(time)} struck={time >= D.hit} />
              {/* Nửa sân đối phương để trống, nên lời nhắc và nút nằm ở đó. */}
              <div className="call" data-phase={phase} data-mode={mode}>
                <p role="status">{caption}</p>
                {action}
              </div>
              {defending && !action && <Rivals chosen={running ? rival : null} time={running ? time : 0} running={running} enabled={filled && !running && !pick} onHit={defend} />}
              {SLOTS.map((s) => {
                const card = byId(lineup[s]);
                const seen = drag?.over === s ? drag.card : card;
                const need = SLOT_ROLE[s];
                const fit = seen ? (seen.position === need ? "ok" : "bad") : undefined;
                // Hai người đứng sát nhau thì đưa bảng tên lên trên cho khỏi che.
                const [x, y] = rot.receive[s];
                const crowded = SLOTS.some((o) => Math.abs(rot.receive[o][0] - x) < 1.9 && rot.receive[o][1] > y && rot.receive[o][1] - y < 1.5);
                const tagUp = !defending && ((phase === "ready" && crowded) || ((phase === "go" || phase === "done") && need === "MB"));
                const receiving = !defending && phase === "ready" && time > T.ready * 0.6 && ["WS", "Li"].includes(need);
                return (
                  <button
                    key={s}
                    className="spot"
                    style={place(frame.spots[s])}
                    data-fit={fit}
                    data-over={drag?.over === s || undefined}
                    data-lifted={drag?.from === s || undefined}
                    data-receiving={receiving || undefined}
                    data-up={tagUp || undefined}
                    data-low={(defending && need === "MB") || undefined}
                    aria-pressed={pickedSlot === s}
                    aria-label={`Vùng ${rot.zone[s]}, ô ${POSITION_NAME[need]}: ${card ? `${card.name}, ${fit === "ok" ? "đúng vị trí" : "trái vị trí"}` : "còn trống"}`}
                    aria-disabled={running}
                    onPointerDown={(e) => grab(e, card, s)}
                    onClick={press(() => !running && pressSlot(s))}
                  >
                    <span className="disc">{seen ? <Face card={seen} /> : need}</span>
                    {fit && <span className="mark" aria-hidden="true">{fit === "ok" ? "✓" : "!"}</span>}
                    {seen && <span className="tag" style={{ translate: tagShift(frame.spots[s], defending) }}><b>{need}</b> {shortName(seen)}</span>}
                  </button>
                );
              })}
              {frame.ball && <BallDot ball={frame.ball} />}
            </div>
          </div>
        </section>

        <section className="bench" aria-label="Danh sách cầu thủ" data-running={running || undefined}>
          <h2 hidden={Boolean(story)}>Cầu thủ</h2>
          <p className="story" role="status">{story}</p>
          <div className="bench-in" inert={running}>
          <div className="roles" role="group" aria-label="Lọc theo vị trí">
            <button aria-pressed={!role} onClick={() => setRole(null)}>Tất cả</button>
            {POSITIONS.map((p) => (
              <button key={p} aria-pressed={role === p} title={POSITION_NAME[p]} aria-label={POSITION_NAME[p]} onClick={() => setRole(role === p ? null : p)}>
                {p}
              </button>
            ))}
          </div>
          <ul>
            {cards.filter((c) => !role || c.position === role).map((c) => {
              const on = SLOTS.some((s) => lineup[s] === c.id);
              return (
                <li key={c.id}>
                  <button
                    data-on={on || undefined}
                    aria-pressed={pickedCard?.id === c.id}
                    aria-label={`${c.name}${c.variant ? ` (${c.variant})` : ""}, ${POSITION_NAME[c.position]}, chỉ số ${c.rating}${on ? ", đang trên sân" : ""}`}
                    onPointerDown={(e) => grab(e, c, SLOTS.find((s) => lineup[s] === c.id) ?? null)}
                    onClick={press(() => pressCard(c))}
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
        </section>
      </main>
      {drag && (
        <img
          className="ghost"
          src={imageUrl(drag.card.thumb)}
          alt=""
          width={480}
          height={660}
          style={{ transform: `translate(${drag.x}px, ${drag.y}px) translate(-50%, -50%) rotate(-3deg)` }}
        />
      )}
    </>
  );
}

const Face = ({ card }: { card: Card }) => <img src={imageUrl(card.thumb)} alt="" width={480} height={660} draggable={false} />;

function BallDot({ ball: { at, lift, seen } }: { ball: Ball }) {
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
function Rivals({ chosen, time, running, enabled, onHit }: { chosen: Attack | null; time: number; running: boolean; enabled: boolean; onHit: (a: Attack) => void }) {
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

/** Mặt sân, số vùng và đường chạy. */
function Lines({ paths, drawn, struck }: { paths: (Move & { hit?: [XY, XY] }) | null; drawn: number; struck: boolean }) {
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
      {paths && drawn > 0 &&
        SLOTS.map((s) => {
          const [[x1, y1], [x2, y2]] = [paths.from[s], paths.to[s]];
          const len = Math.hypot(x2 - x1, y2 - y1);
          if (len < 0.8) return null;
          const k = drawn;
          const [x, y] = [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k];
          return (
            <g key={s}>
              <path className="run" d={`M${x1} ${y1}L${x} ${y}`} />
              <circle className="was" cx={x1} cy={y1} r=".13" />
            </g>
          );
        })}
      {paths?.hit && struck && <path className="shot" d={`M${paths.hit[0]}L${paths.hit[1]}`} />}
      <path className="mesh" d="M-.35 0H9.35" />
      <path className="post" d="M-.35-.3V.3M9.35-.3V.3" />
    </svg>
  );
}
