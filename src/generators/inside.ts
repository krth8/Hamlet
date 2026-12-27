import type { Matrix4 } from 'three/webgpu';
import type { House, Pt } from '../core/types';
import {
  BAKERY,
  CHAPEL,
  FISHER,
  FLORIST,
  INN,
  JOINER,
  KEEP,
  MILL,
  POTTER,
  PUB,
  SHOP,
  SMITHY,
  WEAVER,
} from '../core/uses';
import type { Act, Kit } from '../life/being';
import { P, RX, RY, RZ, T, any, begin, mul, now, spot } from './kit';
import { roomIn } from './chambers';
import { setBorn } from './parts';
import type { Plan } from './plan';
import { section } from './section';
import { FH } from './style';
import { DARK, GOLD, IRON, PALE, WOOD } from './trade';
import { flowerpot, keg, mug, pot, stool, wheel } from './workshops';

/** Somewhere to be indoors, in world coordinates */
export interface Seat {
  at: Pt;
  face: Pt;
  /** height of the floor, and which one it is */
  y: number;
  floor: number;
  act: Act;
  /** in front of it, where there is room to walk past the others */
  by: Pt;
  /** only for animals */
  beast?: boolean;
  /** only for those who work there, or for those who come to them */
  who?: 'crew' | 'guest';
  /** in the hand */
  kit?: Kit;
}
/** Of the house that is open */
export let seats: Seat[] = [];
/** A way from one floor to the next in it. Up a ladder one climbs at its foot, and on a stair one walks from foot to top. */
export interface Climb {
  /** the lower of the two */
  floor: number;
  /** a step away from the foot, the foot, the top, and a step away from that */
  by: Pt;
  foot: Pt;
  top: Pt;
  off: Pt;
  y0: number;
  y1: number;
  ladder: boolean;
}
export let climbs: Climb[] = [];

export const CLOTH = ['#d98f7c', '#8fb0c9', '#9dbb86', '#e0bd78', '#b79ac4', '#cf9fae'],
  SOOT = '#3c3734',
  BREAD = ['#d9a05a', '#e3b372', '#c98d4b'];
export type R = () => number;
/** Where the piece being made stands: used to turn its places into seats */
let stage = { y: 0, floor: 0, front: 0, c: null as unknown as Matrix4 };
export const setStage = (s: typeof stage) => void (stage = s);
export const noSeats = () => {
  seats = [];
  climbs = [];
};
type Only = Pick<Seat, 'who' | 'kit'> & { up?: number };
export function seat(
  g: Matrix4,
  x: number,
  z: number,
  fx: number,
  fz: number,
  act: Act,
  beast = false,
  { up = 0, ...only }: Only = {},
) {
  const flat = (m: Matrix4, a: number, b: number): Pt => {
    const e = m.elements;
    return [e[0]! * a + e[8]! * b + e[12]!, e[2]! * a + e[10]! * b + e[14]!];
  };
  const inC = mul(stage.c.clone().invert(), g, T(x, 0, z)).elements;
  seats.push({
    at: flat(g, x, z),
    face: flat(g, fx, fz),
    y: now.h.y + stage.y + up,
    floor: stage.floor,
    act,
    by: flat(stage.c, inC[12]!, stage.front),
    beast,
    ...only,
  });
}

