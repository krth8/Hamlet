import type { Good } from '../core/catalog';
import type { Kit } from './being';
import { onFoot } from './ways';
import { AFAR, trips, type Store, type Trip } from './goods';

/** Those who are seen to carry what is on its way in life/goods. It gets there whether they are seen or not. */
const HEAVY = new Set<Good>([
    'grain',
    'flour',
    'malt',
    'stone',
    'ore',
    'iron',
    'clay',
    'charcoal',
    'barrels',
    'beer',
    'wine',
    'chests',
    'grapes',
    'milk',
    'hides',
    'glass',
  ]),
  LONG = new Set<Good>(['wood', 'planks']);
export const kitFor = (g: Good, home = false): Kit =>
  LONG.has(g) ? 'timber' : !home && HEAVY.has(g) ? 'barrow' : 'basket';
/** nobody is away with something for longer than this, and how fast they go when they have a load one of the ways */
const LONGEST = 240,
  PACE = 0.95;
/**
 * Something that waits for somebody to be seen with it, from a place that will do, for those with so many seconds to go
 * there and back. What is there soon is not worth it.
 */
export const hands = (from: (s: Store) => boolean, time = LONGEST): Trip | undefined =>
  trips.find((t) => {
    if (t.kind !== 'haul' || t.shown || t.by || t.left <= t.long * 0.4 || !from(t.from!)) return false;
    const [a, b] = [t.from!.h, t.to!.h],
      far = Math.hypot(a.x - b.x, a.z - b.z);
    // as far as anybody carries something, unless there is no cart to do it
    return (t.slow || far < AFAR + 5) && (onFoot(a, b) * 2) / PACE < Math.min(time, LONGEST);
  });
/** Something that waits for a cart from there to be seen with it */
export const loads = (carter: number): Trip | undefined =>
  trips.find((t) => t.by?.h.s === carter && !t.shown && t.left > t.long * 0.4);
/** Which carts are out, by the number of their carter and where in the row they stand */
export const rolling = new Set<string>();
export const berth = (carter: number, n: number) => carter + ':' + n;
