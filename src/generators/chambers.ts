import type { Matrix4 } from 'three/webgpu';
import { ARCADE, DOME, GABLE, ONION } from '../core/castle';
import {
  CLOTH,
  altar,
  barrels,
  bed,
  books,
  candle,
  chest,
  cupboard,
  desk,
  hearth,
  loom,
  meal,
  drinks,
  oven,
  sacks,
  seat,
  table,
  throne,
  type Piece,
  type R,
} from './inside';
import { P, T, any, mul, now, spot } from './kit';
import type { Plan } from './plan';
import { DARK, GOLD, IRON, PALE, WOOD } from './trade';
import { flowerpot, mug, stool } from './workshops';

/** What is along the wall of a room, and in the middle of it when it is deep enough */
export type Room = [along: Piece[], middle: ((g: Matrix4, w: number, r: R, deep: number) => void) | null];

const STRAW = ['#dcbc6a', '#d0ad5a', '#e6cc82'];
/** Spears in a rack, and shields over it */
const arms: Piece = {
    w: 1.1,
    make(g, r) {
      for (const y of [0.35, 1.2]) P(g, 'stone', 0, y, 0.1, 1.04, 0.07, 0.12, DARK);
      for (let k = 0; k < 5; k++) {
        const x = -0.42 + k * 0.21;
        P(g, 'trunk', x, 0.85, 0.17, 0.04, 1.65, 0.04, WOOD, -0.04);
        P(g, 'cone', x, 1.76, 0.13, 0.09, 0.22, 0.04, '#aab4bb');
      }
      for (const x of [-0.26, 0.26]) {
        const c = any(CLOTH, r);
        P(g, 'cyl', x, 0.62, 0.24, 0.42, 0.05, 0.42, c, Math.PI / 2 - 0.12);
        P(g, 'bud', x, 0.62, 0.28, 0.13, 0.13, 0.08, GOLD);
      }
      seat(g, 0, 0.85, 0, 0, 'craft');
    },
  },
  /** A coat of mail on a stand, with its helmet */
  armour: Piece = {
    w: 0.62,
    make(g, r) {
      P(g, 'stone', 0, 0.04, 0.28, 0.4, 0.08, 0.36, DARK);
      P(g, 'trunk', 0, 0.6, 0.28, 0.07, 1.1, 0.07, WOOD);
      P(g, 'bud', 0, 0.86, 0.28, 0.46, 0.66, 0.3, '#98a3ab');
      P(g, 'box', 0, 0.78, 0.43, 0.26, 0.5, 0.03, any(CLOTH, r));
      for (const e of [-1, 1]) P(g, 'bud', e * 0.24, 1.06, 0.28, 0.2, 0.2, 0.22, '#aab4bb');
      P(g, 'bud', 0, 1.34, 0.28, 0.25, 0.3, 0.27, '#aab4bb');
      P(g, 'box', 0, 1.33, 0.415, 0.18, 0.035, 0.02, '#3c3734');
    },
  },
  /** Two beds, one over the other */
  bunk: Piece = {
    w: 1.45,
    make(g, r) {
      for (const x of [-0.68, 0.68]) for (const z of [0.1, 0.72]) P(g, 'stone', x, 0.72, z, 0.08, 1.44, 0.08, DARK);
      for (const y of [0.24, 1.05]) {
        P(g, 'stone', 0, y, 0.41, 1.36, 0.08, 0.66, WOOD);
        P(g, 'box', 0, y + 0.08, 0.41, 1.28, 0.1, 0.6, PALE);
        P(g, 'box', 0.2, y + 0.13, 0.41, 0.86, 0.06, 0.63, any(CLOTH, r));
        P(g, 'bud', -0.48, y + 0.16, 0.41, 0.26, 0.13, 0.42, '#fffaf0');
      }
      seat(g, 0.45, 0.42, 1.5, 0.42, 'sleep');
    },
  },
  /** Behind bars, with straw to lie on */
  cell: Piece = {
    w: 1.9,
    make(g, r) {
      for (let k = 0; k < 9; k++)
        P(g, 'bud', -0.35 + r() * 0.95, 0.05, 0.25 + r() * 0.5, 0.5, 0.13, 0.4, any(STRAW, r), 0, r() * 3);
      for (let k = 0; k < 11; k++) P(g, 'cyl', -0.9 + k * 0.18, 0.9, 1.05, 0.045, 1.8, 0.045, IRON);
      for (const e of [-1, 1])
        for (let k = 0; k < 4; k++) P(g, 'cyl', e * 0.9, 0.9, 0.2 + k * 0.22, 0.045, 1.8, 0.045, IRON);
      for (const y of [0.12, 1.72]) {
        P(g, 'box', 0, y, 1.05, 1.84, 0.07, 0.07, IRON);
        for (const e of [-1, 1]) P(g, 'box', e * 0.9, y, 0.55, 0.07, 0.07, 1, IRON);
      }
      P(g, 'box', 0.36, 0.95, 1.1, 0.16, 0.2, 0.06, GOLD);
      mug(g, -0.72, 0.03, 0.8);
      seat(g, 0.4, 0.5, 1.5, 0.5, 'sleep');
    },
  },
  /** An open chest with more in it than it has room for */
  treasure: Piece = {
    w: 1.1,
    make(g, r) {
      P(g, 'stone', 0, 0.2, 0.3, 0.8, 0.4, 0.46, '#8d5f38');
      P(g, 'stone', 0, 0.56, 0.08, 0.8, 0.44, 0.1, '#8d5f38', -0.3);
      for (const x of [-0.28, 0.28]) P(g, 'box', x, 0.21, 0.3, 0.06, 0.42, 0.48, IRON);
      for (let k = 0; k < 16; k++) {
        const out = k > 9;
        P(
          g,
          'bud',
          (r() - 0.5) * (out ? 1 : 0.62),
          out ? 0.03 : 0.4 + r() * 0.08,
          out ? 0.62 + r() * 0.2 : 0.3 + (r() - 0.5) * 0.26,
          0.13,
          0.07,
          0.13,
          k % 6 ? GOLD : any(['#b5432f', '#5f8fb5', '#7d9a45'], r),
          0,
          0,
          0,
          1.15,
        );
      }
      seat(g, 0, 1, 0, 0.3, 'work');
    },
  },
  /** A tube on three legs, to look at the stars with */
  scope: Piece = {
    w: 0.95,
    make(g) {
      for (const [x, z] of [
        [-0.2, 0.3],
        [0.2, 0.3],
        [0, 0.62],
      ] as const)
        P(g, 'trunk', x * 0.6, 0.42, 0.42 + (z - 0.42) * 0.6, 0.045, 0.9, 0.045, DARK, (0.42 - z) * -1.2, 0, x * 1.2);
      const t = mul(g, T(0, 0.98, 0.42));
      P(t, 'cyl', 0, 0, 0, 0.15, 0.85, 0.15, GOLD, 0.9);
      P(t, 'cyl', 0, 0.24, 0.3, 0.19, 0.12, 0.19, '#8d5f38', 0.9);
      seat(g, 0, 0.95, 0, 0.3, 'stand');
    },
  },
  /** A stool by the wall with a light, where there is room for no more */
  post: Piece = {
    w: 0.6,
    make(g) {
      stool(g, 0, 0, 0.32);
      P(g, 'trunk', 0.24, 0.85, 0.07, 0.04, 1.7, 0.04, WOOD);
      P(g, 'cone', 0.24, 1.78, 0.07, 0.09, 0.2, 0.05, '#aab4bb');
      seat(g, 0, 0.32, 0, 2, 'sit');
    },
  },
  plants: Piece = {
    w: 0.9,
    make(g, r) {
      P(g, 'stone', 0, 0.42, 0.22, 0.84, 0.06, 0.3, WOOD);
      for (const x of [-0.34, 0.34]) P(g, 'stone', x, 0.2, 0.22, 0.06, 0.4, 0.26, DARK);
      for (const x of [-0.27, 0, 0.27]) flowerpot(g, x, 0.45, 0.22, 0.15, r);
      seat(g, 0, 0.75, 0, 0.2, 'work');
    },
  };

