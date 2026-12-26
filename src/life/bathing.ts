import { H, W, samp } from '../core/grid';
import type { Pt } from '../core/types';
import { run, touch } from '../state';
import { clear, spot, wet, type Spot } from '../world/roads';
import { out, type Being, type Pose, type Task } from './being';
import type { Chore } from './chores';
import { prop } from './props';

/** Warm days by the water: out from the shore for a swim, and then on a towel in the sun until they are dry */
const r = Math.random,
  MOST = touch ? 5 : 9,
  /** deep enough to swim in, and how far out that may be */
  DEEP = 0.5,
  REACH = 9,
  deep = (x: number, z: number) => Math.max(0, samp(W, x, z)) - samp(H, x, z),
  DYES = ['#c4685a', '#6f94ad', '#d9a94f', '#a06a92', '#efe4cb'];
interface Beach {
  /** where one goes from the grass, and the water outside */
  at: Pt;
  pool: Pt[];
}
/** looked for once for each place people come from, for as long as nothing is built */
const beaches = new Map<string, Beach | null>(),
  towels = new Map<string, Being>(),
  /** those who are at it, and until when */
  there = new Map<string, number>(),
  dried = new Set<string>();
let fresh: Being[] = [];
/** In the water or beside it, where nobody has to be helped out */
export const isBathing = (b: Being) => there.has(b.id) && !!b.pose;
function beachBy(from: Spot): Beach | null {
  const key = Math.round(from.x / 6) + ',' + Math.round(from.z / 6);
  if (beaches.has(key)) return beaches.get(key)!;
  let found: Beach | null = null;
  for (let d = 4; d < 46 && !found; d += 1.5) {
    const n = Math.ceil(d * 1.4),
      turn = r();
    for (let k = 0; k < n && !found; k++) {
      const a = ((k + turn) / n) * 6.283,
        [x, z] = [from.x + Math.cos(a) * d, from.z + Math.sin(a) * d];
      const dip = deep(x, z);
      if (dip > 0.05 || dip < -0.6 || wet(x, z)) continue;
      const pool: Pt[] = [];
      for (let e = 2; e < REACH; e += 1.3)
        for (let j = 0; j < 14; j++) {
          const q: Pt = [x + Math.cos(j * 0.449) * e, z + Math.sin(j * 0.449) * e];
          // no walls, planks or dry land on the way out
          if (deep(...q) > DEEP && [0.35, 0.55, 0.75].every((t) => deep(x + (q[0] - x) * t, z + (q[1] - z) * t) > 0.02))
            pool.push(q);
        }
      if (pool.length > 9) found = { at: [x, z], pool };
    }
  }
  beaches.set(key, found);
  return found;
}
/** Up to the chest and then afloat, and along the bottom where it is shallow */
const wade: Pose = (b, t) => {
  const water = Math.max(0, samp(W, b.x, b.z)),
    floats = water - 0.62 * b.size + Math.sin(t * 1.7 + b.s) * 0.03,
    ground = samp(H, b.x, b.z),
    swims = floats > ground;
  return { x: b.x, y: Math.max(floats, ground), z: b.z, pitch: swims ? 0.12 + Math.min(1, b.v) * 0.5 : 0 };
};
export function bathing(b: Being, child: boolean, from: Spot): Chore | null {
  if (run.year < 1 || run.year >= 1.97 || run.rain || run.light === 2 || there.size >= MOST) return null;
  const o = beachBy(from);
  if (!o) return null;
  const { at, pool } = o,
    // a place of their own in the grass
    dry = (): Pt | null => {
      for (let i = 0; i < 14; i++) {
        const a = r() * 6.283,
          d = 1 + r() * 2.6,
          q: Pt = [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d];
        if (
          deep(...q) < -0.12 &&
          clear(at, q) &&
          ![...towels.values()].some((t) => Math.hypot(t.x - q[0], t.z - q[1]) < 1.1)
        )
          return q;
      }
      return null;
    },
    lie = dry(),
    [first] = pool
      .slice()
      .sort((p, q) => Math.hypot(p[0] - at[0], p[1] - at[1]) - Math.hypot(q[0] - at[0], q[1] - at[1]));
  if (!lie) return null;
  there.set(b.id, run.time + 240);
  const swim = (q: Pt, time: number): Task => ({ route: [q], pace: 0.72, act: 'swim', time, pose: wade }),
    laps = Array.from({ length: (child ? 5 : 3) + Math.floor(r() * 3) }, () =>
      swim(pool[Math.floor(r() * pool.length)]!, 1 + r() * 3),
    );
  return {
    to: spot(...lie, 26),
    foot: true,
    tasks: [
      { route: [lie], pace: 0.8, act: 'scoop', time: 1.5, face: first },
      { route: [at], pace: child ? 1.9 : 1.1, time: child ? 0.1 : 1.2, face: first },
      swim(first!, 0.2),
      ...laps,
      swim(first!, 0.2),
      { route: [at], pace: 0.8, act: 'swim', time: 0.1, pose: wade },
      { from: at, route: [lie], pace: 1, act: 'lounge', time: 22 + r() * (child ? 14 : 34), face: first },
      { act: 'scoop', time: 1.2, face: first },
    ],
  };
}
export function keepBathing(same: boolean): Being[] {
  if (!same) beaches.clear();
  fresh = [];
  return [...towels.values()];
}
export function forgetBathing() {
  beaches.clear();
  towels.clear();
  there.clear();
  dried.clear();
  fresh = [];
}
export function stepBathing(all: Being[]) {
  if (!there.size && !towels.size) return;
  const done = new Set<string>();
  for (const b of all) {
    if (!there.has(b.id) || b.route.length || b.pose || !out(b)) continue;
    if (b.act === 'lounge') dried.add(b.id);
    // laid out before they go in, and folded up again
    if (b.act !== 'scoop' || b.settled < 0.5) continue;
    if (dried.has(b.id)) done.add(b.id);
    else if (!towels.has(b.id)) {
      const t = prop('towel', [b.x, b.z], { a: b.a, tints: [DYES[b.s % DYES.length]!, '#f4ead2', '#fff'] });
      towels.set(b.id, t);
      fresh.push(t);
    }
  }
  for (const [id, until] of there)
    if (until < run.time || done.has(id)) {
      there.delete(id);
      dried.delete(id);
      const t = towels.get(id);
      if (t) t.leaving = true;
      towels.delete(id);
    }
  all.push(...fresh);
  fresh = [];
}
