import { POSITION_NAME } from "./card";
import { along, curve, lengthOf, tidy, type Man } from "./custom";
import { D, DIGGER_SPOT, guard, ready, RIVAL_SETTER, RIVALS, SETTER, type Attack } from "./defense";
import { base, clamp, ease, mix, ROTATIONS, RUN, SLOT_ROLE, SLOTS, spots, start, switched, T, type Ball, type Slot, type Spots, type XY } from "./tactics";

/*
 * Kịch bản của một lượt ở tab Tấn công và Phòng thủ. Bấm Tạm dừng thì lấy phần còn lại ra cho người xem chỉnh (`remaining`),
 * bấm Tiếp tục thì viết lại kịch bản từ giây đó (`rewrite`). Ai không bị chỉnh vẫn chạy đúng như bản gốc.
 */
type Track = { a: number; b: number; line: XY[]; /** Tự chạy tới bóng sau khi đỡ được, không vẽ ra lúc tạm dừng. */ chase?: true };
/** `k0`: bóng đã bay được bao nhiêu phần khi bị tạm dừng giữa chừng. */
type Leg = { a: number; b: number; from: XY; to: XY; h: number; k0?: number };
export type Script = {
  tracks: Record<Slot, Track[]>;
  /** Tấn công: phát, đỡ, (chuyền, đập). Phòng thủ: đỡ và chuyền của đối phương, đập, đỡ. */
  legs: Leg[];
  begin: number;
  end: number;
  lines: Record<Slot, XY[]>;
  setter: Slot;
  rival?: Attack;
  passer?: Slot;
  hitter?: Slot;
  digger?: Slot;
  edited?: true;
};

/** Phần còn lại của một người: đang đứng `at`, ghé `via` để đỡ phát rồi mới chạy `path`. */
export type Edit = { at: XY; via?: XY; path: XY[]; touched?: true };
export type Edits = Record<Slot, Edit>;
export type Jobs = { passer?: Slot; hitter?: Slot };

const each = <A,>(f: (s: Slot) => A) => Object.fromEntries(SLOTS.map((s) => [s, f(s)])) as Record<Slot, A>;
const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const above = ([x, y]: XY, d: number): XY => [x, Math.max(0.3, y - d)];
/** Nhích một chút thì không vẽ đường. */
const shownLine = (a: XY, b: XY): XY[] => (dist(a, b) < 0.8 ? [a] : [a, b]);
/** Tốc độ chạy tối đa của đường tự vẽ, m/s. */
const SPEED = 3.5;

export function attackScript(r: number): Script {
  const rot = ROTATIONS[r];
  const [from, to] = [base(r), switched(r)];
  const hands = above(rot.receive[rot.passer], 0.75);
  return {
    tracks: each((s) => [
      { a: 0, b: T.ready, line: [from[s], rot.receive[s]] },
      { a: start(rot, s), b: start(rot, s) + RUN, line: [rot.receive[s], to[s]] },
    ]),
    legs: [
      { a: T.serve, b: T.pass, from: [rot.serveX, -3.4], to: hands, h: 1 },
      { a: T.pass, b: T.set, from: hands, to: above(to.s, 0.62), h: 1 },
    ],
    begin: T.serve,
    end: T.end,
    lines: each((s) => shownLine(rot.receive[s], to[s])),
    setter: "s",
    passer: rot.passer,
  };
}

export function defenseScript(r: number, rival: Attack): Script {
  const [from, to] = [ready(r), guard(r, rival)];
  const target = DIGGER_SPOT[rival];
  const spot = SETTER[rival];
  const hit: XY = [RIVALS[rival].x, -0.35];
  const down = above(target, 0.7);
  return {
    tracks: each((s) => {
      const go: Track = { a: D.move, b: D.guard, line: [from[s], to[s]] };
      return s === "s" ? [go, { a: D.dig - 0.2, b: D.up - 0.2, line: [to[s], spot], chase: true }] : [go];
    }),
    legs: [
      { a: 0, b: D.set, from: [5.5, -3.5], to: RIVAL_SETTER, h: 0.8 },
      { a: D.set, b: D.hit, from: RIVAL_SETTER, to: hit, h: 1 },
      { a: D.hit, b: D.dig, from: hit, to: down, h: 0.15 },
      { a: D.dig, b: D.up, from: down, to: above(spot, 0.7), h: 1 },
    ],
    begin: 0,
    end: D.end,
    lines: each((s) => shownLine(from[s], to[s])),
    setter: "s",
    rival,
    digger: SLOTS.find((s) => dist(to[s], target) < 0.01),
  };
}

