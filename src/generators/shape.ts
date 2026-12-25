import { clamp, rng } from '../core/math';
import type { House } from '../core/types';
import { BAKERY, BARN, CHAPEL, FISHER, FLORIST, INN, JOINER, POTTER, SHOP, SMITHY, WEAVER, isPub } from '../core/uses';

/** How a house is put together, apart from what it is made of. The first six are for homes, in the order of House.f. */
export const SHAPES = ['plain', 'catslide', 'stepped', 'turret', 'gambrel', 'arcade'] as const;
export type Shape =
  (typeof SHAPES)[number] | 'oven' | 'forge' | 'glasshouse' | 'boatshed' | 'kiln' | 'loft' | 'belfry' | 'gallery';
/** The shape of each trade. A pub has none of its own but a tall wing and a gallery, see plan.ts. */
const OF: Partial<Record<number, Shape>> = {
  [BARN]: 'gambrel',
  [SHOP]: 'arcade',
  [BAKERY]: 'oven',
  [SMITHY]: 'forge',
  [JOINER]: 'forge',
  [FISHER]: 'boatshed',
  [CHAPEL]: 'belfry',
  [FLORIST]: 'glasshouse',
  [WEAVER]: 'loft',
  [POTTER]: 'kiln',
  [INN]: 'gallery',
};
/** How common each is among homes, by building style */
const COMMON = [
  [2, 2, 0.7, 1.6, 1.2, 1.4],
  [2, 1.2, 2.2, 1.6, 0.4, 0.8],
  [2, 1.6, 0, 0, 2, 1.8],
];
export function shapeOf(h: House, use: number, style: number, kind: string): Shape {
  if (h.r || kind === 'shed') return 'plain';
  if (kind === 'barn') return 'gambrel';
  if (use) return OF[use] ?? 'plain';
  if (h.f !== undefined) return SHAPES[h.f] ?? 'plain';
  const odds = COMMON[style] ?? COMMON[0]!;
  let pick = rng(h.s * 17 + 3)() * odds.reduce((a, b) => a + b, 0);
  return SHAPES[odds.findIndex((o) => (pick -= o) <= 0)] ?? 'plain';
}

/** Part of the ground belongs to something beside the house itself. Null: the house takes it all. */
export function strip(shape: Shape, len: number, deep: number): { size: number; least: number } | null {
  /** the radius of something round: a third of it is inside the wall */
  const round = (R: number) => ({ size: R * 1.3, least: 2.4 });
  switch (shape) {
    case 'oven':
      return round(clamp(Math.min(len * 0.24, deep * 0.36), 0.85, 1.6));
    case 'kiln':
      return round(clamp(Math.min(len * 0.24, deep * 0.36), 0.8, 1.6));
    case 'turret':
      return { size: turretSize(len, deep) * 0.7, least: 2.4 };
    case 'catslide':
      return { size: clamp(len * 0.36, 1, 1.9), least: 2.1 };
    case 'arcade':
      return { size: clamp(len * 0.32, 1.1, 1.5), least: 2.1 };
    case 'gallery':
      return { size: clamp(len * 0.28, 1, 1.35), least: 2.3 };
    case 'forge':
      return { size: clamp(len * 0.46, 2.2, 3.7), least: 2.1 };
    case 'loft':
      return { size: clamp(len * 0.4, 1.9, 3.2), least: 2.2 };
    case 'glasshouse':
      return { size: clamp(len * 0.52, 2, 3.4), least: 2.1 };
    case 'boatshed':
      return { size: clamp(len * 0.36, 1.5, 2), least: 2.1 };
    case 'belfry':
      return { size: clamp(Math.min(len, deep) * 0.42, 1.35, 1.9) * 0.8, least: 2.6 };
    default:
      return null;
  }
}
export const turretSize = (len: number, deep: number) => clamp(Math.min(len, deep) * 0.25, 0.75, 1.1);
/** Rooms on the floors above, over the open ground beside the house */
export const roomy = (s?: Shape) => s === 'arcade' || s === 'forge';
/** The roof covers that as well */
export const roofed = (s?: Shape) => roomy(s) || s === 'loft' || s === 'gallery';

const floorOf = (h: House) => (h.r ? 8 : h.w * h.d) * Math.min(3, h.n),
  /** each of these is as much floor as calls for one more to work there */
  MORE = [34, 62, 95, 135, 190];
/** How large the business is, from the floor there is for it: 0, 1 or 2 */
export const gradeOfHouse = (h: House) => Math.min(2, MORE.filter((o) => floorOf(h) > o).length);
/** How many there is work for: more in a pub than behind a counter, and fewest where things are made by hand */
export const staffOf = (h: House, use: number) =>
  1 + Math.min(isPub(use) ? 5 : use === SHOP || use === BAKERY ? 3 : 2, MORE.filter((o) => floorOf(h) > o).length);
/** How many guests there is room for at once, inside and out */
export const guestsOf = (h: House, use: number) =>
  isPub(use)
    ? Math.round(clamp(4 + (floorOf(h) - 20) / 7, 4, 20))
    : Math.round(clamp(floorOf(h) / (use === SHOP || use === BAKERY ? 14 : 30), 2, 8));

/** Roofs that go well with each trade, in every building style. For homes it is left to chance. */
const ROOF: Partial<Record<number, [tale: number, stone: number, norse: number]>> = {
  [BARN]: [2, 0, 0],
  2: [2, 0, 0],
  [SHOP]: [0, 3, 2],
  [BAKERY]: [0, 3, 2],
  [SMITHY]: [1, 1, 1],
  6: [3, 2, 1],
  [FISHER]: [1, 1, 3],
  [CHAPEL]: [1, 1, 1],
  [FLORIST]: [3, 3, 0],
  [WEAVER]: [3, 2, 1],
  [POTTER]: [0, 3, 2],
  [JOINER]: [2, 0, 0],
  [INN]: [0, 1, 2],
};
export const fittingRoof = (use: number, style: number) => ROOF[use]?.[style as 0 | 1 | 2];