/** A piece of furniture, `w` wide, whose frame lies on the wall behind it with z into the room */
export interface Piece {
  w: number;
  make(g: Matrix4, r: R): void;
}
export const rack = (g: Matrix4, w: number, n: number, on: (g: Matrix4, i: number) => void) => {
  for (const e of [-1, 1]) P(g, 'stone', e * (w / 2 - 0.03), 0.68, 0.17, 0.06, 1.36, 0.3, DARK);
  for (let i = 0; i < n; i++) {
    const y = 0.26 + (i * 1.02) / Math.max(1, n - 1);
    P(g, 'stone', 0, y, 0.17, w - 0.04, 0.05, 0.3, WOOD);
    on(mul(g, T(0, y + 0.025, 0.17)), i);
  }
};
export const hearth: Piece = {
    w: 1.15,
    make(g, r) {
      const { stone } = now.style;
      for (const e of [-1, 1])
        for (let i = 0; i < 4; i++)
          P(g, 'block', e * 0.42, 0.12 + i * 0.23, 0.22, 0.26, 0.22, 0.46, any(stone, r), 0, 0, 0, 0.92 + r() * 0.15);
      P(g, 'block', 0, 1.04, 0.24, 1.2, 0.17, 0.52, stone[2]!);
      for (let i = 0; i < 3; i++)
        for (const e of [-1, 1])
          P(g, 'block', e * (0.24 - i * 0.03), 1.24 + i * 0.23, 0.17, 0.47 - i * 0.06, 0.22, 0.36, any(stone, r));
      P(g, 'box', 0, 0.5, 0.04, 0.6, 0.95, 0.06, SOOT);
      fire(mul(g, T(0, 0, 0.22)), r);
      P(g, 'bud', 0, 0.55, 0.22, 0.3, 0.26, 0.3, IRON);
      P(g, 'box', 0, 0.82, 0.22, 0.02, 0.4, 0.02, IRON);
      for (const x of [-0.32, 0.05, 0.36]) pot(g, x, 1.12, 0.3, 0.12, r);
      seat(g, 0.1, 0.95, 0.05, 0.2, 'work');
    },
  },
  bed: Piece = {
    w: 1.5,
    make(g, r) {
      const c = any(CLOTH, r);
      P(g, 'stone', 0, 0.2, 0.42, 1.44, 0.14, 0.72, WOOD);
      for (const e of [-1, 1]) P(g, 'stone', e * 0.72, e < 0 ? 0.42 : 0.3, 0.42, 0.08, e < 0 ? 0.84 : 0.56, 0.74, DARK);
      P(g, 'box', 0, 0.31, 0.42, 1.36, 0.12, 0.66, PALE);
      P(g, 'bud', -0.52, 0.4, 0.42, 0.28, 0.15, 0.5, '#fffaf0');
      P(g, 'box', 0.18, 0.37, 0.42, 1, 0.07, 0.7, c);
      for (const k of [-0.12, 0.18, 0.48]) P(g, 'box', k, 0.375, 0.42, 0.09, 0.075, 0.705, PALE);
      seat(g, 0.45, 0.42, 1.5, 0.42, 'sleep');
    },
  },
  chest: Piece = {
    w: 0.72,
    make(g, r) {
      const c = any(['#8d5f38', '#6f8da6', '#a0764a', '#8f6844'], r);
      P(g, 'stone', 0, 0.2, 0.25, 0.62, 0.38, 0.38, c);
      P(g, 'cyl', 0, 0.38, 0.25, 0.38, 0.62, 0.3, c, 0, 0, Math.PI / 2);
      for (const x of [-0.2, 0.2]) P(g, 'box', x, 0.24, 0.25, 0.05, 0.5, 0.4, IRON);
      P(g, 'box', 0, 0.35, 0.45, 0.1, 0.12, 0.03, GOLD);
    },
  },
  cupboard: Piece = {
    w: 0.95,
    make(g, r) {
      rack(g, 0.9, 3, (s, i) => {
        for (let k = 0; k < 4; k++)
          if (i === 1)
            P(s, 'cyl', -0.3 + k * 0.2, 0.1, -0.08, 0.18, 0.02, 0.18, any(['#8fb0c9', PALE, '#e0bd78'], r), 1.35);
          else pot(s, -0.3 + k * 0.2, 0, 0, 0.13 + r() * 0.05, r);
      });
    },
  },
  books: Piece = {
    w: 0.8,
    make(g, r) {
      rack(g, 0.76, 3, (s) => {
        for (let k = 0; k < 6; k++)
          P(s, 'box', -0.28 + k * 0.105, 0.12, 0, 0.07, 0.2 + r() * 0.08, 0.2, any(CLOTH, r), 0, 0, k === 5 ? 0.25 : 0);
      });
    },
  },
  desk: Piece = {
    w: 0.95,
    make(g) {
      P(g, 'stone', 0, 0.55, 0.28, 0.85, 0.06, 0.46, WOOD);
      for (const x of [-0.36, 0.36]) P(g, 'stone', x, 0.27, 0.28, 0.06, 0.54, 0.4, DARK);
      P(g, 'box', 0.05, 0.59, 0.32, 0.3, 0.02, 0.22, PALE, 0, 0.2);
      candle(g, -0.28, 0.58, 0.22);
      stool(g, 0.05, 0, 0.72);
      seat(g, 0.05, 0.72, 0.05, 0, 'sit');
    },
  },
  bar: Piece = {
    w: 2,
    make(g, r) {
      for (const x of [-0.7, 0, 0.7]) keg(g, x, 0.42, 0.32, 1.15);
      P(g, 'stone', 0, 0.14, 0.32, 2, 0.1, 0.34, DARK);
      for (const y of [0.95, 1.3]) {
        P(g, 'stone', 0, y, 0.14, 1.9, 0.05, 0.24, WOOD);
        for (let k = 0; k < 9; k++)
          P(
            g,
            'cyl',
            -0.8 + k * 0.2,
            y + 0.1,
            0.14,
            0.1,
            0.13 + (k % 3) * 0.03,
            0.1,
            any(['#c98873', PALE, '#8fb0c9', GOLD], r),
          );
      }
      P(g, 'stone', 0, 0.62, 1.12, 2, 0.08, 0.36, WOOD);
      for (let k = 0; k < 7; k++)
        P(g, 'stone', -0.84 + k * 0.28, 0.3, 1.16, 0.26, 0.6, 0.07, DARK, 0, 0, 0, 0.9 + r() * 0.2);
      for (const x of [-0.6, 0.1, 0.7]) mug(g, x, 0.66, 1.1);
      seat(g, 0, 0.76, 0, 2, 'talk');
    },
  },
  oven: Piece = {
    w: 1.3,
    make(g, r) {
      for (let i = 0; i < 3; i++)
        for (let k = 0; k < 4; k++)
          P(g, 'block', -0.45 + k * 0.3, 0.1 + i * 0.2, 0.42, 0.29, 0.19, 0.8, any(now.style.stone, r));
      P(g, 'bud', 0, 0.72, 0.4, 1.2, 1.1, 0.95, '#d8c2a0');
      P(g, 'cyl', 0, 1.55, 0.25, 0.3, 0.8, 0.3, '#c98873');
      P(g, 'box', 0, 0.8, 0.84, 0.46, 0.34, 0.06, SOOT);
      P(g, 'bud', 0, 0.74, 0.85, 0.36, 0.2, 0.08, '#f0954a');
      for (const x of [-0.1, 0.1]) P(g, 'bud', x, 0.72, 0.88, 0.16, 0.1, 0.1, BREAD[0]!);
      seat(g, 0, 1.45, 0, 0.8, 'work');
    },
  },
  breads: Piece = {
    w: 0.95,
    make(g, r) {
      rack(g, 0.92, 4, (s) => {
        for (let k = 0; k < 4; k++) P(s, 'bud', -0.3 + k * 0.2, 0.07, 0, 0.18, 0.14, 0.24, any(BREAD, r));
      });
    },
  },
  goods: Piece = {
    w: 1.05,
    make(g, r) {
      rack(g, 1, 4, (s, i) => {
        for (let k = 0; k < 4; k++)
          if ((i + k) % 3 === 0) P(s, 'box', -0.34 + k * 0.22, 0.09, 0, 0.17, 0.17, 0.2, any(CLOTH, r));
          else if ((i + k) % 3 === 1) pot(s, -0.34 + k * 0.22, 0, 0, 0.15, r);
          else P(s, 'cyl', -0.34 + k * 0.22, 0.08, 0, 0.15, 0.15, 0.15, any(['#b08c66', GOLD, PALE], r));
      });
    },
  },
  forge: Piece = {
    w: 1.4,
    make(g, r) {
      for (let i = 0; i < 3; i++)
        for (let k = 0; k < 4; k++)
          P(g, 'block', -0.48 + k * 0.32, 0.1 + i * 0.2, 0.36, 0.31, 0.19, 0.68, any(now.style.stone, r));
      fire(mul(g, T(0, 0.6, 0.38)), r);
      P(g, 'cone', 0, 1.42, 0.36, 1.25, 0.5, 0.8, IRON);
      P(g, 'cyl', 0, 1.75, 0.2, 0.26, 0.3, 0.26, IRON);
      for (const x of [-0.58, 0.58]) P(g, 'stone', x, 0.95, 0.62, 0.07, 0.8, 0.07, DARK);
      seat(g, 0.3, 1.1, 0, 0.3, 'craft');
    },
  },
  tools: Piece = {
    w: 0.9,
    make(g) {
      P(g, 'stone', 0, 1.25, 0.05, 0.86, 0.08, 0.06, WOOD);
      for (let k = 0; k < 5; k++) {
        P(g, 'box', -0.34 + k * 0.17, 1.02, 0.1, 0.035, 0.44, 0.035, DARK);
        P(g, 'box', -0.34 + k * 0.17, 0.82, 0.1, k % 2 ? 0.14 : 0.06, k % 2 ? 0.08 : 0.16, 0.06, IRON);
      }
      P(g, 'cyl', 0, 0.24, 0.3, 0.42, 0.46, 0.42, '#8d5f38');
      P(g, 'cyl', 0, 0.44, 0.3, 0.38, 0.05, 0.38, '#7fa6bd');
    },
  },
  sacks: Piece = {
    w: 1,
    make(g, r) {
      for (const [x, z, y] of [
        [-0.28, 0.3, 0],
        [0.12, 0.26, 0],
        [0.32, 0.6, 0],
        [-0.08, 0.28, 0.36],
      ] as const) {
        P(g, 'bud', x, y + 0.2, z, 0.38, 0.46, 0.36, '#e2d3b0', 0, r() * 6);
        P(g, 'cone', x, y + 0.45, z, 0.16, 0.14, 0.16, '#d2bf95', Math.PI);
      }
    },
  },
  barrels: Piece = {
    w: 0.95,
    make(g) {
      keg(g, -0.22, 0.25, 0.32);
      keg(g, 0.24, 0.25, 0.32);
      keg(g, 0.01, 0.64, 0.32);
    },
  },
  net: Piece = {
    w: 1.2,
    make(g) {
      for (let k = 0; k < 9; k++)
        P(g, 'box', -0.48 + k * 0.12, 1.05, 0.05, 0.015, 0.8 - Math.abs(k - 4) * 0.08, 0.02, '#c9b78e');
      for (let k = 0; k < 6; k++) P(g, 'box', 0, 0.75 + k * 0.13, 0.05, 0.95, 0.015, 0.02, '#c9b78e');
      P(g, 'trunk', 0, 1.47, 0.06, 0.06, 1.15, 0.06, WOOD, 0, 0, Math.PI / 2);
      for (const x of [-0.3, 0.05, 0.35]) fishy(g, x, 0.62, 0.1);
      P(g, 'cyl', 0.3, 0.2, 0.3, 0.42, 0.4, 0.42, '#8d5f38');
    },
  },
  altar: Piece = {
    w: 2,
    make(g) {
      P(g, 'block', 0, 0.09, 0.45, 1.9, 0.18, 0.9, now.style.stone[2]!);
      P(g, 'block', 0, 0.48, 0.34, 1.1, 0.62, 0.44, now.style.stone[1]!);
      P(g, 'box', 0, 0.8, 0.34, 1.16, 0.04, 0.5, '#fffaf0');
      P(g, 'box', 0, 0.62, 0.575, 0.34, 0.36, 0.02, '#b5432f');
      P(g, 'box', 0, 1.18, 0.3, 0.07, 0.66, 0.06, GOLD);
      P(g, 'box', 0, 1.3, 0.3, 0.38, 0.07, 0.06, GOLD);
      for (const x of [-0.42, 0.42]) candle(g, x, 0.82, 0.34);
      for (const x of [-0.78, 0.78]) flowerpot(g, x, 0.18, 0.4, 0.2, spot(810));
      seat(g, 0, 1.12, 0, 3, 'wave');
    },
  },
  throne: Piece = {
    w: 1.7,
    make(g) {
      P(g, 'block', 0, 0.09, 0.5, 1.6, 0.18, 1, now.style.stone[2]!);
      P(g, 'stone', 0, 0.36, 0.42, 0.52, 0.36, 0.46, '#8d5f38');
      P(g, 'stone', 0, 0.85, 0.2, 0.56, 1.2, 0.1, '#8d5f38');
      P(g, 'box', 0, 0.9, 0.26, 0.4, 0.9, 0.03, '#b5432f');
      P(g, 'box', 0, 0.55, 0.46, 0.44, 0.05, 0.4, '#b5432f');
      for (const x of [-0.22, 0, 0.22]) P(g, 'cone', x, 1.52, 0.2, 0.12, 0.2, 0.12, GOLD);
      for (const x of [-0.65, 0.65]) {
        P(g, 'box', x, 1.05, 0.05, 0.36, 1.2, 0.03, '#b5432f');
        P(g, 'bud', x, 1.15, 0.08, 0.18, 0.2, 0.04, GOLD);
      }
      seat(g, 0, 0.46, 0, 3, 'sit');
    },
  },
  hay: Piece = {
    w: 1.4,
    make(g, r) {
      for (let k = 0; k < 14; k++)
        P(
          g,
          'bud',
          (r() - 0.5) * 1.1,
          0.14 + r() * 0.5 * (1 - (k % 5) / 7),
          0.42 + (r() - 0.5) * 0.5,
          0.6,
          0.42,
          0.55,
          any(['#dcbc6a', '#d0ad5a', '#e6cc82'], r),
          0,
          r() * 3,
        );
      P(g, 'box', 0.55, 0.65, 0.75, 0.045, 1.3, 0.045, WOOD, -0.25);
      seat(g, 0, 1.2, 0, 0.2, 'eat', true);
      seat(g, 0.55, 1.35, -0.2, 0.3, 'eat', true);
      seat(g, -0.75, 1.2, 0, 0.4, 'work');
    },
  },
  stalls: Piece = {
    w: 1.5,
    make(g, r) {
      for (const x of [-0.72, 0.72]) {
        for (const y of [0.35, 0.65]) P(g, 'stone', x, y, 0.6, 0.06, 0.1, 1.1, WOOD);
        P(g, 'stone', x, 0.45, 1.1, 0.12, 0.9, 0.12, DARK);
      }
      P(g, 'stone', 0, 0.3, 0.22, 1.2, 0.26, 0.34, DARK);
      for (let k = 0; k < 6; k++)
        P(g, 'bud', -0.45 + k * 0.18, 0.46, 0.22, 0.28, 0.16, 0.26, any(['#dcbc6a', '#a3bf66'], r));
      seat(g, -0.05, 0.85, 0, 0, 'rest', true);
    },
  },
  loom: Piece = {
    w: 1.25,
    make(g) {
      const c = CLOTH[now.h.s % 6]!;
      for (const e of [-1, 1]) {
        P(g, 'stone', e * 0.52, 0.75, 0.3, 0.09, 1.5, 0.1, WOOD, -0.06);
        P(g, 'stone', e * 0.52, 0.05, 0.4, 0.09, 0.1, 0.7, DARK);
      }
      for (const y of [0.35, 1.45]) P(g, 'trunk', 0, y, 0.32, 0.11, 1.16, 0.11, DARK, 0, 0, Math.PI / 2);
      P(g, 'box', 0, 0.68, 0.34, 0.8, 0.62, 0.03, c);
      for (const y of [0.5, 0.72, 0.88]) P(g, 'box', 0, y, 0.345, 0.81, 0.05, 0.035, PALE);
      for (let k = 0; k < 11; k++) P(g, 'box', -0.4 + k * 0.08, 1.2, 0.33, 0.012, 0.46, 0.012, PALE);
      stool(g, 0, 0, 0.85);
      seat(g, 0, 0.85, 0, 0, 'sit');
    },
  },
  bolts: Piece = {
    w: 0.95,
    make(g, r) {
      rack(g, 0.92, 4, (s) => {
        for (let k = 0; k < 4; k++) P(s, 'cyl', -0.3 + k * 0.2, 0.09, 0, 0.17, 0.3, 0.17, any(CLOTH, r), Math.PI / 2);
      });
    },
  },
  pots: Piece = {
    w: 1.05,
    make(g, r) {
      rack(g, 1, 4, (s) => {
        for (let k = 0; k < 5; k++) pot(s, -0.38 + k * 0.19, 0, 0, 0.13 + r() * 0.06, r);
      });
    },
  },
  blooms: Piece = {
    w: 1.05,
    make(g, r) {
      rack(g, 1, 3, (s) => {
        for (let k = 0; k < 4; k++) flowerpot(s, -0.36 + k * 0.24, 0, 0, 0.15, r);
      });
    },
  },
  planks: Piece = {
    w: 0.9,
    make(g, r) {
      for (let k = 0; k < 5; k++)
        P(
          g,
          'stone',
          -0.34 + k * 0.17,
          0.72,
          0.2,
          0.15,
          1.3 + r() * 0.2,
          0.05,
          any(['#c79d6c', '#b98a5e', '#dcb983'], r),
          -0.14,
        );
      wheel(mul(g, T(0.05, 0.4, 0.42), RX(-0.2)), 0.38);
    },
  },
  stones: Piece = {
    w: 1.4,
    make(g) {
      P(g, 'trunk', 0, 0.2, 0.62, 1.2, 0.4, 1.2, DARK);
      for (const y of [0.48, 0.68]) P(g, 'cyl', 0, y, 0.62, 1.05, 0.17, 1.05, y > 0.5 ? '#c6b99f' : '#a99a83');
      P(g, 'cone', 0, 1.15, 0.62, 0.6, 0.5, 0.6, WOOD, Math.PI);
      P(g, 'trunk', 0, 1.4, 0.62, 0.14, 1.1, 0.14, WOOD);
      P(g, 'cyl', 0.52, 0.44, 0.9, 0.3, 0.12, 0.3, '#fffaf0');
      seat(g, 0.95, 0.95, 0, 0.6, 'work');
    },
  };

