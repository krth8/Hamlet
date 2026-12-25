import { FISHERY, PIER_LONG, ashore, from, longOf, moor, shoreBy } from '../core/fun';
import { BOATYARD, HARBOUR, QUAY, SLIPS } from '../core/trades';
import { EDGE, H, W, samp } from '../core/grid';
import type { Fun, Pt } from '../core/types';
import { st } from '../core/village';
import { outside } from '../core/terrain';

/** Water that a boat can be rowed on, in squares from the end of a pier. Each knows the one before it on the way there. */
export interface Lake {
  at: Pt[];
  before: number[];
}
const STEP = 1.4,
  WIDE = 34,
  /** a boat is no fun in a puddle: this many squares at least, and this many for two of them */
  LEAST = 48;
export const ROOMY = 110;

const level = (x: number, z: number) => Math.max(0, samp(W, x, z));
/** Deep enough all around, about as high as at home, and nothing in the way */
function open(x: number, z: number, home: number) {
  if (Math.abs(x) > EDGE - 2 || Math.abs(z) > EDGE - 2) return false;
  for (const [u, v] of [
    [0, 0],
    [0.9, 0],
    [-0.9, 0],
    [0, 0.9],
    [0, -0.9],
  ] as const) {
    const w = level(x + u, z + v);
    if (w - samp(H, x + u, z + v) < 0.22 || Math.abs(w - home) > 0.3) return false;
  }
  return true;
}
/** `quick` stops as soon as it is known to be large enough */
export function lakeAt(f: Pick<Fun, 'x' | 'z' | 'a' | 'k'>, quick = false): Lake | null {
  const start = from(f, 0, PIER_LONG + 1.3),
    home = level(...start),
    // bridges, and the jetties and piers of others
    posts = [
      ...st.bridges.flatMap((b) =>
        b.p.flatMap((p, i) => {
          const q = b.p[i + 1] ?? p,
            n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])) || 1;
          return Array.from({ length: n }, (_, k): Pt => [
            p[0] + ((q[0] - p[0]) * k) / n,
            p[1] + ((q[1] - p[1]) * k) / n,
          ]);
        }),
      ),
      ...st.fun
        .filter((o) => o !== f && ashore(o) && level(...from(o, 0, 2)) > samp(H, ...from(o, 0, 2)))
        .flatMap((o) => [1, 2.5, longOf(o)].map((v) => from(o, 0, v))),
    ].filter((p) => Math.hypot(p[0] - f.x, p[1] - f.z) < WIDE + 4),
    pier = [0, 1.5, 3, 4.5, PIER_LONG].map((v) => from(f, 0, v)),
    free = (x: number, z: number) =>
      open(x, z, home) &&
      !posts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.7) &&
      !pier.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.25);
  if (!free(...start)) return null;
  const lake: Lake = { at: [start], before: [-1] },
    seen = new Set(['0,0']),
    grid: Pt[] = [[0, 0]],
    [c, s] = [Math.cos(f.a), Math.sin(f.a)];
  for (let i = 0; i < lake.at.length; i++) {
    if (quick && lake.at.length > LEAST) return lake;
    const [gu, gv] = grid[i]!;
    for (const [u, v] of [
      [0, 1],
      [1, 0],
      [-1, 0],
      [0, -1],
    ] as const) {
      const [p, q] = [gu + u, gv + v],
        key = p + ',' + q;
      if (seen.has(key)) continue;
      seen.add(key);
      const x = start[0] + (c * p + s * q) * STEP,
        z = start[1] + (c * q - s * p) * STEP;
      if (Math.hypot(x - f.x, z - f.z) > WIDE || !free(x, z)) continue;
      lake.at.push([x, z]);
      lake.before.push(i);
      grid.push([p, q]);
    }
  }
  return lake.at.length > LEAST ? lake : null;
}
/** The way out to one of the squares, with no more corners than it needs */
export function rowTo(l: Lake, i: number): Pt[] {
  const all: Pt[] = [];
  for (let k = i; k >= 0; k = l.before[k]!) all.unshift(l.at[k]!);
  const near = (x: number, z: number) => l.at.some((p) => Math.abs(p[0] - x) + Math.abs(p[1] - z) < STEP * 1.05),
    sees = (a: Pt, b: Pt) => {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.7);
      for (let k = 1; k < n; k++)
        if (!near(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)) return false;
      return true;
    },
    way = [all[0]!];
  for (let k = 0; k < all.length - 1;) {
    let far = all.length - 1;
    while (far > k + 1 && !sees(all[k]!, all[far]!)) far--;
    way.push(all[far]!);
    k = far;
  }
  return way;
}
type Spot = Pick<Fun, 'x' | 'z' | 'a'>;
/** Is there water for the other slip of a large yard for boats? */
export const slips = (f: Spot) => [1.5, 3, 5].every((v) => deep(f, SLIPS[1]!, v, 0.12));
/** Is there water deep enough for a ship here? */
const deep = (f: Spot, u: number, v: number, least = 0.25) => {
  const p = from(f, u, v);
  return level(...p) - samp(H, ...p) >= least;
};
/** Where a mill goes with its wheel in a brook: how far the middle of the house is from the bank */
const BANK = 2.55;
export function brookBy(x: number, z: number): Spot | null {
  const by = shoreBy(x, z);
  if (!by) return null;
  const [s, c] = [Math.sin(by.out), Math.cos(by.out)],
    wet = (u: number, v: number) =>
      level(by.at[0] + s * u + c * v, by.at[1] + c * u - s * v) -
        samp(H, by.at[0] + s * u + c * v, by.at[1] + c * u - s * v) >
      0.08;
  // water that runs along the wall, and dry ground under the house
  if (![-0.6, 0, 0.6].every((v) => wet(0.55, v))) return null;
  const f = { x: by.at[0] - s * BANK, z: by.at[1] - c * BANK, a: by.out - Math.PI / 2 };
  let [low, high] = [Infinity, -Infinity];
  for (const u of [-3, -1, 1])
    for (const v of [-1.8, 0, 1.8, 2.8]) {
      const p = from(f, u, v),
        h = samp(H, ...p);
      if (h < level(...p) + 0.05 || st.houses.some((o) => outside(o, ...p) < 0.4)) return null;
      [low, high] = [Math.min(low, h), Math.max(high, h)];
    }
  return high - low > 2.2 ? null : f;
}
/** Where a fishery, a harbour or a yard for boats goes: at the shore of large water, with dry land behind it */
export function harbour(x: number, z: number, k = FISHERY): Spot | null {
  const m = moor(x, z, PIER_LONG);
  if (!m) return null;
  if (k === HARBOUR && ![-3, -1, 1, 3].every((u) => deep(m, u, QUAY.berth + 0.6))) return null;
  if (k === BOATYARD && ![1.5, 3, 5].every((v) => deep(m, 0.9, v, 0.12))) return null;
  let [low, high] = [Infinity, -Infinity];
  for (const u of k === FISHERY ? [-2.6, 0, 1, 3] : [-4, -2, 0, 2, 4])
    for (const v of k === BOATYARD ? [-5.4, -3.4, -1.4] : [-3, -1.2]) {
      const p = from(m, u, v),
        h = samp(H, ...p);
      if (h < level(...p) + 0.08 || st.houses.some((o) => outside(o, ...p) < 0.4)) return null;
      [low, high] = [Math.min(low, h), Math.max(high, h)];
    }
  if (high - low > 2.2) return null;
  // the boats lie on both sides
  for (const e of [-1.4, 1.4]) {
    const p = from(m, e, 4.6);
    if (level(...p) - samp(H, ...p) < 0.2) return null;
  }
  return lakeAt({ ...m, k: FISHERY }, true) && m;
}