const part = (o: { a: number; b: number }, t: number) => (o.b > o.a ? clamp((t - o.a) / (o.b - o.a)) : 1);
function posOf(tracks: Track[], t: number): XY {
  const now = tracks.findLast((k) => k.a <= t) ?? tracks[0];
  return along(now.line, ease(part(now, t)));
}
export const spotsAt = (p: Script, t: number): Spots => spots((s) => posOf(p.tracks[s], t));

export function ballAt(p: Script, t: number): Ball | null {
  if (t < p.begin) return null;
  const leg = p.legs.find((l) => t < l.b) ?? p.legs[p.legs.length - 1];
  const q = part(leg, t);
  const k = progress(leg, t);
  return { at: mix(leg.from, leg.to, q), lift: Math.sin(Math.PI * k) * leg.h, seen: clamp((t - p.begin) * 5) };
}
const progress = (l: Leg, t: number) => (l.k0 ?? 0) + (1 - (l.k0 ?? 0)) * part(l, t);

/** Cú đập đã xảy ra thì vẽ đường bóng. */
export function shotAt(p: Script, t: number): [XY, XY] | null {
  const leg = p.rival ? p.legs[2] : p.legs[3];
  const from = p.rival ? p.legs[1].to : p.legs[2]?.to;
  return leg && t >= p.legs[p.rival ? 1 : 2].b ? [from, leg.to] : null;
}

/** Người đập bên kia luôn lao lên đúng lúc bóng tới, kể cả khi cú đập bị lùi lại chờ đội nhà chạy xong. */
export function rivalTime(p: Script, t: number) {
  const hit = p.legs[1].b;
  return t >= hit - 0.7 ? t - hit + D.hit : Math.min(t, D.hit - 0.7);
}

export function remaining(p: Script, t: number): Edits {
  return each((s) => {
    const at = posOf(p.tracks[s], t);
    const rest = p.tracks[s].filter((k) => k.b > t && !(k.chase && k.a > t));
    const last = rest.at(-1);
    if (!last) return { at, path: [] };
    let path = last.line.slice(1);
    if (last.a < t) {
      const gone = lengthOf(last.line) * ease(part(last, t));
      path = path.filter((_, i) => lengthOf(last.line.slice(0, i + 2)) > gone + 0.05);
    }
    const first = rest.length > 1 ? rest[0].line.at(-1)! : at;
    const via = dist(first, at) > 0.3 ? first : undefined;
    path = tidy([via ?? at, ...path], 0.05).slice(1);
    return lengthOf([at, ...(via ? [via] : []), ...path]) < 0.8 ? { at, path: [] } : { at, via, path };
  });
}

/** Bóng qua tay người đỡ rồi thì không đổi người đỡ được nữa; người đập cũng vậy. */
export const canPick = (p: Script, t: number) => ({ passer: !p.rival && t < p.legs[0].b, hitter: !p.rival && !(p.legs[2] && t >= p.legs[2].b) });

