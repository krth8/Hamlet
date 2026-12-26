import type { Good } from '../core/catalog';
import type { Need } from '../core/needs';
import { disc, p, type Item } from './icons';
import { PICTURES as P } from './pictures';

/** Small drawings of what is made and used, and of how those who live here are. Each has a shape of its own. */
const CREAM = '#f7edd3',
  BROWN = '#a5703f',
  GREEN = '#7d9a45',
  RED = '#b5432f',
  GOLD = '#dda63f',
  GREY = '#b9ad97',
  STEEL = '#8fa3ae';
const sack = (fill: string, on: string) =>
  p('M9 11C4 17 4 27 7 29h18c3-2 3-12-2-18Z', fill) + p('M9 11h14M11 10 9 4c4 2 10 2 14 0l-2 6', fill) + on;
const ear = (x: number, y: number, k: number, fill = GOLD) =>
  p(`M${x} ${y + 26 * k}V${y + 8 * k}`) +
  [8, 13, 18]
    .map((d) =>
      [-1, 1]
        .map((s) =>
          p(
            `M${x} ${y + (d + 5) * k}q${6 * s * k} 0 ${6 * s * k} ${-7 * k}q${-6 * s * k} 0 ${-6 * s * k} ${7 * k}Z`,
            fill,
          ),
        )
        .join(''),
    )
    .join('') +
  p(`M${x} ${y + 8 * k}q${-4 * k} ${-4 * k} 0 ${-8 * k}q${4 * k} ${4 * k} 0 ${8 * k}Z`, fill);

