import type { SculptMode } from '../core/sculpt';
import type { Group, ToolName } from '../input/tools';

/** Everything in the interface is a small painted drawing on a 32-unit square, with ink lines like the game itself. */
const RED = '#b5432f',
  GOLD = '#dda63f',
  BLUE = '#6fa3b5',
  GREEN = '#7d9a45',
  STONE = '#b9ad97',
  PALE = '#f7edd3',
  WOOD = '#8a5a35';
const p = (d: string, fill = 'none', more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const disc = (x: number, y: number, r: number, fill: string, more = '') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
export const svg = (body: string, size = 34, attributes = '') =>
  `<svg aria-hidden="true" viewBox="0 0 32 32" width="${size}" height="${size}" ${attributes}>${body}</svg>`;

const BARN_ICON =
    p('M5 14h22v14H5Z', '#b0573f') +
    p('M2 15 7 8l9-5 9 5 5 7-3 1-4-6-7-4-7 4-4 6Z', '#8a7a68') +
    p('M10 17h12v11H10Z', PALE) +
    p('m10 17 12 11M22 17 10 28', 'none', 'stroke-width="1.5"'),
  TENT =
    p('M15 5 2 27h19Z', GOLD) +
    p('M15 5 21 27h9Z', '#c98a35') +
    p('M14 14 9 27h9Z', WOOD) +
    p('M15 5V1M15 1.500l5 1.500-5 1.500', RED);
/** Icon and spoken name */
type Item = [name: string, icon: string];
export const TOOLS: Record<ToolName, Item> = {
  look: [
    'Look around',
    p('M3 16c4-6 8-9 13-9s9 3 13 9c-4 6-8 9-13 9S7 22 3 16Z', PALE) +
      disc(16, 16, 5, BLUE) +
      disc(16, 16, 1.4, '#2b2118'),
  ],
  land: ['Shape land', p('M2 26 12 8l6 10 3-4 9 12Z', GREEN) + p('m12 8-4 7 3-1 2 2 2-3Z', PALE)],
  stream: [
    'Stream',
    p('M11 4c6 4-7 8-1 13 4 4-3 7-6 11h18c3-6 6-9 1-14-4-4 4-6-1-10Z', BLUE) +
      p('M16 10c1 3-3 4-1 7M17 21c0 2-2 3-3 4'),
  ],
  bridge: ['Bridge', p('M2 13c8-6 20-6 28 0v12h-6a8 8 0 0 0-16 0H2Z', STONE) + p('M16 9v8M8 11l2 8M24 11l-2 8')],
  path: [
    'Path',
    p('M13 4c5 6-9 9-5 15 1 3-3 6-5 9h20c2-5 4-7 1-11-5-5 1-8-3-13Z', GOLD) +
      p('m15 9 3 1M11 15l4 1M14 21l5-1M11 25h3'),
  ],
  house: ['House', p('M7 15v12h18V15', PALE) + p('M3 16 16 5l13 11-3 2-10-8-10 8Z', RED) + p('M13 27v-7h6v7Z', GOLD)],
  tower: [
    'Castle',
    p('M4 13h5v3h4v-3h6v3h4v-3h5v15H4Z', STONE) +
      p('M12.5 28v-5c0-4 7-4 7 0v5Z', GOLD) +
      p('M16 13V3l7 2.5-7 2.5', RED),
  ],
  farm: [
    'Farm',
    p('M2 13h28v3H2ZM2 20h28v3H2Z', PALE) +
      p('M5 28V10l2.5-3 2.5 3v18ZM13.5 28V10l2.5-3 2.5 3v18ZM22 28V10l2.5-3 2.5 3v18Z', PALE),
  ],
  tree: [
    'Trees',
    p('M14 21h4v8h-4Z', WOOD) + p('M16 3c5 0 8 4 7 7 4 2 4 10-3 11h-8C5 20 5 12 9 10 8 7 11 3 16 3Z', GREEN),
  ],
  barn: ['Barn', BARN_ICON],
  fun: ['Leisure', TENT],
  lamp: ['Lantern', p('M16 21v8M11 29h10') + p('M10 10h12l-2 11h-8Z', GOLD) + p('m9 10 7-7 7 7Z', STONE)],
  erase: [
    'Remove',
    p('M18 14 7 28', 'none', 'stroke-width="3.5"') + p('M12 6c6-4 13-1 16 6l-5 4c-2-4-5-6-9-6Z', STONE),
  ],
};

/** What stands together in the toolbar */
export const FAMILIES: Record<Group, Item> = {
  look: TOOLS.look,
  land: ['Land', TOOLS.land[1]],
  roads: ['Roads', TOOLS.path[1]],
  houses: ['Houses', TOOLS.house[1]],
  castle: ['Castle', TOOLS.tower[1]],
  farm: [
    'Farm and leisure',
    p('M16 3 5 20h22Z', GOLD) +
      p('M16 10 12 20h8Z', WOOD) +
      p('M2 19h28v2.500H2ZM2 25h28v2.500H2Z', PALE) +
      [4, 14, 24].map((x) => p(`M${x} 30V17l2-2.500 2 2.500v13Z`, PALE)).join(''),
  ],
  erase: TOOLS.erase,
};

const DASH = 'stroke-dasharray="3 3.6"';
export const MODES: Record<SculptMode, Item> = {
  up: ['Raise', p('M2 28c7 0 8-9 14-9s7 9 14 9Z', GREEN) + p('M16 14V3M11 8l5-5 5 5')],
  down: ['Lower', p('M2 17h6c3 0 3 7 8 7s5-7 8-7h6v11H2Z', GREEN) + p('M16 3v14M11 12l5 5 5-5')],
  flat: ['Flatten', p('M2 20h28v8H2Z', GREEN) + p('M5 16C10 16 11 6 16 6s6 10 11 10', 'none', DASH)],
  soft: ['Smooth', p('M2 21c5-4 9-4 14 0s9 4 14 0v7H2Z', GREEN) + p('m3 14 6-8 5 7 5-8 5 7 5-5', 'none', DASH)],
};

const hut = p('M4 17v11h14V17', PALE) + p('M2 18 11 9l9 9Z', RED),
  tiny = (x: number, y: number) => p(`M${x + 2} ${y}v7h10v-7`, PALE) + p(`m${x} ${y + 1} 7-7 7 7Z`, RED);
export const HOUSE = {
  luck: [
    'Another variation',
    p('M5 9.5 16 4l11 5.5v12L16 28 5 21.5Z', PALE) +
      p('M5 9.5 16 15l11-5.5M16 15v13', 'none') +
      [
        [16, 9.5],
        [9, 16],
        [12, 22.5],
        [20, 21],
        [23.5, 15.5],
      ]
        .map(([x, y]) => disc(x!, y!, 1.1, '#2b2118'))
        .join(''),
  ],
  del: TOOLS.erase,
} satisfies Record<string, Item>;

/** In the order of STYLES */
export const BUILDS: Item[] = [
  [
    'Timber-framed',
    p('M7 15h18v13H7Z', PALE) +
      p('M7 28 16 17l9 11M16 15v13M7 21.5h18', 'none', 'stroke-width="1.5"') +
      p('M2 17c6-2 9-7 14-14 5 7 8 12 14 14Z', RED),
  ],
  [
    'Stone',
    p('M6 14h20v14H6Z', '#dcc897') +
      p(
        'M6 18.5h20M6 23.5h20M12 14v4.5M20 14v4.5M9 18.5v5M16 18.5v5M23 18.5v5M12 23.5V28M20 23.5V28',
        'none',
        'stroke-width="1.4"',
      ) +
      p('M22 9V4h4v9', '#dcc897') +
      p('M4 15 16 6l12 9Z', '#9b9684'),
  ],
  [
    'Log house with a grass roof',
    p('M6 15h20v13H6Z', '#8f4a34') +
      p('M4 19h24M4 23.5h24', 'none', 'stroke-width="1.6"') +
      p('M3 16 16 6l13 10-2 2-11-8-11 8Z', GREEN) +
      p('m13 3 6 7M19 3l-6 7', 'none'),
  ],
];
/** What people use a building for */
export const BARN: Item = TOOLS.barn;
/** What a house can be used for, by its number in core/uses */
export const USES: [use: number, ...Item][] = [
  [9, 'Home', TOOLS.house[1]],
  [1, ...BARN],
  [
    2,
    'Pub',
    p('M7 10h14v17H7Z', GOLD) +
      p('M21 14h5v9h-5') +
      p('M6 11c-2-4 2-7 5-5 2-4 8-3 8 0 4-1 5 4 3 6Z', PALE) +
      p('M11.5 15v8M16.5 15v8'),
  ],
  [
    3,
    'Shop',
    p('M6 13h20v15H6Z', PALE) +
      p('M4 6h24l2 7c-1 3-5 3-6 0-1 3-5 3-5.5 0-1 3-4.5 3-5.5 0-1 3-4.5 3-5.5 0-1 3-5 3-6 0Z', RED) +
      p('M9 19h8v9H9Z', BLUE) +
      p('M20 19h4v4h-4Z', BLUE),
  ],
  [
    4,
    'Bakery',
    p('M3 19c-1-6 5-10 13-10s14 4 13 10c0 3-3 5-6 5H9c-3 0-6-2-6-5Z', '#d9a05a') + p('m10 12 2 5M16 11l1 5M22 12l1 5'),
  ],
  [5, 'Smithy', p('M3 11h7v-1h19v3c-6 1-8 3-8 6h2l2 5v3H9v-3l2-5h2c0-3-2-4-5-4-3-1-5-2-5-4Z', '#7f8990')],
  [
    6,
    'Mill',
    p('m11 28 2-14h6l2 14Z', PALE) +
      p('m12 14 4-6 4 6Z', RED) +
      p(
        'm16 13 9-10 3 3-10 9ZM16 13l10 9-3 3-9-10ZM16 13 7 23l-3-3 10-9ZM16 13 6 4l3-3 9 10Z',
        '#efe1bd',
        'stroke-width="1.5"',
      ),
  ],
  [
    7,
    "Fisherman's house",
    p('M3 16c5-8 14-9 19-1l7-5c-1 4-1 8 0 12l-7-5c-5 8-14 7-19-1Z', BLUE) +
      disc(8.5, 14.5, 1.3, '#2b2118') +
      p('M13 12c2 2 2 5 0 8'),
  ],
  [
    8,
    'Chapel',
    p('M9 16h16v12H9Z', PALE) + p('M7 17l9-7 11 7Z', RED) + p('M12 28v-8c0-3 6-3 6 0v8Z', GOLD) + p('M16 10V1M13 4h6'),
  ],
  [
    11,
    'Flower shop',
    p('M10 19h12l-2 10h-8Z', '#c98873') +
      p('M16 19v-7M12 19l-3-6M20 19l3-6', 'none') +
      disc(16, 8, 4.2, '#e8788a') +
      disc(8, 11, 3.3, GOLD) +
      disc(24, 11, 3.3, '#b983c9'),
  ],
  [
    12,
    'Weaver',
    p('M6 5h14v22c-4 2-6-2-10 0-2 1-4 0-4-1Z', '#8fb0c9') +
      p('M6 11h14M6 17h14M6 22h14', 'none', 'stroke-width="1.5"') +
      p('M23 6h6v4h-6ZM23 24h6v4h-6Z', WOOD) +
      p('M23.5 10h5v14h-5Z', RED),
  ],
  [
    13,
    'Potter',
    p('M12 4h8l-1.500 5c6 3 7 9 4 14-1 3-3 5-6.500 5s-5.500-2-6.500-5c-3-5-2-11 4-14Z', '#c98873') +
      p('M8.500 15c4 2 11 2 15 0', 'none', 'stroke-width="1.6"') +
      p('M9 11c-5-1-6 5-1 8M23 11c5-1 6 5 1 8'),
  ],
  [
    14,
    'Carpenter',
    p('M4 9 24 6l4 9-3 1-2-2-18 5Z', '#b9c2c4') +
      p('m5 19 2-2 1 3 2-3 1 2 2-3 1 2 2-3 1 2 2-3 1 2 2-2', 'none', 'stroke-width="1.4"') +
      p('M4 7c-3 1-3 13 1 13l3-1V8Z', '#b07f4d'),
  ],
];
/** Only a little gold star on it: chosen for you */
export const AUTO = (body: string) =>
  body + p('m25 1 1.6 4.4L31 7l-4.4 1.6L25 13l-1.6-4.4L19 7l4.4-1.6Z', GOLD, 'stroke-width="1.4"');
const pine = (x: number, y: number, k: number, fill = '#5f8a4a') =>
    p(`M${x - 1.5 * k} ${y + 9 * k}h${3 * k}v${3 * k}h${-3 * k}Z`, WOOD) +
    p(
      `M${x} ${y - 9 * k}l${6 * k} ${8 * k}h${-3 * k}l${5 * k} ${10 * k}h${-16 * k}l${5 * k} ${-10 * k}h${-3 * k}Z`,
      fill,
    ),
  crown = (fill: string) =>
    p('M14 21h4v8h-4Z', WOOD) + p('M16 3c5 0 8 4 7 7 4 2 4 10-3 11h-8C5 20 5 12 9 10 8 7 11 3 16 3Z', fill),
  way = (fill: string, more: string) => p('M13 4c5 6-9 9-5 15 1 3-3 6-5 9h20c2-5 4-7 1-11-5-5 1-8-3-13Z', fill) + more;
/** What each builder can make. The first one suits itself to the place. */
export const KINDS: Partial<Record<ToolName, Item[]>> = {
  stream: [
    ['Stream', TOOLS.stream[1]],
    ['Brook', p('M14 4c4 4-4 8-1 13 3 4-2 7-4 11h7c2-6 4-9 1-14-3-4 3-6 1-10Z', BLUE)],
    [
      'River',
      p('M6 4c6 4-6 8-2 13 3 4-1 7-2 11h26c2-6 4-9 1-14-4-4 3-6-1-10Z', BLUE) +
        p('M13 9c2 3-3 5 0 8M20 17c1 3-2 4-2 7'),
    ],
  ],
  bridge: [
    ['Bridge that suits the place', AUTO(TOOLS.bridge[1])],
    ['Stone bridge', TOOLS.bridge[1]],
    [
      'Wooden bridge',
      p('M2 17h28v4H2Z', '#b08a62') +
        p('M7 21v7M16 21v7M25 21v7M5 17V9M16 17V9M27 17V9M3 11h26M9 17v4M13 17v4M19 17v4M23 17v4'),
    ],
  ],
  path: [
    ['Path that suits the place', AUTO(TOOLS.path[1])],
    [
      'Gravel',
      way('#cfae7c', p('M15 9h.1M12 15h.1M16 20h.1M11 24h.1M19 25h.1M17 15h.1', 'none', 'stroke-width="2.6"')),
    ],
    [
      'Cobbles',
      way(
        '#c3b8a4',
        p('M10 12.5l5 1.5 1-5M8 19.5l7 .5 7-3M15 20l-1 8M14 14l1 6M5 25l9 0 9-1', 'none', 'stroke-width="1.5"'),
      ),
    ],
    ['Boardwalk', p('M8 3h16v5H8ZM7 9.5h16v5H7ZM8 16h17v5H8ZM7 22.5h16v5H7Z', '#b08a62')],
  ],
  house: [['Like the neighbours', AUTO(TOOLS.house[1])], ...BUILDS],
  // in the order of core/yards
  farm: [
    ['Fence that suits the place', AUTO(TOOLS.farm[1])],
    ['Picket fence', TOOLS.farm[1]],
    [
      'Pole fence',
      p('M2 24 24 9l3 2L5 27ZM8 27 29 13l1 3-18 12ZM1 17 15 7l3 1L3 20Z', '#b0a598') +
        p('M9 29V7M12 29V7M21 29V7M24 29V7'),
    ],
    [
      'Stone wall',
      p(
        'M3 14h7v6H3ZM10 14h9v6h-9ZM19 14h10v6H19ZM2 20h9v7H2ZM11 20h9v7h-9ZM20 20h10v7H20ZM6 9h9v5H6ZM15 9h9v5h-9Z',
        STONE,
      ),
    ],
    [
      'Field',
      p('M2 24c8-4 20-4 28 0v5H2Z', '#97755a') +
        p('M8 25V9M16 24V6M24 25V9', 'none', 'stroke-width="1.6"') +
        [8, 16, 24].map((x, i) => p(`M${x} ${i === 1 ? 3 : 6}c4 3 4 8 0 11-4-3-4-8 0-11Z`, GOLD)).join(''),
    ],
    [
      'Orchard',
      p('M14 21h4v8h-4Z', WOOD) +
        p('M16 3c5 0 8 4 7 7 4 2 4 10-3 11h-8C5 20 5 12 9 10 8 7 11 3 16 3Z', GREEN) +
        disc(12, 13, 2.2, RED) +
        disc(19, 10, 2.2, RED) +
        disc(20, 16.5, 2.2, RED),
    ],
    [
      'Kitchen garden',
      p('M3 24c7-3 19-3 26 0v5H3Z', '#97755a') +
        p('M9 20c-5-1-6-6-4-8 3 0 5 2 5 5 0-3 2-5 5-5 2 2 1 7-4 8Z', GREEN) +
        p('M22 24c-4-3-5-8-2-9 2-1 5-1 6 0 2 2 0 7-4 9Z', '#e8954a') +
        p('M22 14c-2-2-2-4-3-5M22 14c0-3 2-4 3-6'),
    ],
  ],
  tower: [
    [
      'Castle wall',
      p('M2 11h5v3h4v-3h5v3h4v-3h5v3h5v14H2Z', '#dcc897') +
        p('M12 28v-6c0-5 8-5 8 0v6Z', '#5c4a3a') +
        p('M4 18h5M23 18h5M5 23h4M23 23h4'),
    ],
    [
      'Palisade',
      [3, 8, 13, 18, 23].map((x) => p(`M${x} 28V11l3-5 3 5v17Z`, '#b58f6b')).join('') +
        p('M1 16h30M1 23h30', 'none', 'stroke-width="2.4"'),
    ],
    ['Round tower', p('M10 14h12v14H10Z', STONE) + p('m7 14 9-11 9 11Z', BLUE) + p('M14.5 18.5h3v4h-3Z', GOLD)],
    [
      'Great tower',
      p('M8 12h16v16H8Z', '#dcc897') +
        p('M4 13h6v15H4ZM22 13h6v15h-6Z', STONE) +
        p('m3 13 4-8 4 8ZM21 13l4-8 4 8Z', BLUE) +
        p('M14 28v-5h4v5Z', GOLD) +
        p('M16 12V3l5 2-5 2'),
    ],
  ],
  tree: [
    ['Mixed trees', AUTO(pine(9, 15, 0.8) + p('M20 22h3v7h-3Z', WOOD) + disc(21.5, 18, 6, GREEN))],
    ['Pines', pine(16, 14, 1.1)],
    ['Leafy trees', crown(GREEN)],
    ['Autumn trees', crown('#e0a05c')],
    ['Trees in blossom', crown('#f0b9c4')],
    ['Bushes', p('M3 27c-1-7 4-9 7-8 1-5 9-6 11 0 5-2 9 3 8 8Z', GREEN)],
    [
      'Forest',
      pine(7, 13, 0.75) +
        pine(25, 13, 0.75) +
        pine(16, 11, 1) +
        p('M2 29c0-4 4-5 6-3 2-3 6-3 8 0 2-3 6-3 8 0 2-2 6-1 6 3Z', GREEN),
    ],
  ],
  // in the order of core/fun
  fun: [
    [
      'Campsite',
      p('M11 4 2 21h18Z', GOLD) +
        p('M11 11 7.500 21h7Z', WOOD) +
        p('M23 13c1 4 6 6 4 12h-9c-1-4 1-5 2-7 1 1 1 2 2 2 1-2 0-4 1-7Z', '#e8954a') +
        p('m16 29 13-3M16 26l13 3', 'none', 'stroke-width="2.6"'),
    ],
    [
      'Playground',
      p('M4 29 9 4l5 25M18 29 23 4l5 25M7 5h18', 'none', 'stroke-width="2.6"') +
        p('M13 5v14M19 5v14', 'none', 'stroke-width="1.5"') +
        p('M11 19h10v3.500H11Z', RED),
    ],
    [
      'Picnic',
      p('M2 21 8 14h16l6 7-5 8H7Z', RED) +
        p('m8 14 3 15M16 14v15M24 14l-3 15M4.500 21.500h23', 'none', 'stroke-width="1.4"') +
        p('M10 9h12v9H10Z', '#c49a5e') +
        p('M11 9c0-7 10-7 10 0'),
    ],
    [
      'Bathing jetty',
      p('M2 19c4-2 6 2 9 0s6 2 9 0 6 1 10 0v10H2Z', BLUE) +
        p('M2 11h20l4 4H6Z', '#c4a273') +
        p('M9 15v9M22 15v9M26 15v7M12 11l4 4M17 11l4 4M7 11l4 4', 'none', 'stroke-width="1.8"'),
    ],
    [
      'Archery',
      disc(18, 13, 10, PALE) +
        disc(18, 13, 6.5, RED) +
        disc(18, 13, 2.8, GOLD) +
        p('M12 22 9 30M24 22l3 8M18 13 3 25M3 20v5h5', 'none'),
    ],
    [
      'Maypole',
      p('M16 6v24', 'none', 'stroke-width="3"') +
        p('M16 8C12 14 6 18 4 27M16 8c4 6 10 10 12 19', 'none', `style="stroke:${RED};stroke-width:2.600"`) +
        p('M16 8c-2 7-5 12-6 20M16 8c2 7 5 12 6 20', 'none', `style="stroke:${BLUE};stroke-width:2.600"`) +
        `<ellipse cx="16" cy="8" rx="8" ry="3.200" fill="${GREEN}"/>` +
        disc(16, 3.5, 2, GOLD),
    ],
    [
      'Stage',
      p('M4 6h24v17H4Z', PALE) +
        p('M3 3h26v4c-2 4-6 4-7 0-1 4-5 4-6 0-1 4-5 4-6 0-1 4-5 4-7 0Z', RED) +
        p('M2 23h28v5H2Z', WOOD) +
        p('M13 19v-7l6-1.500v7', 'none') +
        disc(11.6, 19, 1.7, '#2b2118') +
        disc(17.6, 17.5, 1.7, '#2b2118'),
    ],
  ],
  lamp: [
    ['Lantern', TOOLS.lamp[1]],
    ['Stone lantern', p('M10 13h12v8H10Z', GOLD) + p('m5 13 11-8 11 8ZM9 21h14v3H9ZM12 24h8v5h-8Z', STONE)],
    [
      'Fire basket',
      p('M16 3c1 4 6 5 5 11H11c-1-4 3-5 5-11Z', '#e8954a') +
        p('M7 13h18l-3 7H10Z', '#6f757a') +
        p('m11 20-3 9M21 20l3 9M16 20v8'),
    ],
  ],
};
/** On the handles around a chosen house */
export const HANDLES = {
  side: ['Move this wall', p('M16 4v24M10 10l6-6 6 6M10 22l6 6 6-6', 'none', 'stroke-width="3"')],
  top: ['Height', p('M16 4v24M9 11l7-7 7 7M9 21l7 7 7-7', 'none', 'stroke-width="3"')],
  move: [
    'Move',
    p('M16 3v26M3 16h26M12 7l4-4 4 4M12 25l4 4 4-4M7 12l-4 4 4 4M25 12l4 4-4 4', 'none', 'stroke-width="2.4"'),
  ],
  wide: ['Width', p('M16 4v24M10 10l6-6 6 6M10 22l6 6 6-6', 'none', 'stroke-width="3"')],
  turn: ['Turn', p('M26 9a12 12 0 1 0 2 9M27 3v7h-7', 'none', 'stroke-width="3"')],
} satisfies Record<string, Item>;

export const EFFECTS = {
  ink: ['Ink drawing', p('M27 4C15 5 9 12 8 21c9 0 17-6 19-17Z', PALE) + p('M20 11 5 28M12 20l-1-5M16 16v-5')],
  line: [
    'Line width',
    p('M4 8h24', 'none', 'stroke-width="1"') +
      p('M4 15h24', 'none', 'stroke-width="2.5"') +
      p('M4 24h24', 'none', 'stroke-width="5.5"'),
  ],
  ao: [
    'Soft shade',
    '<ellipse cx="19" cy="26" rx="11" ry="3" fill="#2b211866" stroke="none"/>' +
      disc(14, 15, 10, GOLD) +
      p('M22 9a10 10 0 0 1-14 14c8 1 15-5 14-14Z', WOOD),
  ],
  dof: ['Miniature', p('M4 10V4h6M22 4h6v6M28 22v6h-6M10 28H4v-6') + tiny(9, 16)],
  glow: ['Glow', disc(16, 16, 12, GOLD + '55', 'stroke="none"') + p('m16 5 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z', GOLD)],
  mist: ['Haze', p('M3 20 12 6l6 9 3-4 8 9Z', GREEN) + p('M3 20h20M8 25h21M4 30h14')],
  lens: [
    'Lens',
    disc(16, 16, 12, STONE) + disc(16, 16, 8, BLUE) + p('M12 15a4.5 4.5 0 0 1 4-4', 'none', `stroke="${PALE}"`),
  ],
} satisfies Record<string, Item>;

export const SOUND: Item = ['Sound', p('M4 12h6l7-7v22l-7-7H4Z', GOLD) + p('M21 11c3 3 3 7 0 10M25 7c5 5 5 13 0 18')];
export const MUSIC: Item = [
  'Music',
  p('M12 23V7l14-3v16') + p('M12 23a4 3.4 0 1 1-8 0 4 3.4 0 0 1 8 0ZM26 20a4 3.4 0 1 1-8 0 4 3.4 0 0 1 8 0Z', GOLD),
];
/** Same order as LIGHTS */
export const SKIES: Item[] = [
  [
    'Morning',
    disc(16, 16, 6, GOLD) + p('M16 3v4M16 25v4M3 16h4M25 16h4M7 7l2.5 2.5M22.5 22.5 25 25M7 25l2.5-2.5M22.5 9.5 25 7'),
  ],
  ['Sunset', p('M8 21a8 8 0 0 1 16 0Z', '#e07b3c') + p('M3 21h26M8 26h16M16 5v4M5 11l3 2.5M27 11l-3 2.5')],
  ['Moonlight', p('M20 4a12 12 0 1 0 8 18A11 11 0 0 1 20 4Z', PALE)],
];
export const SNOW = p(
    'M16 4v24M5.6 10l20.8 12M26.4 10 5.6 22M12.5 5.5 16 9l3.5-3.5M12.5 26.5 16 23l3.5 3.5M5 14.5l4.8-1.3L8.500 8.500M27 17.500l-4.800 1.300 1.300 4.700M27 14.500l-4.800-1.300L23.500 8.500M5 17.500l4.800 1.300-1.300 4.700',
  ),
  UNDO = p('M11 7 5 13l6 6M5 13h14a7 7 0 0 1 0 14h-5'),
  SETTINGS = p('M5 10h12M23 10h4M5 22h4M15 22h12M20 7v6M12 19v6'),
  FULL = p('M5 12V5h7M20 5h7v7M27 20v7h-7M12 27H5v-7'),
  /** back into the window */
  SMALL = p('M12 5v7H5M27 12h-7V5M20 27v-7h7M5 20h7v7'),
  PLUS = p('M16 6v20M6 16h20', 'none', 'stroke-width="4"'),
  /** a few houses on a hill */
  VILLAGE =
    p('M1 27c5-4 10-5 15-4s10 1 15-1v7H1Z', GREEN) +
    p('M5 15v9h9v-9', PALE) +
    p('m3 16 6.5-7L16 16Z', RED) +
    p('M18 12v11h8V12', PALE) +
    p('m16 13 6-9 6 9Z', '#6f8aa0') +
    p('M8.5 24v-4h2.5v4M21 23v-4h2.5v4', WOOD),
  YES = p('m6 17 7 7L26 8', 'none', 'stroke-width="3.5"'),
  NO = p('M8 8l16 16M24 8 8 24', 'none', 'stroke-width="3.5"'),
  HAND = p(
    'M11 18V6.2a2.2 2.2 0 0 1 4.4 0V14l7 1.6c2 .5 3 2 2.7 4L24 26c-.5 2-1.5 3-3.5 3H15c-1.5 0-2.5-.6-3.4-1.7L6 21c-1.5-2 .8-4 2.6-2.6Z',
    PALE,
  ),
  SHIELD = `<svg class="shield" aria-hidden="true" viewBox="0 0 50 58" width="38" height="44">${p('M3 4h44v26c0 13-10 20-22 26C13 50 3 43 3 30Z', RED)}${p('M7 8h36v22c0 10-8 16-18 21C15 46 7 40 7 30Z', 'none', `style="stroke:${GOLD};stroke-width:1.2"`)}</svg>`;

const fir = (x: number, y: number, k = 1) =>
  p(`M${x} ${y - 9 * k}l${4 * k} ${8 * k}h-${8 * k}Z`, '#5f7a3c') + p(`M${x} ${y - k}v${2 * k}`);
const SKY = '<path d="M0 0h96v64H0Z" fill="#cfe0dc" stroke="none"/>';
/** Three kinds of land to begin on, 96 x 64 */
export const LANDS = {
  mountains:
    SKY +
    p('M-4 50 18 14l12 16L48 5l20 27 9-11 24 32v14H-4Z', '#a9a59c') +
    p('m18 14-7 11 5-2 3 4 4-4 4 1ZM48 5 37 21l6-2 4 5 5-6 7 2ZM77 21l-6 8 6-1 4 3 3-2Z', '#fbf6e8') +
    p('M-4 50c16-9 30-8 44-4s36 6 60-2v24H-4Z', GREEN) +
    p('M36 57c4-5 24-6 30-1 3 4-8 6-16 6s-17-1-14-5Z', BLUE) +
    p('M61 27c4 6-3 9 0 14 2 4-3 7-3 12', 'none', `style="stroke:${BLUE};stroke-width:3"`) +
    fir(14, 56) +
    fir(24, 59, 0.8) +
    fir(82, 57),
  valley:
    SKY +
    p('M26 30 40 13l9 9 10-12 14 20Z', '#a9a59c') +
    p('m40 13-5 6 4-1 3 2 2-2ZM59 10l-6 7 5-1 3 2 3-2Z', '#fbf6e8') +
    p('M-4 33h104v35H-4Z', '#a8b85c') +
    p('M-4 14c16 4 30 12 44 20l-4 34H-4Z', '#8aa648') +
    p('M100 12C84 16 68 25 56 34l6 34h38Z', GREEN) +
    p('M44 32h10c4 9-10 12-2 19 4 4 10 8 14 14H24c4-8 18-10 14-18-3-6 8-8 6-15Z', BLUE) +
    p(
      'M12 24c4 8 14 6 17 14 1 4 6 5 11 8M86 22c-4 9-13 6-16 13-2 5-8 5-17 7',
      'none',
      `style="stroke:${BLUE};stroke-width:2.6"`,
    ) +
    fir(10, 47) +
    fir(20, 55, 0.9) +
    fir(80, 48) +
    fir(89, 55),
  fields:
    SKY +
    p('M-4 26c18-9 34-8 52-4s34 0 52-5v50H-4Z', '#a8b85c') +
    p('M-4 32c14-4 22-5 32-4L18 45-4 48Z', '#ddb95a') +
    p('M28 28c12 1 20 3 32 2l2 15c-14 2-28 2-44 0Z', '#94a94c') +
    p('M60 30c14-1 26-4 40-7v18c-12 3-24 5-38 4Z', '#d9c376') +
    p('M-4 48c36-6 66-1 104-7v26H-4Z', GREEN) +
    p('M-4 58c20-5 34 2 52-2s34-1 52-5v9c-20 3-32 1-50 5s-34-1-54 3Z', BLUE) +
    [22, 29, 36, 64, 71, 78].map((x, i) => disc(x, 45 + (i % 2), 3.4, '#6b8c42')).join('') +
    [6, 90].map((x) => disc(x, 41, 5, '#7c9a3f')).join(''),
};
