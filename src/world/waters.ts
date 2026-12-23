import { FISHERY, PIER_LONG, ashore, from, longOf, moor } from '../core/fun';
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
/** Where a fishery goes: at the shore of water that is large enough, with dry land for the hut behind it */
export function harbour(x: number, z: number): Pick<Fun, 'x' | 'z' | 'a'> | null {
  const m = moor(x, z, PIER_LONG);
  if (!m) return null;
  let [low, high] = [Infinity, -Infinity];
  for (const u of [-2.6, 0, 1, 3])
    for (const v of [-3, -1.2]) {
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
