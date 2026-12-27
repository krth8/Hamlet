import { SIDE, TEETH, built, carryOf, crownOf, isPart, partsOf, roofAt, spanOfPart, wallAt } from '../core/castle';
import { outside } from '../core/terrain';
import type { House, Pt } from '../core/types';
import { world } from '../generators/plan';
import type { Fort } from './fort';

/**
 * Ways about a castle high over the ground: doors in its walls that lead out on a flat roof, on a bridge to another
 * tower, or on the walk of a ring wall. They follow from how the parts stand, and are never saved.
 */
export interface Door {
  /** right inside the wall, and a step out of it */
  into: Pt;
  by: Pt;
  /** height of what one steps out on */
  y: number;
}
/** Doors in the walls of a part, by its seed: which face, how far along it, and how high over its floor */
export const highs = new Map<number, [t: number, u: number, y: number][]>();
/** Doors that lead out on a flat part, by its seed. A bridge has one at either end. */
export const decks = new Map<number, Door[]>();
/** The least height of a wall that a door needs */
export const DOOR = 1.9;
/** Nothing walks on a roof that is narrower than this */
const LEAST = 1.35;

const between = (a: number) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
function lead(h: House, o: House, way: 1 | -1): { door: Door; high: [number, number, number] } | null {
  const y = roofAt(h) + 0.08,
    [, d] = spanOfPart(h);
  if (y - o.y < 0 || roofAt(o) < y + DOOR) return null;
  for (let v = 0; v < d / 2 + 1; v += 0.05) {
    const at = world(h, 0, way * v);
    if (outside(o, ...at) > 0) continue;
    const w = wallAt(o, ...at);
    // straight at it, or nearly
    if (!w || between(w.a - (h.a + (way > 0 ? Math.PI : 0))) > 0.7) return null;
    const step = (k: number): Pt => [w.x + Math.sin(w.a) * k, w.z + Math.cos(w.a) * k],
      by = step(0.5);
    if (outside(h, ...by) > -0.2) return null;
    return { door: { into: step(-0.5), by, y }, high: [w.t, w.u, y - o.y] };
  }
  return null;
}
/** Looks for all of them anew */
export function seekDoors(forts: readonly Fort[]) {
  highs.clear();
  decks.clear();
  const add = (o: House, high: [number, number, number]) => {
    const l = highs.get(o.s) ?? [];
    l.push(high.map((v) => Math.round(v * 1000) / 1000) as typeof high);
    highs.set(o.s, l);
  };
  const all = partsOf();
  for (const h of all) {
    if (h.on?.at !== SIDE || crownOf(h) !== TEETH || Math.min(...spanOfPart(h)) < LEAST) continue;
    const host = built().find((o) => o.s === h.on!.on),
      [, d] = spanOfPart(h),
      tip = world(h, 0, d / 2 + 0.25),
      far =
        !h.r &&
        carryOf(h)?.how === 'span' &&
        all.find((o) => o !== h && o !== host && outside(o, ...tip) < 0 && roofAt(o) > roofAt(h) + DOOR);
    const doors: Door[] = [];
    for (const [o, way] of [
      [host, -1],
      [far, 1],
    ] as const) {
      const l = o && isPart(o) ? lead(h, o, way) : null;
      if (!l) continue;
      doors.push(l.door);
      add(o as House, l.high);
    }
    if (doors.length) decks.set(h.s, doors);
  }
  for (const f of forts)
    for (const q of f.doors) {
      const o = q.of !== undefined && all.find((p) => p.s === q.of);
      if (o) add(o, [q.t, q.u, q.y - o.y]);
    }
}
