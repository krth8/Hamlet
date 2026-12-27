import { curve } from '../core/curves';
import { rng } from '../core/math';
import { outside } from '../core/terrain';
import type { House, Pt, Rand, Yard } from '../core/types';
import { st } from '../core/village';
import type { Fort } from './fort';
import { areaOf, edge, outline, within } from '../core/yards';

/** Land closed in by a fence, or grown on */
export interface Area {
  yard: Yard;
  p: Pt[];
  size: number;
  /** the barn it belongs to, if one stands close */
  barn: House | null;
  /** and the same for a chapel */
  chapel?: House | null;
}
/** Where paths meet */
export interface Crossing {
  x: number;
  z: number;
}
/** What lies where in the village and what belongs together. Worked out from what was drawn, never saved. */
export interface Place {
  areas: Area[];
  crossings: Crossing[];
  forts: Fort[];
  /** right outside each door */
  steps: Pt[];
}
/** How near a barn must stand to the land it belongs to */
const REACH = 9;

export function survey(
  barns: House[],
  crossings: Crossing[],
  forts: Fort[],
  steps: Pt[] = [],
  chapels: House[] = [],
): Place {
  const areas: Area[] = [];
  for (const yard of st.yards) {
    const p = outline(yard, (a, b) => st.houses.some((h) => outside(h, ...a) < 1.5 && outside(h, ...b) < 1.5));
    if (!p) continue;
    const nearest = (l: House[]) => {
      let by: House | null = null,
        best = REACH;
      for (const h of l) {
        const d = within(p, h.x, h.z) ? 0 : p.reduce((m, q) => Math.min(m, outside(h, ...q)), 99);
        if (d < best) [best, by] = [d, h];
      }
      return by;
    };
    areas.push({ yard, p, size: areaOf(p), barn: nearest(barns), chapel: nearest(chapels) });
  }
  return { areas, crossings, forts, steps };
}

let met: { of: Pt[][]; at: Crossing[] } = { of: [], at: [] };
export function meetings(): Crossing[] {
  const of = st.paths.map((f) => curve(f.p, 0.3));
  // it follows from the paths alone, and they are seldom what has changed
  if (of.length !== met.of.length || of.some((p, i) => p !== met.of[i])) met = { of, at: meet() };
  return met.at;
}
function meet(): Crossing[] {
  const cells = new Map<string, [Pt, number][]>(),
    out: Crossing[] = [],
    cell = 0.8,
    at = (v: number) => Math.floor(v / cell);
  st.paths.forEach((f, id) => {
    for (const q of curve(f.p, 0.3)) {
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (const [o, other] of cells.get(at(q[0]) + i + ',' + (at(q[1]) + j)) ?? [])
            if (
              other !== id &&
              Math.hypot(o[0] - q[0], o[1] - q[1]) < cell &&
              !out.some((c) => Math.hypot(c.x - q[0], c.z - q[1]) < 5)
            )
              out.push({ x: (o[0] + q[0]) / 2, z: (o[1] + q[1]) / 2 });
      const k = at(q[0]) + ',' + at(q[1]);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k)!.push([q, id]);
    }
  });
  return out;
}

/** Some spots inside an area, away from its edge and from houses */
export function spots(a: Area, n: number, margin: number, r: Rand = rng(a.yard.s)): Pt[] {
  const xs = a.p.map((q) => q[0]),
    zs = a.p.map((q) => q[1]),
    x0 = Math.min(...xs),
    z0 = Math.min(...zs),
    w = Math.max(...xs) - x0,
    d = Math.max(...zs) - z0,
    out: Pt[] = [];
  for (let i = 0; i < n * 12 && out.length < n; i++) {
    const x = x0 + r() * w,
      z = z0 + r() * d;
    if (within(a.p, x, z) && edge(a.p, x, z) > margin && !st.houses.some((h) => outside(h, x, z) < margin))
      out.push([x, z]);
  }
  return out;
}
