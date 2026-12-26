import type { Matrix4 } from 'three/webgpu';
import {
  ATELIER,
  BLOWING,
  CANDLE,
  CHANDLER,
  COBBLING,
  CONE,
  DIPPING,
  FOOT,
  GLASSWORKS,
  LEANTO,
  LEG,
  PLAYHOUSE,
  SALES,
  SEWING,
  SHOEMAKER,
  TAILOR,
  TANHOUSE,
  TANNERY,
  TANNING,
  THEATRE,
  bootIn,
  glassIn,
  sewIn,
  tanIn,
  theatreIn,
  waxIn,
} from '../core/makers';
import { sizeIn } from '../core/size';
import type { Fun } from '../core/types';
import { BRICK, bench, copper, counter, crew, guest, linen, rug } from './furniture';
import { barrels, bed, candle, chest, hearth, rack, seat, table, tools, type Piece } from './inside';
import { P, RX, T, any, mul } from './kit';
import { EMBERS } from './parts';
import type { Room } from './rooms';
import { DARK, GOLD, IRON, PALE, WOOD } from './trade';
import { flowerpot, stool } from './workshops';

/** The rooms of the places in core/makers. See generators/rooms, and generators/halls for the ones before these. */
const HALF = Math.PI / 2,
  HIDE = ['#c98f5a', '#b87a48', '#d9a874', '#a5683c'],
  BOOTS = ['#8a4f34', '#4f3a30', '#b5432f', '#c98f5a', '#6f94ad'],
  DRESS = ['#7fa3b8', '#c4685a', '#dfb25c', '#8aa870', '#a783b0', '#e9d9b8', '#cf8f9e'],
  GLASS = ['#4f93b0', '#5f9d6c', '#d08a3c', '#a8577c', '#7fc0b6'],
  WAX = ['#f6ecd0', '#c4685a', '#f6ecd0', '#e3b34f'],
  VELVET = '#a8323a',
  piece = (w: number, make: Piece['make']): Piece => ({ w, make });

