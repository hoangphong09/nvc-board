import { POSITION_NAME } from "./card";
import { clamp, ease, front, mix, ROTATIONS, SLOT_ROLE, SLOTS, spots, type Ball, type Frame, type Move, type Slot, type Spots, type XY } from "./tactics";

/*
 * Phòng thủ vòng ngoài (perimeter), kiểu phổ biến nhất khi chơi 5-1: hai người chắn, người biên còn lại lùi về vạch 3 m,
 * ba người hàng sau giữ dọc biên, cuối sân và đường chéo. Cùng hệ tọa độ mét với tactics.ts, y âm là sân đối phương.
 */
export const ATTACKS = ["left", "middle", "right"] as const;
/** Đối phương đập từ phía nào, tính theo phía người xem. */
export type Attack = (typeof ATTACKS)[number];

/** Họ quay mặt về phía mình, nên chủ công của họ ở bên phải màn hình. */
export const RIVALS: Record<Attack, { x: number; role: "OP" | "MB" | "WS"; label: string }> = {
  left: { x: 1.1, role: "OP", label: "Đối chuyền đối phương, bên trái" },
  middle: { x: 4.5, role: "MB", label: "Phụ công đối phương, ở giữa" },
  right: { x: 7.9, role: "WS", label: "Chủ công đối phương, bên phải" },
};

type Job = "leftFront" | "middleFront" | "rightFront" | "leftBack" | "middleBack" | "rightBack";

/** Chuyền hai và đối chuyền luôn chéo nhau: ai ở hàng trên thì chắn bên phải, ai ở hàng dưới thì giữ góc sau bên phải. */
function jobOf(r: number, s: Slot): Job {
  const up = front(ROTATIONS[r], s);
  switch (SLOT_ROLE[s]) {
    case "WS": return up ? "leftFront" : "middleBack";
    case "MB": return "middleFront";
    case "Li": return "leftBack";
    default: return up ? "rightFront" : "rightBack";
  }
}

const READY: Record<Job, XY> = {
  leftFront: [1.6, 0.85], middleFront: [4.5, 0.85], rightFront: [7.4, 0.85],
  leftBack: [1.8, 5.6], middleBack: [4.5, 7.6], rightBack: [7.2, 5.6],
};

const GUARD: Record<Attack, Record<Job, XY>> = {
  right: {
    rightFront: [8.15, 0.75], middleFront: [6.95, 0.75], leftFront: [2.2, 3.2],
    rightBack: [8.3, 6.1], middleBack: [5.2, 8.1], leftBack: [1.3, 5.7],
  },
  left: {
    leftFront: [0.85, 0.75], middleFront: [2.05, 0.75], rightFront: [6.8, 3.2],
    leftBack: [0.7, 6.1], middleBack: [3.8, 8.1], rightBack: [7.7, 5.7],
  },
  middle: {
    middleFront: [4.5, 0.75], leftFront: [2, 2.6], rightFront: [7, 2.6],
    leftBack: [1.5, 5.3], middleBack: [4.5, 7.9], rightBack: [7.5, 5.3],
  },
};

const DIGGER: Record<Attack, Job> = { right: "leftBack", left: "middleBack", middle: "leftBack" };
/** Bóng đỡ lên thường không sát lưới như bóng bước một. */
const SETTER: XY = [5.7, 1.7];
const RIVAL_SETTER: XY = [3, -0.85];

export const ready = (r: number): Spots => spots((s) => READY[jobOf(r, s)]);
const guard = (r: number, a: Attack): Spots => spots((s) => GUARD[a][jobOf(r, s)]);

export const D = { set: 1.7, move: 2, guard: 3.6, hit: 5, dig: 5.6, up: 6.9, end: 7.8 } as const;

export function defenseAt(r: number, a: Attack, t: number): Frame {
  const [from, to] = [ready(r), guard(r, a)];
  const players = spots((s) => {
    const at = mix(from[s], to[s], ease(clamp((t - D.move) / (D.guard - D.move))));
    // Đỡ được bóng thì chuyền hai chạy tới chỗ bóng rơi.
    return s === "s" ? mix(at, [SETTER[0], SETTER[1] + 0.1], ease(clamp((t - D.dig + 0.2) / (D.up - D.dig)))) : at;
  });
  return { spots: players, ball: ballAt(r, a, t) };
}

