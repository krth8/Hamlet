import { ashore, from, isBuilt, landOf } from '../core/fun';
import { altered } from '../core/size';
import { TRADES } from '../core/trades';
import { outside } from '../core/terrain';
import type { Fun, Pt } from '../core/types';
import { st } from '../core/village';
import { clear, fenced, housesBy, wet } from './roads';

/**
 * How to get about in the yard of a mill, a mine or a market, between all that stands there. The net of paths knows only
 * straight lines from a path, so what is behind a corner is looked for here, on a fine grid of the yard itself.
 */
const CELL = 0.3,
  /** room to walk around it */
  RIM = 1.3;
interface Yard {
  f: Fun;
  /** corner of the grid, and how many cells it has each way */
  u: number;
  v: number;
  n: number;
  m: number;
  /** whether one can stand there: 0 when nobody has asked yet */
  open: Uint8Array;
}
let yards: Yard[] = [];
/** The village has changed */
export function forgetAbout() {
  yards = st.fun.flatMap((f) => {
    // on the grass one goes straight there, but for where there is much to go around
    if (!TRADES[f.k ?? 0] && (!altered(f) || isBuilt(f) || ashore(f))) return [];
    const land = landOf(f),
      [w, d, ahead, side = 0] = land.length === 1 ? [land[0] * 2, land[0] * 2, 0] : land,
      front = ashore(f) ? 2.9 : ahead + d / 2 + RIM,
      back = ahead - d / 2 - RIM;
    const n = Math.ceil((w + RIM * 2) / CELL),
      m = Math.ceil((front - back) / CELL);
    return [{ f, u: side - w / 2 - RIM, v: back, n, m, open: new Uint8Array(n * m) }];
  });
}
const place = (y: Yard, i: number): Pt =>
  from(y.f, y.u + ((i % y.n) + 0.5) * CELL, y.v + (Math.floor(i / y.n) + 0.5) * CELL);
function open(y: Yard, i: number) {
  if (!y.open[i]) {
    const [x, z] = place(y, i);
    y.open[i] = wet(x, z) || fenced(x, z) || housesBy(x, z).some((h) => outside(h, x, z) < 0.15) ? 1 : 2;
  }
  return y.open[i] === 2;
}
/** The cell of a point, or the nearest open one beside it. -1 when it is not in the yard at all. */
function cell(y: Yard, [x, z]: Pt) {
  const [c, s] = [Math.cos(y.f.a), Math.sin(y.f.a)],
    [p, q] = [x - y.f.x, z - y.f.z],
    i = Math.floor((p * c - q * s - y.u) / CELL),
    j = Math.floor((p * s + q * c - y.v) / CELL);
  if (i < 0 || j < 0 || i >= y.n || j >= y.m) return -1;
  let [best, near] = [-1, Infinity];
  for (let b = -3; b <= 3; b++)
    for (let a = -3; a <= 3; a++) {
      const d = a * a + b * b;
      if (d >= near || i + a < 0 || j + b < 0 || i + a >= y.n || j + b >= y.m) continue;
      if (open(y, (j + b) * y.n + i + a)) [best, near] = [(j + b) * y.n + i + a, d];
    }
  return best;
}
const yardOf = (p: Pt) => yards.find((y) => Math.hypot(y.f.x - p[0], y.f.z - p[1]) < 16 && cell(y, p) >= 0);
/** From one cell to all others: the one before each on the shortest way there */
function flood(y: Yard, start: number) {
  const before = new Int32Array(y.n * y.m).fill(-2),
    queue = [start];
  before[start] = -1;
  for (const q of queue)
    for (const [a, b] of STEPS) {
      const i = (q % y.n) + a,
        j = Math.floor(q / y.n) + b,
        k = j * y.n + i;
      if (i < 0 || j < 0 || i >= y.n || j >= y.m || before[k] !== -2 || !open(y, k)) continue;
      before[k] = q;
      queue.push(k);
    }
  return before;
}
const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;
/** Along the cells, but straight ahead wherever that can be done */
function taut(line: Pt[]) {
  const out: Pt[] = [];
  let at = 0;
  while (at < line.length - 1) {
    let to = line.length - 1;
    while (to > at + 1 && !clear(line[at]!, line[to]!)) to--;
    out.push(line[to]!);
    at = to;
  }
  return out;
}
/** Between two points in the same yard */
export function about(a: Pt, b: Pt): Pt[] | null {
  const y = yardOf(b);
  if (!y) return null;
  const [p, q] = [cell(y, a), cell(y, b)];
  if (p < 0 || q < 0) return null;
  const before = flood(y, q);
  if (before[p] === -2) return null;
  const line = [a];
  for (let i = p; i >= 0; i = before[i]!) line.push(place(y, i));
  line.push(b);
  return taut(line);
}
/** Points around the yard from which one gets to a point in it, the nearest first, each with the way from there */
export function* gates(to: Pt, seen: Pt): Generator<{ at: Pt; way: Pt[] }> {
  const y = yardOf(to),
    goal = y ? cell(y, to) : -1;
  if (!y || goal < 0) return;
  const before = flood(y, goal),
    rim: { i: number; far: number }[] = [];
  for (let i = 0; i < y.n * y.m; i += 1) {
    const [a, b] = [i % y.n, Math.floor(i / y.n)];
    // every fifth one along the edge will do
    if (!(a === 0 || b === 0 || a === y.n - 1 || b === y.m - 1) || (a + b) % 5 || before[i] === -2) continue;
    const p = place(y, i);
    rim.push({ i, far: Math.hypot(p[0] - seen[0], p[1] - seen[1]) + Math.hypot(p[0] - to[0], p[1] - to[1]) });
  }
  rim.sort((p, q) => p.far - q.far);
  for (const { i } of rim.slice(0, 10)) {
    const line: Pt[] = [];
    for (let k = i; k >= 0; k = before[k]!) line.push(place(y, k));
    line.push(to);
    yield { at: line[0]!, way: taut(line) };
  }
}
