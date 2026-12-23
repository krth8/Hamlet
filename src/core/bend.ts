import { curve } from './curves';
import { EDGE } from './grid';
import { clamp } from './math';
import type { Pt } from './types';

/** How far along a line each of its points is */
function lengths(p: Pt[]) {
  const s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1]! + Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]));
  return s;
}
/** Do the ends of a line meet? */
export const round = (p: Pt[]) => {
  const a = p[0]!,
    b = p[p.length - 1]!;
  return p.length > 4 && lengths(p).at(-1)! > 8 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 3;
};
/** Where a line can be taken hold of, as parts of its length: at the ends and evenly between them */
export const GAP = 4.5;
export function joints(p: Pt[], closed = false): number[] {
  const n = clamp(Math.round(lengths(p).at(-1)! / GAP), closed ? 4 : 2, 40);
  return Array.from({ length: closed ? n : n + 1 }, (_, i) => i / n);
}
/** The point at a part of the length */
export function along(p: Pt[], u: number): Pt {
  const s = lengths(p),
    d = u * s.at(-1)!;
  let i = 1;
  while (i < p.length - 1 && s[i]! < d) i++;
  const [a, b] = [p[i - 1]!, p[i] ?? p[i - 1]!],
    t = clamp((d - s[i - 1]!) / ((s[i] ?? 0) - s[i - 1]! || 1), 0, 1);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
/** A line whose points are close enough together to bend softly */
export function supple(p: Pt[]): Pt[] {
  const s = lengths(p);
  return p.length > 3 && s.every((v, i) => !i || v - s[i - 1]! < 1.4) ? p : curve(p, 0.7).slice();
}
/**
 * The line with one place of it pulled along. What is near comes with it, as far as `span`, a part of the length.
 * Nothing is done to the line itself.
 */
export function bend(p: Pt[], u: number, span: number, dx: number, dz: number, closed = false): Pt[] {
  const s = lengths(p),
    all = s.at(-1)! || 1;
  return p.map(([x, z], i) => {
    let d = Math.abs(s[i]! / all - u);
    if (closed) d = Math.min(d, 1 - d);
    const w = d < span ? 0.5 + 0.5 * Math.cos((Math.PI * d) / span) : 0;
    return [clamp(x + dx * w, -EDGE, EDGE), clamp(z + dz * w, -EDGE, EDGE)];
  });
}
/**
 * A line drawn by hand without the shaking of the hand: evenly spaced, and in soft curves. The ends stay where they are,
 * and what was drawn straight stays straight.
 */
export function flowing(p: Pt[], soft = 1.5): Pt[] {
  if (p.length < 4) return p;
  const c = curve(p, 0.35),
    n = c.length - 1,
    out: Pt[] = [];
  for (let i = 0; i <= n; i += 2) {
    // near an end it looks no further than to that end, so that it runs out into it
    const reach = Math.min(i, n - i, Math.ceil((soft * 2) / 0.35));
    let [x, z, all] = [0, 0, 0];
    for (let k = -reach; k <= reach; k++) {
      const w = Math.exp(-0.5 * ((k * 0.35) / soft) ** 2),
        q = c[i + k]!;
      x += q[0] * w;
      z += q[1] * w;
      all += w;
    }
    out.push([x / all, z / all]);
  }
  if (n % 2) out.push([...c[n]!]);
  return out;
}
/** The part of a line that is nearest to a point, and how far away it is */
export function nearestOn(p: Pt[], x: number, z: number): { u: number; far: number } {
  const s = lengths(p);
  let far = Infinity,
    at = 0;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = p[i - 1]!,
      [c, d] = p[i]!,
      l = (c - a) ** 2 + (d - b) ** 2,
      t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / (l || 1), 0, 1),
      f = Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z);
    if (f < far) [far, at] = [f, s[i - 1]! + t * Math.sqrt(l)];
  }
  return { u: at / (s.at(-1)! || 1), far };
}
/**
 * What is left of a line when a round piece is rubbed out of it, as lines of their own. Pieces shorter than `least` go
 * too. A closed line becomes an open one. Null: it was not touched.
 */
export function rub(p: Pt[], x: number, z: number, r: number, least = 1.5, closed = false): Pt[][] | null {
  if (nearestOn(curve(p, 0.5), x, z).far >= r) return null;
  // a line drawn in long steps is first made to keep its shape
  const s = lengths(p),
    fine = s.every((v, i) => !i || v - s[i - 1]! < 0.8) ? p : curve(p, 0.5),
    out: Pt[][] = [];
  let run: Pt[] = [];
  const inside = (q: Pt) => Math.hypot(q[0] - x, q[1] - z) < r;
  /** where a step crosses the edge of the hole */
  const rimOf = (a: Pt, b: Pt): Pt => {
    let [lo, hi] = [0, 1];
    for (let k = 0; k < 12; k++) {
      const t = (lo + hi) / 2;
      if (inside([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) hi = t;
      else lo = t;
    }
    return [a[0] + (b[0] - a[0]) * lo, a[1] + (b[1] - a[1]) * lo];
  };
  fine.forEach((q, i) => {
    const before = fine[i - 1];
    if (inside(q)) {
      if (run.length) out.push([...run, rimOf(before!, q)]);
      run = [];
      return;
    }
    if (before && inside(before)) run.push(rimOf(q, before));
    run.push([...q]);
  });
  if (run.length) out.push(run);
  const [a, b] = [fine[0]!, fine[fine.length - 1]!];
  if (closed && out.length > 1 && !inside(a) && !inside(b)) out.unshift([...out.pop()!, ...out.shift()!]);
  return out.filter((l) => l.length > 1 && lengths(l).at(-1)! >= least);
}
