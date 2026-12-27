import type { Pt } from './types';
interface Entry {
  n: number;
  at: Map<number, Pt[]>;
}
const curves = new WeakMap<Pt[], Entry>();
/** So many points of a stroke are spaced by themselves, so that a change in one place moves no points further along */
const TOGETHER = 12,
  ROUNDS = 3;
/** Smoothed, evenly spaced version of a drawn stroke. Cached until the stroke grows. */
export function curve(p: Pt[], step: number): Pt[] {
  let c = curves.get(p);
  if (!c || c.n !== p.length) curves.set(p, (c = { n: p.length, at: new Map() }));
  let out = c.at.get(step);
  if (!out) c.at.set(step, (out = smooth(p, step)));
  return out;
}
function smooth(p: Pt[], step: number): Pt[] {
  // Chaikin smoothing, then even spacing
  if (p.length < 2) return p.map((q) => [...q] as Pt);
  let a = p;
  for (let n = 0; n < ROUNDS; n++) {
    const b: Pt[] = [a[0]!];
    for (let i = 0; i < a.length - 1; i++) {
      const [x, z] = a[i],
        [u, v] = a[i + 1];
      b.push([x * 0.75 + u * 0.25, z * 0.75 + v * 0.25], [x * 0.25 + u * 0.75, z * 0.25 + v * 0.75]);
    }
    b.push(a[a.length - 1]);
    a = b;
  }
  // the middle of a step of the stroke stays where it is through all the rounds, so it can be parted there
  const cuts: number[] = [];
  for (let i = TOGETHER - 1; i < p.length - 2; i += TOGETHER) {
    let e = i;
    for (let n = 0; n < ROUNDS; n++) e = 2 * e + 1;
    cuts.push(e);
  }
  const o: Pt[] = [a[0]!];
  let from = 0,
    start = a[0]!;
  for (const e of [...cuts, a.length - 1]) {
    const last = e === a.length - 1,
      end: Pt = last ? a[e]! : [(a[e]![0] + a[e + 1]![0]) / 2, (a[e]![1] + a[e + 1]![1]) / 2];
    evenly([start, ...a.slice(from + 1, last ? e : e + 1), end], step, o);
    from = e;
    start = end;
  }
  return o;
}
export type Bounds = readonly [x0: number, z0: number, x1: number, z1: number];
const boxes = new WeakMap<Pt[], Bounds>();
/** The rectangle around a line that does not change, like what `curve` gives */
export function boundsOf(p: Pt[]): Bounds {
  let b = boxes.get(p);
  if (b) return b;
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of p) {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  }
  boxes.set(p, (b = [x0, z0, x1, z1]));
  return b;
}
/** Is a point within `r` of a rectangle, measured along each side? */
export const nearBox = ([x0, z0, x1, z1]: Bounds, x: number, z: number, r: number) =>
  x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r;
/** Points along a line, as near to `step` apart as it takes to end at its end. Not its first one. */
function evenly(a: Pt[], step: number, o: Pt[]) {
  let all = 0;
  for (let i = 1; i < a.length; i++) all += Math.hypot(a[i]![0] - a[i - 1]![0], a[i]![1] - a[i - 1]![1]);
  if (!all) return;
  const n = Math.max(1, Math.round(all / step));
  let gone = 0,
    k = 1;
  for (let i = 1; i < a.length && k < n; i++) {
    const [x, z] = a[i - 1]!,
      [u, v] = a[i]!,
      d = Math.hypot(u - x, v - z);
    for (; k < n && (k * all) / n <= gone + d; k++) {
      const t = d ? ((k * all) / n - gone) / d : 0;
      o.push([x + (u - x) * t, z + (v - z) * t]);
    }
    gone += d;
  }
  o.push(a[a.length - 1]!);
}
