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
/** The furthest a stretch that is drawn out turns away from where the line was going, half of that, and its least radius */
const SWING = (75 * Math.PI) / 180,
  TIGHT = 3,
  STEP = 0.7,
  /** `curve` parts a line every so many points. Before its beginning so many are added, or the rest would move with them. */
  PART = 12;
/**
 * The line with its last end drawn out to a point. All of it stays as it is, and from there it goes on in one even sweep
 * the way it was going. Where that would be too sharp, for one who pulls it aside or back, the sweep begins further back.
 * `from` is where it begins, as a part of the new length.
 */
export function drawnOut(p: Pt[], x: number, z: number): { p: Pt[]; from: number } {
  const s = lengths(p),
    all = s.at(-1)!,
    to: Pt = [clamp(x, -EDGE, EDGE), clamp(z, -EDGE, EDGE)];
  let i = p.length - 1;
  const at = (d: number): Pt => {
    while (i > 1 && s[i - 1]! > d) i--;
    while (i < p.length - 1 && s[i]! < d) i++;
    const [a, b] = [p[i - 1]!, p[i]!],
      t = clamp((d - s[i - 1]!) / (s[i]! - s[i - 1]! || 1), 0, 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  for (let d = all; ; d = Math.max(0, d - 0.1)) {
    // the way it goes there, with as much of a turn as it had on the way
    const q = at(d),
      a = at(Math.max(0, d - 1)),
      b = at(Math.max(0, d - 2)),
      ahead = d < 0.2 ? at(Math.min(all, 0.5)) : q,
      way = Math.atan2(ahead[1] - a[1], ahead[0] - a[0]),
      now = way + (d > 2 ? clamp(turn(way - Math.atan2(a[1] - b[1], a[0] - b[0])) / 2, -0.25, 0.25) : 0),
      far = Math.hypot(to[0] - q[0], to[1] - q[1]),
      off = far > 1e-6 ? turn(Math.atan2(to[1] - q[1], to[0] - q[0]) - now) : 0;
    if (d > 0 && far > 1e-6 && (Math.abs(off) > SWING || far < 2 * TIGHT * Math.abs(Math.sin(off)))) continue;
    // an arc that leaves the line along it and ends at the point. From its very beginning a line may go any way.
    const half = clamp(off, -SWING, SWING),
      long = Math.abs(half) > 1e-4 ? (far * half) / Math.sin(half) : far,
      first = now + off - half,
      kept = p.filter((_, k) => s[k]! < d - 0.05 || (!k && d > 0)),
      out: Pt[] = [...kept, q];
    let n = Math.ceil(long / STEP);
    if (far > 1e-6) while ((out.length + n - p.length) % PART) n++;
    for (let k = 1; k <= n && far > 1e-6; k++) {
      const t = k / n,
        w = half * t,
        c = Math.abs(half) > 1e-4 ? (far * Math.sin(w)) / Math.sin(half) : far * t;
      out.push(k === n ? to : [q[0] + Math.cos(first + w) * c, q[1] + Math.sin(first + w) * c]);
    }
    if (out.length < 2) return { p, from: 1 };
    return { p: out, from: d / (d + long || 1) };
  }
}
/**
 * A line drawn by hand without the shaking of the hand: evenly spaced, and in soft curves. The ends stay where they are,
 * and what was drawn straight stays straight. `much` is how much of that is done at each part of its length, from 0 to 1.
 */
export function flowing(p: Pt[], soft = 1.5, much?: (u: number) => number): Pt[] {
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
    const k = much?.(i / n) ?? 1,
      [a, b] = c[i]!;
    out.push([a + (x / all - a) * k, b + (z / all - b) * k]);
  }
  if (n % 2) out.push([...c[n]!]);
  return out;
}
/**
 * A line without the small loops where it crosses itself, that are filled by its own width and only look like a tangle.
 * A way around something is kept. `half` is half of how wide it is.
 */
export function untangled(p: Pt[], half: number): Pt[] {
  let q = p;
  for (let i = 0; i < q.length - 3; i++) {
    const [a, b] = [q[i]!, q[i + 1]!];
    let [long, area] = [0, 0];
    for (let j = i + 2; j < q.length - 1 && long < 40; j++) {
      const [c, d] = [q[j]!, q[j + 1]!],
        [m, o] = [q[j - 1]!, a];
      long += Math.hypot(c[0] - m[0], c[1] - m[1]);
      area += ((m[0] - o[0]) * (c[1] - o[1]) - (c[0] - o[0]) * (m[1] - o[1])) / 2;
      const [rx, rz, sx, sz] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]],
        by = rx * sz - rz * sx;
      if (Math.abs(by) < 1e-9) continue;
      const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / by,
        v = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / by;
      if (t < 0 || t > 1 || v < 0 || v > 1) continue;
      // a round hole is half as wide as this again, and a narrow one is as wide as this
      if (Math.abs(area) / (long + 0.1) > half * 0.65) continue;
      q = [...q.slice(0, i + 1), [a[0] + rx * t, a[1] + rz * t], ...q.slice(j + 1)];
      // there may be more of them on the same step
      i--;
      break;
    }
  }
  return q;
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
