import type { Position } from "./card";

/*
 * Đội hình 5-1, chép từ video mẫu: đứng theo thứ tự xoay, dàn đội hình đỡ phát, rồi chạy về vị trí sở trường.
 * Tọa độ tính bằng mét trên nửa sân 9 x 9: x từ biên trái, y từ lưới xuống cuối sân. y âm là sân đối phương.
 */
export const SLOTS = ["ws1", "mb", "op", "ws2", "li", "s"] as const;
export type Slot = (typeof SLOTS)[number];
export type XY = readonly [x: number, y: number];
export type Spots = Record<Slot, XY>;

export const SLOT_ROLE: Record<Slot, Position> = { ws1: "WS", ws2: "WS", mb: "MB", op: "OP", li: "Li", s: "S" };

/** Tâm sáu vùng, đánh số như luật: 1 là góc phát bóng, đếm ngược chiều kim đồng hồ. */
export const ZONES: Record<number, XY> = {
  1: [7.5, 6.3], 2: [7.5, 1.6], 3: [4.5, 1.6], 4: [1.5, 1.6], 5: [1.5, 6.3], 6: [4.5, 6.3],
};

type Rotation = {
  zone: Record<Slot, number>;
  receive: Spots;
  /** Ai đỡ quả phát này trong video. */
  passer: Slot;
  serveX: number;
  ready: string;
  go: string;
};

export const ROTATIONS: Rotation[] = [
  {
    zone: { op: 4, mb: 3, ws1: 2, ws2: 5, li: 6, s: 1 },
    receive: { op: [1.2, 1], mb: [4.5, 1], ws1: [7.2, 5], ws2: [1.6, 6.3], li: [4.5, 6.3], s: [8.4, 5.9] },
    passer: "li",
    serveX: 1.4,
    ready: "Hai chủ công và libero đỡ bước một. Chuyền hai nép vào góc phải để tránh đường bóng.",
    go: "Chuyền hai chạy lên lưới. Chủ công hàng trên và đối chuyền đổi cánh cho nhau.",
  },
  {
    zone: { ws2: 4, op: 3, mb: 2, li: 5, s: 6, ws1: 1 },
    receive: { ws2: [1.8, 5.2], op: [5, 1], mb: [7.8, 1], li: [3.6, 6.4], s: [5.4, 4.6], ws1: [7.2, 6.4] },
    passer: "li",
    serveX: 7.4,
    ready: "Đỡ bước một vẫn là hai chủ công và libero. Chuyền hai nấp ngay sau đối chuyền.",
    go: "Chuyền hai lên lưới, đối chuyền sang phải, phụ công vào giữa.",
  },
  {
    zone: { mb: 4, ws2: 3, op: 2, s: 5, ws1: 6, li: 1 },
    receive: { mb: [1, 1], ws2: [2.2, 5], op: [8, 1], s: [0.8, 2.9], ws1: [4.5, 6.3], li: [7.2, 6.3] },
    passer: "ws1",
    serveX: 1.2,
    ready: "Chuyền hai nấp sau phụ công ở góc trái. Chủ công hàng trên lùi xuống đỡ bóng.",
    go: "Vòng chuyền hai chạy xa nhất, chéo cả sân lên lưới. Phụ công vào giữa, chủ công ra cánh trái.",
  },
  {
    zone: { s: 4, mb: 3, ws2: 2, ws1: 5, li: 6, op: 1 },
    receive: { s: [1.2, 1], mb: [3.8, 1], ws2: [7.2, 5], ws1: [1.6, 6.3], li: [4.5, 6.3], op: [8.4, 5.9] },
    passer: "li",
    serveX: 6.8,
    ready: "Chuyền hai đã ở hàng trên, đứng sát lưới bên trái. Đối chuyền ở hàng dưới, nép vào góc phải.",
    go: "Chuyền hai đi ngang sang phải. Hàng trên chỉ còn hai người đập, nên đối chuyền đập từ hàng sau.",
  },
  {
    zone: { ws1: 4, s: 3, mb: 2, li: 5, op: 6, ws2: 1 },
    receive: { ws1: [1.8, 5], s: [4.5, 1], mb: [7.8, 1], li: [3.4, 6.3], op: [5.6, 8], ws2: [7.4, 6.3] },
    passer: "li",
    serveX: 2.6,
    ready: "Chuyền hai chỉ cần đứng sát lưới. Đối chuyền nấp phía sau, giữa libero và chủ công.",
    go: "Chuyền hai bước sang phải một chút. Đối chuyền về góc sau bên phải.",
  },
  {
    zone: { mb: 4, ws1: 3, s: 2, op: 5, ws2: 6, li: 1 },
    receive: { mb: [1, 1], ws1: [2.2, 5], s: [7.8, 1], op: [0.8, 7.8], ws2: [4.5, 6.3], li: [7.2, 6.3] },
    passer: "ws2",
    serveX: 7.6,
    ready: "Phụ công sát lưới bên trái. Đối chuyền nấp ở góc sau bên trái.",
    go: "Chuyền hai gần như đứng yên. Đối chuyền chạy sang góc sau bên phải, libero sang trái.",
  },
];