export function fire(g: Matrix4, r: R) {
  for (const a of [0.5, -0.5, 1.6]) P(g, 'trunk', 0, 0.07, 0, 0.09, 0.42, 0.09, '#6d4a30', Math.PI / 2, a);
  for (let k = 0; k < 6; k++)
    P(
      g,
      'bud',
      (r() - 0.5) * 0.26,
      0.12 + r() * 0.1,
      (r() - 0.5) * 0.2,
      0.12,
      0.14 + r() * 0.12,
      0.12,
      any(['#f0954a', '#f7c25a', '#e8703c'], r),
      0,
      0,
      0,
      1.7,
    );
}
export function candle(g: Matrix4, x: number, y: number, z: number) {
  P(g, 'cyl', x, y + 0.09, z, 0.06, 0.18, 0.06, '#fffaf0');
  P(g, 'bud', x, y + 0.22, z, 0.05, 0.09, 0.05, '#ffcf6a', 0, 0, 0, 2);
}
export function fishy(g: Matrix4, x: number, y: number, z: number) {
  P(g, 'bud', x, y, z, 0.12, 0.3, 0.07, '#8fb3c6');
  P(g, 'cone', x, y + 0.17, z, 0.13, 0.1, 0.05, '#7f9fb5', Math.PI);
}

