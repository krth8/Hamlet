import type { Matrix4 } from 'three/webgpu';
import {
  APIARY,
  CARTER,
  CELLAR,
  CHALET,
  CLAYPIT,
  COOPER,
  COUNCIL,
  CREAMERY,
  DAIRYING,
  DIGGINGS,
  FILING,
  FIREHOUSE,
  HAULAGE,
  HOPHUT,
  HOPS,
  LAUNDRY,
  MAILS,
  MALTHOUSE,
  MALTING,
  MEADOW,
  MILLHALL,
  OFFICE,
  PLANKS,
  POLES,
  POST,
  SAWMILL,
  STAVES,
  TOWNHALL,
  VAULT,
  VINES,
  VINEYARD,
  WASHHOUSE,
  WATCH,
  WINERY,
  cartsIn,
  clayIn,
  cooperIn,
  dairyIn,
  fireIn,
  hallIn,
  hivesIn,
  hopsIn,
  maltIn,
  postIn,
  sawIn,
  vinesIn,
  washIn,
  wineIn,
} from '../core/holdings';
import { sizeIn } from '../core/size';
import type { Fun } from '../core/types';
import {
  BRICK,
  CASK,
  MALT,
  SHEET,
  STEEL,
  bench,
  cargo,
  copper,
  counter,
  crew,
  guest,
  larder,
  linen,
  reader,
  shelf,
} from './furniture';
import {
  CLOTH,
  barrels,
  bed,
  books,
  candle,
  chest,
  desk,
  fire,
  hay,
  hearth,
  planks,
  rack,
  sacks,
  seat,
  table,
  tools,
  type Piece,
} from './inside';
import { P, RX, RY, RZ, T, any, mul } from './kit';
import type { Room } from './rooms';
import { DARK, GOLD, IRON, PALE, WOOD } from './trade';
import { flowerpot, keg, mug, pot, stool, wheel } from './workshops';

/** The rooms of the places in core/holdings, where the layout there puts their walls. See generators/rooms. */
const HALF = Math.PI / 2,
  RED = '#c23f30',
  OCHRE = ['#c98549', '#bd763d', '#d49458'],
  CHEESE = ['#e8c25a', '#f0d88a', '#d9a441', '#f3ead0'],
  FRESH = '#dcb980',
  brush = { ...crew, kit: 'brush' } as const,
  piece = (w: number, make: Piece['make']): Piece => ({ w, make });

/** A tub on the floor with something in it */
function tub(g: Matrix4, x: number, z: number, wide: number, high: number, full: string) {
  P(g, 'cyl', x, high / 2, z, wide, high, wide, '#a5764a');
  for (const y of [0.2, 0.8]) P(g, 'cyl', x, high * y, z, wide * 1.05, 0.05, wide * 1.05, IRON);
  P(g, 'cyl', x, high + 0.005, z, wide * 0.88, 0.02, wide * 0.88, full);
}
/** A thick layer of small things on the floor */
function layer(g: Matrix4, w: number, d: number, n: number, colors: readonly string[], r: () => number) {
  for (let i = 0; i < n; i++)
    P(g, 'bud', (r() - 0.5) * w, 0.05, (r() - 0.5) * d, 0.36, 0.1, 0.3, any(colors, r), 0, r() * 3);
}

