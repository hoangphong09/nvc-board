"use client";

import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { POSITION_NAME, type Card } from "@/lib/card";
import { ATTACKS } from "@/lib/defense";
import { ease, mix, ZONES, type XY } from "@/lib/tactics";
import {
  A, along, attackAt, bend, cast, curve, defenseAt, defenseEnd, endOf, inCourt, lengthOf, MOST, spread, tidy,
  type Actor, type Man, type Plan, type Scene, type Side,
} from "@/lib/custom";
import { BallDot, Bench, Face, Ghost, ModeBar, place, Rivals, shortName, Surface, useAnimation, VIEW, type Tab } from "./court";
import Header from "./Header";

type Plans = Partial<Record<Side, Plan>>;
type Pick = { card: string } | { man: string } | null;
type Job = "passer" | "hitter";
type Phase = "setup" | "go" | "done" | "back";
type Drag = { card: Card; x: number; y: number };

const SAVED = "nvc-tuy-chinh";
const SIDES: { value: Side; label: string }[] = [{ value: "attack", label: "Tấn công" }, { value: "defense", label: "Phòng thủ" }];
const JOBS: { value: Job; label: string; short: string }[] = [{ value: "passer", label: "Đỡ bóng", short: "Đỡ" }, { value: "hitter", label: "Đập bóng", short: "Đập" }];
const isXY = (p: unknown): p is XY => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);

function load(cards: Card[]): { side: Side; plans: Plans } {
  try {
    const old = JSON.parse(localStorage.getItem(SAVED) ?? "{}") as { side?: Side; plans?: Plans };
    const plans: Plans = {};
    for (const { value } of SIDES) {
      const p = old.plans?.[value];
      if (!p) continue;
      // Thẻ đã bị xóa thì bỏ qua.
      const men = p.men.filter((m) => cards.some((c) => c.id === m.id) && isXY(m.at) && m.path.every(isXY)).slice(0, MOST);
      plans[value] = { men, passer: p.passer, hitter: p.hitter, rival: ATTACKS.includes(p.rival) ? p.rival : "right" };
    }
    return { side: old.side === "defense" ? "defense" : "attack", plans };
  } catch {
    return { side: "attack", plans: {} };
  }
}

/** Mũi tên để kéo: chưa vẽ thì nằm cạnh cầu thủ, vẽ rồi thì nằm ở cuối đường. */
const knobAt = (m: Man, men: Man[], marked: (string | undefined)[]): XY => {
  if (!m.path.length) return [Math.min(9.1, m.at[0] + 0.66), m.at[1] - 0.6];
  // Chạy tới đúng chỗ người khác đang đứng thì lùi mũi tên lại, để người đó vẫn bấm được.
  const [x, y] = endOf(m);
  const there = men.find((o) => o !== m && Math.hypot(o.at[0] - x, o.at[1] - y) < 0.8);
  if (!there) return [x, y];
  const line = curve(m);
  return along(line, Math.max(0.5, 1 - (marked.includes(there.id) ? 1.4 : 0.85) / lengthOf(line)));
};
const heading = (m: Man) => {
  const line = curve(m);
  if (line.length < 2) return -45;
  const [a, b] = [line[Math.max(0, line.length - 3)], line[line.length - 1]];
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
};

