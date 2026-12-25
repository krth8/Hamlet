import type { Good } from '../core/catalog';
import type { Kit } from './being';
import { trips, type Store, type Trip } from './goods';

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
  ]),
  LONG = new Set<Good>(['wood', 'planks']);
export const kitFor = (g: Good, home = false): Kit =>
  LONG.has(g) ? 'timber' : !home && HEAVY.has(g) ? 'barrow' : 'basket';
/** as far as anybody carries something. The rest is for the carts. */
const FAR = 50;
/** Something that waits for somebody to be seen with it, from a place that will do. What is there soon is not worth it. */
export const hands = (from: (s: Store) => boolean): Trip | undefined =>
  trips.find(
    (t) =>
      t.kind === 'haul' &&
      !t.shown &&
      t.left > t.long * 0.4 &&
      Math.hypot(t.from!.h.x - t.to!.h.x, t.from!.h.z - t.to!.h.z) < FAR &&
      from(t.from!),
  );
