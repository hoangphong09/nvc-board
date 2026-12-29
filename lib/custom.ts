import type { Position } from "./card";
import { D, flight, RIVAL_SETTER, RIVALS, SETTER, type Attack, type Leg } from "./defense";
import { clamp, ease, mix, type Ball, type XY } from "./tactics";

/*
 * Tab Tuỳ chỉnh: người xem tự đặt tối đa sáu người ở bất kỳ đâu trên nửa sân và tự vẽ đường chạy.
 * Cùng hệ tọa độ mét với tactics.ts. Bóng tự tìm người đỡ, người chuyền, người đập theo chỗ họ đứng.
 */
export type Side = "attack" | "defense";
/** `path` là các điểm phải chạy qua sau chỗ đứng `at`; rỗng là đứng yên. */
export type Man = { id: string; at: XY; path: XY[] };
/** `passer` và `hitter` là người được chọn đỡ bước một và đập; bỏ trống thì tự tìm người hợp nhất. */
export type Plan = { men: Man[]; passer?: string; hitter?: string; rival: Attack };
export type Actor = Man & { name: string; position: Position };
export const MOST = 6;

const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const inCourt = ([x, y]: XY): XY => [Math.min(8.6, Math.max(0.4, x)), Math.min(8.6, Math.max(0.7, y))];
export const endOf = (m: Man): XY => m.path.at(-1) ?? m.at;

/** Đứng sát quá thì tách ra để ai cũng còn thấy và còn bấm được. */
export function spread(p: XY, others: XY[]): XY {
  let at = inCourt(p);
  for (let i = 0; i < 12; i++) {
    const o = others.find((q) => dist(q, at) < 1.1);
    if (!o) break;
    const d = dist(o, at);
    const [ux, uy] = d > 0.05 ? [(at[0] - o[0]) / d, (at[1] - o[1]) / d] : [1, 0];
    const next = inCourt([o[0] + ux * 1.15, o[1] + uy * 1.15]);
    // Bị ép vào biên thì lách sang hướng khác.
    at = dist(next, o) < 1.1 ? inCourt([o[0] + (o[0] > 4.5 ? -1.15 : 1.15), o[1] + (i % 2 ? 1.15 : 0)]) : next;
  }
  return at;
}

/** Bớt điểm rung tay, chỉ giữ những chỗ thật sự đổi hướng. */
export function tidy(p: XY[], slack = 0.22): XY[] {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]];
  const len = dist(a, b);
  let far = 0;
  let at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = len < 0.01 ? dist(a, p[i]) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / len;
    if (d > far) [far, at] = [d, i];
  }
  return far <= slack ? [a, b] : [...tidy(p.slice(0, at + 1), slack).slice(0, -1), ...tidy(p.slice(at), slack)];
}

/** Dời một đầu đường chạy mà đầu kia giữ nguyên, các điểm giữa đi theo dần. */
export function bend(line: XY[], end: "first" | "last", to: XY): XY[] {
  const n = line.length - 1;
  const old = end === "first" ? line[0] : line[n];
  const [dx, dy] = [to[0] - old[0], to[1] - old[1]];
  return line.map(([x, y], i) => {
    const k = n ? (end === "first" ? 1 - i / n : i / n) : 1;
    return [x + dx * k, y + dy * k];
  });
}

/** Đường cong mềm đi qua mọi điểm (Catmull-Rom). */
export function curve(m: Man): XY[] {
  const p = [m.at, ...m.path];
  if (p.length < 3) return p;
  const out: XY[] = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]];
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      const at = (j: 0 | 1) =>
        0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  }
  return out;
}

export const lengthOf = (p: XY[]) => p.slice(1).reduce((sum, q, i) => sum + dist(p[i], q), 0);

export function along(p: XY[], k: number): XY {
  let left = lengthOf(p) * k;
  for (let i = 1; i < p.length; i++) {
    const d = dist(p[i - 1], p[i]);
    if (left <= d) return d ? mix(p[i - 1], p[i], left / d) : p[i];
    left -= d;
  }
  return p[p.length - 1];
}

const least = <A,>(list: A[], score: (a: A) => number) => list.reduce<A | undefined>((best, a) => (best && score(best) <= score(a) ? best : a), undefined);
const nearNet = (m: Man) => endOf(m)[1];

/** Ai đập: người được chọn, không thì người chạy tới gần lưới nhất, trừ chuyền hai. */
const hitterOf = (men: Actor[], chosen?: string) =>
  men.find((m) => m.id === chosen) ?? least(men.filter((m) => m.position !== "S" && m.position !== "Li"), nearNet) ?? least(men, nearNet);

export const A = { serve: 0.6, pass: 1.9, set: 3.2, hit: 4.4, land: 4.9, end: 5.4 } as const;
const PASS_ORDER: Position[] = ["Li", "WS", "OP", "MB", "S"];