/** Hangs from the ceiling */
export function lamp(g: Matrix4, x: number, y: number, z: number) {
  P(g, 'box', x, y - 0.1, z, 0.02, 0.3, 0.02, IRON);
  P(g, 'bud', x, y - 0.32, z, 0.17, 0.2, 0.17, '#ffd98a', 0, 0, 0, 1.6);
  P(g, 'cone', x, y - 0.2, z, 0.24, 0.1, 0.24, IRON);
}
/** A table in the middle of the room, with what belongs on it. The frame is its foot. */
export function table(g: Matrix4, w: number, on: (g: Matrix4) => void, who: Act | null = 'sit') {
  P(g, 'stone', 0, 0.52, 0, w, 0.07, 0.56, WOOD);
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) P(g, 'stone', x, 0.25, 0, 0.08, 0.5, 0.42, DARK);
  on(mul(g, T(0, 0.555, 0)));
  if (!who) return;
  for (const e of [-1, 1]) {
    const x = e * (w / 2 + 0.2);
    stool(g, x, 0, 0);
    seat(g, x, 0, 0, 0, who);
  }
}
export const meal = (g: Matrix4) => {
    for (const x of [-0.26, 0.26]) {
      P(g, 'cyl', x, 0.015, 0.05, 0.2, 0.03, 0.2, PALE);
      P(g, 'bud', x, 0.05, 0.05, 0.13, 0.07, 0.13, '#c98d4b');
    }
    P(g, 'bud', 0, 0.06, -0.08, 0.24, 0.14, 0.17, BREAD[0]!);
    candle(g, 0.02, 0, 0.12);
  },
  drinks = (g: Matrix4) => {
    mug(g, -0.25, 0, 0.05);
    mug(g, 0.22, 0, -0.06);
    candle(g, 0, 0, 0);
  };