export const GOODS: Record<Good, Item> = {
  grain: ['Grain', ear(16, 3, 1)],
  fruit: [
    'Fruit',
    p('M16 11c-4-3-11-1-11 7 0 7 5 11 8 11 1 0 2-1 3-1s2 1 3 1c3 0 8-4 8-11 0-8-7-10-11-7Z', RED) +
      p('M16 11c0-3 0-5 2-7') +
      p('M18 7c2-4 6-4 8-3-1 3-4 5-8 3Z', GREEN),
  ],
  greens: [
    'Vegetables',
    p('M12 11c5-3 11 3 8 8L6 28c-2 1-3 0-2-2Z', '#df8636') +
      p('m10 18 3 3M8 23l2 2') +
      p('M18 13c-1-5 0-8 3-10 1 3 1 5 0 7 2-2 5-3 8-2-2 4-5 6-10 6Z', GREEN),
  ],
  herbs: [
    'Herbs',
    p('M14 29C15 20 16 12 18 4') +
      p(
        'M16 13C10 13 7 10 7 5c5 0 9 3 9 8ZM17 12c1-5 4-7 9-7 0 5-3 8-9 7ZM15 21C9 21 5 18 5 14c5 0 9 2 10 7ZM16 20c1-5 5-7 10-6-1 5-5 7-10 6Z',
        GREEN,
      ),
  ],
  wool: [
    'Wool',
    p('M9 25c-5 0-7-6-3-9-2-5 3-9 7-7 3-5 10-3 11 2 5 0 6 7 2 9 1 5-5 8-8 5-3 3-7 3-9 0Z', '#fbf5e6') +
      p('M12 16c1-3 6-3 6 0s-4 3-4 1M19 21c2 0 3-1 3-3'),
  ],
  cheese: [
    'Cheese',
    p('M3 17 20 6c5 2 9 6 9 11v9H3Z', '#efc552') +
      p('M3 17h26') +
      disc(9, 22, 1.8, CREAM) +
      disc(18, 21.5, 2.3, CREAM) +
      disc(24, 23.5, 1.2, CREAM),
  ],
  eggs: [
    'Eggs',
    p('M20 27c-5 0-7-4-6-9s4-9 7-9 7 5 7 10-3 8-8 8Z', '#e6c39a') +
      p('M11 28c-5 0-8-3-8-8s4-11 8-11 8 6 8 11-3 8-8 8Z', CREAM),
  ],
  fish: ['Fish', P.fish],
  meat: [
    'Meat',
    p('m20 18 6 6c2-1 4 1 3 3-1 1-2 1-2 1s0 1-1 2c-2 1-4-1-3-3l-6-6Z', CREAM) +
      p('M21 20c-5 5-13 3-17-3S5 4 11 4s15 11 10 16Z', '#b5593f') +
      p('M8 9c2-1 4 0 6 2'),
  ],
  wood: [
    'Wood',
    p('M7 6h15l5 4v5H7Z', BROWN) +
      [
        [9, 11],
        [9, 23],
        [21, 23],
        [15, 15],
      ]
        .slice(1, 3)
        .map(([x, y]) => disc(x!, y!, 6, '#e0b47c') + disc(x!, y!, 2.4, 'none'))
        .join('') +
      disc(15, 12, 6, '#e0b47c') +
      disc(15, 12, 2.4, 'none'),
  ],
  stone: ['Stone', p('M4 25 7 12l9-7 9 4 4 14-3 5H7Z', GREY) + p('m7 12 8 4 10-7M15 16l-1 12M15 16l14 7')],
  ore: [
    'Ore',
    p('M4 24 8 11l10-6 9 6 2 14-6 3H8Z', '#6d6257') +
      p('m12 12 4 2-3 4-3-3ZM20 11l4 3-3 2ZM18 20l5 1-3 4-3-2Z', '#e59a3e', 'stroke-width="1.2"'),
  ],
  flour: ['Flour', sack('#fbf5e6', ear(16, 14, 0.5))],
  bread: ['Bread', P.loaf],
  beer: ['Beer', P.mug],
  cloth: ['Cloth', P.cloth],
  pots: ['Pots', P.pot],
  chests: [
    'Chests',
    p('M4 14c0-6 3-8 6-8h12c3 0 6 2 6 8v13H4Z', BROWN) + p('M4 15h24M9 6v21M23 6v21') + p('M13 13h6v6h-6Z', GOLD),
  ],
  charcoal: [
    'Charcoal',
    p('m3 26 3-8 7-1 4 5-3 6H6ZM16 27l2-7 7-2 5 6-3 5h-9ZM9 15l3-8 8-1 3 7-5 5h-6Z', '#4a4440') +
      p('m13 9 3-1M7 21l3-1M20 23l3-1', 'none', 'stroke="#a79c90"'),
  ],
  iron: ['Iron', p('m2 25 4-8h12l4 8ZM12 16l3-8h10l5 8Z', STEEL) + p('M6 21h12M17 12h8', 'none', 'stroke-width="1.3"')],
  tools: ['Tools', p('m14 13 4 4L8 29l-5-5Z', BROWN) + p('M9 9c4-6 9-7 13-5l-3 4 5 5 4-3c2 5 0 9-4 11Z', STEEL)],
  hops: [
    'Hops',
    p('M16 8V3M16 5c3-3 7-3 9-1-2 4-6 4-9 1Z', GREEN) +
      p('M16 30c-9-5-10-15-6-21 4-2 8-2 12 0 4 6 3 16-6 21Z', '#a9bf5c') +
      p('M8 13c3 4 6 4 8 0 2 4 5 4 8 0M8 19c3 4 6 4 8 0 2 4 5 4 8 0M11 25c2 2 4 2 5-1 1 3 3 3 5 1'),
  ],
  malt: ['Malt', sack(BROWN, ear(16, 14, 0.5, '#efc552'))],
  honey: [
    'Honey',
    p('M7 11h18c3 5 3 13 0 18H7c-3-5-3-13 0-18Z', '#e9a930') +
      p('M6 5h20v6H6Z', CREAM) +
      p('m16 15 4 2.500v4L16 24l-4-2.500v-4Z', CREAM),
  ],
  grapes: [
    'Grapes',
    p('M16 9V3') +
      p('M17 7c2-4 7-5 10-3-1 4-5 6-10 3Z', GREEN) +
      [
        [9, 12],
        [16, 12],
        [23, 12],
        [12.5, 18],
        [19.5, 18],
        [16, 24.5],
      ]
        .map(([x, y]) => disc(x!, y!, 4.2, '#7f5590'))
        .join(''),
  ],
  wine: [
    'Wine',
    p('M13 3h6v8c5 3 5 6 5 10v8H8v-8c0-4 0-7 5-10Z', '#5e7a4a') + p('M8 18h16v7H8Z', CREAM) + p('M13 6h6'),
  ],
  milk: [
    'Milk',
    p('M11 4h10v5c5 3 6 7 6 11v9H5v-9c0-4 1-8 6-11Z', '#c9d3d6') +
      p('M9 4h14M11 9h10M5 22h22') +
      p('M8 13c-5 0-5 5-3 6M24 13c5 0 5 5 3 6'),
  ],
  clay: [
    'Clay',
    p('M3 27c0-6 3-7 5-8-1-5 3-9 8-9s9 4 8 9c3 1 5 3 5 8Z', '#c07a52') + p('M10 18c2-4 5-5 8-4M17 22c2-1 4-1 6 0'),
  ],
  barrels: [
    'Barrels',
    p('M8 4h16c4 7 4 17 0 24H8C4 21 4 11 8 4Z', BROWN) +
      p('M6.5 9h19M6.5 23h19', 'none', 'stroke-width="3"') +
      p('M13 5c-2 7-2 15 0 22M19 5c2 7 2 15 0 22', 'none', 'stroke-width="1.3"'),
  ],
  planks: [
    'Planks',
    p('m3 23 20-4 6 4-20 5ZM3 16l20-4 6 4-20 5ZM3 9l20-4 6 4-20 5Z', '#deb27a') +
      p('m10 10 9-2M10 17l9-2', 'none', 'stroke-width="1.3"'),
  ],
  hides: [
    'Hides',
    p('M13 3h6l1 4 6-2 3 4-5 4 1 8 4 4-4 4-6-3-3 3-3-3-6 3-4-4 4-4 1-8-5-4 3-4 6 2Z', '#c98a55') +
      p('M16 9v13M12 13l-1 6M20 13l1 6', 'none', 'stroke-width="1.3"'),
  ],
  leather: [
    'Leather',
    p('M8 8h17c3 0 4 3 4 6v13H12c-2 0-3-2-3-4Z', '#a65f38') +
      disc(8, 13, 5.5, '#c98a55') +
      p('M8 13c1-2-2-3-3-1s1 4 4 3', 'none', 'stroke-width="1.3"') +
      p('M14 23.500h11', 'none', 'stroke-width="1.3" stroke-dasharray="2.500 2"'),
  ],
  shoes: [
    'Shoes',
    p('M9 4h10v12c2 2 8 2 10 6v4H8c0-8 2-14 1-22Z', '#8f5636') +
      p('M8 26h21v3H8Z', '#4d3a30') +
      p('M9 8h10', 'none', 'stroke="#e3c08a" stroke-width="3"') +
      p('M15 13h4M15 17h5', 'none', 'stroke-width="1.6"'),
  ],
  clothes: [
    'Clothes',
    p('M12 4h8l3 9-1 2 6 13H4l6-13-1-2Z', '#6f98ab') +
      p('M12 4c1 4 7 4 8 0', CREAM) +
      p('M9.5 14h13', 'none', `stroke="${GOLD}" stroke-width="3"`) +
      p('M13 19l-2 8M19 19l2 8', 'none', 'stroke-width="1.3"'),
  ],
  wax: [
    'Wax',
    p('M4 14 16 8l12 6v9l-12 6-12-6Z', '#e9b93f') +
      p('M4 14l12 6 12-6M16 20v9') +
      p('m16 10.500 4 2v3l-4 2-4-2v-3Z', CREAM, 'stroke-width="1.3"'),
  ],
  candles: [
    'Candles',
    [
      [5, 14],
      [13, 10],
      [21, 16],
    ]
      .map(
        ([x, y]) =>
          p(`M${x} ${y}h6v${29 - y!}h-6Z`, CREAM) +
          p(`M${x! + 3} ${y! - 1}c-3-2-1-4 0-7 1 3 3 5 0 7Z`, '#eda03c', 'stroke-width="1.3"'),
      )
      .join(''),
  ],
  glass: [
    'Glass',
    p('M5 4h13c0 7-1 11-5 12v9c3 0 4 1 5 3H5c1-2 2-3 5-3v-9C6 15 5 11 5 4Z', '#9ccfc6') +
      p('M22 9h5v5c3 2 3 4 3 6v8H19v-8c0-2 0-4 3-6Z', '#5d93b4') +
      p('M8 7c0 3 1 5 2 6', 'none', 'stroke="#fff" stroke-width="1.6"'),
  ],
};
export const FLAME =
  p('M16 3c1 6 9 9 9 17a9 9 0 0 1-18 0c0-4 2-6 4-8 0 3 1 4 2 5 2-4 1-9 3-14Z', '#e2703a') +
  p('M16 28c-4 0-5-5-1-9 1 3 5 3 5 6 0 2-2 3-4 3Z', '#f5c95b');
