import type { SculptMode } from '../core/sculpt';
import { CATALOG, MENU, idOf, isPlace, type Menu } from '../core/catalog';
import * as F from '../core/fun';
import * as T from '../core/trades';
import * as U from '../core/uses';
import type { Group, Tab, ToolName } from '../input/tools';
import type { Need } from '../input/wraith';
import { PICTURES as P } from './pictures';
import { PLACES as Q } from './places';

/** Everything in the interface is a small painted drawing on a 32-unit square, with ink lines like the game itself. */
const RED = '#b5432f',
  GOLD = '#dda63f',
  BLUE = '#6fa3b5',
  GREEN = '#7d9a45',
  PINK = '#e9a9b4',
  STONE = '#b9ad97',
  PALE = '#f7edd3',
  WOOD = '#8a5a35';
export const p = (d: string, fill = 'none', more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
export const disc = (x: number, y: number, r: number, fill: string, more = '') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
export const svg = (body: string, size = 34, attributes = '') =>
  `<svg aria-hidden="true" viewBox="0 0 32 32" width="${size}" height="${size}" ${attributes}>${body}</svg>`;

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
  raw: ['Raw materials', P.logging],
  craft: ['Crafts', Q.windmill],
  serve: ['Shops and services', Q.market],
  watch: ['Watch', Q.lookout],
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
  build: ['Buildings', P.timbered],
  fun: ['Leisure', P.tent],
  castle: ['Castle and watch', P.castle],
  erase: TOOLS.erase,
};

/** The shelves of buildings, see core/catalog */
export const SHELVES: Record<Tab, Item> = {
  raw: ['Raw materials', P.field],
  craft: ['Crafts: something new out of raw materials', P.anvil],
  serve: ['Shops and services', P.shop],
  home: ['Homes', P.timbered],
};

