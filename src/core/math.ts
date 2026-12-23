import type { Rand } from './types';
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ss = (a: number, b: number, x: number) => {
  x = clamp((x - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
export const pick = <V>(a: readonly V[], r: Rand): V => a[(r() * a.length) | 0]!;
/** Seeded random numbers: the same seed always builds the same house. */
export const rng =
  (s: number): Rand =>
  () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
export const hash = (i: number, j: number) => {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
export function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = ss(0, 1, x - i),
    g = ss(0, 1, y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), f), mix(hash(i, j + 1), hash(i + 1, j + 1), f), g);
}
/** An easing curve as in CSS: from 0 to 1, bent towards the two points. It may go past 1 on its way. */
export const bezier = (x1: number, y1: number, x2: number, y2: number) => {
  const on = (a: number, b: number, u: number) => 3 * u * (1 - u) ** 2 * a + 3 * u * u * (1 - u) * b + u ** 3;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 18; i++) {
      const m = (lo + hi) / 2;
      if (on(x1, x2, m) < t) lo = m;
      else hi = m;
    }
    return on(y1, y2, (lo + hi) / 2);
  };
};
