import { ARCHERY, CAMP, FISHERY, JETTY, LOGGING, MAYPOLE, PICNIC, PLAYGROUND, QUARRY } from './fun';
import * as T from './trades';
import type { Fun } from './types';
import * as U from './uses';
import { FENCE, FIELD, GARDEN, ORCHARD } from './yards';

/**
 * Everything that can be built, and what it is for. The shelves of the builders, the goods in the village and the carts
 * between them all follow this one list. What decides where something belongs is what goes in and what comes out:
 *
 * - `raw`    makes something out of nothing but land, water and wood
 * - `craft`  makes something out of what others have made
 * - `serve`  is where people come to get something, and what is brought there is used up
 * - `home`   is where one sleeps
 * - `fun` and `watch` are for idle hours, and to keep watch
 */
export type Branch = 'raw' | 'craft' | 'serve' | 'home' | 'fun' | 'watch';
export type Good =
  | 'grain'
  | 'fruit'
  | 'greens'
  | 'herbs'
  | 'wool'
  | 'cheese'
  | 'eggs'
  | 'fish'
  | 'meat'
  | 'wood'
  | 'stone'
  | 'ore'
  | 'flour'
  | 'bread'
  | 'beer'
  | 'cloth'
  | 'pots'
  | 'chests'
  | 'charcoal'
  | 'iron'
  | 'tools'
  | 'hops'
  | 'malt'
  | 'honey'
  | 'grapes'
  | 'wine'
  | 'milk'
  | 'clay'
  | 'barrels'
  | 'planks'
  | 'hides'
  | 'leather'
  | 'shoes'
  | 'clothes'
  | 'wax'
  | 'candles'
  | 'glass';

/** Every sort of building has one number: a house that of its use, and a place in core/fun that of its kind and this */
const PLACE = 100;
export const idOf = (k: number) => PLACE + k;
/** Land that is grown on, and barns by what lives in them */
export const FARM = -1,
  GROVE = -2,
  PATCH = -3,
  FOLD = -4,
  DAIRY = -5,
  HENS = -6;

/** Groups in the toolbar, see GROUPS in input/tools: where people meet, along the roads, and what keeps watch */
export type Elsewhere = 'fun' | 'roads' | 'castle';
export interface Kind {
  id: number;
  branch: Branch;
  /** what it makes, and what that takes */
  good?: Good;
  of?: Good[];
  /** and what comes with that by itself */
  also?: Good;
  /** what is sold or used up there */
  uses?: Good[];
  /** and this too, once somebody here makes it. Nobody sends for it from far away. */
  more?: Good[];
  /** nothing comes of it in the snow */
  grows?: boolean;
  /** for land: its kind in core/yards */
  yard?: number;
  /** the group in the toolbar where it stands instead of on the shelf of its branch, or as well as there */
  shelf?: Elsewhere;
  too?: Elsewhere;
  /** not on any shelf: it comes with something else, or is only in villages from before */
  hidden?: boolean;
}
const by = (branch: Branch, l: Omit<Kind, 'branch'>[]): Kind[] => l.map((o) => ({ ...o, branch }));