/** Người này đang ở hàng trên hay hàng dưới. */
export const front = (r: Rotation, s: Slot) => [2, 3, 4].includes(r.zone[s]);

export const base = (r: number) => spots((s) => ZONES[ROTATIONS[r].zone[s]]);

/** Vị trí sở trường: gần như giống nhau ở cả sáu vòng, chỉ khác ai đang ở hàng trên. */
export const switched = (r: number) =>
  spots((s) => {
    const up = front(ROTATIONS[r], s);
    switch (SLOT_ROLE[s]) {
      case "S": return [6, 0.92];
      case "MB": return [4.5, 0.92];
      case "OP": return up ? [7.8, 1.4] : [7.6, 6.9];
      case "Li": return [1.8, 6.9];
      case "WS": return up ? [1.3, 1.4] : [4.5, 6.9];
    }
  });

export function spots(f: (s: Slot) => XY): Spots {
  return Object.fromEntries(SLOTS.map((s) => [s, f(s)])) as Spots;
}

/** Mốc thời gian của một lượt, tính bằng giây. */
export const T = { ready: 1.4, serve: 3.6, run: 4.1, pass: 4.9, set: 6, end: 7.1 } as const;
const RUN = 2.1;

export const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (v: number) => (v < 0.5 ? 2 * v * v : 1 - (2 - 2 * v) ** 2 / 2);
export const mix = (a: XY, b: XY, k: number): XY => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
export const between = (a: Spots, b: Spots, k: number) => spots((s) => mix(a[s], b[s], ease(clamp(k))));

/** Người đỡ bóng chờ chạm bóng xong mới chạy, những người khác chạy ngay sau khi bóng rời tay. */
const start = (r: Rotation, s: Slot) => (s === r.passer ? T.pass : T.run);

export type Ball = { at: XY; lift: number; seen: number };
export type Frame = { spots: Spots; ball: Ball | null };
export type Move = { from: Spots; to: Spots };

export function frameAt(r: number, t: number): Frame {
  const rot = ROTATIONS[r];
  const [from, to] = [base(r), switched(r)];
  const players = spots((s) =>
    t < T.serve
      ? mix(from[s], rot.receive[s], ease(clamp(t / T.ready)))
      : mix(rot.receive[s], to[s], ease(clamp((t - start(rot, s)) / RUN))),
  );
  return { spots: players, ball: ballAt(rot, t) };
}

function ballAt(rot: Rotation, t: number): Ball | null {
  if (t < T.serve) return null;
  const [px, py] = rot.receive[rot.passer];
  const hands: XY = [px, py - 0.75];
  const setter: XY = [6, 0.3];
  if (t < T.pass) {
    const k = (t - T.serve) / (T.pass - T.serve);
    return { at: mix([rot.serveX, -3.4], hands, k), lift: Math.sin(Math.PI * k), seen: clamp(k * 8) };
  }
  const k = clamp((t - T.pass) / (T.set - T.pass));
  return { at: mix(hands, setter, k), lift: Math.sin(Math.PI * k), seen: 1 };
}

export const moves = (r: number): Move => ({ from: ROTATIONS[r].receive, to: switched(r) });

/** Độ dài đường chạy đã vẽ ra, từ 0 tới 1. */
export const trail = (t: number) => clamp((t - T.serve) / 0.6);