/** Long tables, one behind the other as far as there is floor for them */
const feast = (g: Matrix4, w: number, _: R, deep: number) => {
  const l = Math.min(4.4, w * 0.62),
    rows = Math.max(1, Math.min(3, Math.floor((deep - 0.6) / 1.7)));
  for (let j = 0; j < rows; j++) {
    const at = mul(g, T(0, 0, (j - (rows - 1) / 2) * 1.6));
    table(at, l, (t) => {
      for (let x = -l / 2 + 0.3, k = 0; x < l / 2; x += 0.5, k++) {
        P(t, 'cyl', x, 0.015, 0.1, 0.2, 0.03, 0.2, GOLD);
        mug(t, x + 0.15, 0, -0.08);
        if (k % 3 === 1) candle(t, x, 0, 0);
      }
      P(t, 'bud', 0, 0.1, 0, 0.4, 0.22, 0.26, '#b5733f');
    });
    // a bench along the back, so that all of them look out into the hall
    const n = Math.floor(l / 1.1);
    P(at, 'stone', 0, 0.27, -0.55, l * 0.9, 0.06, 0.24, WOOD);
    for (const e of [-1, 1]) P(at, 'stone', e * l * 0.38, 0.12, -0.55, 0.07, 0.24, 0.22, DARK);
    for (let i = 0; i < n; i++) seat(at, ((i + 0.5) / n - 0.5) * l * 0.85, -0.55, 0, 3, 'sit');
  }
};
/** Where they kneel before the altar */
const pews = (g: Matrix4, w: number) => {
    const l = Math.min(1.6, w / 2 - 0.3);
    if (l < 0.5) return;
    for (const e of [-1, 1]) {
      const x = e * (0.25 + l / 2);
      P(g, 'stone', x, 0.3, 0, l, 0.06, 0.28, WOOD);
      for (const k of [-1, 1]) P(g, 'stone', x + k * (l / 2 - 0.05), 0.14, 0, 0.06, 0.28, 0.26, DARK);
      seat(g, x, 0, 0, -3, 'sit');
    }
  },
  one = (on: (g: Matrix4) => void) => (g: Matrix4, w: number) => w > 1.6 && table(g, Math.min(1, w * 0.5), on),
  /** Someone plans the next round */
  chart = (g: Matrix4, w: number) =>
    w > 1.6 &&
    table(
      g,
      Math.min(1.3, w * 0.55),
      (t) => {
        P(t, 'box', 0, 0.01, 0, 0.8, 0.02, 0.44, '#e9d9ae');
        P(t, 'box', 0.08, 0.022, 0.03, 0.5, 0.01, 0.05, '#7fa6bd', 0, 0.5);
        for (const [x, z] of [
          [-0.25, 0.1],
          [0.05, -0.1],
          [0.27, 0.12],
        ] as const)
          P(t, 'cone', x, 0.07, z, 0.07, 0.1, 0.07, '#b5432f');
      },
      'talk',
    );

