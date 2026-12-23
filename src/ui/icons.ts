import type { SculptMode } from '../core/sculpt';
import type { Group, ToolName } from '../input/tools';
import type { Need } from '../input/wraith';
import { PICTURES as P } from './pictures';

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

/** Points up or down */
export const CARET =
  '<svg class="caret" aria-hidden="true" viewBox="0 0 16 9"><path fill="none" d="m2 7 6-5 6 5"/></svg>';

/** Icon and spoken name. What can be built is a picture of the thing, what can be done is a flat sign. */
export type Item = [name: string, icon: string];
export const TOOLS: Record<ToolName, Item> = {
  look: [
    'Look around',
    p('M3 16c4-6 8-9 13-9s9 3 13 9c-4 6-8 9-13 9S7 22 3 16Z', PALE) +
      disc(16, 16, 5, BLUE) +
      disc(16, 16, 1.4, '#2b2118'),
  ],
  land: ['Shape land', P.hills],
  stream: ['Stream', P.stream],
  bridge: ['Bridge', P.stoneBridge],
  path: ['Path', P.gravel],
  house: ['House', P.timbered],
  tower: ['Castle', P.castle],
  farm: ['Farm', P.picket],
  work: ['Work', P.logging],
  tree: ['Trees', P.mixed],
  fun: ['Leisure', P.tent],
  lamp: ['Lantern', P.lantern],
  erase: [
    'Remove',
    p('M18 14 7 28', 'none', 'stroke-width="3.5"') + p('M12 6c6-4 13-1 16 6l-5 4c-2-4-5-6-9-6Z', STONE),
  ],
};

/** What stands together in the toolbar */
export const FAMILIES: Record<Group, Item> = {
  look: TOOLS.look,
  land: ['Land', P.hills],
  roads: ['Roads', P.gravel],
  houses: ['Houses', P.timbered],
  castle: ['Castle', P.castle],
  farm: ['Farms and work', P.field],
  fun: ['Leisure', P.tent],
  erase: TOOLS.erase,
};

const DASH = 'stroke-dasharray="3 3.6"';
export const MODES: Record<SculptMode, Item> = {
  up: ['Raise', p('M2 28c7 0 8-9 14-9s7 9 14 9Z', GREEN) + p('M16 14V3M11 8l5-5 5 5')],
  down: ['Lower', p('M2 17h6c3 0 3 7 8 7s5-7 8-7h6v11H2Z', GREEN) + p('M16 3v14M11 12l5 5 5-5')],
  flat: ['Flatten', p('M2 20h28v8H2Z', GREEN) + p('M5 16C10 16 11 6 16 6s6 10 11 10', 'none', DASH)],
  soft: ['Smooth', p('M2 21c5-4 9-4 14 0s9 4 14 0v7H2Z', GREEN) + p('m3 14 6-8 5 7 5-8 5 7 5-5', 'none', DASH)],
};

const tiny = (x: number, y: number) => p(`M${x + 2} ${y}v7h10v-7`, PALE) + p(`m${x} ${y + 1} 7-7 7 7Z`, RED);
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
  ['Timber-framed', P.timbered],
  ['Stone', P.stony],
  ['Log house with a grass roof', P.logged],
];
/** What a house can be used for, by its number in core/uses */
export const USES: [use: number, ...Item][] = [
  [9, 'Home', P.timbered],
  [1, 'Barn', P.barn],
  [2, 'Pub', P.mug],
  [3, 'Shop', P.shop],
  [4, 'Bakery', P.loaf],
  [5, 'Smithy', P.anvil],
  [6, 'Mill', P.mill],
  [7, "Fisherman's house", P.fish],
  [8, 'Chapel', P.chapel],
  [11, 'Flower shop', P.flowers],
  [12, 'Weaver', P.cloth],
  [13, 'Potter', P.pot],
  [14, 'Carpenter', P.saw],
];
/** Only a little gold star on it: chosen for you */
export const AUTO = (body: string) =>
  body + p('m25 1 1.6 4.4L31 7l-4.4 1.6L25 13l-1.6-4.4L19 7l4.4-1.6Z', GOLD, 'stroke-width="1.4"');
