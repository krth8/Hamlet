import type { House, Pt } from '../core/types';
import { BAKERY, FISHER, INN, JOINER, KEEP, MILL, POTTER, PUB, SHOP, WEAVER } from '../core/uses';
import type { Spot } from '../world/roads';
import { run } from '../state';

/**
 * What is made in a village, and where it is wanted. Corn becomes flour, flour becomes bread, and bread is eaten. The
 * carts in life/carts take things from one place to the next. Nothing here is saved.
 */
export const GOODS = [
  'grain',
  'flour',
  'bread',
  'fish',
  'wool',
  'cloth',
  'pots',
  'chests',
  'wood',
  'stone',
  'cheese',
  'eggs',
] as const;
export type Good = (typeof GOODS)[number];
/** For uses that are not in core/uses: land that is grown on, and barns with animals */
export const FARM = -1,
  FOLD = -2,
  /** and for the places of work in core/fun */
  CATCH = -3,
  TIMBER = -4,
  ROCK = -5,
  /** barns with cows, and with pigs, goats and hens */
  DAIRY = -6,
  HENS = -7;
/** What is made at each, and out of what */
const MAKES: Record<number, { good: Good; of?: Good; byHand?: boolean }> = {
    [FARM]: { good: 'grain' },
    [FOLD]: { good: 'wool' },
    [DAIRY]: { good: 'cheese' },
    [HENS]: { good: 'eggs' },
    [MILL]: { good: 'flour', of: 'grain' },
    [BAKERY]: { good: 'bread', of: 'flour' },
    [WEAVER]: { good: 'cloth', of: 'wool' },
    [FISHER]: { good: 'fish' },
    [POTTER]: { good: 'pots' },
    [JOINER]: { good: 'chests', of: 'wood' },
    // these are only there when somebody has brought them in, see life/work
    [CATCH]: { good: 'fish', byHand: true },
    [TIMBER]: { good: 'wood', byHand: true },
    [ROCK]: { good: 'stone', byHand: true },
  },
  /** what is only sold there */
  SELLS: Record<number, Good[]> = {
    [KEEP]: ['stone', 'wood'],
    [PUB]: ['bread', 'fish', 'cheese'],
    [INN]: ['bread', 'fish', 'cheese', 'eggs'],
    [SHOP]: ['bread', 'cheese', 'eggs', 'cloth', 'fish', 'pots', 'chests'],
  },
  FULL = 4,
  /** seconds to make one, and until one is used up without anybody seeing it */
  MAKING = 22,
  USING = 80;

export interface Store {
  /** whose it is, and where */
  h: Pick<House, 's' | 'x' | 'z'>;
  use: number;
  way: Spot;
  /** whoever works there, when they are out */
  keeper?: Pt;
  /** the pasture its goods come from */
  herd?: number;
}
export let stores: Store[] = [];
const stock = new Map<string, number>(),
  key = (s: Store, g: Good) => s.h.s + g;
export const has = (s: Store, g: Good) => stock.get(key(s, g)) ?? 0;
export const add = (s: Store, g: Good, n: number) =>
  void stock.set(key(s, g), Math.max(0, Math.min(FULL * 2, has(s, g) + n)));
export const makes = (s: Store): Good | undefined => MAKES[s.use]?.good;
/** More than anybody here asks for can be taken along by those who go elsewhere */
export const spare = (s: Store) => (MAKES[s.use]?.byHand && has(s, MAKES[s.use]!.good) >= 4 ? makes(s) : undefined);
export function wants(s: Store): Good[] {
  const of = MAKES[s.use]?.of;
  return of ? [of] : (SELLS[s.use] ?? []);
}
/** Who there is now. What they had in store they keep. */
export function open(l: Store[]) {
  stores = l;
  for (const s of l) {
    const g = makes(s);
    // there is always a little to begin with
    if (g && !stock.has(key(s, g))) add(s, g, 2);
  }
}
export function forgetGoods() {
  stores = [];
  stock.clear();
  market.until = 0;
}
/** Somebody buys something there. False when the shelves are empty. */
export function buy(house: number): boolean {
  const s = stores.find((o) => o.h.s === house);
  if (!s) return false;
  const l = [...(SELLS[s.use] ?? []), ...(MAKES[s.use] ? [MAKES[s.use]!.good] : [])]
    .filter((g) => has(s, g) >= 1)
    .sort((a, b) => has(s, b) - has(s, a));
  if (!l[0]) return false;
  add(s, l[0], -1);
  return true;
}
export function stepGoods(dt: number) {
  if (run.light === 2) return;
  for (const s of stores) {
    const m = MAKES[s.use];
    // nothing grows in the snow, but what was brought in lasts
    if (m && !m.byHand && has(s, m.good) < FULL && !(run.winter && s.use === FARM)) {
      const n = Math.min(dt / MAKING, m.of ? has(s, m.of) : 1);
      if (m.of) add(s, m.of, -n);
      add(s, m.good, n);
    }
    for (const g of SELLS[s.use] ?? []) add(s, g, -dt / USING);
  }
}
/** Where a merchant is selling from a cart, and until when */
export const market: { way: Spot; at: Pt; until: number } = { way: { x: 0, z: 0, node: -1 }, at: [0, 0], until: 0 };
