import { curve } from '../core/curves';
import { H, W, samp } from '../core/grid';
import { clamp } from '../core/math';
import type { Pt, Stroke } from '../core/types';
import { KEEP } from '../core/uses';
import { st } from '../core/village';
import { body, offSide, world, type Plan } from '../generators/plan';
import { GATE, beside, type Fort } from './fort';

/**
 * Where a path goes out of a castle and straight over water, it does so on a drawbridge. One comes by itself when a
 * stream is drawn past the gate, or the land outside is lowered into the water, and goes the same way. Never saved.
 */
export interface Drawbridge {
  id: string;
  /** the path that goes over it */
  path: number;
  /** the middle of its hinge, which way it lies, and how long and wide it is */
  x: number;
  y: number;
  z: number;
  a: number;
  long: number;
  wide: number;
  /** height of its outer end when it is down */
  tip: number;
  /** how high over the hinge its chains go into the wall */
  high: number;
  born?: number;
  /** what of the path it replaces, by the points of its curve, and whether a bridge goes on from there */
  from: number;
  to: number;
  on: boolean;
}
export let drawbridges: Drawbridge[] = [];
/** Points along a path are this far apart, the same as for its bridges */
export const STEP = 0.3;
/** How far from the middle of a wall the water may begin, and how long the bridge can be */
const NEAR = 4.1,
  LONG = 4.6,
  LEAST = 2.2;