/** What stands along the wall on the ground floor, and then in the middle of the room */
function ground(p: Plan): [Piece[], (g: Matrix4, w: number, r: R) => void] {
  /** as many tables as there is room for */
  const tables = (on: (g: Matrix4) => void) => (g: Matrix4, w: number) => {
    const n = Math.max(1, Math.floor(w / 1.9));
    for (let i = 0; i < n; i++) table(mul(g, T(((i + 0.5) / n - 0.5) * w, 0, 0)), 0.85, on);
  };
  /** someone works at a table with their back to the wall */
  const bench = (on: (g: Matrix4, r: R) => void, act: Act) => (g: Matrix4, _: number, r: R) => {
    table(g, 1.25, (t) => on(t, r), null);
    seat(g, 0, -0.5, 0, 1, act);
    seat(g, 0.95, 0.15, 0, 0, 'talk');
  };
  if (p.kind === 'barn' || p.kind === 'shed') return [[hay, stalls, stalls, hay], () => {}];
  switch (p.use) {
    case INN:
    case PUB:
      return [[bar, hearth, barrels], tables(drinks)];
    case SHOP:
      return [
        [goods, goods, barrels, goods],
        bench((t, r) => {
          for (let k = 0; k < 4; k++) P(t, 'box', -0.4 + k * 0.26, 0.08, 0, 0.16, 0.16, 0.18, any(CLOTH, r), 0, k);
        }, 'talk'),
      ];
    case BAKERY:
      return [
        [oven, breads, sacks, breads],
        bench((t, r) => {
          P(t, 'bud', -0.2, 0.05, 0, 0.36, 0.14, 0.3, '#f3e3c0');
          for (let k = 0; k < 3; k++) P(t, 'bud', 0.12 + k * 0.17, 0.05, 0.02, 0.15, 0.12, 0.26, any(BREAD, r));
        }, 'work'),
      ];
    case SMITHY:
      return [
        [forge, tools, barrels],
        (g) => {
          P(g, 'trunk', 0, 0.2, 0, 0.44, 0.4, 0.44, '#8b6b52');
          P(g, 'stone', 0, 0.46, 0, 0.16, 0.12, 0.16, IRON);
          P(g, 'stone', 0, 0.56, 0, 0.46, 0.13, 0.2, IRON);
          P(g, 'cone', -0.31, 0.57, 0, 0.14, 0.24, 0.12, IRON, 0, 0, Math.PI / 2);
          P(g, 'box', 0.1, 0.64, 0, 0.3, 0.03, 0.05, '#f0954a', 0, 0, 0, 1.6);
          seat(g, 0.05, -0.5, 0.05, 1, 'craft');
        },
      ];
    case MILL:
      return [[stones, sacks, sacks], (g, w, r) => sacks.make(mul(g, T(-w * 0.3, 0, -0.3)), r)];
    case FISHER:
      return [
        [net, hearth, barrels],
        tables((t) => {
          for (const x of [-0.2, 0, 0.2]) fishy(mul(t, T(x, 0.04, -0.12), RX(Math.PI / 2)), 0, 0, 0);
        }),
      ];
    case CHAPEL:
      return [
        [altar],
        (g, w) => {
          for (const e of [-1, 1])
            for (const z of [-0.1, 0.65]) {
              const l = Math.min(1.5, w / 2 - 0.35),
                x = e * (0.3 + l / 2);
              P(g, 'stone', x, 0.3, z, l, 0.06, 0.28, WOOD);
              P(g, 'stone', x, 0.5, z + 0.16, l, 0.4, 0.05, WOOD);
              for (const k of [-1, 1]) P(g, 'stone', x + (k * l) / 2, 0.3, z + 0.04, 0.06, 0.6, 0.36, DARK);
              seat(g, x + e * 0.2, z, x * 0.6, -3, 'sit');
            }
        },
      ];
    case FLORIST:
      return [
        [blooms, blooms, sacks, blooms],
        bench((t, r) => {
          for (const x of [-0.45, -0.15, 0.4]) flowerpot(t, x, 0, 0, 0.17, r);
        }, 'work'),
      ];
    case WEAVER:
      return [
        [loom, bolts, chest, bolts],
        bench((t, r) => {
          P(t, 'box', 0.05, 0.02, 0, 0.9, 0.03, 0.5, any(CLOTH, r));
          P(t, 'cyl', -0.45, 0.08, 0, 0.15, 0.4, 0.15, any(CLOTH, r), Math.PI / 2);
        }, 'work'),
      ];
    case POTTER:
      return [
        [pots, hearth, pots],
        (g, _, r) => {
          P(g, 'trunk', 0, 0.22, 0, 0.12, 0.44, 0.12, DARK);
          P(g, 'cyl', 0, 0.1, 0, 0.62, 0.07, 0.62, WOOD);
          P(g, 'cyl', 0, 0.46, 0, 0.42, 0.06, 0.42, WOOD);
          pot(g, 0, 0.48, 0, 0.26, r);
          for (const [x, z] of [
            [0.75, 0.1],
            [1.05, -0.2],
            [0.95, 0.3],
          ] as const)
            pot(g, x, 0, z, 0.3, r);
          stool(g, 0, 0, -0.5);
          seat(g, 0, -0.5, 0, 1, 'sit');
        },
      ];
    case JOINER:
      return [
        [planks, tools, chest, planks],
        bench((t) => {
          P(t, 'stone', 0, 0.03, 0, 1.1, 0.05, 0.2, '#dcb983', 0, 0.1);
          P(t, 'box', -0.3, 0.1, 0, 0.24, 0.1, 0.09, DARK);
        }, 'craft'),
      ];
  }
  return [
    any(
      [
        [hearth, cupboard, chest, desk],
        [cupboard, hearth, barrels, books],
        [chest, hearth, cupboard, loom],
      ],
      spot(805),
    ),
    tables(meal),
  ];
}

