"use client";

import { useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { along, bend, curve, endOf, inCourt, lengthOf, tidy, type Man } from "@/lib/custom";
import type { XY } from "@/lib/tactics";
import { place, VIEW } from "./court";

/* Kéo cầu thủ, vẽ và nắn đường chạy: dùng chung cho tab Tuỳ chỉnh và lúc Tạm dừng ở hai tab kia. */
export type Job = "passer" | "hitter";
export const JOBS: { value: Job; label: string; short: string }[] = [{ value: "passer", label: "Đỡ bóng", short: "Đỡ" }, { value: "hitter", label: "Đập bóng", short: "Đập" }];
export type Trace = { id: string; line: XY[] };

export const onOurSide = ([x, y]: XY) => x > -0.9 && x < 9.9 && y > -0.6 && y < 9.5;

type Pull = { begin?: () => void; move: (at: XY, ev: PointerEvent) => void; drop: (at: XY) => void; cancel?: () => void };

/** Mọi thao tác kéo đi qua một chỗ. Kéo dưới 6 px vẫn tính là bấm. */
export function usePull(court: RefObject<HTMLDivElement | null>, blocked: boolean, onLive: () => void) {
  const dragged = useRef(false);
  const metre = (x: number, y: number): XY => {
    const box = court.current!.getBoundingClientRect();
    return [((x - box.left) / box.width) * VIEW.width + VIEW.left, ((y - box.top) / box.height) * VIEW.height + VIEW.top];
  };
  const follow = (e: ReactPointerEvent<HTMLElement>, on: Pull) => {
    dragged.current = false;
    if (blocked || e.button !== 0) return;
    const [x0, y0, id, el] = [e.clientX, e.clientY, e.pointerId, e.currentTarget];
    let live = false;
    const step = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (!live) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
        live = dragged.current = true;
        if (el.isConnected) el.setPointerCapture(id);
        onLive();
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
  /** Chưa có đường thì vẽ theo tay; có rồi thì kéo đầu mũi tên để nắn lại. */
  const pullRoute = (e: ReactPointerEvent<HTMLElement>, man: Man, show: (t: Trace | null) => void, done: (path: XY[]) => void) => {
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
        show({ id: man.id, line });
      },
      drop: () => {
        show(null);
        done((old.length ? line : tidy(line)).slice(1));
      },
      cancel: () => show(null),
    });
  };
  return { dragged, metre, follow, press, pullRoute };
}

/** Ngắn quá thì coi như đứng yên. */
export const cleanRoute = (at: XY, path: XY[]) => (lengthOf([at, ...path]) < 0.6 ? [] : path.map(inCourt));

/** Phím mũi tên: dời người, hoặc dời đầu đường chạy. */
export function nudge(e: KeyboardEvent, go: (d: XY) => void) {
  const d = ({ ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] } as Record<string, XY>)[e.key];
  if (!d) return;
  e.preventDefault();
  go(d);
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
const heading = (line: XY[]) => {
  if (line.length < 2) return -45;
  const [a, b] = [line[Math.max(0, line.length - 3)], line[line.length - 1]];
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
};

type KnobProps = {
  man: Man;
  /** Cả đội, để mũi tên không nằm đè lên người khác. */
  men: Man[];
  marked: (string | undefined)[];
  trace: Trace | null;
  name: string;
  onGrab: (e: ReactPointerEvent<HTMLElement>) => void;
  onPress: () => void;
  onRoute: (path: XY[]) => void;
};
export function Knob({ man, men, marked, trace, name, onGrab, onPress, onRoute }: KnobProps) {
  const tracing = trace?.id === man.id;
  const has = man.path.length > 0;
  return (
    <button
      className="knob"
      style={place(tracing ? trace.line[trace.line.length - 1] : knobAt(man, men, marked))}
      data-drawn={has || tracing || undefined}
      aria-label={has ? `Cuối đường chạy của ${name}: kéo để nắn, bấm để xóa` : `Kéo để vẽ đường chạy cho ${name}`}
      title={has ? "Kéo để nắn lại, bấm để xóa" : "Kéo để vẽ đường chạy"}
      onPointerDown={onGrab}
      onClick={onPress}
      onKeyDown={(e) => nudge(e, ([dx, dy]) => { const [x, y] = endOf(man); onRoute(has ? bend([man.at, ...man.path], "last", [x + dx, y + dy]).slice(1) : [[x + dx * 2, y + dy * 2]]); })}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" style={{ rotate: `${heading(tracing ? trace.line : curve(man))}deg` }}>
        <path d="M4 12h15M13 5.5 19.5 12 13 18.5" />
      </svg>
    </button>
  );
}

export function JobButton({ job, name, asking, onClick }: { job: (typeof JOBS)[number]; name?: string; asking: boolean; onClick: () => void }) {
  return (
    <button className="job" data-job={job.value} aria-pressed={asking} aria-label={`${job.label}: ${name ?? "chưa chọn"}. Bấm để ${name ? "đổi" : "chọn"} người.`} onClick={onClick}>
      <b>{job.label}</b>
      <span>{name ?? "Chọn người"}</span>
    </button>
  );
}

export const JobTags = ({ jobs }: { jobs: typeof JOBS }) =>
  jobs.length > 0 && <span className="does-job" aria-hidden="true">{jobs.map((j) => <i key={j.value} data-job={j.value}>{j.short}</i>)}</span>;
