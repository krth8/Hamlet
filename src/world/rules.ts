import { H, W, pathAt, samp } from '../core/grid';
import { clamp, rng } from '../core/math';
import { outside } from '../core/terrain';
import type { House, Pt, Rand } from '../core/types';
import { st } from '../core/village';
import { FIELD, GARDEN, areaOf, dug, grown, within } from '../core/yards';
import type { Fort } from './fort';
import { spots, type Area, type Crossing, type Place } from './place';

/** A thing the rules put somewhere. `what` names its builder in generators/things.ts */
export interface Thing {
  what: 'trough' | 'hay' | 'flowers' | 'scarecrow' | 'hive' | 'well' | 'dummy' | 'rack' | 'tent';
  x: number;
  z: number;
  /** which way it faces */
  a: number;
  s: number;
  born?: number;
}
/** Animals that live in an area */
export interface Herd {
  what: 'sheep';
  n: number;
  area: Area;
  home: Pt;
}
export interface Answer {
  things: Thing[];
  herds: Herd[];
}
type Say = (out: Partial<Answer>) => void;
/** When something is true of a place, something happens there. A new idea is one more entry in RULES. */
type Rule =
  | { of: 'area'; when(a: Area): boolean; then(a: Area, say: Say, r: Rand): void }
  | { of: 'fort'; when(f: Fort): boolean; then(f: Fort, say: Say, r: Rand): void }
  | { of: 'crossing'; when(c: Crossing): boolean; then(c: Crossing, say: Say, r: Rand): void };

const pasture = (a: Area) => !grown(a.yard) && a.size > 12;
/** the later of the two, so that things pop up when the last one needed is built */
const since = (a: Area) => Math.max(a.yard.born ?? -99, a.barn?.born ?? -99);
const dry = (x: number, z: number) => samp(H, x, z) > Math.max(0.2, samp(W, x, z) + 0.05);
const nearest = (l: Pt[], h: House) => l.reduce((a, b) => (outside(h, ...b) < outside(h, ...a) ? b : a));

export const RULES: Rule[] = [
  {
    // a pasture that belongs to a barn has sheep, with water and hay on the side of the barn
    of: 'area',
    when: (a) => pasture(a) && !!a.barn,
    then(a, say, r) {
      const free = spots(a, 40, 0.9, r).filter((p) => dry(...p) && pathAt(...p) < 20);
      if (!free.length) return;
      const home = nearest(free, a.barn!),
        far = free.filter((p) => Math.hypot(p[0] - home[0], p[1] - home[1]) > 2.2),
        born = since(a);
      say({
        herds: [{ what: 'sheep', n: Math.round(clamp(a.size / 13, 2, 9)), area: a, home }],
        things: [{ what: 'trough', x: home[0], z: home[1], a: a.barn!.a, s: a.yard.s, born }],
      });
      if (!far.length || a.size < 30) return;
      const [x, z] = nearest(far, a.barn!);
      say({ things: [{ what: 'hay', x, z, a: r() * 6, s: a.yard.s + 1, born }] });
    },
  },
  {
    // left alone, it becomes a meadow
    of: 'area',
    when: (a) => pasture(a) && !a.barn,
    then(a, say, r) {
      say({
        things: spots(a, Math.round(clamp(a.size / 2.2, 5, 60)), 0.4, r)
          .filter((p) => dry(...p) && pathAt(...p) < 20)
          .map(([x, z], i) => ({ what: 'flowers', x, z, a: r() * 6, s: a.yard.s + i, born: a.yard.born })),
      });
    },
  },
  {
    of: 'area',
    when: (a) => (a.yard.k ?? 0) === FIELD && a.size > 28,
    then(a, say, r) {
      const p = spots(a, 1, 1.4, r)[0];
      if (p) say({ things: [{ what: 'scarecrow', x: p[0], z: p[1], a: r() * 6, s: a.yard.s, born: a.yard.born }] });
    },
  },
  {
    of: 'area',
    when: (a) => a.yard.k === GARDEN && dug(a.yard),
    then(a, say, r) {
      for (const [i, [x, z]] of spots(a, a.size > 30 ? 3 : 2, 0.7, r).entries())
        say({ things: [{ what: 'hive', x, z, a: r() * 6, s: a.yard.s + i, born: a.yard.born }] });
    },
  },
  {
    // behind closed walls there is room to train, and tents when nobody has built there yet
    of: 'fort',
    when: (f) => f.closed && areaOf(f.p) > 45,
    then(f, say, r) {
      const yard: Area = { yard: f.wall, p: f.p, size: areaOf(f.p), barn: null },
        free = spots(yard, 24, 2.2, r).filter((p) => dry(...p) && pathAt(...p) < 20),
        at: Pt[] = [];
      for (const p of free) if (at.length < 5 && !at.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3)) at.push(p);
      const empty = !st.houses.some((h) => within(f.p, h.x, h.z));
      at.forEach(([x, z], i) => {
        const what = (['dummy', 'rack', empty ? 'tent' : null, empty ? 'tent' : null] as const)[i];
        if (what) say({ things: [{ what, x, z, a: r() * 6, s: f.wall.s + i, born: f.wall.born }] });
      });
    },
  },
  {
    // where paths meet among houses there is a well
    of: 'crossing',
    when: (c) => st.houses.filter((h) => outside(h, c.x, c.z) < 9).length > 2,
    then(c, say, r) {
      for (let i = 0, a = r() * 6; i < 24; i++, a += 0.79) {
        const d = 1.9 + Math.floor(i / 8) * 0.7,
          x = c.x + Math.cos(a) * d,
          z = c.z + Math.sin(a) * d;
        if (pathAt(x, z) > 40 || !dry(x, z) || st.houses.some((h) => outside(h, x, z) < 1.1)) continue;
        if (st.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 1)) continue;
        if (
          Math.abs(samp(H, x + 0.6, z) - samp(H, x - 0.6, z)) + Math.abs(samp(H, x, z + 0.6) - samp(H, x, z - 0.6)) >
          0.5
        )
          continue;
        return say({ things: [{ what: 'well', x, z, a, s: Math.round(c.x * 10 + c.z * 77) }] });
      }
    },
  },
];

export function answer(place: Place): Answer {
  const out: Answer = { things: [], herds: [] },
    say: Say = (o) => {
      out.things.push(...(o.things ?? []));
      out.herds.push(...(o.herds ?? []));
    };
  RULES.forEach((rule, k) => {
    if (rule.of === 'area') {
      for (const a of place.areas) if (rule.when(a)) rule.then(a, say, rng(a.yard.s * 13 + k));
    } else if (rule.of === 'fort') {
      for (const f of place.forts) if (rule.when(f)) rule.then(f, say, rng(f.wall.s * 17 + k));
    } else
      for (const c of place.crossings) if (rule.when(c)) rule.then(c, say, rng(Math.round(c.x * 31 + c.z * 7) + k));
  });
  return out;
}