/** Ai đỡ, ai chuyền, ai đập. Một người có thể vừa đỡ vừa đập. */
export function cast(men: Actor[], plan: Plan) {
  const hitter = hitterOf(men, plan.hitter);
  const picked = men.find((m) => m.id === plan.passer);
  const rest = men.filter((m) => m !== hitter && m !== picked);
  const setter = least(rest.filter((m) => m.position === "S"), nearNet) ?? (rest.length > (picked ? 0 : 1) ? least(rest.filter((m) => m.position !== "Li"), nearNet) : undefined);
  // Người đứng sâu đỡ bước một; ngang nhau thì ưu tiên libero rồi chủ công.
  const passer = picked ?? least(men.filter((m) => m !== setter), (m) => PASS_ORDER.indexOf(m.position) - m.at[1] * 0.8);
  return { hitter, setter, passer };
}

export type Scene = { at: Record<string, XY>; ball: Ball | null; shot: [XY, XY] | null; story: string };
const over = (t: number, from: number, to: number) => ease(clamp((t - from) / (to - from)));

export function attackAt(plan: Plan, men: Actor[], t: number): Scene {
  const { hitter, setter, passer } = cast(men, plan);
  const at = Object.fromEntries(
    men.map((m) => {
      const [from, to] = m === setter ? [0.7, 2.9] : m === passer ? [A.pass, 4.2] : m === hitter ? [1.7, 4.2] : [0.9, 3.4];
      return [m.id, along(curve(m), over(t, from, to))];
    }),
  );
  if (!hitter || !passer) return { at, ball: null, shot: null, story: "" };
  const above = ([x, y]: XY, d: number): XY => [x, Math.max(0.3, y - d)];
  const hands = above(passer.at, 0.75);
  const top = setter ? above(endOf(setter), 0.6) : ([6, 0.5] as const);
  const hit = above(endOf(hitter), 0.6);
  const land: XY = [hit[0] < 4.5 ? 7 : 2, -2.6];
  const legs: Leg[] = [
    [A.pass, [9 - passer.at[0], -3.4], hands, 1],
    [A.set, hands, top, 1],
    [A.hit, top, hit, 0.9],
    [A.land, hit, land, 0.15],
  ];
  const story =
    t < A.pass ? `Đối phương phát bóng, ${passer.name} đỡ bước một.`
    : t < A.set ? (setter ? `Bóng lên cho ${setter.name} chuyền.` : "Bóng được đưa lên sát lưới.")
    : `${setter ? `${setter.name} chuyền, ` : ""}${hitter.name} đập.`;
  return { at, ball: t < A.serve ? null : flight(legs, t, A.serve), shot: t >= A.hit ? [hit, land] : null, story };
}

/** Điểm rơi của cú đập, không phụ thuộc đội hình, nên chỗ nào bỏ trống sẽ lộ ra. */
const TARGET: Record<Attack, XY> = { right: [1.3, 5.7], left: [3.8, 8.1], middle: [1.5, 5.3] };
const REACH = 2.2;
const TOWARD: Record<Attack, string> = { right: "ra biên phải", left: "ra biên trái", middle: "vào giữa" };
export const defenseEnd = D.end;

export function defenseAt(plan: Plan, men: Actor[], t: number): Scene {
  const target = TARGET[plan.rival];
  const digger = least(men.filter((m) => endOf(m)[1] > 2 && dist(endOf(m), target) < REACH), (m) => dist(endOf(m), target));
  const setter = digger && least(men.filter((m) => m !== digger && m.position === "S"), nearNet);
  const spot = SETTER[plan.rival];
  const at = Object.fromEntries(
    men.map((m) => {
      const p = along(curve(m), over(t, D.move, D.guard));
      return [m.id, m === setter ? mix(p, spot, over(t, D.dig - 0.2, D.up - 0.2)) : p];
    }),
  );
  const hit: XY = [RIVALS[plan.rival].x, -0.35];
  const down: XY = digger ? [endOf(digger)[0], endOf(digger)[1] - 0.7] : target;
  const legs: Leg[] = [
    [D.set, [5.5, -3.5], RIVAL_SETTER, 0.8],
    [D.hit, RIVAL_SETTER, hit, 1],
    [D.dig, hit, down, 0.15],
  ];
  if (digger) legs.push([D.up, down, [spot[0], spot[1] - 0.7], 1]);
  const story =
    t < D.set ? "Đối phương đỡ bóng, chuẩn bị chuyền."
    : t < D.guard ? `Bóng chuyền ${TOWARD[plan.rival]}, ${men.some((m) => m.path.length) ? "cả đội chạy theo đường bạn vẽ" : "cả đội giữ nguyên chỗ đứng"}.`
    : t < D.dig ? `${RIVALS[plan.rival].label.split(",")[0]} đập.`
    : digger ? `${digger.name} đỡ được, bóng lên${setter ? ` cho ${setter.name}` : ""}. Đội nhà chuyển sang phản công.`
    : "Không ai đứng gần điểm rơi, bóng chạm sân.";
  return { at, ball: flight(legs, t), shot: t >= D.hit ? [hit, down] : null, story };
}