/** A way out of a castle */
interface Mouth {
  id: string;
  x: number;
  z: number;
  y: number;
  a: number;
  wide: number;
  high: number;
  /** no longer than what it is drawn up against */
  most: number;
  /** but this long if the water asks for it */
  atMost?: number;
  /** how far out the water may begin */
  near: number;
}
function mouths(forts: readonly Fort[], plans: ReadonlyMap<number, Plan>): Mouth[] {
  const out: Mouth[] = [];
  for (const f of forts)
    f.sides.forEach((s, i) => {
      const a = Math.atan2(-(s.b[1] - s.a[1]), s.b[0] - s.a[0]);
      s.gates.forEach((g, k) => {
        const [x, z] = beside(s, g.at, f.wood ? 0.3 : 1.08),
          more = f.wall.high ?? 0;
        out.push({
          ...{ id: `w${f.wall.s}_${i}_${k}`, x, z, y: g.y, a, wide: GATE * 2 - 2 },
          ...(f.wood
            ? { high: 2.6 + more, most: 3.9, atMost: LONG, near: NEAR - 0.3 }
            : { high: 3.15, most: LONG, near: NEAR - 1.08 }),
        });
      });
    });
  for (const h of st.houses) {
    const p = plans.get(h.s);
    if (p?.use !== KEEP || p.r) continue;
    const b = body(h, p),
      add = (id: string, side: number, u: number, wide: number, high: number) => {
        const [x, z] = world(b, ...offSide(side, u, (side % 2 ? p.w : p.d) / 2 + 0.16)),
          most = Math.min(LONG, p.n * 1.95 + 0.3);
        out.push({ id: `h${h.s}_${id}`, x, z, y: h.y, a: h.a + (side * Math.PI) / 2, wide, high, most, near: 3 });
      };
    if (p.pass)
      for (const side of [p.pass.axis, p.pass.axis + 2])
        add('p' + side, side, side === 0 || side === 3 ? p.pass.u : -p.pass.u, p.pass.w - 0.1, 2.7);
    for (const [side, u] of p.doors) add('d' + side, side, u, 1.4, 2.35);
  }
  return out;
}
const wet = ([x, z]: Pt) => samp(W, x, z) - samp(H, x, z) > 0.04;
/** The bridge from a way out along a path, if it meets water soon enough */
function over(m: Mouth, f: Stroke): Drawbridge | null {
  const p = curve(f.p, STEP),
    [sin, cos] = [Math.sin(m.a), Math.cos(m.a)],
    /** how far out a point is, and how far to the side */
    seen = (i: number): Pt => {
      const [x, z] = [p[i]![0] - m.x, p[i]![1] - m.z];
      return [x * sin + z * cos, x * cos - z * sin];
    };
  let at = 0,
    near = 1.7;
  p.forEach((q, i) => {
    const d = Math.hypot(q[0] - m.x, q[1] - m.z);
    if (d < near) [near, at] = [d, i];
  });
  if (near > 1.6) return null;
  const last = p.length - 1,
    way = [1, -1].find((e) => seen(clamp(at + e * 5, 0, last))[0] > seen(at)[0] + 0.7);
  if (!way) return null;
  let i = at;
  while (p[i + way] && !wet(p[i]!) && seen(i)[0] < m.near) i += way;
  if (!wet(p[i]!) || Math.abs(seen(i)[1]) > 1.6) return null;
  const first = i;
  let level = 0,
    dry = 0;
  for (; i >= 0 && i <= last && dry < 4; i += way) {
    if (wet(p[i]!)) level = Math.max(level, samp(W, ...p[i]!));
    dry = wet(p[i]!) ? 0 : dry + 1;
  }
  // a path that ends in the water leads nowhere
  if (dry < 4) return null;
  const far = i - way * 4,
    least = Math.max(LEAST, seen(first)[0] + 0.7),
    y = m.y + 0.09;
  if (y < level + 0.18) return null;
  for (
    let long = Math.min(Math.max(m.most, Math.min(least, m.atMost ?? 0)), seen(far)[0] + 0.5);
    long >= least;
    long -= 0.2
  ) {
    let j = first;
    while (j !== far + way && seen(clamp(j + way, 0, last))[0] < long) j += way;
    j = clamp(j, 0, last);
    const [t, u] = seen(j),
      turn = clamp(Math.atan2(u, t), -0.22, 0.22);
    if (t < long - 1 || Math.abs(u - t * Math.tan(turn)) > 0.6) continue;
    const a = m.a + turn,
      end: Pt = [m.x + Math.sin(a) * long, m.z + Math.cos(a) * long],
      on = (far - j) * way > 0 && wet(end),
      tip = on ? Math.max(level + 0.6, Math.min(y, level + 1.2)) : Math.max(samp(H, ...end), level) + 0.1;
    if (Math.abs(tip - y) > long * 0.45) continue;
    return {
      ...{ id: m.id, path: f.s, x: m.x, z: m.z, y, a, long, wide: m.wide, tip, high: m.high, on },
      ...{ from: at, to: j, ...(f.born !== undefined && { born: f.born }) },
    };
  }
  return null;
}
export function seekDrawbridges(forts: readonly Fort[], plans: ReadonlyMap<number, Plan>) {
  drawbridges = [];
  const all = mouths(forts, plans);
  if (!all.length) return;
  for (const f of st.paths) {
    // planks go their own way, and one who chose a bridge gets that one
    if (f.k === 3 || f.b) continue;
    for (const m of all) {
      const d = drawbridges.some((o) => o.id === m.id) ? null : over(m, f);
      // not two over the same water
      if (
        d &&
        !drawbridges.some(
          (o) =>
            o.path === f.s &&
            Math.max(...span(o)) > Math.min(...span(d)) &&
            Math.max(...span(d)) > Math.min(...span(o)),
        )
      )
        drawbridges.push(d);
    }
  }
}
const span = (d: Drawbridge) => [d.from, d.to];
/** Points on it when it is down, to walk on */
export function planksOf(d: Drawbridge): { x: number; z: number; y: number }[] {
  const out: { x: number; z: number; y: number }[] = [],
    [sin, cos] = [Math.sin(d.a), Math.cos(d.a)];
  for (let t = -0.2; t <= d.long + 0.1; t += 0.4)
    for (const u of [-0.6, 0, 0.6])
      out.push({
        x: d.x + sin * t + cos * u,
        z: d.z + cos * t - sin * u,
        y: d.y + ((d.tip - d.y) * clamp(t, 0, d.long)) / d.long + 0.04,
      });
  return out;
}
