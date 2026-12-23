import { H, W, pathAt, samp } from '../core/grid';
import { clamp, hash, rng } from '../core/math';
import { outside } from '../core/terrain';
import type { House, Pt, Rand } from '../core/types';
import { st } from '../core/village';
import { HOME } from '../core/uses';
import { FIELD, GARDEN, HORSES, MEADOW, PIGS, COWS, SHEEP, areaOf, dug, edge, grown, within } from '../core/yards';
import type { Fort } from './fort';
import { spots, type Area, type Crossing, type Place } from './place';

/** A thing the rules put somewhere. `what` names its builder in generators/things.ts */
export interface Thing {
  what: 'trough' | 'hay' | 'mud' | 'flowers' | 'scarecrow' | 'hive' | 'well' | 'dummy' | 'rack' | 'tent' | 'block';
  x: number;
  z: number;
  /** which way it faces */
  a: number;
  s: number;
  born?: number;
}
/** Animals that live in an area */
export interface Herd {
  /** a kind in core/yards */
  k: number;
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
  | { of: 'house'; when(h: House): boolean; then(h: House, say: Say, r: Rand, place: Place): void }
  | { of: 'crossing'; when(c: Crossing): boolean; then(c: Crossing, say: Say, r: Rand): void };

const pasture = (a: Area) => !grown(a.yard) && a.size > 12;
/** What the player chose for it, or else what goes with where it lies */
export const herdIn = (a: Area) => a.yard.f ?? (a.barn ? SHEEP : MEADOW);
/** How much room each of them needs, and how many there are at least and at most */
const ROOM: Record<number, [room: number, least: number, most: number]> = {
  [SHEEP]: [13, 2, 9],
  [COWS]: [24, 1, 6],
  [PIGS]: [13, 3, 9],
  [HORSES]: [38, 1, 3],
};
/** the later of the two, so that things pop up when the last one needed is built */
const since = (a: Area) => Math.max(a.yard.born ?? -99, a.barn?.born ?? -99);
const dry = (x: number, z: number) => samp(H, x, z) > Math.max(0.2, samp(W, x, z) + 0.05);
const nearest = (l: Pt[], h: House) => l.reduce((a, b) => (outside(h, ...b) < outside(h, ...a) ? b : a));

export const RULES: Rule[] = [
  {
    // a pasture that belongs to a barn has animals, with water and hay on the side of the barn
    of: 'area',
    when: (a) => pasture(a) && herdIn(a) !== MEADOW,
    then(a, say, r) {
      const k = herdIn(a),
        free = spots(a, 40, k === SHEEP ? 0.9 : 1.25, r).filter((p) => dry(...p) && pathAt(...p) < 20),
        // without a barn it is whoever lives closest
        by =
          a.barn ??
          st.houses.reduce<House | null>(
            (m, h) => (m && outside(m, ...a.p[0]!) < outside(h, ...a.p[0]!) ? m : h),
            null,
          );
      if (!free.length) return;
      const home = by ? nearest(free, by) : free[0]!,
        far = free.filter((p) => Math.hypot(p[0] - home[0], p[1] - home[1]) > 2.2),
        born = since(a);
      say({
        herds: [{ k, n: Math.round(clamp(a.size / ROOM[k]![0], ROOM[k]![1], ROOM[k]![2])), area: a, home }],
        things: [{ what: 'trough', x: home[0], z: home[1], a: by?.a ?? 0, s: a.yard.s, born }],
      });
      if (!far.length || a.size < 30) return;
      const [x, z] = by ? nearest(far, by) : far[0]!;
      if (k !== PIGS) return say({ things: [{ what: 'hay', x, z, a: r() * 6, s: a.yard.s + 1, born }] });
      // somewhere to wallow, on level ground
      const slope = ([u, v]: Pt) =>
          Math.abs(samp(H, u + 1, v) - samp(H, u - 1, v)) + Math.abs(samp(H, u, v + 1) - samp(H, u, v - 1)),
        [u, v] = far.filter((p) => edge(a.p, ...p) > 1.5).reduce((m, p) => (slope(p) < slope(m) ? p : m), far[0]!);
      if (slope([u, v]) < 0.4) say({ things: [{ what: 'mud', x: u, z: v, a: r() * 6, s: a.yard.s + 1, born }] });
    },
  },
  {
    // left alone, it becomes a meadow
    of: 'area',
    when: (a) => pasture(a) && herdIn(a) === MEADOW,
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
    // people who live in an ordinary house split their own wood, where it is out of the way
    of: 'house',
    when: (h) => !h.r && [0, HOME].includes(h.u ?? h.t ?? 0) && hash(h.s, 21) < 0.45,
    then(h, say, r, { steps, areas }) {
      for (let i = 0, a = r() * 6; i < 30; i++, a += 0.65) {
        const d = Math.max(h.w, h.d) / 2 + 0.9 + (i % 3) * 0.35,
          x = h.x + Math.cos(a) * d,
          z = h.z + Math.sin(a) * d,
          out = outside(h, x, z);
        if (out < 0.95 || out > 1.7 || !dry(x, z)) continue;
        if ([0, 1, 2, 3, 4].some((k) => pathAt(x + Math.cos(k * 1.26) * 0.8, z + Math.sin(k * 1.26) * 0.8) > 15))
          continue;
        if (st.houses.some((o) => o !== h && outside(o, x, z) < 1.2)) continue;
        if (steps.some((s) => Math.hypot(s[0] - x, s[1] - z) < 1.6)) continue;
        if (areas.some((o) => edge(o.p, x, z) < 1)) continue;
        if (st.fun.some((f) => Math.hypot(f.x - x, f.z - z) < 4)) continue;
        if (st.trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < 1)) continue;
        if (
          Math.abs(samp(H, x + 0.5, z) - samp(H, x - 0.5, z)) + Math.abs(samp(H, x, z + 0.5) - samp(H, x, z - 0.5)) >
          0.4
        )
          continue;
        return say({ things: [{ what: 'block', x, z, a: r() * 6, s: h.s, born: h.born }] });
      }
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
    } else if (rule.of === 'house') {
      for (const h of st.houses) if (rule.when(h)) rule.then(h, say, rng(h.s * 11 + k), place);
    } else
      for (const c of place.crossings) if (rule.when(c)) rule.then(c, say, rng(Math.round(c.x * 31 + c.z * 7) + k));
  });
  return out;
}