const BOARDS = ['#b48a5c', '#a87e52', '#bd9566'];
/** A floor, as rows of boards from one wall to the other. With `r` it is round. */
export function planking(
  c: Matrix4,
  o: {
    y: number;
    back: number;
    front: number;
    half: number;
    r?: number;
    paved?: boolean;
    boards?: string[];
    /** where one comes up through it: from and to, along it and into the room */
    hole?: [x0: number, x1: number, z0: number, z1: number];
  },
) {
  const { y, back, front, half, paved = false, boards = BOARDS } = o,
    R = o.r ?? 0,
    { style } = now,
    r = spot(800, Math.round(y)),
    k = paved ? 0.4 : 0.24;
  for (let z = back; z < front - 0.04; z += k) {
    const w = Math.min(k, front - z),
      a = R ? Math.sqrt(Math.max(0, (R - 0.1) ** 2 - (z + w / 2) ** 2)) : half;
    if (a < 0.1) continue;
    const parted = o.hole && z + w > o.hole[2] && z < o.hole[3] ? o.hole : null;
    for (const [from, to] of parted
      ? [
          [-a, Math.min(a, parted[0])],
          [Math.max(-a, parted[1]), a],
        ]
      : [[-a, a]]) {
      const l = to! - from!,
        n = Math.max(1, Math.round(l / (paved ? 0.5 : 1.7)));
      for (let i = 0; l > 0.06 && i < n; i++)
        P(
          c,
          paved ? 'block' : 'stone',
          from! + ((i + 0.5) / n) * l,
          y + 0.03 + (paved ? (r() - 0.5) * 0.015 : 0),
          z + w / 2,
          l / n - 0.012,
          0.07,
          w - 0.012,
          any(paved ? style.stone : boards, r),
          0,
          0,
          0,
          0.9 + r() * 0.2,
        );
    }
  }
  if (y < 1) return;
  // the boards are nailed to beams, and are closed from below
  const deep = R ? Math.max(back, -R * 0.52) : back;
  const side = (R ? R * 0.85 : half) - 0.01,
    under = (x0: number, x1: number, z0: number, z1: number) =>
      x1 - x0 > 0.02 &&
      z1 - z0 > 0.02 &&
      P(c, 'box', (x0 + x1) / 2, y - 0.03, (z0 + z1) / 2, x1 - x0, 0.05, z1 - z0, style.wood);
  if (o.hole) {
    const [x0, x1, , z1] = o.hole;
    under(-side, x0, deep, z1);
    under(x1, side, deep, z1);
    under(-side, side, z1, front);
  } else under(-side, side, deep, front);
  for (let x = -half + 0.25; x < half; x += 0.62) {
    const open = o.hole && x > o.hole[0] - 0.05 && x < o.hole[1] + 0.05 ? o.hole[3] : back,
      from = Math.max(open, R ? -Math.sqrt(Math.max(0, R ** 2 - x * x)) + 0.1 : back);
    P(c, 'stone', x, y - 0.12, (from + front) / 2, 0.11, 0.13, front - from, style.wood);
  }
}
/** Put pieces side by side until the wall is full */
export function fillWall(c: Matrix4, list: Piece[], y: number, back: number, half: number, keep = 0) {
  let room = half * 2 - keep - 0.1;
  const take = list.filter((o) => (o.w <= room ? ((room -= o.w), true) : false)),
    gap = room / (take.length + 1);
  let x = -half + 0.05 + gap;
  take.forEach((o, i) => {
    o.make(mul(c, T(x + o.w / 2, y, back)), spot(820 + i, Math.round(y)));
    x += o.w + gap;
  });
}

