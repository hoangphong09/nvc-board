"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { POSITION_NAME, type Card } from "@/lib/card";
import { base, between, clamp, ease, mix, ROTATIONS, SLOT_ROLE, SLOTS, swapsMiddle, T, trail, type Frame, type Slot, type XY } from "@/lib/tactics";
import { D, explain, ready, type Attack } from "@/lib/defense";
import { along, bend, curve, inCourt, spread } from "@/lib/custom";
import {
  asMan, attackScript, ballAt, canPick, defenseScript, remaining, rewrite, rivalTime, shotAt, spotsAt, tell,
  type Edit, type Edits, type Jobs, type Script,
} from "@/lib/play";
import { BallDot, Bench, Face, Ghost, IconButton, ModeBar, MODES, PanelToggle, place, Rivals, shortName, Surface, useAnimation, usePanel, VIEW, type Mode, type Tab } from "./court";
import Custom from "./Custom";
import Header from "./Header";
import { cleanRoute, JobButton, JOBS, JobTags, Knob, nudge, usePull, type Job, type Trace } from "./routes";

type Lineup = Partial<Record<Slot, string>>;
type Pick = { card: string } | { slot: Slot } | null;
type Phase = "setup" | "ready" | "go" | "paused" | "done";
/** Phụ công vừa xoay xuống hàng dưới, đang nhường chỗ cho libero rồi ra khỏi sân. */
type Leaving = { card: string; at: XY; seen: number };
type Drag = { card: Card; from: Slot | null; x: number; y: number; over: Slot | null; inside: boolean };

