import { FENCE, FIELD } from '../core/yards';
import { CATALOG, MENU, idOf, isPlace, kindOf, type Kind, type Menu } from '../core/catalog';
import { DOME, GABLE, ONION, SIDE, carryOf, crownOf, isAloft } from '../core/castle';
import { WALLED } from '../core/made';
import type { House } from '../core/types';
import { BARN, CHAPEL, HOME, MILL } from '../core/uses';
import type { SculptMode } from '../core/sculpt';
import { TABS, bench, castle, kinds, tool, trade, type Group, type Tab, type ToolName } from '../input/tools';
import { AUTO, KINDS, MODES, SIGNS, TOOLS, USES, type Item } from './icons';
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
/** The same for the walls of places, which are what suits each of them unless something else is chosen */
export const WALLS: Item[] = [['As it usually is', AUTO(P.ofFrame)], ...MADE];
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
const drawn = (u: number, [name, icon]: Item, style: number): Item => [name, BUILT[u]?.[style] ?? icon];
/** What houses are used for, drawn in a style. The mill from before is only for those that are one. */
export const uses = (style: number, now?: number): [use: number, item: Item][] =>
  USES.filter(([u]) => u !== MILL || now === MILL).map(([u, ...item]) => [u, drawn(u, item, style)]);

const CASTLE: [name: string, stone: string, wood: string][] = [
  ['Castle wall', P.wall, P.palisade],
  ['Tower', P.tower, P.woodTower],
  ['Square tower', P.squareTower, P.logTower],
  ['Keep', P.block, P.logBlock],
  ['Hall', P.hall, P.logHall],
  ['Great tower', P.keep, P.woodKeep],
  ['Domed tower', P.domed, P.logDomed],
];
/** What a part of a castle is called, and its picture */
export function partAs(h: House, wood: boolean): Item {
  const small = Math.min(h.w, h.d) < 3.4,
    top = crownOf(h),
    as = (k: number, name?: string): Item => [name ?? CASTLE[k]![0], CASTLE[k]![wood ? 2 : 1]];
  if (carryOf(h)?.how === 'span') return as(0, 'Bridge');
  if (top === DOME || top === ONION) return as(6);
  if (h.r) return as(1, h.on && isAloft(h) ? 'Turret' : undefined);
  if (h.on?.at === SIDE && isAloft(h) && h.d < 2.6) return as(top === GABLE ? 4 : 3, 'Bay');
  return as(top === GABLE ? 4 : small ? 2 : 3);
}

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
/** What the walls of the place that a tool makes can be: one choice for all that is built, the same as for houses */
const wallsOf = (t: ToolName): Choice[] =>
  t in MENU && WALLED.has(MENU[t as Menu][kinds[t] ?? 0]!) ? kindsOf('house', WALLS) : [];

/** Kinds of a tool that shares its builder with others: choosing one is to choose the tool as well */
const own = (t: ToolName): Choice[] =>
  kindsOf(t).map((c) => ({ ...c, on: c.on && tool.name === t, pick: () => (use(t), c.pick()) }));

/** One building on a shelf, whichever tool it is that makes it */
function building({ id, yard, branch }: Kind, style: number): Choice {
  const t = tool.name;
  if (yard !== undefined) {
    const now = kinds.farm ?? 0,
      // all fences are one thing, made of something
      k = yard < FIELD ? fence : yard;
    return {
      item: yard < FIELD ? ['Fence', KINDS.farm![fence]![1]] : KINDS.farm![yard]!,
      on: t === 'farm' && (yard < FIELD ? now < FIELD : now === yard),
      pick: () => (use('farm'), void (kinds.farm = k)),
    };
  }
  if (isPlace(id)) {
    const by = branch as Menu,
      k = MENU[by].findIndex((o) => idOf(o) === id);
    return { ...kindsOf(by)[k]!, on: t === by && (kinds[by] ?? 0) === k, pick: () => (use(by), void (kinds[by] = k)) };
  }
  return {
    item: drawn(id, SIGNS[id]!, style),
    on: t === 'house' && trade.use === id,
    pick: () => (use('house'), void (trade.use = id)),
  };
}
/** Any building at all, picked up by its number in core/catalog */
export function takeUp(id: number) {
  const o = kindOf(id);
  if (!o) return;
  // the other two have groups of their own
  const tab = TABS.find((k) => k === o.branch);
  if (tab) bench.tab = tab;
  building(o, 0).pick();
}
/** What was chosen last from each shelf of buildings */
const latest: Partial<Record<Tab, number>> = {};
/** Take out another shelf, with what was chosen there the last time */
export function openTab(tab: Tab) {
  bench.tab = tab;
  shelf('build').things[latest[tab] ?? 0]!.pick();
}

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
      // a bridge is of stone or wood, or hangs in ropes
      if (t === 'bridge')
        made.forEach((c, k) => (c.item = [c.item[0], [AUTO(P.ofStone), P.ofStone, P.ofWood, P.hangBridge][k]!]));
      return { things: (['path', 'bridge', 'lamp'] as const).map(toolAs), made };
    }
    case 'build': {
      const style = Math.max(0, (kinds.house ?? 0) - 1),
        now = kinds.farm ?? 0,
        tab = bench.tab;
      if (now < FIELD) fence = now;
      return {
        things: [
          ...(tab === 'home'
            ? [
                {
                  item: ['Whatever suits the place', AUTO(HOUSES[style]!)] as Item,
                  on: t === 'house' && trade.use === undefined,
                  pick: () => (use('house'), void delete trade.use),
                },
              ]
            : []),
          ...CATALOG.filter((o) => o.branch === tab && !o.hidden).map((o) => building(o, style)),
        ].map((c, k) => ({ ...c, pick: () => ((latest[tab] = k), c.pick()) })),
        made:
          t === 'house'
            ? kindsOf('house', [['Like the neighbours', AUTO(P.ofFrame)], ...MADE])
            : t === 'farm' && now < FIELD
              ? kindsOf('farm').slice(FENCE, FIELD)
              : wallsOf(t),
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
            ? wallsOf(t)
            : [MADE[1]!, MADE[2]!].map((item, k) => ({
                item,
                on: +castle.wood === k,
                pick: () => void (castle.wood = !!k),
              })),
      };
    case 'fun':
      return { things: own('fun'), made: wallsOf(t) };
    default:
      return { things: [], made: [] };
  }
}