/** Floors, furniture and a lamp in the house that is cut open. What is taken off the house itself is up to section.ts. */
export function interior(h: House, p: Plan) {
  begin(h, p, 0);
  setBorn(section.since, h.y);
  noSeats();
  const q = section.front,
    { style } = now,
    c = mul(now.m, RY((q * Math.PI) / 2)),
    along = q % 2 ? p.d : p.w,
    deep = q % 2 ? p.w : p.d,
    barn = p.kind === 'barn' || p.kind === 'shed',
    nave = p.use === CHAPEL,
    // the floors above reach halfway, so that one can see down to the one below
    cut = p.r ? p.r * 0.1 : (deep / 2) * (q % 2 === (p.ridge ? 1 : 0) ? 0.1 : 0.3),
    boards = barn ? ['#a98a5e', '#b59668'] : BOARDS,
    stone = p.use === SMITHY || (p.use === KEEP && style.name !== 'norse') || nave;
  let hole: [number, number, number, number] | undefined;
  const lay = (y: number, back: number, front: number, half: number, paved: boolean) =>
      planking(c, { y, back, front, half, r: p.r, paved, boards, hole }),
    fill = (list: Piece[], y: number, back: number, half: number, keep = 0) => fillWall(c, list, y, back, half, keep);
  const steps = !nave && (!p.r || !!p.part),
    flat = (x: number, z: number): Pt => {
      const e = mul(c, T(x, 0, z)).elements;
      return [e[12]!, e[14]!];
    };
  for (let f = 0; f < (nave ? 1 : p.n); f++) {
    const more = barn || p.use === KEEP ? 0 : style.jetty * Math.min(f, 2),
      y = f * FH + 0.07,
      wall = -(p.r || deep / 2 + more) + 0.15,
      back = p.r ? -p.r * 0.66 : wall,
      half = p.r ? p.r * 0.68 : along / 2 + more - 0.15,
      front = f ? cut - 0.03 : p.r ? p.r - 0.15 : deep / 2 - 0.12,
      open = f > 0 || !p.pass;
    if (!open) continue;
    lay(f * FH, wall, front, half, !f && (stone || barn) && !p.part?.aloft);
    const y0 = y + 0.005,
      depth = front - back;
    stage = {
      y: y0,
      floor: f,
      front: Math.min(front - 0.22, back + (f ? 1.25 : depth > 2.6 ? 1.28 : depth - 0.25)),
      c,
    };
    // a castle has stairs where there is room, one right over the other, and a ladder where there is not
    const up = steps && f < p.n - 1 && along > (p.part ? 2.5 : 3) && depth > 1.2,
      stair = up && !!p.part && !p.r && along > 5.3 && deep > 3,
      ladder = up && !stair,
      keep = stair ? 2.35 : ladder ? 0.55 : 0,
      r = spot(830, f);
    hole = undefined;
    const hall = p.part && roomIn(p, f);
    if (hall) {
      const [list, middle] = hall,
        tall = Math.min(1.85, depth * 0.72);
      fill(list, y0, back, half, keep);
      if (depth > 2.35)
        middle?.(mul(c, T(0, y0, back + (f ? tall : (1.2 + depth) / 2))), half * 2, spot(840), depth - 1.2);
    } else if (f === 0) {
      const [list, middle] = ground(p);
      fill(list, y0, back, half, keep);
      if (depth > 2.35) middle(mul(c, T(0, y0, back + Math.max(1.85, depth * 0.68))), half * 2, spot(840));
      if (!barn && !stone && depth > 2.3)
        P(
          c,
          'cyl',
          0,
          y0 + 0.008,
          back + Math.max(1.85, depth * 0.68),
          Math.min(2, half * 1.5),
          0.02,
          1.15,
          any(CLOTH, r),
        );
    } else {
      const list =
        p.use === INN
          ? [bed, chest, bed, bed, chest, bed]
          : any(
              [
                [bed, chest, desk, bed],
                [bed, cupboard, bed, chest],
                [chest, bed, books, desk],
              ],
              r,
            );
      fill(list, y0, back, half, keep);
      if (depth > 1.5) P(c, 'cyl', 0, y0 + 0.008, back + 1.2, Math.min(1.5, half), 0.02, 0.6, any(CLOTH, r));
    }
    if (ladder) {
      const x0 = half - 0.3,
        g = mul(c, T(x0, y, back + 0.5), RX(-0.2));
      for (const x of [-0.17, 0.17]) P(g, 'stone', x, FH / 2, 0, 0.05, FH + 0.1, 0.07, WOOD);
      for (let k = 1; k < 8; k++) P(g, 'stone', 0, k * 0.24, 0, 0.32, 0.04, 0.05, DARK);
      hole = [x0 - 0.3, x0 + 0.3, back - 0.2, back + 0.8];
      climbs.push({
        ...{ floor: f, by: flat(x0, back + 1), foot: flat(x0, back + 0.58), top: flat(x0, back + 0.4) },
        ...{ off: flat(x0, back + 1.02), y0: h.y + y0, y1: h.y + y0 + FH, ladder: true },
      });
    }
    if (stair) {
      const x0 = half - 2.15,
        x1 = half - 0.42,
        n = 8,
        z = back + 0.33;
      for (let k = 1; k < n; k++)
        P(c, 'stone', x0 + ((k - 0.5) / (n - 1)) * (x1 - x0), y + (k * FH) / n, z, 0.3, 0.07, 0.62, WOOD);
      const tilt = Math.atan2(FH * 0.93, x1 - x0),
        long = Math.hypot(FH * 0.93, x1 - x0);
      for (const e of [-0.31, 0.31])
        P(c, 'stone', (x0 + x1) / 2, y + FH * 0.47, z + e, long, 0.17, 0.06, DARK, 0, 0, tilt);
      // a rail on the side of the room
      P(c, 'stone', (x0 + x1) / 2, y + FH * 0.47 + 0.68, z + 0.33, long, 0.06, 0.06, WOOD, 0, 0, tilt);
      for (const k of [0.04, 0.5, 0.96])
        P(c, 'stone', x0 + (x1 - x0) * k, y + FH * 0.94 * k + 0.36, z + 0.33, 0.06, 0.72, 0.06, WOOD);
      hole = [x0 + 0.35, x1 + 0.05, back - 0.2, back + 0.68];
      climbs.push({
        ...{ floor: f, by: flat(x0 - 0.05, back + 1), foot: flat(x0 - 0.02, z), top: flat(x1 + 0.1, z) },
        ...{ off: flat(x1 + 0.1, back + 1), y0: h.y + y0, y1: h.y + y0 + FH, ladder: false },
      });
    }
    // something on the wall
    if (f && half > 1) {
      P(c, 'box', half * 0.2, y + 1.38, wall + 0.03, 0.42, 0.32, 0.04, DARK);
      P(c, 'box', half * 0.2, y + 1.38, wall + 0.055, 0.34, 0.24, 0.02, any(['#8fb0c9', '#a3bf88', '#e0bd78'], r));
      P(c, 'bud', half * 0.2, y + 1.34, wall + 0.065, 0.2, 0.12, 0.02, any(['#7d9a45', '#d98474'], r));
    }
    if (!nave) lamp(c, 0, y + FH - 0.2, back + Math.min(depth * 0.5, 1.4));
  }
  if (nave || p.r || p.use === KEEP || p.rise < 1) return;
  // under the roof: things that are seldom used, or a loft full of hay
  const y = p.n * FH,
    more = barn ? 0 : style.jetty * Math.min(p.n - 1, 2),
    ridged = q % 2 === (p.ridge ? 1 : 0),
    back = -(deep / 2 + more) + 0.15,
    half = along / 2 + more - 0.15;
  if (barn && p.n === 1) return;
  lay(y, back, cut - 0.03, half, false);
  stage = { y: y + 0.075, floor: p.n, front: cut - 0.2, c };
  const loft = barn ? [hay, hay] : p.n === 1 && p.rise > 1.7 && !p.use ? [bed, chest] : [chest, sacks, chest];
  fill(loft, y + 0.075, ridged ? Math.max(back + 0.75, cut - 0.95) : back, ridged ? half - 0.2 : Math.min(half, 1.1));
  // the frame of the roof, seen from inside
  if (ridged)
    for (let x = -half + 0.5; x < half; x += 1.1)
      P(
        c,
        'stone',
        x,
        y + p.rise * 0.5,
        back * 0.55,
        0.09,
        0.09,
        p.rise * 0.9,
        style.wood,
        -Math.atan2(p.rise, deep / 2),
      );
  else P(mul(c, T(0, y + p.rise * 0.45, cut - 0.1), RZ(0)), 'stone', 0, 0, 0, along * 0.5, 0.1, 0.1, style.wood);
}
