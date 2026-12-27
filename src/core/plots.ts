import type { Pt } from './types';
import type { Span } from './size';

/** What there is in the places that are as large as one pulls them: it all follows from how wide and deep they are. */

/* ---- archery ---- */
export const RANGE: Span = {
  w: [3.2, 2, 20],
  d: [8.4, 6.4, 15],
  was: [
    [5, 9, 0, -0.3],
    [8.4, 9, 0, -0.3],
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

/* ---- those of which there are simply more, side by side and behind each other ---- */
export interface Rows extends Span {
  /** from one to the next, at the least */
  step: Pt;
}
const rows = (w: [number, number], d: [number, number, number], step: Pt, ahead: number): Rows => ({
  w: [w[0], w[0], w[1]],
  d,
  step,
  ahead,
  was: [
    [w[0] + step[0], d[0], step[0] / 2],
    [w[0] + 2 * step[0], d[0]],
  ],
});
export const ALLEYS = rows([5.4, 20.2], [10.6, 8.8, 15], [4.9, 99], 0.3),
  FIELD = rows([8.6, 25.6], [8.6, 8.6, 17.2], [8.4, 8.4], 0),
  MILLS = rows([6.2, 21.2], [6.2, 6.2, 13.8], [7.4, 7.4], 0),
  STORES = rows([6.4, 18], [6.4, 6.4, 13.2], [5.7, 6.6], 0.3);
export interface Grid {
  /** where each of them stands */
  cells: Pt[];
  /** how much room each has around it */
  wide: number;
  deep: number;
  /** room that is left over, for something that belongs there */
  spare: Pt[];
}
/** `s` with as many as there is room for */
export function gridIn(s: Rows, w: number, d: number): Grid {
  const line = (all: number, least: number, step: number) => {
      const n = 1 + Math.floor((all - least) / step + 1e-6),
        by = n > 1 ? (all - least) / (n - 1) : all;
      return { by, at: Array.from({ length: n }, (_, i) => (n > 1 ? (i - (n - 1) / 2) * by : 0)) };
    },
    [a, b] = [s.w[0], s.step[1] > 50 ? d : s.d[0]],
    [us, vs] = [line(w, a, s.step[0]), line(d, b, s.step[1])],
    spare: Pt[] = [];
  // between two of them, or on both sides of the only one
  const [gu, gv] = [us.by - a, vs.by - b],
    sides =
      us.at.length > 1
        ? gu > 2
          ? us.at.slice(1).map((u) => u - us.by / 2)
          : []
        : gu > 1.6
          ? [-1, 1].map((e) => e * (a / 2 + gu / 4))
          : [];
  for (const u of sides) for (const v of vs.at) for (const e of [-1.4, -0.3, 0.8]) spare.push([u, v + e]);
  if (vs.at.length < 2 && gv > 1.2)
    for (const u of us.at) for (const e of [-1.4, 0, 1.4]) spare.push([u + e, -b / 2 - gv / 4]);
  return { cells: vs.at.flatMap((v) => us.at.map((u): Pt => [u, v])), wide: us.by, deep: vs.by, spare };
}
/** An alley is as long as there is room for: how much further away both its ends are than usual */
export const longer = (d: number) => (d - ALLEYS.d[0]) / 2;

/* ---- picnic ---- */
export const LAWN: Span = {
  w: [2.2, 2.2, 14],
  d: [1.8, 1.8, 11],
  was: [
    [4.8, 2, 0, 0.05],
    [4.8, 4.4, 0, -0.2],
  ],
};
/** Blankets in rows, and every third row from the back is long tables */
export function lawnIn(w: number, d: number): { blankets: Pt[]; tables: Pt[] } {
  const n = Math.max(1, Math.floor((d + 0.2) / 2.2 + 1e-6)),
    blankets: Pt[] = [],
    tables: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const v = ((i + 0.5) / n - 0.5) * d,
      set = n > 1 && w >= 3.9 && !(i % 3),
      m = Math.max(1, Math.floor((w + 0.2) / (set ? 4.3 : 2.45) + 1e-6));
    for (let k = 0; k < m; k++) (set ? tables : blankets).push([((k + 0.5) / m - 0.5) * w, v]);
  }
  return { blankets, tables };
}

/* ---- playground ---- */
export const PLAY: Span = {
  w: [5.8, 3.4, 16],
  d: [3.4, 3.4, 13],
  was: [
    [6.2, 6.4, 0, -1.5],
    [10.8, 6.4, 0, -1.5],
  ],
};
export type Toy = 'swings' | 'seesaw' | 'slide' | 'sand' | 'tree';
/** How wide each is, and what comes after what */
const TOYS: [what: Toy, wide: number][] = [
  ['swings', 3.1],
  ['seesaw', 1.7],
  ['slide', 3.7],
  ['sand', 2.2],
  ['tree', 3],
];
/** Rows of things to play with. The middle of each, on the ground. */
export function toysIn(w: number, d: number): { what: Toy; u: number; v: number }[] {
  const n = Math.max(1, Math.floor((d + 0.1) / 3.2 + 1e-6));
  let next = 0,
    treed = -9;
  return Array.from({ length: n }, (_, i) => {
    const v = (0.5 - (i + 0.5) / n) * d,
      row: (typeof TOYS)[number][] = [];
    let left = w - 0.2;
    // what does not fit here is passed over, and comes again in the next round. Trees keep apart, or they hide the rest.
    for (let skipped = 0; skipped < TOYS.length; next++) {
      const toy = TOYS[next % TOYS.length]!;
      if (toy[1] > left + 1e-6 || (toy[0] === 'tree' && i - treed < 3)) {
        skipped++;
        continue;
      }
      row.push(toy);
      if (toy[0] === 'tree') treed = i;
      left -= toy[1];
      skipped = 0;
    }
    let u = -w / 2 + 0.1;
    const gap = left / row.length;
    return row.map(([what, wide]) => {
      u += wide + gap;
      return { what, u: u - (wide + gap) / 2, v };
    });
  }).flat();
}

/* ---- herb garden ---- */
export const GARDEN: Span = {
  w: [9, 7.4, 16.4],
  d: [7.4, 7.4, 13],
  ahead: 0.3,
  was: [
    [11.7, 7.4, 1.35],
    [14.2, 7.4, 0.1],
  ],
};
/** The hut keeps to the corner at the back, and everything else is beds with paths between them */
export function gardenIn(w: number, d: number) {
  const hut: Pt = [-(w - 9) / 2, -(d - 7.4) / 2],
    beds: Box[] = [],
    lay = (u0: number, u1: number, v0: number, v1: number) => {
      const n = Math.max(1, Math.floor((u1 - u0 + 0.7) / 2.2 + 1e-6)),
        m = Math.floor((v1 - v0 + 0.7) / 1.9 + 1e-6),
        [a, b] = [(u1 - u0 + 0.7) / n, (v1 - v0 + 0.7) / m];
      for (let j = 0; j < m; j++)
        for (let i = 0; i < n; i++)
          beds.push({ u: u0 + (i + 0.5) * a - 0.35, v: v0 + (j + 0.5) * b - 0.35, w: a - 0.7, d: b - 0.7 });
    },
    [front, back] = [0.3 + d / 2 - 0.35, 0.3 - d / 2 + 0.35];
  lay(hut[0] + 1.8, w / 2 - 0.25, back, front);
  const all = beds.length;
  // on both sides of the way to the door
  if (front - hut[1] - 2.45 > 1) lay(hut[0] - 0.1, hut[0] + 1.1, hut[1] + 2.45, front);
  if (front - hut[1] - 3.3 > 1.2) lay(hut[0] - 4.1, hut[0] - 1.6, hut[1] + 3.3, front);
  // some of them are for bees, along the back
  const hives = all > 5 ? beds.splice(0, Math.floor(all / 6)) : [];
  return { hut, beds, hives, crew: Math.min(4, 1 + Math.floor((beds.length + hives.length) / 5)) };
}
interface Box {
  u: number;
  v: number;
  w: number;
  d: number;
}

/* ---- school ---- */
export const YARD: Span = {
  w: [8.6, 8.6, 21],
  d: [7.4, 7.4, 13],
  ahead: 1.2,
  was: [
    [11.3, 7.4, -1.35],
    [14, 7.4],
  ],
};
/** A room more to the left, then one to the right and so on, and a yard in front that is as deep as there is room for */
export function schoolIn(w: number, d: number) {
  const n = Math.max(0, Math.min(4, Math.floor((w - 7.9) / 3.05 + 1e-6))),
    [l, r] = [Math.ceil(n / 2), Math.floor(n / 2)],
    far = (i: number) => 4.45 + i * 3.25,
    main = ((l - r) * 3.25) / 2,
    more = (d - 7.4) / 2,
    out = w / 2 - 0.3,
    /** what else there is to do in a deep yard */
    toys: { u: number; v: number; tree: boolean }[] = [];
  if (d - 7.4 >= 2.4) {
    const m = Math.max(2, Math.floor((out * 2) / 3.2));
    for (let i = 0; i < m; i++) {
      const u = ((i + 0.5) / m - 0.5) * out * 2;
      if (Math.abs(u - main) > 1.3) toys.push({ u, v: 4.5, tree: i % 2 === 0 });
    }
  }
  return {
    main,
    back: -more,
    front: 4.6 + more,
    out,
    wings: [
      ...Array.from({ length: l }, (_, i) => ({ u: main - far(i), e: -1, last: i === l - 1 })),
      ...Array.from({ length: r }, (_, i) => ({ u: main + far(i), e: 1, last: i === r - 1 })),
    ],
    toys,
  };
}

/* ---- barracks ---- */
export const DRILL: Span = {
  w: [9.2, 7.8, 21],
  d: [7.2, 7.2, 14],
  ahead: 0.5,
  was: [
    [12, 7.2, -1.4],
    [14.8, 7.2],
  ],
};
/** The hall is as long as there is room for between the houses at its ends, and the yard has more to train at */
export function drillIn(w: number, d: number) {
  const n = w < 11.8 ? 0 : w < 14.6 ? 1 : 2,
    more = (d - 7.2) / 2,
    main = n === 1 ? 1.4 : 0,
    long = w - 2.2 - 2.8 * n,
    wings = [-1, 1].slice(0, n).map((e) => ({ u: e * (w / 2 - 1.65), e })),
    left = wings[0] ? wings[0].u + 1.35 : 0.2 - w / 2,
    right = wings[1] ? wings[1].u - 1.35 : w / 2 - 0.2,
    half = Math.min(main - left, right - main),
    first = Math.min(2.45, half - 1.45),
    us = Array.from(
      { length: 1 + Math.max(0, Math.floor((half - 1.6 - first) / 2.6 + 1e-6)) },
      (_, i) => first + i * 2.6,
    ),
    rows = Array.from({ length: 1 + Math.floor((d - 7.2) / 2.8 + 1e-6) }, (_, i) => 2 - more + i * 2.8);
  return {
    main,
    back: -more,
    front: 3.8 + more,
    long,
    left,
    right,
    wings,
    rows,
    /** people of straw */
    straw: rows.flatMap((v) =>
      us.flatMap((u): Pt[] => [
        [main - u, v],
        [main + u, v],
      ]),
    ),
    crew: Math.min(12, 4 + 2 * n + Math.max(0, Math.floor((long - 7) / 2 + 1e-6))),
  };
}

/* ---- hospital ---- */
export const WARDS: Span = { w: [10.6, 10.6, 20], d: [8.6, 8.6, 14], was: [] };
/** Three wings around a garden, which has as many beds of flowers as there is room for between them */
export function wardsIn(w: number, d: number) {
  const more = (d - 8.6) / 2,
    /** the middle of the wings at the sides, and how long they are */
    side = w / 2 - 1.7,
    deep = 4.6 + 2 * more,
    cols = 1 + Math.max(0, Math.floor((side - 1.95 - 1.6) / 2.1 + 1e-6)),
    // behind the first row, and one in front of it when there is room for that
    rows = [1.2, ...(more >= 1.5 ? [3.6] : []), ...(more >= 2.4 ? [-1.2] : [])],
    us = [-1, 1].flatMap((e) => Array.from({ length: cols }, (_, i) => e * (1.1 + i * 2.1)));
  return {
    more,
    side,
    long: w - 1,
    deep,
    /** the back wing, and the front of the garden */
    back: -2.8 - more,
    front: 2.9 + more,
    beds: rows.flatMap((v) => us.map((u): Pt => [u, v])),
    /** where those who are nearly well sit in the sun */
    rests: us.map((u): Pt => [u + Math.sign(u) * 0.8, 2.2]),
    crew: Math.min(9, 3 + Math.floor((w - 10.6 + d - 8.6) / 2.3 + 1e-6)),
  };
}

/* ---- brewery ---- */
export const BREW: Span = {
  w: [9.4, 9.4, 24],
  d: [7.4, 7.4, 13],
  ahead: 0.2,
  was: [
    [12.2, 7.4, -1.4],
    [16.4, 7.4, 0.7],
  ],
};
/** First a house where it is tapped, then more kilns, and hops where there is room between or behind */
export function brewIn(w: number, d: number) {
  const tap = w >= 12.15,
    pairs = w >= 21.25 ? 3 : w >= 16.35 ? 2 : 1,
    left = tap ? -7.5 : -4.7,
    right = 4.7 + (pairs > 1 ? 4.2 : 0) + (pairs > 2 ? 4.9 : 0),
    slack = w - (right - left),
    /** where what is drawn around the first house has its middle */
    at: Pt = [-(left + right + slack) / 2, (d - 7.4) / 2],
    deep = Math.floor((d - 7.4) / 1.25 + 1e-6),
    hops: Pt[] = [];
  for (let i = 0; i < Math.floor(slack / 1.25 + 1e-6); i++)
    for (const v of [2.6, 1.5, 0.4, -0.7, -1.8]) hops.push([right - 0.1 + i * 1.25, v]);
  const n = Math.floor((w - 1) / 1.3);
  for (let j = 0; j < deep; j++)
    for (let i = 0; i <= n; i++) hops.push([(i / n - 0.5) * (w - 1) - at[0], -3.75 - j * 1.25]);
  return { at, tap, pairs, hops, crew: 3 + (tap ? 1 : 0) + (pairs - 1) + (deep > 1 ? 1 : 0) };
}