/** A horse that has the day off, with its head over the manger */
const horse = piece(1.55, (g, r) => {
    const c = any(['#8a5f42', '#6d4a35', '#b08a62', '#c9b79c'], r),
      M = '#3f322a';
    for (const x of [-0.75, 0.75]) {
      for (const y of [0.4, 0.75]) P(g, 'stone', x, y, 0.85, 0.06, 0.1, 1.5, WOOD);
      P(g, 'stone', x, 0.5, 1.6, 0.12, 1, 0.12, DARK);
    }
    P(g, 'stone', 0, 0.52, 0.2, 1.2, 0.26, 0.32, DARK);
    for (let k = 0; k < 6; k++)
      P(g, 'bud', -0.45 + k * 0.18, 0.68, 0.2, 0.28, 0.16, 0.26, any(['#dcbc6a', '#a3bf66'], r));
    P(g, 'bud', 0, 0.95, 1.1, 0.5, 0.54, 1.15, c);
    for (const x of [-0.14, 0.14])
      for (const z of [0.72, 1.48]) {
        P(g, 'trunk', x, 0.42, z, 0.13, 0.84, 0.13, c);
        P(g, 'cyl', x, 0.05, z, 0.15, 0.1, 0.15, M);
      }
    P(g, 'trunk', 0, 1.17, 0.58, 0.26, 0.62, 0.3, c, -0.7);
    P(g, 'bud', 0, 1.28, 0.28, 0.22, 0.24, 0.46, c, 0.55);
    P(g, 'box', 0, 1.36, 0.66, 0.05, 0.5, 0.14, M, -0.7);
    for (const e of [-0.07, 0.07]) P(g, 'cone', e, 1.46, 0.42, 0.07, 0.15, 0.05, c);
    P(g, 'trunk', 0, 0.78, 1.68, 0.11, 0.6, 0.11, M, 0.15);
    seat(g, 0.5, 1.15, 0, 1.1, 'scrub', false, brush);
  }),
  /** Collars and reins on their pegs */
  harness = piece(1.1, (g) => {
    P(g, 'stone', 0, 1.5, 0.06, 1.1, 0.09, 0.07, DARK);
    for (const x of [-0.35, 0, 0.35]) {
      P(g, 'cyl', x, 1.2, 0.13, 0.32, 0.09, 0.46, '#6d4a33', HALF);
      P(g, 'cyl', x, 1.2, 0.15, 0.18, 0.09, 0.3, PALE, HALF);
      P(g, 'bud', x, 1.42, 0.16, 0.07, 0.07, 0.07, GOLD);
    }
    P(g, 'stone', 0, 0.45, 0.24, 1, 0.07, 0.34, WOOD);
    for (const x of [-0.42, 0.42]) P(g, 'stone', x, 0.22, 0.24, 0.08, 0.44, 0.3, DARK);
    P(g, 'bud', -0.1, 0.56, 0.24, 0.5, 0.18, 0.3, '#8a5a35');
    seat(g, 0.1, 0.8, 0, 0, 'craft', false, crew);
  });