/** In the order they have on their shelves */
export const CATALOG: Kind[] = [
  ...by('raw', [
    { id: FARM, yard: FIELD, good: 'grain', grows: true },
    { id: GROVE, yard: ORCHARD, good: 'fruit', grows: true },
    { id: PATCH, yard: GARDEN, good: 'greens', grows: true },
    { id: 0, yard: FENCE, too: 'roads' },
    { id: U.BARN },
    { id: FOLD, good: 'wool', hidden: true },
    { id: DAIRY, good: 'milk', hidden: true },
    { id: HENS, good: 'eggs', hidden: true },
    { id: idOf(T.HOPS), good: 'hops', grows: true },
    { id: idOf(T.VINEYARD), good: 'grapes', grows: true },
    { id: idOf(T.APIARY), good: 'honey', also: 'wax', grows: true },
    { id: idOf(T.HERBS), good: 'herbs', grows: true },
    { id: idOf(T.HUNTER), good: 'meat', also: 'hides' },
    { id: idOf(FISHERY), good: 'fish' },
    { id: idOf(LOGGING), good: 'wood' },
    { id: idOf(QUARRY), good: 'stone' },
    { id: idOf(T.CLAYPIT), good: 'clay' },
    { id: idOf(T.MINE), good: 'ore' },
  ]),
  ...by('craft', [
    { id: idOf(T.WINDMILL), good: 'flour', of: ['grain'] },
    { id: idOf(T.WATERMILL), good: 'flour', of: ['grain'] },
    // the house with sails, before there were mills of their own
    { id: U.MILL, good: 'flour', of: ['grain'], hidden: true },
    { id: U.BAKERY, good: 'bread', of: ['flour'] },
    { id: idOf(T.CREAMERY), good: 'cheese', of: ['milk'] },
    { id: idOf(T.MALTHOUSE), good: 'malt', of: ['grain'] },
    { id: idOf(T.BREWERY), good: 'beer', of: ['malt', 'hops'], uses: ['barrels'] },
    { id: idOf(T.WINERY), good: 'wine', of: ['grapes'], uses: ['barrels'] },
    { id: U.WEAVER, good: 'cloth', of: ['wool'] },
    { id: idOf(T.TAILOR), good: 'clothes', of: ['cloth'] },
    { id: idOf(T.TANNERY), good: 'leather', of: ['hides'] },
    { id: idOf(T.SHOEMAKER), good: 'shoes', of: ['leather'] },
    { id: idOf(T.CHANDLER), good: 'candles', of: ['wax'] },
    { id: U.POTTER, good: 'pots', of: ['clay'] },
    { id: idOf(T.GLASSWORKS), good: 'glass', of: ['stone', 'charcoal'] },
    { id: idOf(T.SAWMILL), good: 'planks', of: ['wood'] },
    { id: U.JOINER, good: 'chests', of: ['planks'] },
    { id: idOf(T.COOPER), good: 'barrels', of: ['planks'] },
    { id: idOf(T.CHARCOAL), good: 'charcoal', of: ['wood'] },
    { id: idOf(T.SMELTER), good: 'iron', of: ['ore', 'charcoal'] },
    { id: U.SMITHY, good: 'tools', of: ['iron'] },
    { id: idOf(T.CARTWRIGHT), uses: ['planks', 'iron'] },
    { id: idOf(T.BOATYARD), uses: ['planks'] },
    { id: idOf(T.STOREHOUSE) },
  ]),
  ...by('serve', [
    {
      id: U.SHOP,
      uses: ['bread', 'milk', 'cheese', 'eggs', 'honey', 'cloth', 'pots', 'chests', 'tools'],
      more: ['clothes', 'shoes', 'candles', 'glass'],
    },
    { id: idOf(T.MARKET), uses: ['greens', 'fruit', 'grapes', 'cheese', 'eggs', 'meat', 'honey', 'pots'] },
    { id: U.FISHER, uses: ['fish'] },
    { id: U.FLORIST },
    { id: U.PUB, shelf: 'fun', uses: ['beer', 'wine', 'bread', 'fish', 'cheese'] },
    { id: idOf(T.DOCTOR), uses: ['herbs'] },
    { id: idOf(T.HOSPITAL), uses: ['herbs'] },
    { id: idOf(T.TOWNHALL) },
    { id: idOf(T.POST) },
    { id: idOf(T.WASHHOUSE) },
    { id: idOf(T.FIREHOUSE), shelf: 'castle' },
    { id: idOf(T.SCHOOL) },
    { id: idOf(T.LIBRARY) },
    { id: U.CHAPEL, shelf: 'fun' },
    { id: idOf(T.HARBOUR) },
    { id: idOf(T.CARTER), uses: ['grain'] },
    { id: idOf(T.STOP), too: 'roads' },
  ]),
  ...by('home', [{ id: U.HOME }, { id: U.INN, too: 'fun', uses: ['beer', 'wine', 'bread', 'meat', 'eggs'] }]),
  ...by(
    'fun',
    [
      CAMP,
      PLAYGROUND,
      PICNIC,
      JETTY,
      ARCHERY,
      MAYPOLE,
      T.CAROUSEL,
      T.FOUNTAIN,
      T.PAVILION,
      T.SKITTLES,
      T.BALLOON,
      T.MAZE,
      T.BATH,
      T.THEATRE,
    ].map((k) => ({ id: idOf(k), ...(k === T.THEATRE && { more: ['candles'] }) })),
  ),
  ...by('watch', [
    { id: idOf(T.BARRACKS), uses: ['tools'] },
    { id: idOf(T.LOOKOUT) },
    { id: U.KEEP, uses: ['stone', 'wood'], hidden: true },
  ]),
];
const KINDS = new Map(CATALOG.map((o) => [o.id, o]));
export const kindOf = (id: number) => KINDS.get(id);
export const isPlace = (id: number) => id >= PLACE;

/** What is built by choosing a spot for it: the kinds in core/fun that each such builder makes, in their order */
export type Menu = Exclude<Branch, 'home'>;
export const MENU = Object.fromEntries(
  (['raw', 'craft', 'serve', 'fun', 'watch'] as const).map((m) => [
    m,
    CATALOG.filter((o) => o.branch === m && isPlace(o.id)).map((o) => o.id - PLACE),
  ]),
) as Record<Menu, number[]>;
export const menuOf = (f: Pick<Fun, 'k'>) => kindOf(idOf(f.k ?? 0))!.branch as Menu;
