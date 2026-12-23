import { H, W, pathAt, samp } from '../core/grid';
import { clamp, hash, rng } from '../core/math';
import { outside } from '../core/terrain';
import type { House, Pt, Rand } from '../core/types';
import { st } from '../core/village';
import { BARN, CHAPEL, HOME, KEEP, isPub } from '../core/uses';
import {
  FIELD,
  GARDEN,
  GRAVES,
  HORSES,
  MEADOW,
  PIGS,
  COWS,
  SHEEP,
  areaOf,
  dug,
  edge,
  grown,
  within,
} from '../core/yards';
import { gateOf } from '../generators/yard';
import type { Fort } from './fort';
import { spots, type Area, type Crossing, type Place } from './place';

/** A thing the rules put somewhere. `what` names its builder in generators/things.ts */
export interface Thing {
  what:
    | 'trough'
    | 'hay'
    | 'mud'
    | 'flowers'
    | 'scarecrow'
    | 'hive'
    | 'well'
    | 'dummy'
    | 'rack'
    | 'tent'
    | 'block'
    | 'grave'
    | 'board'
    | 'laundry';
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
export const herdIn = (a: Area) => a.yard.f ?? (a.barn ? SHEEP : a.chapel ? GRAVES : MEADOW);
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

/** Places in rows around a point, turned as much as `a`, and the nearest first */
function plots(x: number, z: number, a: number, far: number, r: Rand): Pt[] {
  const out: Pt[] = [];
  for (let i = -Math.ceil(far / 1.2); i * 1.2 <= far; i++)
    for (let j = -Math.ceil(far / 1.75); j * 1.75 <= far; j++) {
      const u = i * 1.2 + (r() - 0.5) * 0.16,
        v = j * 1.75 + (r() - 0.5) * 0.16;
      out.push([x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v]);
    }
  return out.sort((p, q) => Math.hypot(p[0] - x, p[1] - z) - Math.hypot(q[0] - x, q[1] - z));
}
/** Dry, off the paths and not too steep */
const level = (x: number, z: number) =>
  dry(x, z) &&
  [0, 1, 2, 3, 4].every((k) => pathAt(x + Math.cos(k * 1.26) * 0.7, z + Math.sin(k * 1.26) * 0.7) < 20) &&
  Math.abs(samp(H, x + 0.5, z) - samp(H, x - 0.5, z)) + Math.abs(samp(H, x, z + 0.5) - samp(H, x, z - 0.5)) < 0.5;

/** A board near a point, facing it, and clear of what stands at `not` */
function board(cx: number, cz: number, say: Say, not?: Pt) {
  for (let i = 0; i < 60; i++) {
    const a = i * 2.4 + cx,
      d = 1.9 + (i / 60) * 3.6,
      [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
    if (not && Math.hypot(x - not[0], z - not[1]) < 1.7) continue;
    // it is thin, so it can stand right at the edge of the road
    if (!dry(x, z) || st.houses.some((h) => outside(h, x, z) < 0.7)) continue;
    const [u, v] = [(cz - z) / d, (x - cx) / d];
    if ([-0.6, 0, 0.6].some((k) => pathAt(x + u * k, z + v * k) > 30)) continue;
    if (Math.abs(samp(H, x + u * 0.6, z + v * 0.6) - samp(H, x - u * 0.6, z - v * 0.6)) > 0.3) continue;
    if (st.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 1)) continue;
    if (
      st.trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < 1) ||
      st.fun.some((f) => Math.hypot(f.x - x, f.z - z) < 4)
    )
      continue;
    return say({ things: [{ what: 'board', x, z, a: Math.atan2(cx - x, cz - z), s: Math.round(cx * 13 + cz * 71) }] });
  }
}
/** Which houses speak for those around them, so that there is one of a thing for a whole neighbourhood */
const elder = (h: House, reach: number, of: (o: House) => boolean) =>
  !st.houses.some((o) => o !== h && of(o) && o.s < h.s && Math.hypot(o.x - h.x, o.z - h.z) < reach);
const home = (h: House) => ![BARN, CHAPEL, KEEP].includes(h.u ?? h.t ?? 0);
const LAKE = 20;
/** Where one can kneel by the water: dry ground, with the water right in front */
function bank(h: House): [x: number, z: number, a: number] | null {
  const deep = (x: number, z: number) => Math.max(0, samp(W, x, z)) - samp(H, x, z);
  for (let d = 3; d < LAKE; d += 0.8)
    for (let k = 0; k < 20; k++) {
      const b = k * 0.314 + hash(h.s, 6) * 6,
        [x, z] = [h.x + Math.cos(b) * d, h.z + Math.sin(b) * d];
      if (
        deep(x, z) > -0.04 ||
        deep(x, z) < -0.4 ||
        [0, 1, 2, 3, 4, 5].some((q) => pathAt(x + Math.cos(q * 1.047) * 1.6, z + Math.sin(q * 1.047) * 1.6) > 20)
      )
        continue;
      if (st.houses.some((o) => outside(o, x, z) < 1.4) || st.fun.some((f) => Math.hypot(f.x - x, f.z - z) < 5))
        continue;
      if (st.trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < 1)) continue;
      let best = 0,
        turn = -1;
      for (let e = 0; e < 16; e++) {
        const a = e * 0.3927,
          [u, v] = [Math.sin(a), Math.cos(a)],
          at = (p: number, q: number) => deep(x + v * p + u * q, z - u * p + v * q);
        // wet ahead, dry where the tub and the basket stand, and square to the water
        const wetAt = Math.min(at(-0.6, 0.95), at(0, 0.95), at(0.6, 0.95)),
          dryAt = -Math.max(at(-1.15, -0.4), at(1.12, -0.4), at(0, -1.1));
        if (wetAt < 0.05 || dryAt < 0.02 || Math.abs(samp(H, x - u, z - v) - samp(H, x, z)) > 0.6) continue;
        const good = Math.min(wetAt, dryAt);
        if (good > best) [best, turn] = [good, a];
      }
      if (turn >= 0) return [x, z, turn];
    }
  return null;
}