export function rewrite(p: Script, t: number, edits: Edits, jobs: Jobs): Script {
  if (!SLOTS.some((s) => edits[s].touched) && jobs.passer === p.passer && jobs.hitter === p.hitter) return p;
  const passing = !p.rival && t < p.legs[0].b;
  const catcher = passing && edits[jobs.passer!];
  const passAt = catcher && t >= p.legs[0].a ? Math.max(p.legs[0].b, reach(t, ballAt(p, t)!.at, above(catcher.via ?? catcher.at, 0.75))) : p.legs[0].b;
  const swapped = jobs.passer !== p.passer;
  const redo = (s: Slot) => edits[s].touched || (swapped && (s === jobs.passer || s === p.passer));
  const lines = { ...p.lines };
  const tracks = each((s): Track[] => {
    const old = p.tracks[s].filter((k) => !(k.chase && k.a > t));
    if (!redo(s)) return old;
    const e = edits[s];
    const from = e.via ?? e.at;
    const out: Track[] = [{ a: t, b: t, line: [e.at] }];
    let free = t;
    if (e.via) {
      free = Math.max(T.ready, t + dist(e.at, e.via) / SPEED);
      out[0] = { a: t, b: free, line: [e.at, e.via] };
    }
    const line = curve({ id: s, at: from, path: e.path });
    lines[s] = line;
    if (line.length > 1) {
      const a = Math.max(free, p.rival ? D.move : passing && s === jobs.passer ? passAt : T.run);
      out.push({ a, b: a + Math.max(0.8, old[old.length - 1].b - a, lengthOf(line) / SPEED), line });
    }
    return out;
  });
  const next = { ...p, tracks, lines, edited: true as const };
  return p.rival ? redefend(next, p.rival, t, SLOTS.filter(redo)) : reattack(next, t, jobs, passing, passAt);
}

/** Dừng sát lúc chạm bóng rồi kéo người đi xa thì bóng cần thêm thời gian để bay tới. */
const reach = (t: number, from: XY, to: XY) => t + dist(from, to) / 9;

/** Chặng đang bay thì bẻ hướng từ chỗ bóng đang ở; chặng chưa tới thì thay hẳn. */
function aim(p: Script, i: number, t: number, leg: Leg): Leg {
  const old = p.legs[i];
  if (!old || t < old.a || t >= old.b) return leg;
  const from = ballAt(p, t)!.at;
  return { ...leg, a: t, b: Math.max(leg.b, reach(t, from, leg.to)), from, k0: progress(old, t), h: old.h };
}
const arrive = (tracks: Track[]) => tracks[tracks.length - 1].b;
const finish = (tracks: Track[]) => tracks[tracks.length - 1].line.at(-1)!;

function reattack(p: Script, t: number, { passer, hitter }: Jobs, passing: boolean, passAt: number): Script {
  // Chuyền hai phải đỡ bước một thì người khác chuyền thay.
  const setter: Slot = !passing ? p.setter : passer !== "s" ? "s" : hitter !== "op" ? "op" : "li";
  const [l0, l1, l2, l3] = p.legs;
  const legs: Leg[] = [passing ? aim(p, 0, t, { ...l0, b: passAt, to: above(posOf(p.tracks[passer!], passAt), 0.75) }) : l0];
  const top = above(finish(p.tracks[setter]), 0.62);
  legs.push(
    t >= l1.b
      ? l2 && t >= l2.a ? l1 : { ...l1, from: top, to: top }
      : aim(p, 1, t, { ...l1, a: legs[0].b, b: Math.max(T.set, legs[0].b + 0.8, t + 0.2, arrive(p.tracks[setter]) - 0.2), from: legs[0].to, to: top }),
  );
  if (hitter && l3 && t >= l2.b) legs.push(l2, l3);
  else if (hitter) {
    const a = Math.max(legs[1].b, t);
    const self = hitter === setter;
    const to = self ? top : above(finish(p.tracks[hitter]), 0.6);
    const hit = aim(p, 2, t, { a, b: self ? a + 0.35 : Math.max(a + 1.1, arrive(p.tracks[hitter])), from: legs[1].to, to, h: self ? 0 : 0.9 });
    legs.push(hit, { a: hit.b, b: hit.b + 0.5, from: to, to: [to[0] < 4.5 ? 7 : 2, -2.6], h: 0.15 });
  }
  const last = legs[legs.length - 1].b + (hitter ? 0.5 : 1.1);
  return { ...p, legs, setter, passer, hitter, end: Math.max(T.end, last, ...SLOTS.map((s) => arrive(p.tracks[s]) + 0.1)) };
}

