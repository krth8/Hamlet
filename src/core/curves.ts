import type { Pt } from './types';
interface Entry {
  n: number;
  at: Map<number, Pt[]>;
}
const curves = new WeakMap<Pt[], Entry>();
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
  for (let n = 0; n < 3; n++) {
    const b: Pt[] = [a[0]!];
    for (let i = 0; i < a.length - 1; i++) {
      const [x, z] = a[i],
        [u, v] = a[i + 1];
      b.push([x * 0.75 + u * 0.25, z * 0.75 + v * 0.25], [x * 0.25 + u * 0.75, z * 0.25 + v * 0.75]);
    }
    b.push(a[a.length - 1]);
    a = b;
  }
  const o: Pt[] = [a[0]!];
  let left = step;
  for (let i = 1; i < a.length; i++) {
    let [x, z] = a[i - 1];
    const [u, v] = a[i];
    let d = Math.hypot(u - x, v - z);
    while (d >= left && d > 0) {
      x += ((u - x) * left) / d;
      z += ((v - z) * left) / d;
      o.push([x, z]);
      d -= left;
      left = step;
    }
    left -= d;
  }
  const e = a[a.length - 1],
    l = o[o.length - 1];
  if (Math.hypot(e[0] - l[0], e[1] - l[1]) > step * 0.3) o.push(e);
  return o;
}
