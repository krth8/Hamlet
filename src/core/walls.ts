import { curve } from './curves';
import type { Pt, Stroke } from './types';
import { areaOf, within } from './yards';

/** Kinds of a wall around a castle, in Stroke.k */
export const STONEWALL = 0,
  PALISADE = 1;

/** The straight stretches of a drawn wall. Seen along one, outside is on the right hand side of the way from a to b. */
export interface Bones {
  p: Pt[];
  closed: boolean;
}
const known = new WeakMap<Pt[], { n: number; flip: boolean; bones: Bones }>();

/** Points that matter: everything else lies close to the line between them */
function simple(p: Pt[], loose: number): Pt[] {
  if (p.length < 3) return p;
  const [a, b] = [p[0]!, p[p.length - 1]!],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0,
    at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const [x, z] = p[i]!,
      d =
        l < 0.01
          ? Math.hypot(x - a[0], z - a[1])
          : Math.abs((b[0] - a[0]) * (a[1] - z) - (a[0] - x) * (b[1] - a[1])) / l;
    if (d > far) [far, at] = [d, i];
  }
  if (far < loose) return [a, b];
  return [...simple(p.slice(0, at + 1), loose).slice(0, -1), ...simple(p.slice(at), loose)];
}
const LEAST = 2.6;
export function bones(w: Stroke): Bones {
  const old = known.get(w.p);
  if (old?.n === w.p.length && old.flip === !!w.flip) return old.bones;
  const c = curve(w.p, 0.5),
    a = c[0]!,
    b = c[c.length - 1]!,
    closed = c.length > 16 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 4 && areaOf(c) > 14;
  let p: Pt[];
  if (closed) {
    // no end to hold on to, so start from the two points furthest apart
    const far = c.reduce(
      (m, q, i) => (Math.hypot(q[0] - a[0], q[1] - a[1]) > Math.hypot(c[m]![0] - a[0], c[m]![1] - a[1]) ? i : m),
      0,
    );
    p = [...simple(c.slice(0, far + 1), 0.95).slice(0, -1), ...simple([...c.slice(far), a], 0.95).slice(0, -1)];
  } else p = simple(c, 0.95);
  // corners too close to the one before
  p = p.filter((q, i) => {
    const o = p[i - 1];
    return !o || (!closed && i === p.length - 1) || Math.hypot(q[0] - o[0], q[1] - o[1]) > LEAST;
  });
  if (!closed && p.length > 2 && Math.hypot(p.at(-1)![0] - p.at(-2)![0], p.at(-1)![1] - p.at(-2)![1]) < LEAST)
    p.splice(-2, 1);
  if (closed && p.length > 3 && Math.hypot(p.at(-1)![0] - p[0]![0], p.at(-1)![1] - p[0]![1]) < LEAST) p.pop();
  if (closed && p.length > 2) {
    const [u, v] = [p[0]!, p[1]!],
      l = Math.hypot(v[0] - u[0], v[1] - u[1]);
    // (-dz, dx) is what lies outside
    if (within(p, (u[0] + v[0]) / 2 - ((v[1] - u[1]) / l) * 0.1, (u[1] + v[1]) / 2 + ((v[0] - u[0]) / l) * 0.1))
      p.reverse();
  }
  // one that is open lies around what is on the inside of its bend
  if (!closed && p.length > 2) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let area = 0;
    p.forEach(([x, z], i) => {
      const [u, v] = p[(i + 1) % p.length]!;
      area += (x * v - u * z) / 2;
    });
    if (area > Math.max(6, l * l * 0.05)) p.reverse();
  }
  if (w.flip) p.reverse();
  // a long stretch gets towers along the way
  const out: Pt[] = [];
  p.forEach((q, i) => {
    out.push(q);
    const n = p[i + 1] ?? (closed ? p[0]! : null);
    if (!n) return;
    const l = Math.hypot(n[0] - q[0], n[1] - q[1]),
      parts = Math.max(1, Math.round(l / 13));
    for (let k = 1; k < parts; k++) out.push([q[0] + ((n[0] - q[0]) * k) / parts, q[1] + ((n[1] - q[1]) * k) / parts]);
  });
  const made = { p: out, closed: closed && p.length > 2 };
  known.set(w.p, { n: w.p.length, flip: !!w.flip, bones: made });
  return made;
}
/** The way that is out, at the stretch closest to a point */
export function outOf(w: Stroke, x: number, z: number): Pt {
  const b = bones(w);
  let far = Infinity,
    out: Pt = [0, 1];
  for (const [i, j] of stretches(b)) {
    const [p, q] = [b.p[i]!, b.p[j]!],
      [u, v] = [q[0] - p[0], q[1] - p[1]],
      l = Math.hypot(u, v) || 1,
      t = Math.max(0, Math.min(1, ((x - p[0]) * u + (z - p[1]) * v) / l ** 2)),
      d = Math.hypot(p[0] + u * t - x, p[1] + v * t - z);
    if (d < far) [far, out] = [d, [-v / l, u / l]];
  }
  return out;
}
/** A new wall is there to guard the houses, so if most are on its outside it turns around */
export function guardThe(w: Stroke, houses: readonly { x: number; z: number }[]) {
  const c = curve(w.p, 0.5),
    long = c.length * 0.5;
  if (bones(w).closed) return;
  let sum = 0;
  for (const h of houses) {
    const q = c.reduce((a, b) => (Math.hypot(b[0] - h.x, b[1] - h.z) < Math.hypot(a[0] - h.x, a[1] - h.z) ? b : a)),
      [u, v] = outOf(w, ...q);
    if (Math.hypot(q[0] - h.x, q[1] - h.z) < Math.max(20, long)) sum += Math.sign((h.x - q[0]) * u + (h.z - q[1]) * v);
  }
  if (sum > 0) w.flip = !w.flip;
}
/** The nearest place on a wall, and which way the wall goes there, if one is within reach */
export function wallBy(walls: readonly Stroke[], x: number, z: number, reach: number) {
  let far = reach,
    out: { x: number; z: number; a: number } | null = null;
  for (const w of walls) {
    if (w.p.length < 2) continue;
    const b = bones(w);
    for (const [i, j] of stretches(b)) {
      const [p, q] = [b.p[i]!, b.p[j]!],
        [u, v] = [q[0] - p[0], q[1] - p[1]],
        t = Math.max(0, Math.min(1, ((x - p[0]) * u + (z - p[1]) * v) / (u * u + v * v || 1))),
        at: Pt = [p[0] + u * t, p[1] + v * t],
        d = Math.hypot(at[0] - x, at[1] - z);
      if (d < far) [far, out] = [d, { x: at[0], z: at[1], a: Math.atan2(-v, u) }];
    }
  }
  return out;
}
/** The stretches, corner to corner */
export const stretches = ({ p, closed }: Bones): [a: number, b: number][] =>
  p.flatMap((_, i): [number, number][] => (i + 1 < p.length ? [[i, i + 1]] : closed ? [[i, 0]] : []));
