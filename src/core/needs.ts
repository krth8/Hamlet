import { INN, CHAPEL, PUB } from './uses';
import { CATALOG, idOf, kindOf, type Good } from './catalog';
import * as T from './trades';

/**
 * What a village needs, in numbers. Nothing here changes or knows who is out walking: life/goods keeps the books by these
 * rules, and the same rules can be kept by a server one day. All rates are for one day, see DAY in clock.ts.
 */
/** `cosy`: nobody minds what is missing, and money does not matter. `life`: they do, and it does. */
export type Mode = 'cosy' | 'life';

/** What every household has in the pantry: any of these will do, and so much of it goes for each of them in a day */
export type Basic = 'food' | 'heat' | 'drink' | 'wares';
export const BASICS: Record<Basic, { of: Good[]; day: number }> = {
  food: { of: ['bread', 'fish', 'meat', 'cheese', 'eggs', 'milk', 'fruit', 'greens'], day: 1 },
  heat: { of: ['wood', 'charcoal'], day: 0.3 },
  drink: { of: ['beer', 'wine'], day: 0.25 },
  wares: { of: ['cloth', 'pots', 'chests', 'tools', 'honey', 'clothes', 'shoes', 'candles', 'glass'], day: 0.15 },
};
export const BASIC = Object.keys(BASICS) as Basic[];

export type Need = Basic | 'fun' | 'faith' | 'health' | 'learning' | 'safety' | 'travel' | 'deliveries';
/** How much each matters, and how many have to live there before anybody expects it */
export const NEED: Record<Need, { weight: number; from: number }> = {
  food: { weight: 3, from: 0 },
  heat: { weight: 1.5, from: 0 },
  fun: { weight: 1, from: 8 },
  wares: { weight: 1, from: 15 },
  drink: { weight: 0.5, from: 25 },
  faith: { weight: 0.5, from: 25 },
  health: { weight: 1, from: 40 },
  learning: { weight: 1, from: 50 },
  safety: { weight: 0.75, from: 70 },
  // it is always there, but how much it matters follows from how far they have to walk, see `strides`
  travel: { weight: 1.5, from: 0 },
  // and this one from how much there is to bring over long ways, from the one place to the other
  deliveries: { weight: 1.5, from: 0 },
};
export const NEEDED = Object.keys(NEED) as Need[];
/** From 0 to 1, how much the needs matter that grow with the village. All the others matter as they are. */
export type Much = Partial<Record<Need, number>>;
/** How many people each place does for, when it is as large as it usually is */
export const SERVES: Partial<Record<Need, Record<number, number>>> = {
  health: { [idOf(T.DOCTOR)]: 60, [idOf(T.HOSPITAL)]: 160 },
  learning: { [idOf(T.SCHOOL)]: 90, [idOf(T.LIBRARY)]: 60 },
  faith: { [CHAPEL]: 120, [idOf(T.TOWNHALL)]: 200 },
  safety: { [idOf(T.BARRACKS)]: 150, [idOf(T.FIREHOUSE)]: 120, [idOf(T.LOOKOUT)]: 80 },
};
/** How far people go for these, and how many sorts of amusement are plenty */
export const NEAR = 95,
  SORTS = 3;
/** How many there is company for in a pub, for each of its seats, and what is drunk there in a day by whoever has one */
export const EACH = 8,
  DRUNK = 0.5;
export const amuses = (id: number) => kindOf(id)?.branch === 'fun' || id === idOf(T.MARKET) || id === PUB || id === INN;

/** What is used up in a day where nothing is made of it and nobody takes it home */
export const UPKEEP: Record<number, number> = {
  [idOf(T.DOCTOR)]: 3,
  [idOf(T.HOSPITAL)]: 6,
  [idOf(T.BARRACKS)]: 2,
  [idOf(T.CARTWRIGHT)]: 4,
  [idOf(T.BOATYARD)]: 5,
  // what the horses eat
  [idOf(T.CARTER)]: 2,
  // light on the stage
  [idOf(T.THEATRE)]: 3,
};

/** On foot, so many metres are no trouble, and so many more on top of that are as much as anybody can stand */
export const STROLL = 100,
  TOO_FAR = 80;
/** All the ways a household has to go, in metres on foot, and what they come to with the coach where that is quicker */
export function strides(ways: { walk: number; with: number }[]): { much: number; met: number } {
  if (!ways.length) return { much: 0, met: 1 };
  const over = (k: 'walk' | 'with') => ways.reduce((n, w) => n + Math.max(0, w[k] - STROLL), 0) / ways.length,
    all = over('walk');
  return { much: Math.min(1, all / TOO_FAR), met: all ? 1 - over('with') / all : 1 };
}

/** From 0 to 1, how well things are, when these are met so far and so many live there */
export function wellBeing(met: Partial<Record<Need, number>>, people: number, much: Much = {}): number {
  let sum = 0,
    all = 0;
  for (const n of NEEDED) {
    const { weight, from } = NEED[n];
    if (people < from) continue;
    const w = weight * (much[n] ?? (n === 'travel' || n === 'deliveries' ? 0 : 1));
    all += w;
    sum += w * (met[n] ?? 0);
  }
  return all ? sum / all : 1;
}

/* ---- money, which only counts in `life` ---- */
/** the most that can be asked of anybody, and what they put up with when all is well */
export const MOST_TAX = 0.4,
  /** what one grown-up earns in a day */
  WAGE = 8,
  /** what those who work for everybody are paid in a day, for each place */
  SALARY = 9,
  START = 120;
/** a stop costs less than a school */
export const costOf = (id: number) => (!PUBLIC.has(id) ? 0 : id === idOf(T.STOP) ? 3 : SALARY);
export const PUBLIC = new Set(
  [T.TOWNHALL, T.SCHOOL, T.LIBRARY, T.DOCTOR, T.HOSPITAL, T.BARRACKS, T.FIREHOUSE, T.LOOKOUT, T.WASHHOUSE, T.STOP].map(
    idOf,
  ),
);
export const bears = (well: number) => 0.05 + 0.25 * well;
/** How well they are when they pay so much. What they put up with follows from what they have, not from the tax. */
export const taxed = (well: number, tax: number) => Math.max(0, well - Math.max(0, tax - bears(well)) * 2.5);
/** What one is worth: more for every pair of hands it has been through */
const worth = new Map<Good, number>();
export function price(g: Good): number {
  if (worth.has(g)) return worth.get(g)!;
  worth.set(g, 1);
  const by = MAKERS.get(g),
    v = 1 + (by?.length ? by.reduce((s, o) => s + price(o), 0) * 0.8 : 0);
  worth.set(g, v);
  return v;
}
const MAKERS = new Map<Good, Good[]>();
for (const o of CATALOG) {
  if (o.good && o.of) MAKERS.set(o.good, o.of);
}
/** From far away it costs more, and what is sold there brings in less */
export const DEAR = 2,
  CHEAP = 0.5;