const DASH = 'stroke-dasharray="3 3.6"';
export const MODES: Record<SculptMode, Item> = {
  up: ['Raise', p('M2 28c7 0 8-9 14-9s7 9 14 9Z', GREEN) + p('M16 14V3M11 8l5-5 5 5')],
  down: ['Lower', p('M2 17h6c3 0 3 7 8 7s5-7 8-7h6v11H2Z', GREEN) + p('M16 3v14M11 12l5 5 5-5')],
  flat: ['Flatten', p('M2 20h28v8H2Z', GREEN) + p('M5 16C10 16 11 6 16 6s6 10 11 10', 'none', DASH)],
  soft: ['Smooth', p('M2 21c5-4 9-4 14 0s9 4 14 0v7H2Z', GREEN) + p('m3 14 6-8 5 7 5-8 5 7 5-5', 'none', DASH)],
  hill: ['Hill', p('M2 28C6 28 8 12 16 12s10 16 14 16Z', GREEN) + p('M16 8H4M7 5 4 8l3 3M16 8h12M25 5l3 3-3 3')],
  slope: ['Slope', p('M2 25h5L25 11h5v17H2Z', GREEN) + p('M6 17 19 7M14 6l5 1-1 5')],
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
/** The name and picture of every building, by its number in core/catalog */
export const SIGNS: Record<number, Item> = {
  [U.HOME]: ['Home', P.timbered],
  [U.INN]: ['Inn', P.inn],
  [U.BARN]: ['Barn', P.barn],
  [U.BAKERY]: ['Bakery', P.loaf],
  [U.WEAVER]: ['Weaver', P.cloth],
  [U.POTTER]: ['Potter', P.pot],
  [U.JOINER]: ['Carpenter', P.saw],
  [U.SMITHY]: ['Smithy', P.anvil],
  [U.MILL]: ['Mill', P.mill],
  [U.SHOP]: ['Shop', P.basket],
  [U.FISHER]: ['Fishmonger', P.fish],
  [U.FLORIST]: ['Flower shop', P.flowers],
  [U.PUB]: ['Pub', P.mug],
  [U.CHAPEL]: ['Chapel', P.chapel],
  [idOf(F.FISHERY)]: ['Fishery', P.fishery],
  [idOf(F.LOGGING)]: ['Logging camp', P.logging],
  [idOf(F.QUARRY)]: ['Quarry', P.quarry],
  [idOf(T.HERBS)]: ['Herb garden', Q.herbs],
  [idOf(T.HUNTER)]: ["Hunter's lodge", Q.hunter],
  [idOf(T.MINE)]: ['Mine', Q.mine],
  [idOf(T.WINDMILL)]: ['Windmill', Q.windmill],
  [idOf(T.WATERMILL)]: ['Watermill', Q.watermill],
  [idOf(T.BREWERY)]: ['Brewery', Q.brewery],
  [idOf(T.CHARCOAL)]: ['Charcoal kiln', Q.charcoal],
  [idOf(T.SMELTER)]: ['Smelter', Q.smelter],
  [idOf(T.CARTWRIGHT)]: ['Cartwright', Q.cartwright],
  [idOf(T.BOATYARD)]: ['Boatyard', Q.boatyard],
  [idOf(T.STOREHOUSE)]: ['Storehouse', Q.storehouse],
  [idOf(T.MARKET)]: ['Market', Q.market],
  [idOf(T.DOCTOR)]: ['Doctor', Q.doctor],
  [idOf(T.HOSPITAL)]: ['Hospital', Q.hospital],
  [idOf(T.SCHOOL)]: ['School', Q.school],
  [idOf(T.LIBRARY)]: ['Library', Q.library],
  [idOf(T.HARBOUR)]: ['Harbour', Q.harbour],
  [idOf(T.CARTER)]: ['Carter', Q.carter],
  [idOf(T.STOP)]: ['Stop for the coach', Q.stop],
  [idOf(T.BARRACKS)]: ['Barracks', Q.barracks],
  [idOf(T.LOOKOUT)]: ['Lookout', Q.lookout],
  [idOf(T.HOPS)]: ['Hop garden', Q.hops],
  [idOf(T.MALTHOUSE)]: ['Malthouse', Q.malthouse],
  [idOf(T.APIARY)]: ['Apiary', Q.apiary],
  [idOf(T.VINEYARD)]: ['Vineyard', Q.vineyard],
  [idOf(T.WINERY)]: ['Winery', Q.winery],
  [idOf(T.CREAMERY)]: ['Creamery', Q.creamery],
  [idOf(T.CLAYPIT)]: ['Clay pit', Q.claypit],
  [idOf(T.COOPER)]: ['Cooper', Q.cooper],
  [idOf(T.SAWMILL)]: ['Sawmill', Q.sawmill],
  [idOf(T.TANNERY)]: ['Tannery', Q.tannery],
  [idOf(T.SHOEMAKER)]: ['Shoemaker', Q.shoemaker],
  [idOf(T.TAILOR)]: ['Tailor', Q.tailor],
  [idOf(T.CHANDLER)]: ['Chandler', Q.chandler],
  [idOf(T.GLASSWORKS)]: ['Glassworks', Q.glassworks],
  [idOf(T.THEATRE)]: ['Theatre', Q.theatre],
  [idOf(T.TOWNHALL)]: ['Town hall', Q.townhall],
  [idOf(T.POST)]: ['Post office', Q.post],
  [idOf(T.FIREHOUSE)]: ['Fire station', Q.firehouse],
  [idOf(T.WASHHOUSE)]: ['Wash house', Q.washhouse],
  [idOf(F.CAMP)]: ['Campsite', P.campsite],
  [idOf(F.PLAYGROUND)]: ['Playground', P.playground],
  [idOf(F.PICNIC)]: ['Picnic', P.picnic],
  [idOf(F.JETTY)]: ['Bathing jetty', P.jetty],
  [idOf(F.ARCHERY)]: ['Archery', P.archery],
  [idOf(F.MAYPOLE)]: ['Maypole', P.maypole],
  [idOf(T.CAROUSEL)]: ['Carousel', Q.carousel],
  [idOf(T.FOUNTAIN)]: ['Fountain', Q.fountain],
  [idOf(T.PAVILION)]: ['Music pavilion', Q.pavilion],
  [idOf(T.SKITTLES)]: ['Skittles', Q.skittles],
  [idOf(T.BALLOON)]: ['Balloon', Q.balloon],
  [idOf(T.MAZE)]: ['Maze', Q.maze],
  [idOf(T.BATH)]: ['Bathhouse', Q.bath],
};
/** The places a builder makes, in the order of its MENU */
const places = (m: Menu) => MENU[m].map((k) => SIGNS[idOf(k)]!);
/** What a house can be used for, by its number in core/uses: homes first, and then by what they are for */
export const USES: [use: number, ...Item][] = CATALOG.filter((o) => o.id > 0 && !isPlace(o.id) && SIGNS[o.id])
  .sort((a, b) => +(b.branch === 'home') - +(a.branch === 'home'))
  .map((o) => [o.id, ...SIGNS[o.id]!]);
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
    ['Hanging bridge, for those on foot', P.hangBridge],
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
  raw: places('raw'),
  craft: places('craft'),
  serve: places('serve'),
  watch: places('watch'),
  fun: places('fun'),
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
  brook: ['Needs running water beside it', Q.brook],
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
/** What the parts of a castle can be, in the order of core/castle */
export const FORMS: Item[] = [
  ['Square', p('M6 6h20v20H6Z', STONE)],
  ['Eight sides', p('M11 4h10l7 7v10l-7 7H11l-7-7V11Z', STONE)],
  ['Round', disc(16, 16, 12, STONE)],
];
export const CROWNS: Item[] = [
  ['Battlements', p('M5 28V9h5v4h4V9h4v4h4V9h5v19Z', STONE)],
  ['Pointed roof', p('M8 18h16v10H8Z', STONE) + p('M16 3 5 18h22Z', BLUE)],
  ['Dome', p('M7 19h18v9H7Z', STONE) + p('M16 4v3M6 19C6 3 26 3 26 19Z', BLUE)],
  ['Onion dome', p('M9 21h14v7H9Z', STONE) + p('M16 2c1 6 10 7 10 13 0 3-1 4-3 6H9c-2-2-3-3-3-6C6 9 15 8 16 2Z', BLUE)],
  ['Gable roof', p('M6 15 16 5l10 10v13H6Z', STONE) + p('M3 17 16 4l13 13-3 2L16 9 6 19Z', BLUE)],
];
export const OPENINGS: Item[] = [
  ['Windows', p('M7 5h18v22H7Z', STONE) + p('M12 25V13c0-5 8-5 8 0v12Z', GOLD) + p('M16 10v15M12 18h8')],
  ['Arrow slits', p('M7 5h18v22H7Z', STONE) + p('M14.500 9h3v14h-3Z', '#4b3a2c')],
  ['Arches', p('M3 6h26v21H3Z', STONE) + p('M6 27V16c0-5 8-5 8 0v11Z', GOLD) + p('M18 27V16c0-5 8-5 8 0v11Z', GOLD)],
];
/** The walk along the top of a wall */
export const WALKS: Item[] = [
  ['Open walk', p('M3 28V11h5v4h5v-4h6v4h5v-4h5v17Z', STONE)],
  ['Walk under a roof', p('M4 28V18h24v10Z', STONE) + p('M7 18v-6M25 18v-6M16 18v-6') + p('M7 4h18l5 8H2Z', BLUE)],
];
export const ALONE: Item = [
  'Only this part',
  p('M4 28V14h7v14ZM21 28V14h7v14Z', 'none', 'stroke-dasharray="2.500 2.500"') +
    p('M10 28V8h3v3h2V8h2v3h2V8h3v20Z', GOLD),
];
export const GROW: Item = [
  'Let it grow by itself',
  p('M5 28V16h11v12Z', STONE) +
    p('M16 28V9h6v19Z', STONE) +
    p('M15 9l4-6 4 6Z', BLUE) +
    p('M27 14v8M23.500 18h7', 'none', 'stroke-width="2.800"'),
];
/** On the handles around a chosen house */
export const HANDLES = {
  side: ['Move this wall', p('M16 4v24M10 10l6-6 6 6M10 22l6 6 6-6', 'none', 'stroke-width="3"')],
  top: ['Height', p('M16 4v24M9 11l7-7 7 7M9 21l7 7 7-7', 'none', 'stroke-width="3"')],
  move: [
    'Move',
    p('M16 3v26M3 16h26M12 7l4-4 4 4M12 25l4 4 4-4M7 12l-4 4 4 4M25 12l4 4-4 4', 'none', 'stroke-width="2.4"'),
  ],
  wide: ['Width', p('M16 4v24M10 10l6-6 6 6M10 22l6 6 6-6', 'none', 'stroke-width="3"')],
  flip: [
    'Turn the wall around',
    p('M9 9h14v7c0 5-4 8-7 9-3-1-7-4-7-9Z', GOLD, 'stroke-width="2.4"') +
      p('M4 21V7M1 10l3-4 3 4M28 11v14M25 22l3 4 3-4', 'none', 'stroke-width="2.4"'),
  ],
  grow: ['Build out from here', p('M16 28V6M7 14l9-10 9 10', 'none', 'stroke-width="4"')],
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

/** How finely the game is drawn, from coarse to fine: more and more leaves on a twig. The first leaves it to the game. */
const twig = (n: number) =>
  p('M16 29V' + [21, 15, 10, 8][n - 1], 'none') +
  [
    'M16 22c0-5-3-7-8-7 0 5 3 7 8 7Z',
    'M16 18c0-5 3-7 8-7 0 5-3 7-8 7Z',
    'M16 13c0-5-3-7-8-7 0 5 3 7 8 7Z',
    'M16 9c-3-3-3-5 0-8 3 3 3 5 0 8Z',
  ]
    .slice(0, n)
    .map((d) => p(d, GREEN))
    .join('');
export const GRADES: Item[] = [
  ['Drawn as finely as this device can', AUTO(twig(2))],
  ['Drawn simply', twig(1)],
  ['Drawn well', twig(2)],
  ['Drawn finely', twig(3)],
  ['Drawn as finely as can be', twig(4)],
];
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
  /** two new leaves and a flower */
  SPRING =
    p('M16 28V15') +
    p('M16 25c-6 1-9-2-9.500-7 5-.5 9 2 9.500 7ZM16 22c5 .5 8-2 8.500-6.500-4.500-.5-8 2-8.500 6.500Z', GREEN) +
    disc(16, 4.8, 2.6, PINK) +
    disc(12, 7.8, 2.6, PINK) +
    disc(20, 7.8, 2.6, PINK) +
    disc(13.6, 12, 2.6, PINK) +
    disc(18.4, 12, 2.6, PINK) +
    disc(16, 8.8, 2, GOLD),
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
  /** the game shows itself: right now, or whenever it is left alone */
  FILM = p('M3 13h18v13H3Z', WOOD) + p('m21 17 8-4v13l-8-4Z', STONE) + disc(8, 8, 4.5, GOLD) + disc(17, 8, 4.5, GOLD),
  FILM_AUTO =
    p('M7 4h18M7 28h18M9 4c0 7 5 8 5 12s-5 5-5 12M23 4c0 7-5 8-5 12s5 5 5 12', PALE) +
    p('M11 27c0-4 2-5 5-7 3 2 5 3 5 7Z', GOLD),
  /** back into the window */
  SMALL = p('M12 5v7H5M27 12h-7V5M20 27v-7h7M5 20h7v7'),
  /** another one, by chance */
  DICE =
    p('M7 9 18 5l9 6-1 12-11 5-9-7Z', '#fbf4df') +
    p('m7 9 9 6 11-4M16 15l-1 13', 'none') +
    [
      [17, 9.5],
      [10, 16],
      [12.5, 22],
      [19.5, 22],
      [23.5, 15.5],
    ]
      .map(([x, y]) => disc(x!, y!, 1.1, '#2b2118'))
      .join(''),
  PEN = p('m6 26 2-7L21 6l5 5L13 24Zm12-17 5 5M8 19l5 5', '#fbf4df', 'stroke-width="2.4"'),
  BIN = p('M8 10h16l-1.500 17h-13ZM6 10h20M12 10V6h8v4M13.500 15v7M18.500 15v7', 'none', 'stroke-width="2.6"'),
  /** a few houses on a hill */
  VILLAGE =
    p('M1 27c5-4 10-5 15-4s10 1 15-1v7H1Z', GREEN) +
    p('M5 15v9h9v-9', PALE) +
    p('m3 16 6.5-7L16 16Z', RED) +
    p('M18 12v11h8V12', PALE) +
    p('m16 13 6-9 6 9Z', '#6f8aa0') +
    p('M8.5 24v-4h2.5v4M21 23v-4h2.5v4', WOOD),
  /** change it, away with it, and there is more of it below or it folds up again */
  EDIT = p('M5 27l2-7L22 5l5 5L12 25Z', GOLD) + p('m19 8 5 5M7 20l5 5'),
  CLOSE = p('M8 8l16 16M24 8 8 24'),
  DOWN = p('m9 13 7 7 7-7'),
  UP = p('m9 19 7-7 7 7'),
  YES = p('m6 17 7 7L26 8', 'none', 'stroke-width="3.5"'),
  NO = p('M8 8l16 16M24 8 8 24', 'none', 'stroke-width="3.5"'),
  HAND = p(
    'M11 18V6.2a2.2 2.2 0 0 1 4.4 0V14l7 1.6c2 .5 3 2 2.7 4L24 26c-.5 2-1.5 3-3.5 3H15c-1.5 0-2.5-.6-3.4-1.7L6 21c-1.5-2 .8-4 2.6-2.6Z',
    PALE,
  );

const fir = (x: number, y: number, k = 1) =>
  p(`M${x} ${y - 9 * k}l${4 * k} ${8 * k}h-${8 * k}Z`, '#5f7a3c') + p(`M${x} ${y - k}v${2 * k}`);
/** Three kinds of land to begin on, 96 x 64 */