export const RULES: Rule[] = [
  {
    // a pasture that belongs to a barn has animals, with water and hay on the side of the barn
    of: 'area',
    when: (a) => pasture(a) && ROOM[herdIn(a)] !== undefined,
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
    // stones in rows that face the way the chapel does, some with more room around them than others
    of: 'area',
    when: (a) => pasture(a) && herdIn(a) === GRAVES,
    then(a, say, r) {
      const gate = gateOf(a.yard),
        turn = a.chapel?.a ?? 0,
        born = Math.max(a.yard.born ?? -99, a.chapel?.born ?? -99),
        [x, z] = a.p.reduce(([m, n], [u, v]) => [m + u / a.p.length, n + v / a.p.length], [0, 0]),
        free = plots(x, z, turn, 22, r).filter(
          (p) =>
            within(a.p, ...p) &&
            edge(a.p, ...p) > 0.95 &&
            level(...p) &&
            // where one comes in there is no grave
            !gate?.some((g) => Math.hypot(g[0] - p[0], g[1] - p[1]) < 1.8) &&
            !st.houses.some((h) => outside(h, ...p) < 1.2),
        );
      say({
        things: free
          .filter(() => r() < 0.84)
          .slice(0, 44)
          .map(([u, v], i) => ({ what: 'grave', x: u, z: v, a: turn + (r() - 0.5) * 0.14, s: a.yard.s + i, born })),
      });
    },
  },
  {
    // and without a yard for them there are a few beside the chapel
    of: 'house',
    when: (h) => (h.u ?? h.t) === CHAPEL,
    then(h, say, r, { steps, areas }) {
      if (areas.some((a) => a.chapel === h && herdIn(a) === GRAVES)) return;
      const free = plots(h.x, h.z, h.a, 7, r).filter((p) => {
        const out = outside(h, ...p);
        return (
          out > 1.1 &&
          out < 3.8 &&
          level(...p) &&
          !st.houses.some((o) => o !== h && outside(o, ...p) < 1.3) &&
          !steps.some((s) => Math.hypot(s[0] - p[0], s[1] - p[1]) < 2) &&
          !areas.some((o) => within(o.p, ...p) || edge(o.p, ...p) < 1) &&
          !st.fun.some((f) => Math.hypot(f.x - p[0], f.z - p[1]) < 4.5) &&
          !st.trees.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < 1.2)
        );
      });
      // all of them together, on the side with the most room
      const side = ([x, z]: Pt) => Math.round((Math.atan2(x - h.x, z - h.z) - h.a) / (Math.PI / 2) + 8) % 4,
        many = [0, 1, 2, 3].map((k) => free.filter((p) => side(p) === k)),
        best = many.reduce((m, l) => (l.length > m.length ? l : m));
      say({
        things: best
          .sort((p, q) => outside(h, ...p) - outside(h, ...q))
          .slice(0, 6)
          .map(([x, z], i) => ({ what: 'grave', x, z, a: h.a + (r() - 0.5) * 0.14, s: h.s + i, born: h.born })),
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
      // where there are more than a few to read it, there is also a board with news
      const news = (well?: Pt) =>
        st.houses.filter((h) => outside(h, c.x, c.z) < 11).length > 3 && board(c.x, c.z, say, well);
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
        say({ things: [{ what: 'well', x, z, a, s: Math.round(c.x * 10 + c.z * 77) }] });
        news([x, z]);
        return;
      }
      news();
    },
  },
  {
    // in a village without a crossing the board stands by the tavern
    of: 'house',
    when: (h) => isPub(h.u ?? h.t ?? 0) && elder(h, 26, (o) => isPub(o.u ?? o.t ?? 0)),
    then(h, say, r, { crossings }) {
      if (
        crossings.some(
          (c) => outside(h, c.x, c.z) < 26 && st.houses.filter((o) => outside(o, c.x, c.z) < 11).length > 3,
        )
      )
        return;
      const d = Math.max(h.w, h.d) / 2 + 1.2;
      board(h.x + Math.sin(h.a) * d, h.z + Math.cos(h.a) * d, say);
    },
  },
  {
    // where people live close to water they wash their clothes in it
    of: 'house',
    when: (h) => !h.r && home(h) && elder(h, 24, home),
    then(h, say) {
      const at = bank(h);
      if (at) say({ things: [{ what: 'laundry', x: at[0], z: at[1], a: at[2], s: h.s, born: h.born }] });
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