/** Someone who is not there: a stand with a dress or a coat on it */
function dummy(g: Matrix4, x: number, z: number, c: string) {
  P(g, 'trunk', x, 0.7, z, 0.05, 1.4, 0.05, WOOD);
  P(g, 'cyl', x, 0.03, z, 0.32, 0.06, 0.32, DARK);
  P(g, 'cone', x, 0.58, z, 0.5, 0.75, 0.44, c);
  P(g, 'bud', x, 1.02, z, 0.32, 0.46, 0.25, c);
  P(g, 'cyl', x, 0.86, z, 0.24, 0.06, 0.21, PALE);
  P(g, 'bud', x, 1.42, z, 0.13, 0.15, 0.13, '#cda878');
}
const boot = (g: Matrix4, x: number, y: number, z: number, c: string) => {
  P(g, 'cyl', x, y + 0.15, z - 0.03, 0.1, 0.26, 0.12, c);
  P(g, 'bud', x, y + 0.05, z + 0.05, 0.11, 0.1, 0.25, c);
};
const flask = (g: Matrix4, x: number, y: number, z: number, s: number, c: string, fat = false) => {
  P(g, 'bud', x, y + s * 0.34, z, s * (fat ? 0.8 : 0.55), s * 0.68, s * (fat ? 0.8 : 0.55), c);
  P(g, 'cyl', x, y + s * 0.74, z, s * 0.18, s * 0.5, s * 0.18, c);
};
const /** Hides that hang to dry */
  drying = piece(1.5, (g) => {
    P(g, 'stone', 0, 1.45, 0.3, 1.5, 0.06, 0.06, DARK);
    for (let k = 0; k < 4; k++) {
      const x = -0.54 + k * 0.36;
      P(g, 'box', x, 1.02, 0.3, 0.3, 0.62, 0.03, HIDE[k]!);
      P(g, 'box', x, 1.3, 0.3, 0.33, 0.12, 0.03, HIDE[k]!);
      P(g, 'box', x, 0.74, 0.3, 0.33, 0.12, 0.03, HIDE[k]!);
    }
  }),
  /** Leather that is done, folded and rolled */
  skins = piece(1.1, (g, r) => {
    rack(g, 1.05, 3, (s, i) => {
      if (i === 1) for (const x of [-0.3, 0, 0.3]) P(s, 'cyl', x, 0.1, 0, 0.19, 0.3, 0.19, any(HIDE, r), HALF);
      else
        for (const x of [-0.26, 0.22])
          for (let k = 0; k < 3; k++) P(s, 'box', x, 0.03 + k * 0.06, 0, 0.38, 0.055, 0.25, any(HIDE, r));
    });
  }),
  /** Boots in pairs, and the lasts they are made on */
  pairs = piece(1.1, (g, r) => {
    rack(g, 1.05, 4, (s, i) => {
      for (let k = 0; k < 4; k++) {
        const c = i === 3 ? '#dcb980' : any(BOOTS, r),
          x = -0.38 + k * 0.25;
        boot(s, x - 0.055, 0, 0, c);
        boot(s, x + 0.055, 0, 0, c);
      }
    });
  }),
  /** Reels of thread in every colour */
  reels = piece(1, (g) => {
    P(g, 'stone', 0, 1.1, 0.04, 0.98, 1, 0.05, WOOD);
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 5; j++) {
        const [x, y] = [-0.4 + i * 0.16, 0.72 + j * 0.19];
        P(g, 'cyl', x, y, 0.12, 0.1, 0.11, 0.1, DRESS[(i + j * 2) % 7]!);
        P(g, 'cyl', x, y - 0.065, 0.12, 0.12, 0.02, 0.12, PALE);
      }
    P(g, 'stone', 0, 0.3, 0.2, 0.98, 0.5, 0.34, DARK);
    for (const x of [-0.24, 0.24]) P(g, 'bud', x, 0.32, 0.38, 0.06, 0.06, 0.04, GOLD);
  }),
  /** Coats and gowns in a row */
  wardrobe = piece(1.5, (g, r) => {
    P(g, 'stone', 0, 1.5, 0.25, 1.5, 0.05, 0.05, DARK);
    for (const x of [-0.72, 0.72]) P(g, 'stone', x, 0.75, 0.25, 0.07, 1.5, 0.3, DARK);
    for (let k = 0; k < 8; k++) {
      const c = [...DRESS, VELVET, GOLD][Math.floor(r() * 9)]!;
      P(g, 'box', -0.58 + k * 0.165, 1.05, 0.25, 0.12, 0.8 - (k % 3) * 0.13, 0.3, c);
    }
  }),
  /** A mirror with candles beside it, and somebody who paints their face */
  mirror = piece(1.05, (g) => {
    P(g, 'stone', 0, 0.52, 0.26, 1, 0.06, 0.42, WOOD);
    for (const x of [-0.42, 0.42]) P(g, 'stone', x, 0.25, 0.26, 0.07, 0.5, 0.36, DARK);
    P(g, 'cyl', 0, 1.1, 0.06, 0.62, 0.05, 0.82, GOLD, HALF);
    P(g, 'cyl', 0, 1.1, 0.075, 0.5, 0.05, 0.7, '#d5e6ea', HALF);
    for (const x of [-0.4, 0.4]) candle(g, x, 0.55, 0.22);
    for (const [x, c] of [
      [-0.16, '#c4685a'],
      [0, PALE],
      [0.15, '#7fa3b8'],
    ] as const)
      P(g, 'cyl', x, 0.58, 0.28, 0.09, 0.06, 0.09, c);
    stool(g, 0, 0, 0.72);
    seat(g, 0, 0.72, 0, 0, 'sit', false, crew);
  }),
  /** Faces to put on */
  masks = piece(1, (g) => {
    P(g, 'stone', 0, 1.1, 0.03, 1, 0.9, 0.05, WOOD);
    for (let k = 0; k < 6; k++) {
      const [x, y] = [-0.32 + (k % 3) * 0.32, 0.88 + (k > 2 ? 0.44 : 0)];
      P(g, 'bud', x, y, 0.09, 0.24, 0.3, 0.1, [PALE, '#c4685a', '#86a9bd', GOLD, PALE, '#8aa870'][k]!);
      for (const e of [-0.05, 0.05]) P(g, 'box', x + e, y + 0.04, 0.14, 0.05, 0.03, 0.02, '#3c3734');
    }
    P(g, 'stone', 0, 0.26, 0.22, 0.8, 0.42, 0.4, VELVET);
    P(g, 'stone', 0, 0.49, 0.22, 0.84, 0.06, 0.44, DARK);
  }),
  /** Trees, a moon and a castle, painted on boards */
  scenes = piece(1.7, (g) => {
    P(g, 'box', -0.5, 0.65, 0.12, 0.7, 1.3, 0.05, '#a9cbd6', -0.08);
    P(g, 'bud', -0.4, 1, 0.19, 0.26, 0.26, 0.04, '#f6dc8a');
    P(g, 'bud', -0.5, 0.3, 0.22, 0.66, 0.5, 0.04, '#8fae6a');
    P(g, 'trunk', 0.15, 0.4, 0.2, 0.09, 0.8, 0.09, WOOD);
    P(g, 'bud', 0.15, 0.95, 0.2, 0.52, 0.66, 0.06, '#7a9c5e');
    P(g, 'box', 0.62, 0.45, 0.14, 0.36, 0.9, 0.05, '#c9bda4');
    for (const x of [-0.13, 0, 0.13]) P(g, 'box', 0.62 + x, 0.95, 0.14, 0.08, 0.12, 0.05, '#c9bda4');
  }),
  /** Candles that hang by their wicks, two and two over a pole */
  dipped = piece(1.3, (g) => {
    for (const x of [-0.6, 0.6]) P(g, 'stone', x, 0.75, 0.22, 0.07, 1.5, 0.3, DARK);
    for (const [j, y] of [1.42, 0.8].entries()) {
      P(g, 'stone', 0, y, 0.22, 1.2, 0.05, 0.05, WOOD);
      for (let k = 0; k < 8; k++) {
        const x = -0.49 + k * 0.14;
        P(g, 'cyl', x, y - 0.28, 0.22, 0.065, 0.42, 0.065, WAX[(j + (k >> 1)) % 4]!);
        P(g, 'box', x, y - 0.05, 0.22, 0.012, 0.1, 0.012, PALE);
      }
    }
  }),
  /** Candles for sale, thick and thin */
  lights = piece(1, (g, r) => {
    rack(g, 0.95, 4, (s, i) => {
      for (let k = 0; k < 6; k++) {
        const h = 0.1 + r() * 0.1;
        P(s, 'cyl', -0.35 + k * 0.14, h / 2, 0, i % 2 ? 0.1 : 0.06, h, i % 2 ? 0.1 : 0.06, any(WAX, r));
      }
    });
  }),
  /** Glass in all colours, up to the ceiling */
  vessels = piece(1.1, (g, r) => {
    rack(g, 1.05, 4, (s) => {
      for (let k = 0; k < 5; k++) flask(s, -0.38 + k * 0.19, 0, 0, 0.17 + r() * 0.05, any(GLASS, r), r() < 0.5);
    });
  });