/** What a floor of a part of a castle is used for. It follows from how the part looks from outside. */
export function roomIn(p: Plan, f: number): Room {
  const part = p.part!,
    least = Math.min(p.w, p.d),
    last = f === p.n - 1,
    ground = !f && !part.aloft;
  if (last && f + +part.aloft && part.top === DOME && least > 3) return [[altar], pews];
  if (last && part.top === ONION && !ground) return [[scope, books, chest], null];
  if (ground) {
    if (part.top === GABLE || least > 3.8) return [[hearth, throne, hearth, armour, arms, cupboard], feast];
    if (p.n > 3) return [[cell, post, barrels, chest], null];
    return [[arms, bunk, post, barrels], one(drinks)];
  }
  if (least < 2.4)
    return any(
      [
        [[post, arms, chest], null],
        [[post, chest, books], null],
        [[post, books], null],
      ] as Room[],
      spot(845, f),
    );
  if (part.open === ARCADE) return [[plants, desk, books, plants], one(meal)];
  // no two floors above each other are alike
  const all = [
    [[bed, chest, hearth, desk], null],
    [[arms, armour, bunk, arms], chart],
    [[books, desk, books, scope], null],
    [[oven, sacks, cupboard, barrels], one(meal)],
    [[bed, loom, chest, bed], null],
    [[treasure, armour, chest, treasure], null],
  ] as Room[];
  return all[(Math.floor(spot(845)() * all.length) + f) % all.length]!;
}
