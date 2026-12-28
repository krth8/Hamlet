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
/** Does it go straight from end to end, but for the shaking of a hand? */
export function isStraight(p: Pt[]): boolean {
  const [a, b] = [p[0]!, p[p.length - 1]!],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return (
    l > 0 &&
    lengths(p).at(-1)! < l * 1.1 &&
    p.every((q) => Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / l < 0.1 + l * 0.02)
  );
}
/** The same with one end put somewhere else: it stays straight */
export function swung(p: Pt[], last: boolean, x: number, z: number): Pt[] {
  const to: Pt = [clamp(x, -EDGE, EDGE), clamp(z, -EDGE, EDGE)],
    [a, b] = last ? [p[0]!, to] : [to, p[p.length - 1]!];
  return curve([a, b], STEP).slice();
}
/** as near as this to where it was, as a part of how far it went, a line is folded */
const FOLD = 0.55,
  /** how far to each side the line comes along, for every metre it is pulled. Less than half of pi, and it could fold. */
  ALONG = 1.8;
/**
 * Where the beads are on a line, as parts of its length. They stay where they were put for as long as the line is the
 * same, and are spread evenly over one that nobody has pulled at.
 */
const beads = new WeakMap<Pt[], number[]>();
export const beadsOf = (p: Pt[], closed: boolean) => beads.get(p) ?? spread(p, closed);
function spread(p: Pt[], closed: boolean) {
  const u = joints(p, closed);
  if (closed) u.push(1);
  // none in a fold, where the line comes back to nearly where it was: a curve through that would be folded too
  const all = lengths(p).at(-1)!,
    far = (i: number, j: number) => Math.hypot(...minus(along(p, u[j]!), along(p, u[i]!))),
    /** how much longer the way is for going by there */
    detour = (k: number) => (k > 0 && k < u.length - 1 ? far(k - 1, k) + far(k, k + 1) - far(k - 1, k + 1) : -1);
  for (let k = 1; k < u.length && u.length > 2;)
    if (far(k - 1, k) < FOLD * (u[k]! - u[k - 1]!) * all) {
      u.splice(detour(k) > detour(k - 1) ? k : k - 1, 1);
      k = Math.max(1, k - 2);
    } else k++;
  beads.set(p, u);
  return u;
}
const minus = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]],
  unit = ([x, z]: Pt): Pt => {
    const l = Math.hypot(x, z) || 1;
    return [x / l, z / l];
  };
