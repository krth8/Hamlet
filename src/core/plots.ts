import type { Pt } from './types';
import type { Span } from './size';

/** What there is in the places that are as large as one pulls them: it all follows from how wide and deep they are. */

/* ---- archery ---- */
export const RANGE: Span = {
  w: [3.2, 2, 20],
  d: [8.4, 6.4, 15],
  was: [
    [5, 9],
    [8.4, 9],
  ],
};
/** As many targets side by side as there is room for */
export function buttsIn(w: number): number[] {
  const n = Math.max(1, Math.floor((w + 0.2) / 1.7 + 1e-6)),
    step = (w + 0.2) / n;
  return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step);
}
/** Where one stands to shoot, and where the targets are */
export const rangeIn = (d: number) => ({ line: -d / 2 + 0.7, far: d / 2 - 0.5 });

/* ---- campsite ---- */
export const GROUND: Span = {
  w: [5.4, 5.4, 14],
  d: [5.4, 5.4, 14],
  was: [
    [7.6, 7.6],
    [8.4, 8.4],
  ],
};
const TENT = 1.28;
export interface Spot {
  u: number;
  v: number;
  /** which way it is out from the fire */
  a: number;
}
/** So far along the line that is `r` out from a middle `2 hx` long and `2 hz` deep. It begins in front and goes right. */
function around(r: number, hx: number, hz: number, s: number): Spot {
  const sides: [from: Pt, way: Pt, long: number, corner: Pt][] = [
    [[0, hz + r], [1, 0], hx, [hx, hz]],
    [[hx + r, hz], [0, -1], 2 * hz, [hx, -hz]],
    [[hx, -hz - r], [-1, 0], 2 * hx, [-hx, -hz]],
    [[-hx - r, -hz], [0, 1], 2 * hz, [-hx, hz]],
  ];
  for (const [i, [[u, v], [du, dv], long, [cu, cv]]] of sides.entries()) {
    const a = (i * Math.PI) / 2,
      bend = (r * Math.PI) / 2;
    if (s <= long) return { u: u + du * s, v: v + dv * s, a };
    s -= long;
    if (s <= bend) return { u: cu + Math.sin(a + s / r) * r, v: cv + Math.cos(a + s / r) * r, a: a + s / r };
    s -= bend;
  }
  return { u: s - hx, v: hz + r, a: 0 };
}
export interface Camp {
  /** the middle of the open end of each tent; the first is the one across the fire */
  tents: Spot[];
  /** the middle of each log, which lies across the way out */
  logs: Spot[];
  /** room for more than one tent, and so for a pot over the fire */
  large: boolean;
  /** where two lanterns show the way in, if it is large enough for that */
  gate?: number;
}
export function campIn(w: number, d: number): Camp {
  const r = Math.min(w, d) / 2 - TENT,
    [hx, hz] = [Math.max(0, w - d) / 2, Math.max(0, d - w) / 2],
    round = 2 * Math.PI * r + 4 * (hx + hz),
    n = Math.max(1, Math.floor(round / 2.9 + 1e-6)),
    tight = r < 2.1,
    tents: Spot[] = [];
  // from the one at the back and out to both sides
  for (let i = 0; i < n; i++) {
    const k = i % 2 ? -(i + 1) / 2 : i / 2,
      t = around(r, hx, hz, (((round / 2 + (k * round) / n) % round) + round) % round);
    // the way in is kept open, and nobody sleeps in the fire
    if (i && t.v > 0 && Math.abs(t.u) < 1.7 && Math.cos(t.a) > 0.5) continue;
    if (i && Math.hypot(t.u, t.v) < (tight ? 2.45 : 2)) continue;
    tents.push(t);
  }
  const out = Math.min(r - 0.98, 2.4),
    m = Math.floor((2 * Math.PI * out) / 1.85),
    logs: Spot[] = tight
      ? [
          { u: 1.35, v: 0.1, a: Math.PI / 2 },
          { u: -1.35, v: 0.1, a: Math.PI / 2 },
          { u: 0, v: 1.45, a: 0 },
        ]
      : Array.from({ length: m }, (_, i) => {
          const a = ((i + 0.5) / m) * Math.PI * 2;
          return { u: Math.sin(a) * out, v: Math.cos(a) * out, a };
        });
  return { tents, logs, large: tents.length > 1, gate: !tight && d >= 8.3 ? d / 2 - 0.25 : undefined };
}

/* ---- market ---- */
export const SQUARE: Span = {
  w: [8.4, 5, 22],
  d: [8, 8, 18],
  ahead: 1,
  was: [
    [8.4, 10],
    [14.4, 10],
  ],
};
/** From one row of stalls to the next, and from the hall to the first */
const [ROW, HALL] = [3.9, 2.8];
export interface Stall {
  u: number;
  v: number;
  /** 0 when it looks ahead, and half a turn when it looks back */
  a: number;
}
/** Stalls in rows before and behind a hall as long as they are, with a clock on it */
export function marketIn(w: number, d: number) {
  const [front, back] = [SQUARE.ahead! + d / 2, SQUARE.ahead! - d / 2],
    rows = d < 10 - 1e-6 ? 1 : 2 + Math.floor((d - 10) / ROW + 1e-6),
    before = Math.ceil(rows / 2),
    // what is left over makes all the ways between them wider
    more = rows < 2 ? 0 : (d - 10 - (rows - 2) * ROW) / rows,
    ahead = Array.from({ length: before }, (_, i) => front - 2.2 - i * (ROW + more)),
    behind = Array.from({ length: rows - before }, (_, i) => back + 2.2 + i * (ROW + more)),
    long = w - 1.6,
    n = Math.max(2, Math.floor(long / 1.7 + 1e-6)),
    at = (k: number) => ((k + 0.5) / n - 0.5) * long,
    m = Math.round(long / 1.7),
    stalls: Stall[] = [...ahead.map((v) => ({ v, a: 0 })), ...behind.map((v) => ({ v, a: Math.PI }))].flatMap((o) =>
      Array.from({ length: n }, (_, k) => ({ ...o, u: at(k) })),
    );
  return {
    stalls,
    hall: ahead[before - 1]! - HALL - more,
    /** where the posts of the hall stand */
    posts: Array.from({ length: m + 1 }, (_, i) => (i / m - 0.5) * long),
    /** poles at the corners, for pennants, when there is something behind the hall too */
    poles:
      rows > 1 && w > 7 ? [front - 0.5, back + 0.5].flatMap((v) => [-1, 1].map((e): Pt => [e * (w / 2 - 0.3), v])) : [],
  };
}