/** Honey in jars, that the light shines through */
const honey = piece(1, (g, r) => {
    rack(g, 0.95, 4, (s) => {
      for (let k = 0; k < 6; k++) {
        P(
          s,
          'cyl',
          -0.35 + k * 0.14,
          0.07,
          0.02,
          0.11,
          0.14,
          0.11,
          any(['#e8a02c', '#d98a1f', '#f3bf52'], r),
          0,
          0,
          0,
          1.2,
        );
        P(s, 'cyl', -0.35 + k * 0.14, 0.155, 0.02, 0.1, 0.03, 0.1, any(CLOTH, r));
      }
    });
  }),
  /** A cask as tall as a man, lying on a bed of beams */
  tun = piece(1.35, (g) => {
    for (const z of [0.2, 0.8]) P(g, 'stone', 0, 0.09, z, 1, 0.18, 0.14, DARK);
    const m = mul(g, T(0, 0.8, 0.52), RX(HALF));
    P(m, 'cyl', 0, 0, 0, 1.25, 0.95, 1.25, '#9b7148');
    for (const y of [-0.4, -0.15, 0.15, 0.4]) P(m, 'cyl', 0, y, 0, 1.3, 0.05, 1.3, IRON);
    P(m, 'cyl', 0, 0.485, 0, 1.08, 0.02, 1.08, '#b98a5c');
    P(g, 'box', 0, 0.98, 1.02, 0.3, 0.2, 0.02, '#8c3f52');
    P(g, 'cyl', 0, 0.42, 1.08, 0.06, 0.16, 0.06, GOLD, HALF);
  }),
  /** Whole cheeses that ripen, up to the ceiling */
  wheels = piece(1.25, (g, r) => {
    rack(g, 1.2, 4, (s) => {
      for (let k = 0; k < 4; k++) P(s, 'cyl', -0.42 + k * 0.28, 0.08, 0, 0.26, 0.14, 0.26, any(CHEESE, r));
    });
    seat(g, 0, 0.9, 0, 0, 'work', false, crew);
  }),
  /** One small box for every door in the village */
  pigeonholes = piece(1.5, (g, r) => {
    P(g, 'stone', 0, 1, 0.06, 1.5, 1.1, 0.05, DARK);
    for (let i = 0; i < 7; i++) P(g, 'stone', -0.72 + i * 0.24, 1, 0.17, 0.03, 1.1, 0.22, WOOD);
    for (let j = 0; j < 6; j++) P(g, 'stone', 0, 0.46 + j * 0.216, 0.17, 1.47, 0.03, 0.22, WOOD);
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 5; j++)
        if (r() < 0.7)
          P(
            g,
            'box',
            -0.6 + i * 0.24,
            0.53 + j * 0.216,
            0.18,
            0.15,
            0.09,
            0.17,
            any([PALE, SHEET, '#d5a08c', '#a9c3cc'], r),
          );
    P(g, 'stone', 0, 0.2, 0.2, 1.5, 0.4, 0.34, DARK);
    seat(g, 0.2, 0.95, 0.1, 0, 'work', false, crew);
  }),
  /** A red coat and a golden helmet for each */
  gear = piece(1.2, (g) => {
    P(g, 'stone', 0, 1.42, 0.06, 1.2, 0.08, 0.07, DARK);
    for (const x of [-0.4, 0, 0.4]) {
      P(g, 'box', x, 1.02, 0.13, 0.28, 0.62, 0.12, RED);
      for (const y of [0.9, 1.15]) P(g, 'box', x, y, 0.195, 0.28, 0.04, 0.01, GOLD);
      P(g, 'bud', x, 1.55, 0.18, 0.27, 0.22, 0.32, GOLD);
      for (const e of [-0.07, 0.07]) P(g, 'box', x + e, 0.14, 0.2, 0.1, 0.28, 0.16, '#3c3734');
    }
  }),
  /** Blades with teeth, that hang on the wall */
  blades = piece(1.2, (g) => {
    for (const [x, y, s] of [
      [-0.28, 1.2, 0.55],
      [0.3, 1.05, 0.42],
    ] as const) {
      P(g, 'cyl', x, y, 0.06, s, 0.04, s, STEEL, HALF);
      P(g, 'cyl', x, y, 0.07, 0.1, 0.05, 0.1, DARK, HALF);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.2832;
        P(g, 'cone', x + (Math.sin(a) * s) / 2, y + (Math.cos(a) * s) / 2, 0.06, 0.08, 0.1, 0.03, STEEL, 0, 0, -a);
      }
    }
    for (const y of [0.35, 0.6]) {
      P(g, 'stone', 0, y, 0.07, 1.1, 0.12, 0.03, STEEL);
      for (const e of [-1, 1]) P(g, 'trunk', e * 0.56, y, 0.09, 0.06, 0.28, 0.06, WOOD);
    }
    seat(g, 0, 0.85, 0, 0, 'scrub', false, brush);
  }),
  /** Staves, bent and straight, and hoops on pegs */
  hoops = piece(1.15, (g) => {
    for (let i = 0; i < 7; i++) P(g, 'stone', -0.48 + i * 0.09, 0.5, 0.2 - i * 0.008, 0.075, 1, 0.04, FRESH, -0.12);
    for (const [x, y, s] of [
      [0.32, 1.1, 0.5],
      [0.28, 0.6, 0.42],
      [-0.25, 1.35, 0.4],
    ] as const)
      for (let k = 0; k < 14; k++)
        P(mul(g, T(x, y, 0.1), RZ((k / 14) * 6.283)), 'box', 0, s / 2, 0, s * 0.24, 0.03, 0.07, IRON);
  }),
  /** Shirts on a line in the warmth */
  airing = piece(1.3, (g, r) => {
    P(g, 'box', 0, 1.5, 0.25, 1.3, 0.02, 0.02, PALE);
    for (let k = 0; k < 4; k++)
      P(g, 'box', -0.46 + k * 0.31, 1.2, 0.25, 0.26, 0.55 - (k % 2) * 0.14, 0.03, any([SHEET, SHEET, ...CLOTH], r));
    for (const x of [-0.35, 0.3]) {
      P(g, 'cyl', x, 0.17, 0.3, 0.42, 0.32, 0.36, '#c9a673');
      P(g, 'bud', x, 0.36, 0.3, 0.36, 0.16, 0.3, SHEET);
    }
  }),
  /** Forms with clay in them, and what has come out of them */
  moulds = piece(1.05, (g, r) => {
    rack(g, 1, 3, (s, i) => {
      for (let k = 0; k < 5; k++)
        if (i === 2) pot(s, -0.36 + k * 0.18, 0, 0, 0.15, r);
        else P(s, 'box', -0.36 + k * 0.18, 0.06, 0, 0.14, 0.11, 0.24, any(i ? BRICK : OCHRE, r));
    });
  });