const digSpot = (r: number, a: Attack): XY => {
  const [x, y] = GUARD[a][DIGGER[a]];
  return [x, y - 0.7];
};

function ballAt(r: number, a: Attack, t: number): Ball {
  const hit: XY = [RIVALS[a].x, -0.35];
  const legs: [end: number, from: XY, to: XY, height: number][] = [
    [D.set, [5.5, -3.5], RIVAL_SETTER, 0.8],
    [D.hit, RIVAL_SETTER, hit, 1],
    [D.dig, hit, digSpot(r, a), 0.15],
    [D.end, digSpot(r, a), [SETTER[0], SETTER[1] - 0.7], 1],
  ];
  const i = legs.findIndex(([end]) => t < end);
  const [end, from, to, height] = legs[i < 0 ? legs.length - 1 : i];
  const begin = i > 0 ? legs[i - 1][0] : i < 0 ? D.dig : 0;
  const k = clamp((t - begin) / ((end === D.end ? D.up : end) - begin));
  return { at: mix(from, to, k), lift: Math.sin(Math.PI * k) * height, seen: clamp(t * 5) };
}

/** Người đập bên kia lùi lấy đà rồi lao lên; hai người còn lại đứng yên. */
export function rivalsAt(a: Attack | null, t: number): { hitters: Record<Attack, XY>; setter: XY } {
  const hitters = Object.fromEntries(
    ATTACKS.map((k): [Attack, XY] => {
      const y = k !== a ? -1.05 : t < D.hit - 0.7 ? mix([0, -1.05], [0, -1.9], ease(clamp((t - D.set) / 1.2)))[1] : mix([0, -1.9], [0, -0.95], ease(clamp((t - D.hit + 0.7) / 0.7)))[1];
      return [k, [RIVALS[k].x, y]];
    }),
  ) as Record<Attack, XY>;
  return { hitters, setter: RIVAL_SETTER };
}

export const defenseMoves = (r: number, a: Attack): Move & { hit: [XY, XY] } => ({
  from: ready(r),
  to: guard(r, a),
  hit: [[RIVALS[a].x, -0.35], digSpot(r, a)],
});

export function explain(r: number, a: Attack, t: number) {
  const who = (job: Job) => POSITION_NAME[SLOT_ROLE[SLOTS.find((s) => jobOf(r, s) === job)!]];
  const [upRight, backRight] = [who("rightFront"), who("rightBack")];
  const low = (s: string) => s.toLowerCase();
  if (t < D.set) return "Thế thủ ban đầu: ba người sát lưới chờ chắn, ba người phía sau chờ đỡ.";
  if (t < D.guard)
    return {
      right: `${upRight} và phụ công chắn đôi bên phải. Chủ công hàng trên lùi về vạch 3 m, đỡ bóng bỏ nhỏ.`,
      left: `Chủ công và phụ công chắn đôi bên trái. ${upRight} lùi về vạch 3 m, đỡ bóng bỏ nhỏ.`,
      middle: "Phụ công chắn một mình ở giữa. Hai người biên lùi ra, đỡ bóng bỏ nhỏ.",
    }[a];
  if (t < D.dig)
    return {
      right: `${backRight} giữ dọc biên phải, chủ công hàng sau giữ cuối sân, libero đỡ đường chéo.`,
      left: `Libero giữ dọc biên trái, chủ công hàng sau giữ cuối sân, ${low(backRight)} đỡ đường chéo.`,
      middle: `Libero và ${low(backRight)} dâng lên giữ hai bên, chủ công hàng sau giữ cuối sân.`,
    }[a];
  return `${a === "left" ? "Chủ công hàng sau" : "Libero"} đỡ được, bóng lên cho chuyền hai. Đội nhà chuyển sang phản công.`;
}
