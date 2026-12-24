import { FENCE, FIELD, GARDEN, ORCHARD } from '../core/yards';
import { BARN, CHAPEL, HOME, MILL } from '../core/uses';
import type { SculptMode } from '../core/sculpt';
import { castle, kinds, tool, trade, type Group, type ToolName } from '../input/tools';
import { AUTO, KINDS, MODES, TOOLS, USES, type Item } from './icons';
import { PICTURES as P } from './pictures';

/** Something to choose: its name, its picture, whether it is chosen, and how to choose it */
export interface Choice {
  item: Item;
  on: boolean;
  pick(): void;
}
/** What a builder makes, and what the chosen one of these can be made of. All are drawn in the chosen material. */
export interface Shelf {
  things: Choice[];
  made: Choice[];
}
/** The materials of houses, in the order of STYLES */
export const MADE: Item[] = [
  ['Timber frame', P.ofFrame],
  ['Stone', P.ofStone],
  ['Logs', P.ofWood],
];
/** How a home can be put together, in the order of SHAPES */
export const OUTLINES: Item[] = [
  ['Plain house', P.timbered],
  ['Roof that sweeps down', P.catslide],
  ['Stepped gable', P.stepped],
  ['Corner turret', P.turreted],
  ['Bent roof', P.gambrelled],
  ['Rooms on posts', P.arcade],
];
/** What a pasture can be, in the order of core/yards */
export const HERDS: Item[] = [
  ['Flower meadow', P.blooms],
  ['Sheep farm', P.sheep],
  ['Dairy farm', P.cow],
  ['Smallholding with pigs, goats and hens', P.pig],
  ['Horses for the plough', P.cob],
  ['Graveyard', P.graves],
];
const HOUSES = [P.timbered, P.stony, P.logged],
  /** these are buildings of their own, and the others are known by what is made there */
  BUILT: Record<number, string[]> = {
    [HOME]: HOUSES,
    [BARN]: [P.barn, P.stoneBarn, P.logBarn],
    [MILL]: [P.mill, P.stoneMill, P.logMill],
    [CHAPEL]: [P.chapel, P.stoneChapel, P.logChapel],
  };
/** What houses are used for, drawn in a style */
export const uses = (style: number): [use: number, item: Item][] =>
  USES.map(([u, name, icon]) => [u, [name, BUILT[u]?.[style] ?? icon]]);

const CASTLE: [name: string, stone: string, wood: string][] = [
  ['Castle wall', P.wall, P.palisade],
  ['Tower', P.tower, P.woodTower],
  ['Square tower', P.squareTower, P.logTower],
  ['Block', P.block, P.logBlock],
  ['Hall', P.hall, P.logHall],
  ['Great tower', P.keep, P.woodKeep],
];
/** What a box in a castle can be made into, in the order of core/uses */
export const PARTS = (wood: boolean): Item[] =>
  [CASTLE[5]!, CASTLE[3]!, CASTLE[4]!].map(([name, ...by]) => [name, by[+wood]!]);

const use = (t: ToolName) => void (tool.name = t),
  /** a kind of what a tool makes */
  kindsOf = (t: ToolName, list = KINDS[t]!): Choice[] =>
    list.map((item, k) => ({ item, on: (kinds[t] ?? 0) === k, pick: () => void (kinds[t] = k) })),
  /** a tool, in the picture of the kind it makes now */
  toolAs = (t: ToolName): Choice => ({
    item: [TOOLS[t][0], KINDS[t]![kinds[t] ?? 0]![1]],
    on: tool.name === t,
    pick: () => use(t),
  });
/** The fence that was made last, to come back to after a field */
let fence = 0;

/** Kinds of a tool that shares its builder with others: choosing one is to choose the tool as well */
const own = (t: ToolName): Choice[] =>
  kindsOf(t).map((c) => ({ ...c, on: c.on && tool.name === t, pick: () => (use(t), c.pick()) }));

export function shelf(g: Group): Shelf {
  const t = tool.name;
  switch (g) {
    case 'land':
      return {
        things: [
          ...(Object.entries(MODES) as [SculptMode, Item][]).map(([k, item]) => ({
            item,
            on: t === 'land' && tool.mode === k,
            pick() {
              use('land');
              tool.mode = k;
            },
          })),
          toolAs('stream'),
          toolAs('tree'),
        ],
        made: t === 'land' ? [] : kindsOf(t),
      };
    case 'roads': {
      const made = kindsOf(t);
      // a bridge is of stone or wood
      if (t === 'bridge') made.forEach((c, k) => (c.item = [c.item[0], [AUTO(P.ofStone), P.ofStone, P.ofWood][k]!]));
      return { things: (['path', 'bridge', 'lamp'] as const).map(toolAs), made };
    }
    case 'houses': {
      const k = kinds.house ?? 0,
        style = Math.max(0, k - 1);
      return {
        things: [
          {
            item: ['Whatever suits the place', AUTO(HOUSES[style]!)],
            on: trade.use === undefined,
            pick: () => void delete trade.use,
          },
          ...uses(style).map(([u, item]): Choice => ({ item, on: trade.use === u, pick: () => void (trade.use = u) })),
        ],
        made: kindsOf('house', [['Like the neighbours', AUTO(P.ofFrame)], ...MADE]),
      };
    }
    case 'castle':
      return {
        things: [
          ...CASTLE.map(([name, ...by], k): Choice => ({
            item: [name, by[+castle.wood]!],
            on: t === 'tower' && (kinds.tower ?? 0) === k,
            pick: () => (use('tower'), void (kinds.tower = k)),
          })),
          ...own('watch'),
        ],
        made:
          t !== 'tower'
            ? []
            : [MADE[1]!, MADE[2]!].map((item, k) => ({
                item,
                on: +castle.wood === k,
                pick: () => void (castle.wood = !!k),
              })),
      };
    case 'farm': {
      const now = kinds.farm ?? 0,
        list = KINDS.farm!;
      if (now < FIELD) fence = now;
      return {
        things: [
          { item: ['Fence', list[fence]![1]] as Item, on: now < FIELD, pick: () => void (kinds.farm = fence) },
          ...kindsOf('farm').filter((_, k) => k === FIELD || k === ORCHARD || k === GARDEN),
        ],
        made: now < FIELD ? kindsOf('farm').slice(FENCE, FIELD) : [],
      };
    }
    case 'work':
    case 'town':
    case 'fun':
      return { things: own(g), made: [] };
    default:
      return { things: [], made: [] };
  }
}
