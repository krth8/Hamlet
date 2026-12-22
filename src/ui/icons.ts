import type { SculptMode } from '../core/sculpt';
import type { ToolName } from '../input/tools';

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
  tower: ['Tower', p('M10 14h12v14H10Z', STONE) + p('m7 14 9-11 9 11Z', BLUE) + p('M14.5 18.5h3v4h-3Z', GOLD)],
  tree: [
    'Trees',
    p('M14 21h4v8h-4Z', WOOD) + p('M16 3c5 0 8 4 7 7 4 2 4 10-3 11h-8C5 20 5 12 9 10 8 7 11 3 16 3Z', GREEN),
  ],
  lamp: ['Lantern', p('M16 21v8M11 29h10') + p('M10 10h12l-2 11h-8Z', GOLD) + p('m9 10 7-7 7 7Z', STONE)],
  erase: [
    'Remove',
    p('M18 14 7 28', 'none', 'stroke-width="3.5"') + p('M12 6c6-4 13-1 16 6l-5 4c-2-4-5-6-9-6Z', STONE),
  ],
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
/** On the handles around a chosen house */
export const HANDLES = {
  side: ['Move this wall', p('M16 4v24M10 10l6-6 6 6M10 22l6 6 6-6', 'none', 'stroke-width="3"')],
  top: ['Height', p('M16 4v24M9 11l7-7 7 7M9 21l7 7 7-7', 'none', 'stroke-width="3"')],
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

/** Same order as LIGHTS */
export const SKIES: Item[] = [
  [
    'Morning',
    disc(16, 16, 6, GOLD) + p('M16 3v4M16 25v4M3 16h4M25 16h4M7 7l2.5 2.5M22.5 22.5 25 25M7 25l2.5-2.5M22.5 9.5 25 7'),
  ],
  ['Sunset', p('M8 21a8 8 0 0 1 16 0Z', '#e07b3c') + p('M3 21h26M8 26h16M16 5v4M5 11l3 2.5M27 11l-3 2.5')],
  ['Moonlight', p('M20 4a12 12 0 1 0 8 18A11 11 0 0 1 20 4Z', PALE)],
];
export const UNDO = p('M11 7 5 13l6 6M5 13h14a7 7 0 0 1 0 14h-5'),
  SETTINGS = p('M5 10h12M23 10h4M5 22h4M15 22h12M20 7v6M12 19v6'),
  NEW = p('M2 22c6-4 9-4 14-2s9 2 14-1v10H2Z', GREEN) + p('M16 3v11M10.5 8.5h11'),
  YES = p('m6 17 7 7L26 8', 'none', 'stroke-width="3.5"'),
  NO = p('M8 8l16 16M24 8 8 24', 'none', 'stroke-width="3.5"'),
  HAND = p(
    'M11 18V6.2a2.2 2.2 0 0 1 4.4 0V14l7 1.6c2 .5 3 2 2.7 4L24 26c-.5 2-1.5 3-3.5 3H15c-1.5 0-2.5-.6-3.4-1.7L6 21c-1.5-2 .8-4 2.6-2.6Z',
    PALE,
  ),
  SHIELD = `<svg class="shield" aria-hidden="true" viewBox="0 0 50 58" width="38" height="44">${p('M3 4h44v26c0 13-10 20-22 26C13 50 3 43 3 30Z', RED)}${p('M7 8h36v22c0 10-8 16-18 21C15 46 7 40 7 30Z', 'none', `style="stroke:${GOLD};stroke-width:1.2"`)}</svg>`;