export default function Custom({ cards, seed, onOpen }: { cards: Card[]; seed: (side: Side) => Man[]; onOpen: (m: Tab) => void }) {
  const [{ side, plans }, setAll] = useState(() => load(cards));
  const [pick, setPick] = useState<Pick>(null);
  // Đã bấm Đỡ bóng hoặc Đập bóng, đang chờ bấm vào một người.
  const [asking, setAsking] = useState<Job | null>(null);
  const [phase, setPhase] = useState<Phase>("setup");
  const [time, setTime] = useState(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [said, setSaid] = useState("");
  const [wiped, setWiped] = useState<Plan | null>(null);
  const [trace, setTrace] = useState<{ id: string; line: XY[] } | null>(null);
  const court = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const animate = useAnimation();

  const byId = (id?: string) => cards.find((c) => c.id === id);
  // Lần đầu mở thì lấy luôn đội hình đang xếp ở hai tab kia, không có thì lấy người của phía bên kia.
  const fresh = (): Man[] => {
    const men = seed(side);
    return men.length ? men : (plans[side === "attack" ? "defense" : "attack"]?.men ?? []).map((m) => ({ ...m, path: [] }));
  };
  const plan: Plan = plans[side] ?? { men: fresh(), rival: "right" };
  const { men } = plan;
  const defending = side === "defense";
  const running = phase === "go" || phase === "back";
  const editing = phase === "setup";
  const actors: Actor[] = men.map((m) => ({ ...m, name: shortName(byId(m.id)!), position: byId(m.id)!.position }));
  const sceneAt = (t: number): Scene => (defending ? defenseAt : attackAt)(plan, actors, t);
  const total = defending ? defenseEnd : A.end;
  const scene = phase === "go" || phase === "done" ? sceneAt(time) : null;
  const pickedMan = pick && "man" in pick ? men.find((m) => m.id === pick.man) : undefined;
  const pickedCard = pick && "card" in pick ? byId(pick.card) : undefined;
  const jobs: Partial<Record<Job, Actor>> = defending ? {} : cast(actors, plan);

  const store = (next: { side: Side; plans: Plans }) => {
    setAll(next);
    try {
      localStorage.setItem(SAVED, JSON.stringify(next));
    } catch {}
  };
  // Kéo thả đọc bản mới nhất, vì các hàm nghe con trỏ sống lâu hơn một lần vẽ lại.
  const latest = useRef(plan);
  latest.current = plan;
  const change = (part: Partial<Plan>) => {
    latest.current = { ...latest.current, ...part };
    store({ side, plans: { ...plans, [side]: latest.current } });
    setWiped(null);
  };
  const setMan = (id: string, f: (m: Man) => Man) => change({ men: latest.current.men.map((m) => (m.id === id ? f(m) : m)) });
  const others = (id: string) => latest.current.men.filter((m) => m.id !== id).map((m) => m.at);

  const openSide = (next: Side) => {
    if (next === side) return;
    store({ side: next, plans: { ...plans, [side]: plan } });
    setPick(null);
    setAsking(null);
    setSaid("");
    setWiped(null);
    setPhase("setup");
  };
  const wipe = () => {
    change({ men: [], passer: undefined, hitter: undefined });
    setAsking(null);
    setWiped(plan);
    setPick(null);
    setPhase("setup");
    setSaid("Đã xóa đội hình và đường chạy.");
  };

  const assign = (job: Job, id: string) => {
    change({ [job]: id });
    setAsking(null);
    setPick(null);
    setSaid(`${shortName(byId(id)!)} sẽ ${job === "passer" ? "đỡ" : "đập"} bóng.`);
  };

  const start = () => {
    setPick(null);
    setAsking(null);
    setSaid("");
    setWiped(null);
    setTime(0);
    setPhase("go");
    animate(total, setTime, () => setPhase("done"));
  };
  const rewind = () => {
    setPhase("back");
    animate(0.5, (t) => setTime(t / 0.5), () => setPhase("setup"));
  };

  const add = (card: Card, at: XY) => {
    const now = latest.current.men;
    const here = now.find((m) => m.id === card.id);
    const under = now.find((m) => m.id !== card.id && Math.hypot(m.at[0] - at[0], m.at[1] - at[1]) < 0.8);
    setPick(null);
    setSaid("");
    if (here) return move(card.id, at);
    // Thả lên người đang đứng thì thay người đó, giữ nguyên chỗ và đường chạy.
    if (under) {
      const swap = (id?: string) => (id === under.id ? card.id : id);
      const { passer, hitter } = latest.current;
      return change({ men: now.map((m) => (m === under ? { ...m, id: card.id } : m)), passer: swap(passer), hitter: swap(hitter) });
    }
    if (now.length >= MOST) return setSaid("Sân đã đủ sáu người. Thả lên một người để thay.");
    change({ men: [...now, { id: card.id, at: spread(at, others(card.id)), path: [] }] });
  };
  const move = (id: string, to: XY) =>
    setMan(id, (m) => {
      const at = spread(to, others(id));
      return { ...m, at, path: m.path.length ? bend([m.at, ...m.path], "first", at).slice(1) : [] };
    });
  const takeOut = (id: string) => {
    const { passer, hitter } = latest.current;
    change({ men: latest.current.men.filter((m) => m.id !== id), passer: passer === id ? undefined : passer, hitter: hitter === id ? undefined : hitter });
    setPick(null);
    setSaid("");
  };
  const route = (id: string, path: XY[]) => {
    setMan(id, (m) => ({ ...m, path: lengthOf([m.at, ...path]) < 0.6 ? [] : path.map(inCourt) }));
    setSaid("");
  };

  /* Mọi thao tác kéo đi qua một chỗ. Kéo dưới 6 px vẫn tính là bấm. */
  const metre = (x: number, y: number): XY => {
    const box = court.current!.getBoundingClientRect();
    return [((x - box.left) / box.width) * VIEW.width + VIEW.left, ((y - box.top) / box.height) * VIEW.height + VIEW.top];
  };
  const onOurSide = ([x, y]: XY) => x > -0.9 && x < 9.9 && y > -0.6 && y < 9.5;
  const follow = (e: ReactPointerEvent<HTMLElement>, on: { begin?: () => void; move: (at: XY, ev: PointerEvent) => void; drop: (at: XY) => void; cancel?: () => void }) => {
    dragged.current = false;
    if (running || e.button !== 0) return;
    const [x0, y0, id, el] = [e.clientX, e.clientY, e.pointerId, e.currentTarget];
    let live = false;
    const step = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (!live) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
        live = dragged.current = true;
        setAsking(null);
        if (el.isConnected) el.setPointerCapture(id);
        setPick(null);
        on.begin?.();
      }
      on.move(metre(ev.clientX, ev.clientY), ev);
    };
    const stop = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      removeEventListener("pointermove", step);
      removeEventListener("pointerup", stop);
      removeEventListener("pointercancel", stop);
      if (!live) return;
      setTimeout(() => (dragged.current = false));
      if (ev.type === "pointercancel") on.cancel?.();
      else on.drop(metre(ev.clientX, ev.clientY));
    };
    addEventListener("pointermove", step);
    addEventListener("pointerup", stop);
    addEventListener("pointercancel", stop);
  };
  const press = (f: () => void) => () => {
    if (!dragged.current) f();
  };

  const [lifted, setLifted] = useState<{ id: string; at: XY } | null>(null);
  const grabMan = (e: ReactPointerEvent<HTMLElement>, id: string) =>
    editing &&
    follow(e, {
      move: (at) => setLifted({ id, at }),
      drop: (at) => {
        setLifted(null);
        if (onOurSide(at)) move(id, at);
        else takeOut(id);
      },
      cancel: () => setLifted(null),
    });
  const grabCard = (e: ReactPointerEvent<HTMLElement>, card: Card) =>
    follow(e, {
      begin: () => setPhase("setup"),
      move: (_, ev) => setDrag({ card, x: ev.clientX, y: ev.clientY }),
      drop: (at) => {
        setDrag(null);
        if (onOurSide(at)) add(card, at);
      },
      cancel: () => setDrag(null),
    });
  const grabKnob = (e: ReactPointerEvent<HTMLElement>, man: Man) => {
    // Chưa có đường thì vẽ theo tay; có rồi thì kéo đầu mũi tên để nắn lại.
    const old = man.path;
    let line: XY[] = [man.at, ...old];
    follow(e, {
      move: (raw) => {
        const at = inCourt(raw);
        if (old.length) line = bend([man.at, ...old], "last", at);
        else {
          const last = line[line.length - 1];
          if (Math.hypot(at[0] - last[0], at[1] - last[1]) < 0.12) return;
          line = [...line, at];
        }
        setTrace({ id: man.id, line });
      },
      drop: () => {
        setTrace(null);
        route(man.id, (old.length ? line : tidy(line)).slice(1));
      },
      cancel: () => setTrace(null),
    });
  };

  const pressCourt = (e: MouseEvent) => {
    if (!editing || dragged.current || !pick || (e.target as Element).closest("button")) return;
    const at = metre(e.clientX, e.clientY);
    if (!onOurSide(at)) return;
    if (pickedCard) add(pickedCard, at);
    else if (pickedMan) {
      route(pickedMan.id, [inCourt(at)]);
      setPick(null);
    }
  };
  const pressMan = (id: string) => {
    if (phase === "done") return rewind();
    if (!editing) return;
    setSaid("");
    if (asking) return assign(asking, id);
    if (pickedCard) return add(pickedCard, men.find((m) => m.id === id)!.at);
    setPick(pickedMan?.id === id ? null : { man: id });
  };
  const pressCard = (card: Card, byKey: boolean) => {
    if (dragged.current) return;
    setAsking(null);
    if (phase === "done") setPhase("setup");
    if (pickedMan && pickedMan.id !== card.id && !men.some((m) => m.id === card.id)) return add(card, pickedMan.at);
    // Bàn phím không chỉ được chỗ trên sân, nên đặt vào vùng trống đầu tiên.
    if (byKey && !men.some((m) => m.id === card.id)) {
      const free = [1, 6, 5, 4, 3, 2].map((z) => ZONES[z]).find((z) => men.every((m) => Math.hypot(m.at[0] - z[0], m.at[1] - z[1]) > 1.1));
      return add(card, free ?? ZONES[6]);
    }
    setSaid("");
    setPick(pickedCard?.id === card.id ? null : { card: card.id });
  };
  /** Phím mũi tên: dời người, hoặc dời đầu đường chạy. */
  const nudge = (e: KeyboardEvent, go: (d: XY) => void) => {
    const d = ({ ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] } as Record<string, XY>)[e.key];
    if (!d || !editing) return;
    e.preventDefault();
    go(d);
  };

  const ends = phase === "back" ? sceneAt(total).at : null;
  const spotOf = (m: Man): XY =>
    scene ? scene.at[m.id] : ends ? mix(ends[m.id], m.at, ease(time)) : lifted?.id === m.id ? lifted.at : m.at;
  const lineOf = (m: Man) =>
    trace?.id === m.id ? trace.line
    : lifted?.id === m.id && m.path.length ? curve({ ...m, at: lifted.at, path: bend([m.at, ...m.path], "first", lifted.at).slice(1) })
    : curve(m);

  const drawn = men.some((m) => m.path.length);
  const caption =
    running ? ""
    : phase === "done" ? ""
    : asking ? `Bấm vào người sẽ ${asking === "passer" ? "đỡ" : "đập"} bóng.`
    : pickedCard ? `Bấm vào sân để đặt ${shortName(pickedCard)}.`
    : pickedMan ? "Bấm vào sân để vẽ đường chạy."
    : said ? said
    : !men.length ? "Kéo cầu\u00a0thủ vào bất\u00a0kỳ chỗ nào trên sân."
    : !drawn ? "Kéo mũi tên để vẽ đường chạy."
    : defending ? "Chọn người đập, rồi bấm Bắt đầu."
    : "Bấm Bắt đầu để xem cả đội chạy.";
  const showJobs = editing && !defending && men.length > 0;
  const action =
    showJobs || (editing && pickedMan) ? (
      <>
        {showJobs &&
          JOBS.map((j) => (
            <button
              key={j.value}
              className="job"
              data-job={j.value}
              aria-pressed={asking === j.value}
              aria-label={`${j.label}: ${jobs[j.value]?.name}. Bấm để đổi người.`}
              onClick={() => {
                if (pickedMan) return assign(j.value, pickedMan.id);
                setPick(null);
                setSaid("");
                setAsking(asking === j.value ? null : j.value);
              }}
            >
              <b>{j.label}</b>
              <span>{jobs[j.value]?.name}</span>
            </button>
          ))}
        {pickedMan && (
          <button className="job out" onClick={() => takeOut(pickedMan.id)} aria-label={`Đưa ${shortName(byId(pickedMan.id)!)} ra khỏi sân`} title="Đưa ra khỏi sân">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        )}
      </>
    ) : editing && !men.length && wiped ? <button className="serve next" onClick={() => { change(wiped); setSaid(""); }}>Hoàn tác</button> : null;

  return (
    <>
      <Header here="/chien-thuat" />
      <main className="tactics">
        <section className="play" aria-label="Sân bóng">
          <ModeBar mode="custom" running={running} wipe={men.length ? wipe : null} onOpen={onOpen} />
          <div className="rounds sides">
            {phase === "done" ? <button className="again" onClick={rewind}>Chỉnh tiếp</button> : <div role="group" aria-label="Đội nhà">
              {SIDES.map((s) => (
                <button key={s.value} aria-pressed={s.value === side} disabled={running} onClick={() => openSide(s.value)}>{s.label}</button>
              ))}
            </div>}
            <button className="start" disabled={running || !men.length} onClick={start}>{phase === "done" ? "Chạy lại" : "Bắt đầu"}</button>
          </div>

          <div className="stage">
            <div className="pitch" ref={court} data-free data-aim={Boolean(drag || pick) || undefined} data-asking={asking ?? undefined} onClick={pressCourt}>
              <Surface>
                {men.map((m) => {
                  const line = lineOf(m);
                  if (line.length < 2) return null;
                  return (
                    <g key={m.id}>
                      <path className="run" d={`M${line.join("L")}`} />
                      {!editing && <circle className="was" cx={line[0][0]} cy={line[0][1]} r=".13" />}
                    </g>
                  );
                })}
                {scene?.shot && <path className="shot" data-ours={!defending || undefined} d={`M${scene.shot[0]}L${scene.shot[1]}`} />}
              </Surface>
              <div className="call" data-phase={phase} data-mode={side}>
                <p role="status">{caption}</p>
                {action}
              </div>
              {defending && !action && (
                <Rivals
                  chosen={plan.rival}
                  time={scene ? time : 0}
                  running={phase === "go"}
                  enabled={!running}
                  onHit={(rival) => {
                    change({ rival });
                    setSaid("");
                    if (phase === "done") rewind();
                  }}
                />
              )}
              {men.map((m) => {
                const card = byId(m.id)!;
                const at = spotOf(m);
                const mine = JOBS.filter((j) => jobs[j.value]?.id === m.id);
                return (
                  <button
                    key={m.id}
                    className="spot"
                    style={place(at)}
                    data-fit="free"
                    data-job={mine.at(-1)?.value}
                    data-lifted={(lifted?.id === m.id && !onOurSide(lifted.at)) || undefined}
                    aria-pressed={pickedMan?.id === m.id}
                    aria-label={`${card.name}, ${POSITION_NAME[card.position]}${mine.map((j) => `, ${j.label.toLowerCase()}`).join("")}${m.path.length ? ", đã có đường chạy" : ""}`}
                    aria-disabled={running}
                    onPointerDown={(e) => grabMan(e, m.id)}
                    onClick={press(() => pressMan(m.id))}
                    onKeyDown={(e) => nudge(e, ([dx, dy]) => move(m.id, [m.at[0] + dx, m.at[1] + dy]))}
                  >
                    <span className="disc"><Face card={card} /></span>
                    {mine.length > 0 && <span className="does-job" aria-hidden="true">{mine.map((j) => <i key={j.value} data-job={j.value}>{j.short}</i>)}</span>}
                    <span className="tag" style={{ translate: `${-50 + 28 * Math.min(1, Math.max(0, 2 - at[0])) - 28 * Math.min(1, Math.max(0, at[0] - 7))}%` }}><b>{card.position}</b> {shortName(card)}</span>
                  </button>
                );
              })}
              {editing &&
                men.map((m) => {
                  if (lifted?.id === m.id && !m.path.length) return null;
                  const line = lineOf(m);
                  const at = trace?.id === m.id ? line[line.length - 1] : knobAt(m, men, [jobs.passer?.id, jobs.hitter?.id]);
                  const name = shortName(byId(m.id)!);
                  return (
                    <button
                      key={m.id}
                      className="knob"
                      style={place(at)}
                      data-drawn={m.path.length > 0 || trace?.id === m.id || undefined}
                      aria-label={m.path.length ? `Cuối đường chạy của ${name}: kéo để nắn, bấm để xóa` : `Kéo để vẽ đường chạy cho ${name}`}
                      title={m.path.length ? "Kéo để nắn lại, bấm để xóa" : "Kéo để vẽ đường chạy"}
                      onPointerDown={(e) => grabKnob(e, m)}
                      onClick={press(() => {
                        if (!m.path.length) return setPick({ man: m.id });
                        route(m.id, []);
                        setSaid(`Đã xóa đường chạy của ${name}.`);
                      })}
                      onKeyDown={(e) => nudge(e, ([dx, dy]) => { const [x, y] = endOf(m); route(m.id, m.path.length ? bend([m.at, ...m.path], "last", [x + dx, y + dy]).slice(1) : [[x + dx * 2, y + dy * 2]]); })}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true" style={{ rotate: `${heading(trace?.id === m.id ? { ...m, path: line.slice(1) } : m)}deg` }}>
                        <path d="M4 12h15M13 5.5 19.5 12 13 18.5" />
                      </svg>
                    </button>
                  );
                })}
              {scene?.ball && <BallDot ball={scene.ball} />}
            </div>
          </div>
        </section>

        <Bench
          cards={cards}
          running={running}
          story={scene?.story ?? ""}
          picked={pickedCard?.id}
          onCourt={(c) => men.some((m) => m.id === c.id)}
          onGrab={grabCard}
          onPress={pressCard}
        />
      </main>
      {drag && <Ghost {...drag} />}
    </>
  );
}