const SAVED = "nvc-doi-hinh";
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
  const [mode, setMode] = useState<Mode>("attack");
  const [rival, setRival] = useState<Attack | null>(null);
  const [rotation, setRotation] = useState(0);
  const [phase, setPhase] = useState<Phase>("setup");
  const [time, setTime] = useState(0);
  const [frame, setFrame] = useState<Frame>(() => ({ spots: base(0), ball: null }));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [said, setSaid] = useState("");
  const [wiped, setWiped] = useState<Lineup | null>(null);
  // Kịch bản đang chạy, và phần đang được chỉnh khi tạm dừng.
  const [script, setScript] = useState<Script | null>(null);
  const [edits, setEdits] = useState<Edits | null>(null);
  const [jobs, setJobs] = useState<Jobs>({});
  const [asking, setAsking] = useState<Job | null>(null);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [lifted, setLifted] = useState<{ slot: Slot; at: XY } | null>(null);
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  /** Phụ công vừa ra sân, khi ô phụ công hàng trên còn chờ người mới. */
  const [relieved, setRelieved] = useState<string | null>(null);
  const animate = useAnimation();
  const panel = usePanel();
  const court = useRef<HTMLDivElement>(null);

  const byId = (id?: string) => cards.find((c) => c.id === id);
  const nameOf = (s: Slot) => byId(lineup[s]) && shortName(byId(lineup[s])!);
  const defending = mode === "defense";
  const running = phase === "ready" || phase === "go";
  const paused = phase === "paused" && edits !== null && script !== null;
  // Bản sẽ chạy nếu bấm Tiếp tục ngay bây giờ.
  const draft = paused ? rewrite(script, time, edits, jobs) : script;
  const shown: Frame = paused
    ? { spots: Object.fromEntries(SLOTS.map((s) => [s, lifted?.slot === s ? lifted.at : edits[s].at])) as Frame["spots"], ball: ballAt(draft!, time) }
    : frame;
  const filled = SLOTS.some((s) => lineup[s]);

  // Đội hình được nhớ trong trình duyệt; thẻ đã bị xóa thì bỏ qua.
  useEffect(() => {
    try {
      const old = JSON.parse(localStorage.getItem(SAVED) ?? "{}") as Lineup;
      setLineup(Object.fromEntries(SLOTS.filter((s) => cards.some((c) => c.id === old[s])).map((s) => [s, old[s]])));
    } catch {}
    const tab = new URLSearchParams(location.search).get("tab");
    const open = MODES.find((m) => m.tab && m.tab === tab)?.value;
    if (open) setMode(open);
    if (open === "defense") setFrame({ spots: ready(0), ball: null });
  }, [cards]);
  const change = (next: Lineup) => {
    setLineup(next);
    if (next.mb) setRelieved(null);
    setWiped(null);
    try {
      localStorage.setItem(SAVED, JSON.stringify(next));
    } catch {}
  };

  const dropEdits = () => {
    setEdits(null);
    setAsking(null);
    setTrace(null);
    setLifted(null);
    setLeaving(null);
  };

  const goTo = (r: number, m = mode) => {
    const [from, to] = [shown.spots, m === "defense" ? ready(r) : base(r)];
    setRotation(r);
    setMode(m);
    setRival(null);
    setPhase("setup");
    setTime(0);
    setSaid("");
    dropEdits();
    setScript(null);
    const settle = () => animate(0.8, (t) => setFrame({ spots: between(from, to, t / 0.8), ball: null }));
    if (!swapsMiddle(rotation, r)) return settle();

    // Chưa ai vào thay mà đã quay lại nửa vòng của người vừa ra thì người đó trở lại ô cũ.
    if (!lineup.mb && relieved && byId(relieved) && !SLOTS.some((s) => lineup[s] === relieved)) {
      change({ ...lineup, mb: relieved });
      return settle();
    }
    const out = lineup.mb;
    if (out) {
      const next = { ...lineup };
      delete next.mb;
      change(next);
      setRelieved(out);
    }
    // Xoay đúng luật trước: phụ công xuống hàng dưới, libero lên hàng trên. Rồi libero đổi xuống, để trống ô phụ công.
    const side: XY = [to.li[0] > 4.5 ? 9.7 : -0.7, to.li[1] + 0.5];
    animate(
      2,
      (t) => {
        const down = ease(clamp((t - 1.1) / 0.9));
        const turned = between(from, { ...to, li: to.mb }, t / 0.8);
        setFrame({ spots: { ...turned, mb: to.mb, li: mix(turned.li, to.li, down) }, ball: null });
        if (out) setLeaving({ card: out, at: down ? mix(to.li, side, down) : mix(from.mb, to.li, ease(clamp(t / 0.8))), seen: 1 - down });
      },
      () => setLeaving(null),
    );
  };

  const wipe = () => {
    const old = lineup;
    change({});
    setRelieved(null);
    setPick(null);
    goTo(rotation);
    setWiped(old);
    setSaid("Đã xóa đội hình.");
  };

  const openTab = (m: Tab) => {
    if (m.value === mode) return;
    setPick(null);
    goTo(rotation, m.value);
    history.replaceState(null, "", m.tab ? `?tab=${m.tab}` : location.pathname);
  };

  const play = (next: Script, from = 0) => {
    const goAt = next.rival ? D.set : T.serve;
    setPick(null);
    setSaid("");
    setWiped(null);
    dropEdits();
    setScript(next);
    setPhase(from >= goAt ? "go" : "ready");
    animate(
      next.end - from,
      (passed) => {
        const t = from + passed;
        setTime(t);
        setFrame({ spots: spotsAt(next, t), ball: ballAt(next, t) });
        if (t >= goAt) setPhase("go");
      },
      () => setPhase("done"),
    );
  };
  // Giao lại hay chọn người đập khác luôn lấy bản gốc, nên những gì đã chỉnh tự mất.
  const serve = () => play(attackScript(rotation));
  const defend = (a: Attack) => {
    setRival(a);
    play(defenseScript(rotation, a));
  };

  const pause = () => {
    if (!script) return;
    animate(0, () => {});
    setEdits(remaining(script, time));
    setJobs({ passer: script.passer, hitter: script.hitter });
    setPhase("paused");
  };
  const edit = (slot: Slot, f: (e: Edit) => Partial<Edit>) => {
    setSaid("");
    setEdits((all) => all && { ...all, [slot]: { ...all[slot], ...f(all[slot]), touched: true } });
  };
  /** Kéo người đi chỗ khác thì đường chạy còn lại nối từ chỗ mới. */
  const shift = (e: Edit, at: XY) => ({ at, via: undefined, path: e.path.length ? bend([e.via ?? e.at, ...e.path], "first", at).slice(1) : [] });
  const move = (slot: Slot, to: XY) => {
    const at = spread(to, SLOTS.filter((s) => s !== slot).map((s) => edits![s].at));
    edit(slot, (e) => shift(e, at));
  };
  const route = (slot: Slot, path: XY[]) =>
    edit(slot, (e) => {
      const next = cleanRoute(asMan(slot, e).at, path);
      return { path: next, via: next.length ? e.via : undefined };
    });
  const assign = (job: Job, slot: Slot) => {
    setJobs((j) => ({ ...j, [job]: slot }));
    setAsking(null);
    setPick(null);
    setSaid(`${nameOf(slot) ?? POSITION_NAME[SLOT_ROLE[slot]]} sẽ ${job === "passer" ? "đỡ" : "đập"} bóng.`);
  };
  const { metre, follow, press: pressPaused, pullRoute, dragged: pulled } = usePull(court, !paused, () => {
    setAsking(null);
    setPick(null);
  });
  const grabSpot = (e: ReactPointerEvent<HTMLElement>, slot: Slot) =>
    follow(e, {
      move: (at) => setLifted({ slot, at: inCourt(at) }),
      drop: (at) => {
        setLifted(null);
        move(slot, at);
      },
      cancel: () => setLifted(null),
    });
  const pressPausedSpot = (slot: Slot) => {
    setSaid("");
    if (asking) return assign(asking, slot);
    setPick(pick && "slot" in pick && pick.slot === slot ? null : { slot });
  };
  const pressCourt = (e: MouseEvent) => {
    if (!paused || pulled.current || !pick || !("slot" in pick) || (e.target as Element).closest("button")) return;
    const at = metre(e.clientX, e.clientY);
    if (at[1] < -0.6) return;
    route(pick.slot, [inCourt(at)]);
    setPick(null);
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
    if (!pick) {
      // Ô trống thì bước tiếp theo là chọn người, nên mở lại danh sách nếu đang ẩn.
      if (!lineup[slot]) panel.set(true);
      return setPick({ slot });
    }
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
    if (!card || running || paused || e.button !== 0) return;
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

  if (mode === "custom")
    return <Custom panel={panel} cards={cards} seed={(side) => { const at = side === "defense" ? ready(rotation) : base(rotation); return SLOTS.flatMap((s) => (lineup[s] ? [{ id: lineup[s], at: at[s], path: [] }] : [])); }} onOpen={openTab} />;

  const rot = ROTATIONS[rotation];
  const pickedSlot = pick && "slot" in pick ? pick.slot : null;
  const pickedCard = pick && "card" in pick ? byId(pick.card) : undefined;
  const live = phase === "go" || phase === "done";
  const start = panel.open ? "Kéo cầu thủ vào một ô trên sân để bắt đầu." : "Bấm một ô trên sân để chọn cầu thủ.";
  const vacant = relieved !== null && !lineup.mb && !running && !paused;
  const gone = byId(relieved ?? undefined);
  const caption =
    paused ?
      asking ? `Bấm vào người sẽ ${asking === "passer" ? "đỡ" : "đập"} bóng.`
      : pickedSlot ? `Bấm vào sân để vẽ đường chạy cho ${nameOf(pickedSlot) ?? POSITION_NAME[SLOT_ROLE[pickedSlot]].toLowerCase()}.`
      : said || "Đang tạm dừng. Kéo cầu thủ để đổi chỗ, kéo mũi tên để vẽ đường chạy."
    : script?.edited && (running || phase === "done") && !(phase === "done" && defending) ? (defending ? "" : tell(script, time, nameOf))
    : defending && running ? ""
    : phase === "ready" ? rot.ready
    : live && !defending ? rot.go
    : pickedCard ? `Chọn một ô trên sân cho ${pickedCard.name}.`
    : pickedSlot && lineup[pickedSlot] ? `Chọn ô khác để đổi chỗ ${byId(lineup[pickedSlot])!.name}, hoặc chọn người thay.`
    : pickedSlot ? `Chọn cầu thủ cho ô ${POSITION_NAME[SLOT_ROLE[pickedSlot]].toLowerCase()}.`
    : vacant && phase !== "done" ? defending ? "Hàng trên đang thiếu một phụ công." : `${nameOf("li") ?? "Libero"} xuống hàng dưới${gone ? ` thay ${shortName(gone)}` : ""}. Hãy đưa một phụ công mới vào ô đang trống ở hàng trên.`
    : defending && phase === "done" && !said ? "Bấm người khác để xem tiếp."
    : said && !(defending && filled) ? said
    : defending ? (filled ? "Bấm một người để xem họ tấn công." : start)
    : (filled ? "Bấm Giao bóng để xem cả đội di chuyển." : start);

  // Tab Tấn công: chú thích và nút nằm ở đầu cột bên phải. Trên điện thoại chỉ lúc đang chạy mới đưa xuống dưới.
  const story =
    !defending || paused ? caption
    : !rival || phase === "setup" ? ""
    : script?.edited ? tell(script, time, nameOf)
    : explain(rotation, rival, time);

  // Nút đi kèm chú thích. Ở tab Phòng thủ, khi không có nút nào thì hiện ba người đập để bấm chọn.
  const action =
    running ? <IconButton icon="pause" onClick={pause}>Tạm dừng</IconButton>
    : paused ? (
      <>
        <IconButton icon="play" onClick={() => play(draft!, time)}>Tiếp tục</IconButton>
        <IconButton icon="again" quiet onClick={() => (defending ? defend(rival!) : serve())}>{defending ? "Chạy lại" : "Giao lại"}</IconButton>
      </>
    ) : phase === "done" && !defending && !pick ? (
      <>
        <button className="serve" onClick={serve}>Giao <span>bóng </span>lại</button>
        <button className="serve next" onClick={() => goTo((rotation + 1) % 6)}><span>Sang </span>vòng {((rotation + 1) % 6) + 1}</button>
      </>
    ) : pickedSlot && lineup[pickedSlot] ? <button className="serve next" onClick={() => takeOut(pickedSlot)}>Đưa ra khỏi sân</button>
    : filled ? !defending && <button className="serve" onClick={serve}>Giao bóng</button>
    : wiped && <button className="serve next" onClick={() => { change(wiped); setSaid(""); }}>Hoàn tác</button>;
  const benchAction = running || paused || !defending ? action : null;
  const can = paused ? canPick(script, time) : null;
  const before = time < T.serve;
  const men = paused ? SLOTS.map((s) => asMan(s, edits[s])) : [];
  /** Đường còn phải chạy của một người lúc tạm dừng, cong theo tay khi đang kéo. */
  const lineOf = (s: Slot): XY[] => {
    if (trace?.id === s) return edits![s].via ? [edits![s].at, ...trace.line] : trace.line;
    const e = lifted?.slot === s ? { ...edits![s], ...shift(edits![s], lifted.at) } : edits![s];
    const line = curve(asMan(s, e));
    return e.via && e.path.length ? [e.at, ...line] : line;
  };
  const lines =
    paused ? SLOTS.map(lineOf)
    : script && (live || script.edited) ? SLOTS.map((s) => script.lines[s])
    : null;
  const drawn = paused || script?.edited ? 1 : defending ? Math.min(1, Math.max(0, (time - D.set) / 0.8)) : trail(time);

  return (
    <>
      <Header here="/chien-thuat" />
      <main className="tactics" data-wide={!panel.open || undefined}>
        <section className="play" aria-label="Sân bóng">
          <ModeBar mode={mode} running={running} wipe={filled ? wipe : null} onOpen={openTab} />
          <div className="rounds" role="group" aria-label="Vòng xoay">
            <span>Vòng</span>
            {ROTATIONS.map((_, r) => (
              <button key={r} aria-label={`Vòng ${r + 1}`} aria-pressed={r === rotation} disabled={running} onClick={() => goTo(r)}>
                {r + 1}
              </button>
            ))}
            <PanelToggle panel={panel} />
          </div>

          <div className="stage">
            <div className="pitch" ref={court} data-aim={Boolean(drag || pick) || undefined} data-asking={asking ?? undefined} onClick={pressCourt}>
              <Surface><Paths lines={lines} drawn={drawn} shot={script && phase !== "setup" ? shotAt(draft!, time) : null} ours={!defending} /></Surface>
              {/* Nửa sân đối phương để trống, nên lời nhắc và nút của tab Phòng thủ nằm ở đó (trên điện thoại thì cả hai tab). */}
              <div className="call" data-phase={phase} data-mode={mode}>
                {paused ? !defending && JOBS.map((j) => can?.[j.value] && (
                  <JobButton
                    key={j.value}
                    job={j}
                    name={jobs[j.value] && (nameOf(jobs[j.value]!) ?? SLOT_ROLE[jobs[j.value]!])}
                    asking={asking === j.value}
                    onClick={() => {
                      if (pickedSlot) return assign(j.value, pickedSlot);
                      setSaid("");
                      setAsking(asking === j.value ? null : j.value);
                    }}
                  />
                )) : <><p role="status">{caption}</p>{!running && action}</>}
              </div>
              {defending && (running || paused || !action) && <Rivals chosen={running || paused ? rival : null} time={running || paused ? rivalTime(draft!, time) : 0} running={running || paused} enabled={filled && !running && !paused && !pick} onHit={defend} />}
              {SLOTS.map((s) => {
                const card = byId(lineup[s]);
                const seen = drag?.over === s ? drag.card : card;
                const need = SLOT_ROLE[s];
                const fit = seen ? (seen.position === need ? "ok" : "bad") : undefined;
                // Hai người đứng sát nhau thì đưa bảng tên lên trên cho khỏi che.
                const [x, y] = rot.receive[s];
                const crowded = SLOTS.some((o) => Math.abs(rot.receive[o][0] - x) < 1.9 && rot.receive[o][1] > y && rot.receive[o][1] - y < 1.5);
                const tagUp = !defending && (((phase === "ready" || (paused && before)) && crowded) || ((live || (paused && !before)) && need === "MB"));
                const receiving = !defending && phase === "ready" && time > T.ready * 0.6 && ["WS", "Li"].includes(need);
                // Nhãn Đỡ, Đập chỉ hiện khi đang chỉnh, hoặc khi người xem đã tự chọn người đập.
                const mine = defending ? [] : JOBS.filter((j) => (paused ? can?.[j.value] && jobs[j.value] === s : script?.edited && j.value === "hitter" && script.hitter === s));
                return (
                  <button
                    key={s}
                    className="spot"
                    style={place(shown.spots[s])}
                    data-job={mine.at(-1)?.value}
                    data-fit={fit}
                    data-over={drag?.over === s || undefined}
                    data-lifted={drag?.from === s || undefined}
                    data-receiving={receiving || undefined}
                    data-up={tagUp || undefined}
                    data-low={(defending && need === "MB") || undefined}
                    aria-pressed={pickedSlot === s}
                    aria-label={`Vùng ${rot.zone[s]}, ô ${POSITION_NAME[need]}: ${card ? `${card.name}, ${fit === "ok" ? "đúng vị trí" : "trái vị trí"}` : "còn trống"}`}
                    aria-disabled={running}
                    onPointerDown={(e) => (paused ? grabSpot(e, s) : grab(e, card, s))}
                    onClick={paused ? pressPaused(() => pressPausedSpot(s)) : press(() => !running && pressSlot(s))}
                    onKeyDown={(e) => paused && nudge(e, ([dx, dy]) => move(s, [edits[s].at[0] + dx, edits[s].at[1] + dy]))}
                  >
                    <span className="disc">{seen ? <Face card={seen} /> : need}</span>
                    {fit && !paused && <span className="mark" aria-hidden="true">{fit === "ok" ? "✓" : "!"}</span>}
                    <JobTags jobs={mine} />
                    {seen && <span className="tag" style={{ translate: tagShift(shown.spots[s], defending) }}><b>{need}</b> {shortName(seen)}</span>}
                  </button>
                );
              })}
              {leaving && byId(leaving.card) && (
                <span className="spot leaving" data-fit={byId(leaving.card)!.position === "MB" ? "ok" : "bad"} style={{ ...place(leaving.at), opacity: leaving.seen }} aria-hidden="true">
                  <span className="disc"><Face card={byId(leaving.card)!} /></span>
                  <span className="tag" style={{ translate: tagShift(leaving.at, false) }}><b>MB</b> {shortName(byId(leaving.card)!)}</span>
                </span>
              )}
              {vacant && phase !== "done" && !leaving && !drag && pickedSlot !== "mb" && (
                <button className="swap" style={place([Math.max(2, Math.min(7, shown.spots.mb[0])), shown.spots.mb[1] + (defending ? 1.45 : 1)])} data-side={shown.spots.mb[0] < 2 ? "left" : shown.spots.mb[0] > 7 ? "right" : undefined} onClick={press(() => pressSlot("mb"))}>
                  Thay MB mới vào đây
                </button>
              )}
              {paused &&
                men.map((m, i) => {
                  const s = SLOTS[i];
                  if (lifted?.slot === s) return null;
                  return (
                    <Knob
                      key={s}
                      man={m}
                      men={men}
                      marked={[jobs.hitter]}
                      trace={trace}
                      name={nameOf(s) ?? POSITION_NAME[SLOT_ROLE[s]].toLowerCase()}
                      onGrab={(e) => pullRoute(e, m, setTrace, (path) => route(s, path))}
                      onPress={pressPaused(() => (m.path.length ? route(s, []) : setPick({ slot: s })))}
                      onRoute={(path) => route(s, path)}
                    />
                  );
                })}
              {shown.ball && <BallDot ball={shown.ball} />}
            </div>
          </div>
        </section>

        <Bench
          panel={panel}
          cards={cards}
          running={running || paused}
          story={story}
          action={benchAction}
          picked={pickedCard?.id}
          onCourt={(c) => SLOTS.some((s) => lineup[s] === c.id)}
          onGrab={(e, c) => grab(e, c, SLOTS.find((s) => lineup[s] === c.id) ?? null)}
          onPress={(c) => press(() => pressCard(c))()}
        />
      </main>
      {drag && <Ghost {...drag} />}
    </>
  );
}

/** Đường chạy nét đứt và cú đập. */
function Paths({ lines, drawn, shot, ours }: { lines: XY[][] | null; drawn: number; shot: [XY, XY] | null; ours: boolean }) {
  return (
    <>
      {drawn > 0 &&
        lines?.map((line, i) => {
          const a = line[0];
          if (line.length < 2) return null;
          return (
            <g key={SLOTS[i]}>
              <path className="run" d={`M${(drawn < 1 ? [a, along(line, drawn)] : line).join("L")}`} />
              <circle className="was" cx={a[0]} cy={a[1]} r=".13" />
            </g>
          );
        })}
      {shot && <path className="shot" data-ours={ours || undefined} d={`M${shot[0]}L${shot[1]}`} />}
    </>
  );
}