const REACH = 2.2;
function redefend(p: Script, rival: Attack, t: number, moved: Slot[]): Script {
  const [l0, l1, l2, l3] = p.legs;
  const latest = Math.max(...SLOTS.map((s) => arrive(p.tracks[s]) + 0.1));
  if (t >= l2.b) {
    // Bóng đã đỡ lên, chỉ còn nắn đường về tay người chuyền.
    if (!l3) return { ...p, end: Math.max(p.end, latest) };
    const top = above(finish(p.tracks[p.setter]), 0.7);
    const up = t >= l3.b ? { ...l3, from: top, to: top } : aim(p, 3, t, { ...l3, b: Math.max(l3.b, arrive(p.tracks[p.setter]) + 0.2), to: top });
    return { ...p, legs: [l0, l1, l2, up], end: Math.max(p.end, up.b + 0.9, latest) };
  }
  // Đối phương chờ người vừa được chỉnh chạy xong rồi mới đập, trừ khi họ đã lao lên.
  const hitAt = t < l1.b - 0.7 ? Math.max(l1.b, ...moved.map((s) => arrive(p.tracks[s]) + 0.1)) : l1.b;
  const hit = t >= l1.b ? l1 : aim(p, 1, t, { ...l1, b: hitAt });
  const digAt = hitAt + D.dig - D.hit;
  const target = DIGGER_SPOT[rival];
  const at = spotsAt(p, digAt);
  const digger = SLOTS.filter((s) => at[s][1] > 2 && dist(at[s], target) < REACH).sort((a, b) => dist(at[a], target) - dist(at[b], target))[0] as Slot | undefined;
  const down = digger ? above(at[digger], 0.7) : target;
  const legs = [l0, hit, aim(p, 2, t, { ...l2, a: hitAt, b: digAt, from: l1.to, to: down })];
  const dug = legs[2].b;
  if (!digger) return { ...p, legs, digger, end: Math.max(dug + 1.3, latest) };
  const setter: Slot = digger === "s" ? "op" : "s";
  const a = Math.max(t, dug - 0.2);
  const from = posOf(p.tracks[setter], a);
  const chase: Track = { a, b: a + Math.max(D.up - D.dig, dist(from, SETTER[rival]) / SPEED), line: [from, SETTER[rival]], chase: true };
  legs.push({ a: dug, b: chase.b + 0.2, from: down, to: above(SETTER[rival], 0.7), h: 1 });
  return { ...p, legs, digger, setter, tracks: { ...p.tracks, [setter]: [...p.tracks[setter], chase] }, end: Math.max(chase.b + 1.1, latest) };
}

const TOWARD: Record<Attack, string> = { right: "ra biên phải", left: "ra biên trái", middle: "vào giữa" };
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Lời kể cho bản đã chỉnh, vì lời của bản gốc không còn đúng nữa. */
export function tell(p: Script, t: number, nameOf: (s: Slot) => string | undefined) {
  const who = (s: Slot) => nameOf(s) ?? POSITION_NAME[SLOT_ROLE[s]].toLowerCase();
  const [l0, l1, l2] = p.legs;
  if (p.rival)
    return t < l0.b ? "Đối phương đỡ bóng, chuẩn bị chuyền."
      : t < l1.b ? `Bóng chuyền ${TOWARD[p.rival]}. Cả đội chạy theo bản bạn vừa chỉnh.`
      : t < l2.b ? `${RIVALS[p.rival].label.split(",")[0]} đập.`
      : p.digger ? `${capital(who(p.digger))} đỡ được, bóng lên cho ${who(p.setter)}.`
      : "Không ai đứng gần điểm rơi, bóng chạm sân.";
  return t < l0.b ? `Đối phương phát bóng, ${who(p.passer!)} đỡ bước một.`
    : t < l1.b || !p.hitter ? `Bóng lên cho ${who(p.setter)} chuyền. Cả đội chạy theo bản bạn vừa chỉnh.`
    : p.hitter === p.setter ? `${capital(who(p.hitter))} đánh luôn bóng hai.`
    : `${capital(who(p.setter))} chuyền, ${who(p.hitter)} đập.`;
}

/** Đường còn lại dưới dạng một người của tab Tuỳ chỉnh, để dùng chung cách kéo và nắn mũi tên. */
export const asMan = (id: Slot, e: Edit): Man => ({ id, at: e.path.length ? e.via ?? e.at : e.at, path: e.path });