/** The way a soft curve goes at b, on its way from a to c: the nearer of them counts the most */
function through(a: Pt, b: Pt, c: Pt): Pt {
  const [u, v] = [minus(b, a), minus(c, b)],
    [l, m] = [Math.hypot(...u) || 1e-6, Math.hypot(...v) || 1e-6],
    t: Pt = [(u[0] * m) / l + (v[0] * l) / m, (u[1] * m) / l + (v[1] * l) / m];
  return Math.hypot(...t) > 1e-6 ? unit(t) : unit([-u[1], u[0]]);
}
/** The other end of an arc that leaves along t */
function mirrored(t: Pt, chord: Pt): Pt {
  const c = unit(chord),
    d = 2 * (t[0] * c[0] + t[1] * c[1]);
  return [c[0] * d - t[0], c[1] * d - t[1]];
}
/** So many points evenly along a line, its ends among them */
function paced(p: Pt[], n: number): Pt[] {
  const s = lengths(p),
    o: Pt[] = [p[0]!];
  let i = 1;
  for (let k = 1; k < n - 1; k++) {
    const d = (s.at(-1)! * k) / (n - 1);
    while (i < p.length - 1 && s[i]! < d) i++;
    const [a, b] = [p[i - 1]!, p[i]!],
      t = clamp((d - s[i - 1]!) / (s[i]! - s[i - 1]! || 1), 0, 1);
    o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  o.push(p[p.length - 1]!);
  return o;
}
/**
 * The line with bead `i` of `at` put somewhere else. The further it is pulled, the more of its neighbours come along, so
 * that it neither gets pointed nor folds. From two beads before those to two after them the line is drawn anew, as one
 * soft curve through the beads: whatever it did between them is gone. The rest stays exactly as it was, and so do the
 * ends of a line that is open.
 */
export function threaded(p: Pt[], at: number[], i: number, x: number, z: number, closed = false): Pt[] {
  const s = lengths(p),
    all = s.at(-1)!,
    n = at.length - 1,
    knots = at.map((u) => along(p, u)),
    to: Pt = [clamp(x, -EDGE, EDGE), clamp(z, -EDGE, EDGE)],
    by = minus(to, knots[i]!);
  knots[i] = to;
  // the ends of a ring go together, with the gap that may be between them
  const other = closed && i === 0 ? n : closed && i === n ? 0 : -1;
  if (other >= 0) knots[other] = [knots[other]![0] + by[0], knots[other]![1] + by[1]];
  const moved = [i],
    span = Math.max(GAP, Math.hypot(...by) * ALONG);
  at.forEach((u, k) => {
    if (k === i || k === other) return;
    let d = Math.abs(u - at[i]!) * all,
      room = (u < at[i]! ? at[i]! : 1 - at[i]!) * all;
    if (closed) [d, room] = [Math.min(d, all - d), all / 2];
    const s = Math.min(span, room),
      w = d < s ? 0.5 + 0.5 * Math.cos((Math.PI * d) / s) : 0;
    if (w < 0.01) return;
    knots[k] = [knots[k]![0] + by[0] * w, knots[k]![1] + by[1] * w];
    moved.push(k);
  });
  const anew = Array.from({ length: n }, (_, j) => {
    const near = (k: number) => j >= k - 2 && j <= k + 1;
    return moved.some((m) => near(m) || (closed && (near(m + n) || near(m - n))));
  });
  /** how the line itself goes at a bead, where what is new meets what is left */
  const going = (k: number) => {
    const d = 1 / (all || 1);
    return unit(minus(along(p, Math.min(1, at[k]! + d)), along(p, Math.max(0, at[k]! - d))));
  };
  const gap = closed ? minus(knots[0]!, knots[n]!) : null,
    way = knots.map((q, k): Pt | null => {
      const [before, after] = [anew[k ? k - 1 : closed ? n - 1 : -1], anew[k < n ? k : closed ? 0 : -1]];
      if (before === false || after === false) return going(k);
      const a = k ? knots[k - 1]! : gap && ([knots[n - 1]![0] + gap[0], knots[n - 1]![1] + gap[1]] as Pt),
        c = k < n ? knots[k + 1]! : gap && ([knots[1]![0] - gap[0], knots[1]![1] - gap[1]] as Pt);
      return a && c ? through(a, q, c) : null;
    });
  // an end that is free runs out in the same turn
  const out: Pt[] = [],
    where: number[] = [0];
  let long = 0;
  const add = (q: Pt) => {
    const l = out[out.length - 1];
    if (l) long += Math.hypot(q[0] - l[0], q[1] - l[1]);
    out.push(q);
  };
  for (let j = 0; j < n;) {
    let e = j + 1;
    while (e < n && anew[e] === anew[j]) e++;
    const [from, till] = [at[j]! * all, at[e]! * all],
      inside = p.filter((_, k) => s[k]! > from + 0.05 && s[k]! < till - 0.05),
      were = p.filter((_, k) => s[k]! > from - 0.05 && s[k]! < till + 0.05).length;
    if (!anew[j]) {
      if (!j) add(knots[0]!);
      inside.forEach(add);
      add(knots[e]!);
      j = e;
      continue;
    }
    const fine: Pt[] = [knots[j]!];
    for (let k = j; k < e; k++) {
      const [a, b] = [knots[k]!, knots[k + 1]!],
        chord = minus(b, a),
        l = Math.hypot(...chord),
        u = way[k] ?? (way[k + 1] ? mirrored(way[k + 1]!, chord) : unit(chord)),
        v = way[k + 1] ?? mirrored(u, chord),
        m = Math.max(2, Math.ceil(l / 0.25));
      for (let q = 1; q <= m; q++) {
        const t = q / m,
          [h, o] = [t * t * (3 - 2 * t), l * t * (1 - t)];
        fine.push([
          a[0] + chord[0] * h + o * ((1 - t) * u[0] - t * v[0]),
          a[1] + chord[1] * h + o * ((1 - t) * u[1] - t * v[1]),
        ]);
      }
    }
    let count = Math.max(2, Math.ceil(lengths(fine).at(-1)! / STEP) + 1);
    while ((count - were) % PART) count++;
    paced(fine, count).forEach((q, k) => (k || !j) && add(q));
    j = e;
  }
  // they are where they were put, wherever along the new line that is
  const l = lengths(out);
  let k = 0;
  for (let j = 1; j < n; j++) {
    let [best, far] = [k, Infinity];
    const limit = l[k]! + 3 * Math.hypot(...minus(knots[j]!, knots[j - 1]!)) + 1;
    for (let q = k; q < out.length && l[q]! <= limit; q++) {
      const d = Math.hypot(...minus(out[q]!, knots[j]!));
      if (d < far - 1e-9) [best, far] = [q, d];
    }
    k = best;
    where.push(l[k]! / (long || 1));
  }
  where.push(1);
  beads.set(out, where);
  return out;
}
/** The same line from its other end */
export function turnedAround(p: Pt[]): Pt[] {
  const q = [...p].reverse(),
    u = beads.get(p);
  if (u) beads.set(q, u.map((v) => 1 - v).reverse()); // prettier-ignore
  return q;
}
/** Beads where they are far from each other, and none where they are close. Those that are left stay where they are. */
export function tidied(p: Pt[], closed: boolean) {
  const all = lengths(p).at(-1)!,
    old = beadsOf(p, closed),
    u = [0];
  old.slice(1).forEach((v, k) => {
    const from = u[u.length - 1]!,
      gap = (v - from) * all,
      end = k === old.length - 2;
    if (gap < GAP * 0.4 && !(end && u.length === 1)) {
      if (end) u[u.length - 1] = 1;
      return;
    }
    const n = Math.max(1, Math.round(gap / (GAP * 1.2)));
    for (let q = 1; q <= n; q++) u.push(q === n ? v : from + ((v - from) * q) / n);
  });
  beads.set(p, u);
}
/** One more bead, where the line is taken hold of. Gives back which one that is, or the one that is there already. */
export function beadAt(p: Pt[], at: number[], u: number): { at: number[]; i: number } {
  const all = lengths(p).at(-1)!,
    near = at.findIndex((v) => Math.abs(v - u) * all < GAP * 0.35);
  if (near >= 0) return { at, i: near };
  const i = at.findIndex((v) => v > u);
  return { at: [...at.slice(0, i), u, ...at.slice(i)], i };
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
 */
export function drawnOut(p: Pt[], at: number[], x: number, z: number): Pt[] {
  const s = lengths(p),
    all = s.at(-1)!,
    to: Pt = [clamp(x, -EDGE, EDGE), clamp(z, -EDGE, EDGE)];
  let i = p.length - 1;
  const spot = (d: number): Pt => {
    while (i > 1 && s[i - 1]! > d) i--;
    while (i < p.length - 1 && s[i]! < d) i++;
    const [a, b] = [p[i - 1]!, p[i]!],
      t = clamp((d - s[i - 1]!) / (s[i]! - s[i - 1]! || 1), 0, 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  for (let d = all; ; d = Math.max(0, d - 0.1)) {
    // the way it goes there, with as much of a turn as it had on the way
    const q = spot(d),
      a = spot(Math.max(0, d - 1)),
      b = spot(Math.max(0, d - 2)),
      ahead = d < 0.2 ? spot(Math.min(all, 0.5)) : q,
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
    if (out.length < 2) return p;
    // the beads before it stay, and there are new ones from there on
    const total = lengths(out).at(-1)!,
      u = at.filter((v, k) => !k || v * all < Math.min(d, total) - GAP * 0.4).map((v) => (v * all) / total),
      last = u[u.length - 1]!,
      m = Math.max(1, Math.round(((1 - last) * total) / GAP));
    for (let k = 1; k <= m; k++) u.push(k === m ? 1 : last + ((1 - last) * k) / m);
    beads.set(out, u);
    return out;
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