export const WANTS: Record<Need, Item> = {
  food: [
    'Food',
    p('M3 15h26c0 8-5 13-13 13S3 23 3 15Z', '#c98a55') +
      p('M5 15c2-6 6-7 8-5 2-4 7-3 7 0 4-2 7 1 7 5Z', '#efc552') +
      p('M12 7c-2-2 1-3 0-5M19 7c-2-2 1-3 0-5'),
  ],
  heat: ['Something for the fire', FLAME],
  drink: ['Beer and wine', P.mug],
  wares: ['Things for the house', P.basket],
  fun: [
    'Something to do',
    p('M16 27A11 11 0 1 0 16 5a11 11 0 0 0 0 22Z', CREAM) +
      p('M16 5c-8 6-8 16 0 22A11 11 0 0 1 16 5Z', RED) +
      p('M16 5c8 6 8 16 0 22A11 11 0 0 0 16 5Z', GOLD),
  ],
  faith: ['A chapel', P.chapel],
  health: [
    'A doctor',
    p('M16 28C4 20 2 13 5 8s9-4 11 1c2-5 8-6 11-1s1 12-11 20Z', RED) +
      p('M14 11h4v3.500h3.500v4H18V22h-4v-3.500h-3.500v-4H14Z', '#fbf5e6', 'stroke-width="1.2"'),
  ],
  learning: [
    'A school',
    p('M16 9C12 5 7 5 3 6v19c4-1 9-1 13 3 4-4 9-4 13-3V6c-4-1-9-1-13 3Z', CREAM) +
      p('M16 9v19M7 11c2 0 4 0 5 1M7 16c2 0 4 0 5 1M25 11c-2 0-4 0-5 1M25 16c-2 0-4 0-5 1'),
  ],
  travel: [
    'A coach for those who have far to go',
    p('M4 12h19v9H4Z', RED) +
      p('M2 5h23l-2 4H4Z', CREAM) +
      p('M5 9v3M22 9v3M23 19h7') +
      disc(9, 23, 4.5, GOLD) +
      disc(9, 23, 1.2, CREAM) +
      disc(20, 23, 4.5, GOLD) +
      disc(20, 23, 1.2, CREAM),
  ],
  deliveries: [
    'Carts that bring the goods in time',
    p('M3 13h20v7H3Z', '#c98a55') +
      p('M5 13c0-5 6-7 8-3 2-4 8-2 8 3Z', CREAM) +
      p('M23 18h7M3 16.500h20') +
      disc(13, 22, 5.5, GOLD) +
      disc(13, 22, 1.3, CREAM),
  ],
  safety: [
    'Somebody to keep watch',
    p('M16 3c4 3 8 4 11 4 1 11-3 18-11 22C8 25 4 18 5 7c3 0 7-1 11-4Z', STEEL) +
      p('M16 3c4 3 8 4 11 4 1 11-3 18-11 22Z', CREAM),
  ],
};
const skin = '#efcba0';
export const PERSON: Item = ['Grown-ups', p('M4 29c0-8 5-11 12-11s12 3 12 11Z', '#6f98ab') + disc(16, 10.5, 6.8, skin)],
  CHILD: Item = [
    'Children',
    p('M8 29c0-6 3-8 8-8s8 2 8 8Z', GOLD) + disc(16, 15, 5.5, skin) + p('M11 13c1-5 9-5 10 0Z', BROWN),
  ],
  COIN: Item = ['Money', disc(16, 16, 12, GOLD) + disc(16, 16, 8.5, '#efc552') + p('M16 11.500v9M13 14l3-2.5 3 2.5')],
  TAX: Item = [
    'Tax',
    p('M3 21c4-3 7-3 10-1h6c2 0 2 3 0 3h-6 7l6-4c2-1 4 1 2 3l-7 6H11l-8-1Z', skin) +
      disc(17, 9, 6.5, GOLD) +
      p('M17 6.500v5'),
  ],
  LEAVING: Item = [
    'They are moving away',
    p('M4 28 25 7', 'none', 'stroke-width="3"') +
      p('M17 5c5-4 13 1 12 7-1 7-12 7-13 0 0-3 0-5 1-7Z', RED) +
      p('M20 7c3 1 5 3 6 6'),
  ],
  ARROW: Item = ['Makes', p('M3 16h22M18 8l8 8-8 8', 'none', 'stroke-width="3.2"')];
/** From 0 to 1, how they are */
export function face(well: number): Item {
  const k = Math.max(0, Math.min(4, Math.floor(well * 5))),
    mouth = ['M10 23q6-7 12 0', 'M11 22q5-4 10 0', 'M11 21h10', 'M10 19.500q6 5 12 0', 'M9 18.500q7 9 14 0Z'][k]!;
  return [
    ['Miserable', 'Unhappy', 'Getting by', 'Content', 'Happy'][k]!,
    disc(16, 16, 13, ['#c9695a', '#d9925a', '#e6c065', '#b9c26a', '#8fb35c'][k]!) +
      p('M11.5 12v1.500M20.5 12v1.5', 'none', 'stroke-width="3"') +
      p(mouth, k === 4 ? '#fbf5e6' : 'none', 'stroke-width="2.3"'),
  ];
}