/** The rooms, one after the other, on so much land */
export const PARLOURS: Record<number, (f: Fun) => Room[]> = {
  // scraped on a beam below, and dried under the roof
  [TANNERY](f) {
    const { at } = tanIn(...sizeIn(TANNING, f)),
      [w, d] = TANHOUSE;
    return [
      {
        ...{ at, w: w - 0.1, d: d - 0.1, eaves: 3.5, rise: 1.35, pad: 0.6 },
        floors: [
          {
            y: 0,
            high: 1.7,
            paved: true,
            wall: [skins, tools, barrels, skins],
            make({ c, half }) {
              const g = mul(c, T(-half * 0.45, 0, 0.7));
              P(g, 'trunk', 0, 0.42, 0, 0.36, 1.1, 0.36, WOOD, -0.95);
              P(g, 'stone', 0, 0.2, -0.35, 0.4, 0.4, 0.1, DARK);
              P(g, 'box', 0, 0.56, 0.08, 0.62, 0.05, 0.85, HIDE[2]!, 0.62);
              seat(g, 0, 0.75, 0, 0, 'scrub', false, { ...crew, kit: 'brush' });
              const t = mul(c, T(half * 0.5, 0, 0.7));
              P(t, 'cyl', 0, 0.3, 0, 0.95, 0.6, 0.95, '#a5764a');
              for (const y of [0.12, 0.48]) P(t, 'cyl', 0, y, 0, 1, 0.05, 1, IRON);
              P(t, 'cyl', 0, 0.61, 0, 0.84, 0.02, 0.84, '#74452b');
              seat(t, -0.1, -0.75, 0, 0, 'work', false, { ...crew, kit: 'hoe' });
            },
          },
          {
            y: 1.85,
            high: 1.6,
            wall: [drying, drying, drying],
            make({ c, back }) {
              seat(c, 0.2, back + 1, 0.2, back, 'work', false, crew);
            },
          },
        ],
      },
    ];
  },
  // boots are sewn in the leg, the shoemaker sleeps over that, and customers sit in the toe
  [SHOEMAKER](f) {
    const { at } = bootIn(...sizeIn(COBBLING, f));
    return [
      {
        ...{ at: [at[0] + LEG.u, at[1]], r: LEG.r - 0.02, base: 0.12, eaves: 3.7, rise: 1.8, pad: 0.35 },
        floors: [
          {
            y: 0,
            high: 1.7,
            wall: [pairs],
            make({ c }) {
              stool(c, 0.35, 0, 0.35);
              seat(c, 0.35, 0.35, -0.4, 0.5, 'sit', false, { ...crew, kit: 'hammer' });
              P(c, 'trunk', -0.25, 0.2, 0.4, 0.3, 0.4, 0.3, DARK);
              boot(c, -0.25, 0.4, 0.38, BOOTS[2]!);
            },
          },
          { y: 1.85, high: 1.4, wall: [bed] },
        ],
      },
      {
        ...{ at: [at[0] + FOOT.u + 0.4, at[1]], w: 2.3, d: FOOT.d - 0.1, base: 0.12, eaves: 1.15, rise: 1.4, pad: 0.4 },
        floors: [
          {
            y: 0,
            high: 1.7,
            wall: [pairs, bench(guest, 0.9)],
            make({ c, half }) {
              rug(mul(c, T(half * 0.1, 0, 0.45)), '#b5432f');
              seat(c, -half * 0.55, 0.45, half * 0.5, -0.4, 'talk', false, crew);
              for (const [x, i] of [
                [0.55, 0],
                [0.75, 2],
              ] as const)
                boot(c, half * x, 0.02, 0.7, BOOTS[i]!);
            },
          },
        ],
      },
    ];
  },
  // cut out on a long table, tried on before the mirror, and sewn where it is quiet
  [TAILOR](f) {
    const { at } = sewIn(...sizeIn(SEWING, f)),
      [w, d] = ATELIER;
    return [
      {
        ...{ at, w: w - 0.1, d: d - 0.1, eaves: 2.35, rise: 1.6, pad: 0.6 },
        floors: [
          {
            y: 0,
            high: 2.1,
            wall: [reels, wardrobe, linen],
            make({ c, half }) {
              const g = mul(c, T(-half * 0.35, 0, 0.55));
              counter(
                g,
                1.5,
                (t) => {
                  P(t, 'box', -0.15, 0.012, 0, 0.9, 0.024, 0.46, DRESS[0]!);
                  P(t, 'box', -0.1, 0.03, 0.02, 0.4, 0.02, 0.34, DRESS[2]!, 0, 0.3);
                  P(t, 'cyl', 0.5, 0.07, 0, 0.12, 0.14, 0.12, VELVET);
                  P(t, 'box', 0.34, 0.03, 0.12, 0.22, 0.015, 0.03, '#b8c0c4', 0, 0.6);
                },
                'work',
              );
              dummy(c, half * 0.55, 0.75, DRESS[4]!);
              seat(c, half * 0.55, 0.2, half * 0.55, 0.75, 'pick', false, crew);
            },
          },
          { y: 2.25, loft: true, wall: [bed, chest, reels] },
        ],
      },
    ];
  },
  // candles are poured around the copper, and somebody lives high up in one
  [CHANDLER](f) {
    const { at } = waxIn(...sizeIn(DIPPING, f));
    return [
      {
        ...{ at: [at[0] + LEANTO.u, at[1]], w: LEANTO.w - 0.1, d: LEANTO.d - 0.1, eaves: 1.95, rise: 1.15, pad: 0.45 },
        floors: [
          {
            y: 0,
            high: 1.85,
            wall: [dipped, lights],
            make({ c, half }) {
              const g = mul(c, T(half * 0.4, 0, 0.5));
              copper(g);
              P(g, 'cyl', 0, 0.95, 0, 0.66, 0.02, 0.66, '#f0c95a');
              seat(g, -0.75, 0, 0, 0, 'work', false, { ...crew, kit: 'stick' });
            },
          },
        ],
      },
      {
        ...{ at: [at[0] + CANDLE.u, at[1]], r: CANDLE.r - 0.05, eaves: 3.95, rise: 0.3, pad: 0.5 },
        floors: [
          {
            y: 0,
            high: 1.8,
            paved: true,
            wall: [lights],
            make({ c }) {
              for (const [x, z, h] of [
                [-0.5, 0.45, 0.7],
                [-0.3, 0.65, 0.45],
                [0.55, 0.4, 0.9],
              ] as const) {
                P(c, 'cyl', x, h / 2, z, 0.17, h, 0.17, WAX[0]!);
                P(c, 'bud', x, h + 0.07, z, 0.07, 0.13, 0.07, '#ffcf6a', 0, 0, 0, 2);
              }
              seat(c, 0.05, 0.4, 0.55, 0.4, 'light', false, crew);
            },
          },
          { y: 1.95, high: 1.75, wall: [bed] },
        ],
      },
    ];
  },
  // the furnace in the middle of the cone, with somebody at each hole in it
  [GLASSWORKS](f) {
    const [u, v] = glassIn(...sizeIn(BLOWING, f)).at;
    return [
      {
        ...{ at: [u + SALES.u, v + SALES.v], w: SALES.w - 0.1, d: SALES.d, eaves: 2.1, rise: 1.45 },
        ...{ ridge: 1 as const, pad: 0.45, claim: 0.05 },
        floors: [
          {
            y: 0,
            high: 1.95,
            wall: [vessels, vessels],
            make({ c, half }) {
              const g = mul(c, T(-half * 0.1, 0, 0.6));
              counter(
                g,
                1.2,
                (t) => {
                  for (let k = 0; k < 4; k++) flask(t, -0.42 + k * 0.26, 0, 0.02, 0.24, GLASS[k]!, k % 2 > 0);
                },
                'talk',
              );
              seat(g, 0.95, 0.2, 0.3, 0, 'talk', false, guest);
            },
          },
        ],
      },
      {
        ...{ at: [u + CONE.u, v], r: CONE.r - 0.12, eaves: 1.95, rise: 4.4, pad: 0.55 },
        floors: [
          {
            y: 0,
            paved: true,
            make({ c, r }) {
              for (let y = 0; y < 5; y++)
                for (let i = 0; i < 10; i++) {
                  const a = ((i + (y % 2) / 2) / 10) * 6.2832,
                    R = 0.62 - y * 0.07;
                  P(
                    c,
                    'block',
                    Math.sin(a) * R,
                    0.13 + y * 0.24,
                    Math.cos(a) * R - 0.35,
                    0.4 - y * 0.03,
                    0.23,
                    0.2,
                    any(BRICK, r),
                    0,
                    a,
                  );
                }
              for (const a of [0, 1.25, -1.25])
                P(
                  c,
                  'glass',
                  Math.sin(a) * 0.62,
                  0.72,
                  Math.cos(a) * 0.62 - 0.35,
                  0.34,
                  0.34,
                  0.12,
                  0,
                  0,
                  a,
                  0,
                  EMBERS,
                );
              // what is being blown
              P(c, 'bud', 0.62, 0.95, 0.42, 0.24, 0.28, 0.24, '#ffb75a', 0, 0, 0, 1.8);
              P(mul(c, T(0.85, 1.02, 0.55), RX(0.2)), 'cyl', 0, 0, 0, 0.035, 0.6, 0.035, IRON, 0, 0, HALF - 0.3);
              seat(c, 1.1, 0.66, 0.2, -0.1, 'work', false, { ...crew, kit: 'pole' });
              seat(c, -1.05, 0.35, 0, -0.35, 'work', false, { ...crew, kit: 'pole' });
              for (const [x, z, k] of [
                [-0.8, 1, 0],
                [-0.55, 1.15, 2],
                [-0.3, 1.2, 4],
              ] as const)
                flask(c, x, 0, z, 0.3, GLASS[k]!, k === 2);
            },
          },
        ],
      },
    ];
  },
  // where they dress and paint their faces, and all that a play needs over that
  [THEATRE](f) {
    const { house: h } = theatreIn(...sizeIn(PLAYHOUSE, f));
    return [
      {
        ...{ at: [h.u, h.v], w: h.w - 0.2, d: h.d - 0.2, eaves: 4.4, rise: 1.35, pad: 0.75, claim: 0.05 },
        floors: [
          {
            y: 0,
            high: 2.1,
            wall: [mirror, wardrobe, mirror, masks, mirror, wardrobe, hearth, mirror, wardrobe, masks],
            make({ c, half, r }) {
              dummy(c, -half * 0.45, 0.75, VELVET);
              dummy(c, half * 0.6, 0.7, DRESS[2]!);
              seat(c, half * 0.6 - 0.55, 0.7, half * 0.6, 0.7, 'pick', false, crew);
              // a word or two more to learn
              seat(c, 0.1, 0.85, 0.1, 2, 'read', false, { ...crew, kit: 'book' });
              rug(mul(c, T(0.1, 0, 0.8)), VELVET);
              flowerpot(c, half - 0.25, 0, 0.9, 0.3, r);
            },
          },
          {
            y: 2.25,
            high: 1.9,
            wall: [scenes, masks, chest, scenes, wardrobe, scenes, chest, masks],
            make({ c, back }) {
              table(
                mul(c, T(0.2, 0, back + 1)),
                0.8,
                (t) => {
                  P(t, 'box', -0.1, 0.02, 0, 0.3, 0.03, 0.22, PALE, 0, 0.2);
                  candle(t, 0.25, 0, 0);
                },
                null,
              );
              seat(c, -0.6, back + 1, 0.2, back + 1, 'work', false, { ...crew, kit: 'brush' });
            },
          },
        ],
      },
    ];
  },
};
