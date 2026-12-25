import type { House, Pt } from '../core/types';
import { isPlace, kindOf, type Good } from '../core/catalog';
import type { Spot } from '../world/roads';
import { run } from '../state';

/**
 * What there is in store in a village. What each makes and wants is in core/catalog: corn becomes flour, flour becomes
 * bread, and bread is eaten. The carts in life/carts take it from one place to the next. Nothing here is saved.
 */
const FULL = 4,
  /** seconds to make one, and until one is used up without anybody seeing it */
  MAKING = 22,
  USING = 80;

export interface Store {
  /** whose it is, and where */
  h: Pick<House, 's' | 'x' | 'z'>;
  /** its number in core/catalog */
  use: number;
  /** how much faster than a small one it works */
  much?: number;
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
export const makes = (s: Store): Good | undefined => kindOf(s.use)?.good;
/** More than anybody here asks for can be taken along by those who go elsewhere */
export const spare = (s: Store): Good | undefined => {
  const o = kindOf(s.use);
  return o?.good && o.branch === 'raw' && isPlace(o.id) && has(s, o.good) >= FULL ? o.good : undefined;
};
export function wants(s: Store): Good[] {
  const o = kindOf(s.use);
  return [...(o?.of ?? []), ...(o?.uses ?? [])];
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
  const o = kindOf(s.use),
    l = [...(o?.uses ?? []), ...(o?.good ? [o.good] : [])]
      .filter((g) => has(s, g) >= 1)
      .sort((a, b) => has(s, b) - has(s, a));
  if (!l[0]) return false;
  add(s, l[0], -1);
  return true;
}
export function stepGoods(dt: number) {
  if (run.light === 2) return;
  for (const s of stores) {
    const o = kindOf(s.use);
    if (!o) continue;
    // nothing grows in the snow, but what was brought in lasts
    if (o.good && !o.byHand && has(s, o.good) < FULL && !(run.winter && o.grows)) {
      const n = Math.min((dt / MAKING) * (s.much ?? 1), ...(o.of ?? []).map((g) => has(s, g)));
      for (const g of o.of ?? []) add(s, g, -n);
      add(s, o.good, n);
    }
    for (const g of o.uses ?? []) add(s, g, -dt / USING);
  }
}
/** Where a merchant is selling from a cart, and until when */
export const market: { way: Spot; at: Pt; until: number } = { way: { x: 0, z: 0, node: -1 }, at: [0, 0], until: 0 };