/** What each builder can make. The first one suits itself to the place. */
export const KINDS: Partial<Record<ToolName, Item[]>> = {
  stream: [
    ['Stream', P.stream],
    ['Brook', P.brook],
    ['River', P.river],
  ],
  bridge: [
    ['Bridge that suits the place', AUTO(P.stoneBridge)],
    ['Stone bridge', P.stoneBridge],
    ['Wooden bridge', P.woodBridge],
  ],
  path: [
    ['Path that suits the place', AUTO(P.gravel)],
    ['Gravel', P.gravel],
    ['Cobbles', P.cobbles],
    ['Boardwalk', P.boards],
  ],
  house: [['Like the neighbours', AUTO(P.timbered)], ...BUILDS],
  // in the order of core/yards
  farm: [
    ['Fence that suits the place', AUTO(P.picket)],
    ['Picket fence', P.picket],
    ['Pole fence', P.poles],
    ['Stone wall', P.stones],
    ['Field', P.field],
    ['Orchard', P.orchard],
    ['Kitchen garden', P.garden],
  ],
  tower: [
    ['Castle wall', P.wall],
    ['Palisade', P.palisade],
  ],
  tree: [
    ['Mixed trees', AUTO(P.mixed)],
    ['Pines', P.pines],
    ['Leafy trees', P.leafy],
    ['Autumn trees', P.autumn],
    ['Trees in blossom', P.blossom],
    ['Bushes', P.bushes],
    ['Forest', P.forest],
  ],
  // in the order of core/fun, after the places for leisure
  work: [
    ['Fishery', P.fishery],
    ['Logging camp', P.logging],
    ['Quarry', P.quarry],
  ],
  // in the order of core/fun
  fun: [
    ['Campsite', P.campsite],
    ['Playground', P.playground],
    ['Picnic', P.picnic],
    ['Bathing jetty', P.jetty],
    ['Archery', P.archery],
    ['Maypole', P.maypole],
    ['Stage', P.stage],
  ],
  lamp: [
    ['Lantern', P.lantern],
    ['Stone lantern', P.stoneLantern],
    ['Fire basket', P.brazier],
  ],
};
/** What a place has to have, on the sign over something that cannot stand there */
export const NEEDS: Record<Need | 'no', Item> = {
  water: ['Needs deep water', P.shore],
  lake: ['Needs the shore of a large water', P.shore],
  cliff: ['Needs a steep hillside', P.cliff],
  trees: ['Needs a wood', P.pines],
  land: ['Needs dry land', P.meadow],
  room: ['No room here', P.timbered],
  shore: ['Needs the shore', P.shore],
  level: ['Too steep', P.steep],
  banks: ['Needs a bank on both sides', P.banks],
  no: [
    'No',
    disc(16, 16, 14, '#c93a2b') + p('M10 10 22 22M22 10 10 22', 'none', 'stroke="#fbf3df" stroke-width="4.5"'),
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
  /** round and round by itself */
  TURNS = p(
    'M26 13A10.500 10.500 0 0 0 7 10.500L5 13M5 6.500V13h6.500M6 19a10.500 10.500 0 0 0 19 2.500l2-2.500M27 25.500V19h-6.500',
  ),
  /** the sun behind a cloud, and the same cloud with rain */
  FAIR = p(
    'M12 4v2.500M4.500 11.500H7M6.700 6.200 8.500 8M17.300 6.200 15.500 8M8.200 14.500a4.500 4.500 0 1 1 7.300-4.300M11 26a5 5 0 0 1-.6-9.900 6.500 6.500 0 0 1 12.500 1A4.500 4.500 0 0 1 23.500 26Z',
  ),
  RAIN = p(
    'M10 19a5 5 0 0 1-.6-9.900 6.500 6.500 0 0 1 12.500 1A4.500 4.500 0 0 1 22.500 19ZM11 22.500 9.500 27M16.500 22.500 15 27M22 22.500 20.500 27',
  ),
  /** the same cloud with snow, for the winter */
  SNOWS =
    p('M10 19a5 5 0 0 1-.6-9.9 6.5 6.5 0 0 1 12.5 1A4.5 4.5 0 0 1 22.5 19Z') +
    p('M9.5 23.5v.01M16 23.5v.01M22.5 23.5v.01M12.700 27.500v.01M19.300 27.500v.01', 'none', 'stroke-width="3.200"'),
  /** a tree in full leaf, and a leaf that has fallen */
  SUMMER =
    p('M16 28V17M16 22l4-3') +
    p(
      'M16 20a6 6 0 0 1-8.500-6.500A5.500 5.500 0 0 1 11 5.500a6 6 0 0 1 10 0 5.500 5.500 0 0 1 3.500 8A6 6 0 0 1 16 20Z',
      GREEN,
    ) +
    p('M16 28v-10'),
  AUTUMN = p('M7 25C5 13 12 6 26 6c0 14-6 21-18 19Z', '#d98a3a') + p('M4 28 20 12M11 21v-6M14 18h6'),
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
  );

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