/** A pump on wheels, seen from the side */
function engine(g: Matrix4) {
  P(g, 'box', 0, 0.6, 0, 0.95, 0.4, 0.55, RED);
  P(g, 'box', 0, 0.82, 0, 1.02, 0.05, 0.6, GOLD);
  for (const x of [-0.32, 0.32]) for (const e of [-1, 1]) wheel(mul(g, T(x, 0.27, e * 0.34)), 0.24);
  P(g, 'cyl', 0, 1, 0, 0.22, 0.4, 0.22, GOLD);
  P(g, 'trunk', 0, 1.24, 0, 0.06, 1.3, 0.06, WOOD, 0, 0, HALF + 0.08);
}

/** The rooms, one after the other, on so much land */
export const HALLS: Record<number, (f: Fun) => Room[]> = {
  // sacks to stuff, and hops to dry on the floor
  [HOPS](f) {
    const { hut } = hopsIn(...sizeIn(POLES, f)),
      [w, d] = HOPHUT;
    return [
      {
        ...{ at: hut, w, d, eaves: 1.6, rise: 1.7, ridge: 1, pad: 0.5 },
        floors: [
          {
            y: 0,
            high: 1.75,
            wall: [sacks, bench(crew, 0.7)],
            make({ c, half, r }) {
              layer(mul(c, T(-half * 0.45, 0, 0.35)), half * 0.8, 0.7, 16, ['#c3cf7a', '#b3c267', '#d2dc90'], r);
              seat(c, half * 0.35, 0.3, -half * 0.4, 0.35, 'sweep', false, { ...crew, kit: 'broom' });
              seat(c, -half * 0.45, -0.35, -half * 0.45, -2, 'work', false, crew);
            },
          },
        ],
      },
    ];
  },
  // steeped in a tub, turned on the floor until it sprouts, and dried over a fire
  [MALTHOUSE](f) {
    const { main, kiln } = maltIn(...sizeIn(MALTING, f));
    return [
      {
        ...{ at: [main.u, main.v], w: main.w - 0.1, d: 3.5, eaves: 3, rise: 1.5, pad: 1.35, claim: 0.1 },
        floors: [
          {
            y: 0,
            high: 1.5,
            paved: true,
            wall: [sacks, tools, barrels, sacks, chest, sacks, barrels],
            make({ c, half, r }) {
              tub(c, -half + 0.65, 0.65, 0.95, 0.6, '#8fb3b0');
              const w = half * 2 - 1.7,
                g = mul(c, T(0.6, 0, 0.75));
              layer(g, w, 0.9, Math.round(w * 12), MALT, r);
              for (const x of w > 5 ? [-w * 0.3, w * 0.3] : [0]) {
                seat(g, x, -0.7, x, 0.4, 'work', false, { ...crew, kit: 'shovel' });
                seat(g, x + 0.9, -0.6, x + 0.6, 0.4, 'sweep', false, { ...crew, kit: 'broom' });
              }
            },
          },
          { y: 1.6, high: 1.35, wall: [sacks, sacks, chest, sacks, barrels, sacks, sacks] },
          { y: 3, loft: true, wall: [sacks, chest, sacks] },
        ],
      },
      {
        ...{ at: kiln, w: 2.5, d: 2.7, eaves: 3.6, rise: 2.3, pad: 0.5 },
        floors: [
          {
            y: 0,
            paved: true,
            make({ c, r }) {
              for (let i = 0; i < 9; i++) {
                const a = (i / 9) * 6.2832;
                P(c, 'block', Math.sin(a) * 0.48, 0.2, Math.cos(a) * 0.48, 0.33, 0.28, 0.18, any(BRICK, r), 0, a);
              }
              fire(mul(c, T(0, 0.1, 0)), r);
              seat(c, 0.85, 0.3, 0, 0, 'work', false, { ...crew, kit: 'shovel' });
            },
          },
          { y: 1.9, make: ({ c, r }) => layer(mul(c, T(0, 0.02, -0.4)), 1.7, 0.8, 26, MALT, r) },
        ],
      },
    ];
  },
  // combs are spun in a drum until the honey runs out of them
  [APIARY](f) {
    const { house: h } = hivesIn(...sizeIn(MEADOW, f));
    return [
      {
        ...{ at: [h.u, h.v], w: h.w - 0.1, d: h.d - 0.1, base: 0.1, eaves: 2, rise: 1.3, pad: 0.65 },
        floors: [
          {
            y: 0,
            high: 1.95,
            wall: [honey, bench(crew, 0.6), honey, chest],
            make({ c, half }) {
              const x = -half * 0.35;
              tub(c, x, 0.35, 0.5, 0.62, '#e8a02c');
              P(c, 'trunk', x, 0.85, 0.35, 0.05, 0.5, 0.05, IRON);
              P(c, 'trunk', x + 0.12, 1.08, 0.35, 0.05, 0.3, 0.05, WOOD, 0, 0, HALF);
              P(c, 'bud', x + 0.4, 0.12, 0.5, 0.2, 0.24, 0.2, GOLD);
              seat(c, x + 0.55, 0.15, x, 0.35, 'work', false, crew);
            },
          },
        ],
      },
    ];
  },
  // out of the sun, with bread, a jug and a stool for each
  [VINEYARD](f) {
    const { hut } = vinesIn(...sizeIn(VINES, f));
    return [
      {
        ...{ at: hut, r: 1.12, eaves: 1.35, rise: 1.95, pad: 0.4 },
        floors: [
          {
            y: 0,
            make({ c, r }) {
              table(
                mul(c, T(0, 0, -0.1)),
                0.6,
                (t) => {
                  mug(t, -0.15, 0, 0.05);
                  P(t, 'bud', 0.12, 0.05, 0, 0.18, 0.11, 0.14, '#c98d4b');
                },
                null,
              );
              for (const e of [-1, 1]) {
                stool(c, e * 0.55, 0, -0.05);
                seat(c, e * 0.55, -0.05, 0, 0.1, 'sit', false, crew);
              }
              P(c, 'cyl', 0, 0.16, -0.68, 0.45, 0.3, 0.36, '#c9a673');
              for (let i = 0; i < 9; i++)
                P(c, 'bud', (r() - 0.5) * 0.3, 0.34, -0.68 + (r() - 0.5) * 0.2, 0.13, 0.13, 0.13, '#6d4478');
            },
          },
        ],
      },
    ];
  },
  // large casks side by side in the cool, and a table to taste at
  [WINERY](f) {
    const { house: h } = wineIn(...sizeIn(CELLAR, f));
    return [
      {
        ...{ at: [h.u, h.v], w: h.w - 0.1, d: h.d - 0.1, eaves: 1.9, rise: 1.15, pad: 0.55 },
        floors: [
          {
            y: 0,
            high: 1.95,
            paved: true,
            wall: [tun, tun, barrels, tun, hearth, tun, tun, barrels, tun, tun, tun],
            make({ c, half }) {
              const n = Math.max(1, Math.round(half / 2.6));
              for (let i = 0; i < n; i++) {
                const g = mul(c, T(((i + 0.5) / n - 0.5) * 2 * half - 0.5, 0, 1));
                if (i % 2) for (const x of [-0.5, 0, 0.5]) keg(g, x, 0.25, 0, 0.9);
                else
                  table(
                    g,
                    0.9,
                    (t) => {
                      for (const x of [-0.25, 0.25]) {
                        P(t, 'cyl', x, 0.04, 0.05, 0.03, 0.08, 0.03, PALE);
                        P(t, 'bud', x, 0.13, 0.05, 0.09, 0.12, 0.09, '#8c3f52');
                      }
                      P(t, 'cyl', 0, 0.11, -0.05, 0.1, 0.22, 0.1, '#5f7a4c');
                    },
                    null,
                  );
                seat(g, 1.15, -0.1, 1.6, -1.5, 'work', false, crew);
                seat(g, -0.8, -0.05, 0, 0, 'talk', false, crew);
              }
            },
          },
        ],
      },
    ];
  },
  // the copper, the press and the churn below, and whoever makes it all lives above
  [CREAMERY](f) {
    const { at } = dairyIn(...sizeIn(DAIRYING, f)),
      [w, d] = CHALET;
    return [
      {
        ...{ at, w: w - 0.1, d: d - 0.1, eaves: 2.7, rise: 1.15, ridge: 1, pad: 0.95 },
        floors: [
          {
            y: 0,
            high: 1.65,
            paved: true,
            wall: [wheels, larder, wheels, linen],
            make({ c, half }) {
              const g = mul(c, T(half * 0.5, 0, 0.7));
              copper(g);
              P(g, 'cyl', 0, 0.95, 0, 0.66, 0.02, 0.66, SHEET);
              // cloths with whey running out of them
              table(
                mul(c, T(-half * 0.5, 0, 0.8)),
                1,
                (t) => {
                  for (const x of [-0.28, 0.05]) P(t, 'cyl', x, 0.08, 0, 0.27, 0.15, 0.27, SHEET);
                  P(t, 'cyl', 0.36, 0.09, 0.05, 0.2, 0.18, 0.2, '#b9c3c6');
                },
                null,
              );
              seat(c, -half * 0.5, 0.35, -half * 0.5, 2, 'work', false, crew);
            },
          },
          { y: 1.75, loft: true, wall: [bed, chest, hearth] },
        ],
      },
    ];
  },
  // where it is kneaded and pressed into forms
  [CLAYPIT](f) {
    const { shed } = clayIn(...sizeIn(DIGGINGS, f));
    return [
      {
        ...{ at: shed, w: 2.9, d: 2.1, eaves: 1.5, rise: 0.95, pad: 0.5 },
        floors: [
          {
            y: 0,
            high: 1.55,
            wall: [moulds, tools, moulds],
            make({ c, half }) {
              counter(
                mul(c, T(-half * 0.3, 0, 0.55)),
                1,
                (t) => {
                  P(t, 'bud', -0.22, 0.09, 0, 0.36, 0.22, 0.3, OCHRE[0]!);
                  P(t, 'box', 0.22, 0.05, 0, 0.24, 0.1, 0.16, OCHRE[2]!);
                },
                'craft',
              );
              stool(c, half * 0.65, 0, 0.45);
              seat(c, half * 0.65, 0.45, 0, 1.5, 'sit', false, crew);
            },
          },
        ],
      },
    ];
  },
  // a barrel in the middle that only lacks its hoops
  [COOPER](f) {
    const { at } = cooperIn(...sizeIn(STAVES, f)),
      [w, d] = VAULT;
    return [
      {
        ...{ at, w: w - 0.2, d: d - 0.2, eaves: 1, rise: 2.4, ridge: 1, pad: 0.5 },
        floors: [
          {
            y: 0,
            high: 2.1,
            wall: [hoops, hearth, hoops, tools],
            make({ c, half }) {
              const g = mul(c, T(-half * 0.45, 0, 0.6));
              for (let i = 0; i < 12; i++) {
                const a = (i / 12) * 6.2832;
                P(g, 'stone', Math.sin(a) * 0.34, 0.42, Math.cos(a) * 0.34, 0.17, 0.82, 0.05, FRESH, 0, a);
              }
              P(g, 'cyl', 0, 0.62, 0, 0.74, 0.07, 0.74, IRON);
              seat(g, 0.75, -0.05, 0, 0, 'craft', false, { ...crew, kit: 'hammer' });
              // a horse to sit on, that holds what is shaved
              const m = mul(c, T(half * 0.5, 0, 0.75));
              P(m, 'stone', 0, 0.32, 0, 1, 0.08, 0.24, WOOD);
              for (const x of [-0.4, 0.4]) P(m, 'stone', x, 0.15, 0, 0.08, 0.3, 0.3, DARK);
              P(m, 'stone', -0.2, 0.5, 0, 0.6, 0.05, 0.1, FRESH, 0, 0, -0.35);
              seat(m, 0.28, 0, -1, 0, 'sit', false, crew);
            },
          },
        ],
      },
    ];
  },
  // only its end has walls: there the blades are filed
  [SAWMILL](f) {
    const [x, z] = sawIn(...sizeIn(PLANKS, f)).at,
      [w, d] = MILLHALL;
    return [
      {
        ...{ at: [x - w / 2 + FILING / 2, z], w: FILING - 0.1, d: d - 0.1, eaves: 2.35, rise: 1.4, pad: 0.6 },
        floors: [
          {
            y: 0,
            high: 2.1,
            wall: [blades, tools, planks],
            make({ c, half }) {
              counter(
                mul(c, T(0, 0, 0.7)),
                Math.min(1.2, half * 1.2),
                (t) => {
                  P(t, 'stone', 0, 0.03, 0, 0.7, 0.03, 0.16, STEEL);
                  P(t, 'trunk', 0.2, 0.06, 0.12, 0.05, 0.3, 0.05, WOOD, 0, 0, HALF);
                },
                'craft',
              );
              stool(c, half * 0.8, 0, 0.6);
              seat(c, half * 0.8, 0.6, 0, 1.6, 'sit', false, crew);
            },
          },
        ],
      },
    ];
  },
  // where one asks, below, and where they decide, above
  [TOWNHALL](f) {
    const { main } = hallIn(...sizeIn(COUNCIL, f));
    return [
      {
        ...{ at: [main.u, main.v], w: main.w - 0.2, d: 3.8, eaves: 3.9, rise: 1.7, pad: 1.95 },
        floors: [
          {
            y: 0,
            high: 2.05,
            paved: true,
            wall: [books, bench(guest), shelf, chest, hearth, shelf, bench(guest), books, shelf],
            make({ c, half, r }) {
              const n = Math.max(2, Math.round(half / 2.4));
              for (let i = 0; i < n; i++) {
                const g = mul(c, T(((i + 0.5) / n - 0.5) * 2 * half, 0, 0.7));
                counter(
                  g,
                  1.3,
                  (t) => {
                    P(t, 'box', -0.15, 0.02, 0, 0.34, 0.03, 0.24, SHEET, 0, 0.15);
                    P(t, 'box', 0.25, 0.06, -0.05, 0.22, 0.12, 0.18, any(CLOTH, r));
                    candle(t, 0.5, 0, 0);
                  },
                  i % 2 ? 'read' : 'work',
                );
                seat(g, 0.2, 0.6, 0, 0, 'talk', false, guest);
              }
              for (const e of [-1, 1]) flowerpot(c, e * (half - 0.25), 0, 1.2, 0.34, r);
            },
          },
          {
            y: 2.2,
            high: 1.6,
            wall: [books, chest, shelf, hearth, shelf, desk, books, shelf],
            make({ c, half, back }) {
              // a long table under a green cloth
              const g = mul(c, T(0, 0, back + 1.25)),
                w = Math.min(half * 1.3, 4.6),
                n = Math.floor(w / 0.75);
              P(g, 'stone', 0, 0.52, 0, w, 0.07, 0.6, WOOD);
              P(g, 'box', 0, 0.5, 0, w + 0.04, 0.14, 0.64, '#5f8a6a');
              for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) P(g, 'stone', x, 0.24, 0, 0.1, 0.46, 0.45, DARK);
              for (let i = 0; i < n; i++) {
                const x = ((i + 0.5) / n - 0.5) * w;
                P(g, 'box', x, 0.58, 0, 0.2, 0.02, 0.16, PALE, 0, 0.1);
                stool(g, x, 0, -0.52);
                if (i % 2) seat(g, x, -0.52, x, 1, 'sit', false, crew);
              }
              candle(g, 0.3, 0.57, 0.1);
            },
          },
        ],
      },
    ];
  },
  // letters are sorted into boxes, and the postmaster sleeps over them
  [POST](f) {
    const { at } = postIn(...sizeIn(MAILS, f)),
      [w, d] = OFFICE;
    return [
      {
        ...{ at, w: w - 0.1, d: d - 0.1, eaves: 2.3, rise: 1.7, pad: 0.6 },
        floors: [
          {
            y: 0,
            high: 2.1,
            wall: [pigeonholes, cargo, pigeonholes, sacks],
            make({ c, half }) {
              const g = mul(c, T(-half * 0.3, 0, 0.8));
              counter(
                g,
                1.5,
                (t) => {
                  for (const x of [-0.5, -0.25, 0.05]) P(t, 'box', x, 0.03, 0, 0.18, 0.05, 0.13, SHEET, 0, x);
                  P(t, 'box', 0.4, 0.1, 0, 0.32, 0.2, 0.26, '#b08a58');
                  P(t, 'box', 0.4, 0.1, 0, 0.33, 0.21, 0.04, RED);
                  P(t, 'cyl', 0.65, 0.07, 0.1, 0.07, 0.14, 0.07, GOLD);
                },
                'work',
              );
              seat(g, 0.95, 0.35, 0.3, 0, 'talk', false, guest);
              P(c, 'bud', half * 0.7, 0.24, 0.8, 0.5, 0.5, 0.42, '#d8c39a');
              for (const x of [-0.08, 0.08])
                P(c, 'box', half * 0.7 + x, 0.48, 0.8, 0.13, 0.12, 0.02, SHEET, 0, 0, x * 3);
            },
          },
          { y: 2.3, loft: true, wall: [bed, chest, desk] },
        ],
      },
    ];
  },
  // an engine behind each gate, coats on pegs, and bunks right above
  [FIREHOUSE](f) {
    const { tower, main, bays } = fireIn(...sizeIn(WATCH, f)),
      beds = bays.flatMap((): Piece[] => [bed, chest, bed]);
    return [
      {
        ...{ at: [main.u, main.v], w: main.w - 0.1, d: main.d - 0.1, eaves: 2.5, rise: 1.5, pad: 0.55, claim: 0.1 },
        floors: [
          {
            y: 0,
            high: 2.3,
            paved: true,
            wall: [gear, tools, bench(crew), gear, barrels, gear, bench(crew), gear, tools],
            make({ c, half }) {
              const n = Math.max(1, Math.min(bays.length, Math.floor((half * 2) / 2.4)));
              for (let i = 0; i < n; i++) {
                const g = mul(c, T(((i + 0.5) / n - 0.5) * 2 * half, 0, 0.85));
                engine(g);
                seat(g, -0.8, -0.35, 0, 0, 'scrub', false, brush);
                seat(g, 0.85, -0.3, 0, 0, 'craft', false, crew);
              }
            },
          },
          { y: 2.5, loft: true, wall: beds },
        ],
      },
      // hoses hang to dry all the way up
      {
        ...{ at: tower, w: 1.95, d: 1.95, eaves: 5.1, rise: 0, flat: true, pad: 0.25 },
        floors: [
          {
            y: 0,
            high: 2.4,
            make({ c, back }) {
              for (const x of [-0.5, -0.2, 0.1])
                P(c, 'cyl', x, 1.2, back + 0.2, 0.09, 2.3, 0.09, x < -0.3 ? '#b08a5c' : '#c7a473');
              for (let k = 0; k < 3; k++)
                P(c, 'cyl', 0.5, 0.06 + k * 0.1, back + 0.45, 0.5 - k * 0.04, 0.1, 0.5 - k * 0.04, '#b08a5c');
            },
          },
          {
            y: 2.6,
            high: 2.3,
            wall: [chest],
            make: ({ c, back }) => P(c, 'trunk', 0.6, 1.2, back + 0.3, 0.05, 2.4, 0.05, IRON),
          },
        ],
      },
    ];
  },
  // horses side by side, all that they wear, and hay and beds over them
  [CARTER](f) {
    const { stable: b } = cartsIn(...sizeIn(HAULAGE, f));
    return [
      {
        ...{ at: [b.u, b.v], w: b.w - 0.1, d: b.d - 0.1, eaves: 2.1, rise: 1.9, ridge: 1, pad: 0.55 },
        floors: [
          { y: 0, high: 2, wall: [horse, horse, harness, sacks] },
          { y: 2.15, loft: true, wall: [bed, chest, bed, sacks] },
        ],
      },
    ];
  },
  // coppers full of sheets, a mangle, and what is folded
  [WASHHOUSE](f) {
    const { boiler: b } = washIn(...sizeIn(LAUNDRY, f));
    return [
      {
        ...{ at: [b.u, b.v], w: b.w - 0.1, d: b.d - 0.1, eaves: 1.9, rise: 1.2, ridge: 1, pad: 0.55 },
        floors: [
          {
            y: 0,
            high: 1.95,
            paved: true,
            wall: [airing, linen, airing],
            make({ c, half }) {
              const g = mul(c, T(half * 0.4, 0, 0.55));
              copper(g);
              for (const x of [-0.18, 0.14]) P(g, 'bud', x, 0.98, 0.1, 0.4, 0.2, 0.34, SHEET);
              if (half > 1.3) {
                // two rollers with a sheet between them
                const m = mul(c, T(-half * 0.55, 0, 0.6));
                for (const e of [-1, 1]) P(m, 'stone', e * 0.36, 0.5, 0, 0.08, 1, 0.3, DARK);
                for (const y of [0.62, 0.8]) P(m, 'cyl', 0, y, 0, 0.16, 0.66, 0.16, PALE, 0, 0, HALF);
                P(m, 'box', 0, 0.5, 0.12, 0.5, 0.42, 0.03, SHEET);
                P(m, 'cyl', 0.46, 0.8, 0, 0.36, 0.05, 0.36, CASK, 0, 0, HALF);
              }
              seat(c, -half * 0.55, 0.25, -half * 0.55, 2, 'scrub', false, brush);
            },
          },
        ],
      },
    ];
  },
};
