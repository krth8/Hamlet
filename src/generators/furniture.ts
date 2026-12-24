import type { Matrix4 } from 'three/webgpu';
import { CLOTH, rack, seat, table, type Piece } from './inside';
import { P, RX, RY, T, any, mul } from './kit';
import { DARK, GOLD, IRON, PALE, WOOD } from './trade';
import { pot, stool, wheel } from './workshops';

/** What stands in the rooms of the places in core/trades, and in no ordinary house. See generators/rooms. */
export const STEEL = '#8f979c',
  SHEET = '#fffaf0',
  BRICK = ['#b8704f', '#a9623f', '#c27c5a'],
  MALT = ['#dcb35c', '#d0a24c', '#e6c274'],
  CASK = '#8d5f38',
  DRY = ['#b9a4d6', '#7d9a4e', '#e8a9b6', '#d9c46a'],
  JARS = ['#b5503f', '#e0a04a', '#6f94ad', '#7f9a68', '#b79ac4'];

export type Only = { who?: 'crew' | 'guest' };
export const crew: Only = { who: 'crew' },
  guest: Only = { who: 'guest' };

/** A piece that is just this wide */
const piece = (w: number, make: Piece['make']): Piece => ({ w, make });

/** Two beds, one over the other, along the wall */
export const bunk = piece(1.6, (g, r) => {
  for (const x of [-0.74, 0.74]) for (const z of [0.08, 0.78]) P(g, 'stone', x, 0.75, z, 0.09, 1.5, 0.09, DARK);
  for (const [i, y] of [0.28, 0.98].entries()) {
    P(g, 'stone', 0, y, 0.43, 1.46, 0.1, 0.72, WOOD);
    P(g, 'box', 0, y + 0.09, 0.43, 1.36, 0.1, 0.64, PALE);
    P(g, 'bud', -0.52, y + 0.17, 0.43, 0.28, 0.14, 0.48, SHEET);
    P(g, 'box', 0.18, y + 0.14, 0.43, 1, 0.07, 0.68, i ? '#6f7f8c' : any(['#9a4a3f', '#a8553f'], r));
  }
  seat(g, 0.45, 0.42, 1.5, 0.42, 'sleep');
  seat(g, 0.45, 0.42, 1.5, 0.42, 'sleep', false, { up: 0.7 });
});
/** A bed with its head to the wall, for somebody who is ill */
export const ward = piece(1.05, (g, r) => {
  const c = any(['#a9c3cc', '#b9cdb4', '#d8c3cf'], r);
  P(g, 'stone', 0, 0.22, 0.86, 0.74, 0.12, 1.5, PALE);
  P(g, 'stone', 0, 0.46, 0.1, 0.8, 0.84, 0.07, '#c9b99a');
  P(g, 'stone', 0, 0.3, 1.62, 0.8, 0.5, 0.07, '#c9b99a');
  P(g, 'box', 0, 0.32, 0.86, 0.68, 0.12, 1.42, SHEET);
  P(g, 'bud', 0, 0.42, 0.36, 0.5, 0.15, 0.3, SHEET);
  P(g, 'box', 0, 0.38, 1.05, 0.72, 0.07, 0.98, c);
  P(g, 'box', 0, 0.385, 0.62, 0.725, 0.075, 0.14, SHEET);
  P(g, 'box', 0, 1.25, 0.03, 0.34, 0.24, 0.03, '#a0876a');
  P(g, 'box', 0, 1.25, 0.05, 0.27, 0.17, 0.02, any(['#a3bf88', '#8fb0c9', '#e0bd78'], r));
  seat(g, 0, 1.33, 0, 3, 'sleep', false, guest);
});
/** Bottles and jars, all the way up */
export const medicine = piece(1.05, (g, r) => {
  rack(g, 1, 5, (s) => {
    for (let k = 0; k < 7; k++) {
      const [x, h] = [-0.39 + k * 0.13, 0.1 + r() * 0.07];
      P(s, 'cyl', x, h / 2, 0.02, 0.09, h, 0.09, any(JARS, r));
      P(s, 'cyl', x, h + 0.02, 0.02, 0.045, 0.05, 0.045, PALE);
    }
  });
  seat(g, 0, 0.85, 0, 0, 'work', false, crew);
});
/** Folded linen, and a basin */
export const linen = piece(0.95, (g, r) => {
  rack(g, 0.9, 3, (s) => {
    for (const x of [-0.26, 0.02, 0.29])
      for (let k = 0; k < 3; k++)
        P(s, 'box', x, 0.04 + k * 0.065, 0, 0.23, 0.055, 0.22, any([SHEET, PALE, '#d5e0e2'], r));
  });
  P(g, 'cyl', 0, 1.42, 0.17, 0.34, 0.1, 0.28, '#c9d6d8');
});
/** Herbs on a line, and more of them in jars below */
export const herbs = piece(0.95, (g, r) => {
  P(g, 'stone', 0, 1.5, 0.22, 0.95, 0.05, 0.06, WOOD);
  for (let k = 0; k < 5; k++) {
    const x = -0.38 + k * 0.19;
    P(g, 'cone', x, 1.3, 0.22, 0.17, 0.34, 0.17, any(DRY, r), Math.PI);
    P(g, 'bud', x, 1.45, 0.22, 0.07, 0.07, 0.07, PALE);
  }
  for (const y of [0.35, 0.75]) {
    P(g, 'stone', 0, y, 0.17, 0.9, 0.05, 0.3, WOOD);
    for (let k = 0; k < 4; k++) pot(g, -0.32 + k * 0.21, y + 0.03, 0.17, 0.15, r);
  }
  for (const e of [-1, 1]) P(g, 'stone', e * 0.45, 0.76, 0.17, 0.05, 1.52, 0.28, DARK);
});
/** A tall cask of staves where something ferments */
export const vat = piece(1.25, (g) => {
  P(g, 'trunk', 0, 0.09, 0.6, 1.02, 0.18, 1.02, DARK);
  P(g, 'cyl', 0, 0.82, 0.6, 1.1, 1.3, 1.1, '#a5764a');
  for (const y of [0.35, 0.85, 1.33]) P(g, 'cyl', 0, y, 0.6, 1.14, 0.06, 1.14, IRON);
  P(g, 'cyl', 0, 1.48, 0.6, 0.98, 0.04, 0.98, '#e9d9a8');
  for (const [x, z] of [
    [-0.2, 0.5],
    [0.15, 0.75],
    [0.2, 0.4],
  ] as const)
    P(g, 'bud', x, 1.5, z, 0.3, 0.09, 0.26, '#fbf3dc');
  P(g, 'cyl', 0, 0.4, 1.2, 0.07, 0.16, 0.07, GOLD, Math.PI / 2);
  seat(g, 0.2, 1.5, 0, 0.6, 'work', false, crew);
});
/** Hams on hooks, and cheeses below */
export const larder = piece(1.2, (g, r) => {
  P(g, 'stone', 0, 1.4, 0.3, 1.2, 0.06, 0.06, DARK);
  for (let k = 0; k < 4; k++) {
    const x = -0.45 + k * 0.3;
    P(g, 'bud', x, 1.12, 0.3, 0.2, 0.36, 0.17, k % 2 ? '#a8553f' : '#c07a5a');
    P(g, 'box', x, 1.34, 0.3, 0.02, 0.12, 0.02, IRON);
  }
  for (const y of [0.3, 0.68]) {
    P(g, 'stone', 0, y, 0.24, 1.15, 0.05, 0.42, WOOD);
    for (let k = 0; k < 3; k++)
      P(g, 'cyl', -0.36 + k * 0.36, y + 0.1, 0.24, 0.3, 0.14, 0.3, any(['#e8c25a', '#d9a441', '#f0d88a'], r));
  }
  for (const e of [-1, 1]) P(g, 'stone', e * 0.58, 0.7, 0.24, 0.05, 1.42, 0.4, DARK);
});
/** Boxes of all sizes, and a coil of rope */
export const cargo = piece(1.3, (g, r) => {
  for (const [x, y, z, s] of [
    [-0.36, 0, 0.36, 0.58],
    [0.28, 0, 0.32, 0.5],
    [-0.3, 0.58, 0.32, 0.42],
    [0.26, 0.5, 0.3, 0.36],
  ] as const) {
    P(g, 'box', x, y + s / 2, z, s, s - 0.02, s, any(['#b08a58', '#a07a4c', '#bd9a68'], r));
    for (const v of [0.1, 0.9]) P(g, 'stone', x, y + v * s, z + s / 2, s, 0.06, 0.03, DARK);
  }
  for (let k = 0; k < 3; k++)
    P(g, 'cyl', 0.45, 0.05 + k * 0.08, 0.82, 0.36 - k * 0.03, 0.07, 0.36 - k * 0.03, '#d2bd8c');
});
/** Spears, swords and a shield */
export const arms = piece(1.1, (g) => {
  P(g, 'stone', 0, 0.12, 0.18, 1.1, 0.16, 0.3, DARK);
  P(g, 'stone', 0, 1, 0.08, 1.1, 0.07, 0.08, WOOD);
  for (let k = 0; k < 3; k++) {
    const x = -0.44 + k * 0.17;
    P(g, 'trunk', x, 0.82, 0.16, 0.04, 1.4, 0.04, WOOD, -0.08);
    P(g, 'cone', x, 1.6, 0.1, 0.1, 0.22, 0.04, STEEL, -0.08);
  }
  for (const x of [0.08, 0.2]) {
    P(g, 'box', x, 0.62, 0.17, 0.05, 0.75, 0.02, STEEL, -0.08);
    P(g, 'box', x, 1.02, 0.14, 0.15, 0.04, 0.05, GOLD, -0.08);
  }
  P(g, 'cyl', 0.42, 1.25, 0.1, 0.5, 0.07, 0.5, '#b5432f', Math.PI / 2);
  P(g, 'bud', 0.42, 1.25, 0.15, 0.16, 0.16, 0.1, GOLD);
  seat(g, 0, 0.95, 0, 0, 'scrub', false, { ...crew, kit: 'brush' });
});
/** What came home from the wood once, with a bow below it */
export const trophy = piece(0.9, (g) => {
  P(g, 'stone', 0, 1.32, 0.05, 0.3, 0.4, 0.05, DARK);
  P(g, 'bud', 0, 1.35, 0.17, 0.2, 0.3, 0.26, '#8a5f42');
  for (const e of [-1, 1]) {
    P(g, 'trunk', e * 0.16, 1.58, 0.15, 0.045, 0.32, 0.045, '#e6d9bc', 0, 0, -e * 0.7);
    P(g, 'trunk', e * 0.28, 1.76, 0.15, 0.04, 0.24, 0.04, '#e6d9bc', 0, 0, e * 0.1);
    P(g, 'trunk', e * 0.2, 0.86, 0.06, 0.045, 0.48, 0.045, '#a5764a', 0, 0, e * 1.25);
  }
  P(g, 'box', 0, 0.79, 0.06, 0.82, 0.012, 0.012, PALE);
  P(g, 'cyl', 0.3, 0.3, 0.2, 0.2, 0.55, 0.2, CASK);
  for (const x of [0.25, 0.31, 0.36]) P(g, 'box', x, 0.66, 0.2, 0.02, 0.3, 0.02, PALE);
});
/** A board to write on, and the one who writes */
export const slate = piece(2, (g) => {
  P(g, 'stone', 0, 0.98, 0.05, 1.8, 0.96, 0.05, WOOD);
  P(g, 'box', 0, 0.98, 0.08, 1.66, 0.82, 0.03, '#3f5a4c');
  for (const [x, y, w] of [
    [-0.5, 1.2, 0.36],
    [-0.42, 1.05, 0.5],
    [0.35, 1.15, 0.22],
    [0.6, 1.15, 0.12],
    [0.45, 0.85, 0.5],
    [-0.5, 0.8, 0.3],
  ] as const)
    P(g, 'box', x, y, 0.1, w, 0.035, 0.012, PALE);
  P(g, 'stone', 0, 0.47, 0.12, 1.7, 0.04, 0.12, WOOD);
  seat(g, 0.75, 0.55, 0.3, 3, 'talk', false, { ...crew, kit: 'stick' });
  seat(g, -0.7, 0.55, -0.4, 0, 'work', false, crew);
});
/** Wheels in all sizes, leaned against the wall */
export const wheels = piece(1.3, (g) => {
  wheel(mul(g, T(-0.3, 0.46, 0.2), RX(-0.2)), 0.44);
  wheel(mul(g, T(0.3, 0.38, 0.36), RX(-0.22)), 0.35);
  wheel(mul(g, T(0.1, 1.3, 0.07)), 0.3);
});
/** Somewhere to sit down for a while */
export const bench = (only: Only = {}, w = 1.2) =>
  piece(w, (g) => {
    P(g, 'stone', 0, 0.3, 0.24, w - 0.05, 0.07, 0.36, WOOD);
    for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) P(g, 'stone', x, 0.14, 0.24, 0.08, 0.28, 0.32, DARK);
    for (const x of w > 1.3 ? [-w / 4, w / 4] : [0]) seat(g, x, 0.26, x, 3, 'sit', false, only);
  });
/** Books, narrow enough to follow a round wall */
export const shelf = piece(0.78, (g, r) => {
  rack(g, 0.76, 4, (s) => {
    for (let k = 0; k < 6; k++)
      P(s, 'box', -0.28 + k * 0.105, 0.11, 0, 0.07, 0.17 + r() * 0.08, 0.2, any(CLOTH, r), 0, 0, k === 5 ? 0.25 : 0);
  });
});

/** Teeth around a wheel of wood that turns something else, lying flat */
export function cog(g: Matrix4, R: number, n = 14) {
  P(g, 'cyl', 0, 0, 0, R * 2, 0.1, R * 2, WOOD);
  P(g, 'cyl', 0, 0.02, 0, R * 1.4, 0.1, R * 1.4, DARK);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832;
    P(g, 'box', Math.sin(a) * R, 0.09, Math.cos(a) * R, 0.07, 0.16, 0.07, '#a5805a', 0, a);
  }
}
/** A post that goes up through a floor, turned by the wind */
export const shaft = (g: Matrix4, high: number) => P(g, 'trunk', 0, high / 2, 0, 0.16, high, 0.16, WOOD);
/** Somebody stands behind a table with this on it */
export function counter(
  g: Matrix4,
  w: number,
  on: (t: Matrix4) => void,
  act: Parameters<typeof seat>[5],
  only: Only = crew,
) {
  table(g, w, on, null);
  seat(g, 0, -0.5, 0, 1, act, false, only);
}
/** Seen from above: a skin with four legs */
export function rug(g: Matrix4, color: string) {
  P(g, 'cyl', 0, 0.012, 0, 1.1, 0.024, 0.72, color);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) P(g, 'cyl', x * 0.48, 0.012, z * 0.34, 0.36, 0.024, 0.2, color, 0, x * z * -0.7);
  P(g, 'bud', 0.68, 0.08, 0, 0.34, 0.16, 0.26, color, 0, 0, 0, 0.85);
}
/** Somebody on a stool with a book */
export function reader(g: Matrix4, x: number, z: number) {
  stool(g, x, 0, z);
  seat(g, x, z, 0, z * 0.4, 'read', false, { ...guest, kit: 'book' });
}
/** The copper that it is all boiled in, on a fire between bricks */
export function copper(g: Matrix4) {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.2832;
    P(g, 'block', Math.sin(a) * 0.36, 0.14, Math.cos(a) * 0.36, 0.26, 0.26, 0.16, BRICK[i % 3]!, 0, a);
  }
  P(g, 'bud', 0, 0.12, 0.38, 0.3, 0.16, 0.2, '#f0954a', 0, 0, 0, 1.6);
  P(g, 'bud', 0, 0.6, 0, 0.84, 0.75, 0.84, '#c77f4c');
  P(g, 'cyl', 0, 0.98, 0, 0.34, 0.2, 0.34, '#d6935c');
  P(g, 'trunk', 0.2, 1.2, -0.1, 0.09, 0.5, 0.09, '#d6935c', 0, 0, -0.8);
  seat(g, -0.75, 0, 0, 0, 'work', false, crew);
}
/** Bones on a stand, to learn from */
export function bones(g: Matrix4) {
  P(g, 'trunk', 0, 0.62, 0, 0.05, 1.24, 0.05, DARK);
  P(g, 'bud', 0, 1.3, 0.02, 0.2, 0.22, 0.2, SHEET);
  for (let k = 0; k < 4; k++) P(g, 'cyl', 0, 1.08 - k * 0.09, 0.02, 0.26 - k * 0.03, 0.035, 0.16, SHEET);
  P(g, 'cyl', 0, 0.68, 0.02, 0.2, 0.09, 0.14, SHEET);
  for (const e of [-1, 1]) {
    P(g, 'trunk', e * 0.17, 0.86, 0.02, 0.035, 0.46, 0.035, SHEET, 0, 0, e * 0.12);
    P(g, 'trunk', e * 0.07, 0.36, 0.02, 0.045, 0.56, 0.045, SHEET);
  }
}
/** The whole world, on a stand */
export function globe(g: Matrix4) {
  P(g, 'trunk', 0, 0.3, 0, 0.07, 0.6, 0.07, DARK);
  P(g, 'bud', 0, 0.78, 0, 0.42, 0.42, 0.42, '#7fb0c4');
  for (const [x, y, z] of [
    [0.1, 0.86, 0.14],
    [-0.12, 0.74, 0.13],
    [0.12, 0.68, -0.1],
  ] as const)
    P(g, 'bud', x, y, z, 0.2, 0.17, 0.12, '#9dbb86');
}
/** A glass to see the stars in, on three legs */
export function telescope(g: Matrix4) {
  for (const a of [0, 2.1, 4.2]) {
    const [s, c] = [Math.sin(a), Math.cos(a)];
    P(g, 'trunk', s * 0.17, 0.42, c * 0.17, 0.05, 0.9, 0.05, DARK, -c * 0.38, 0, s * 0.38);
  }
  const m = mul(g, T(0, 0.95, 0), RX(0.85));
  P(m, 'cyl', 0, 0.3, 0, 0.19, 0.95, 0.19, '#b98a3f');
  P(m, 'cyl', 0, 0.8, 0, 0.25, 0.12, 0.25, GOLD);
  P(m, 'cyl', 0, -0.25, 0, 0.12, 0.2, 0.12, GOLD);
  seat(g, 0, -0.55, 0, 1, 'read', false, crew);
}
/** A desk for a child, with a bench behind it. `z` is away from the teacher. */
export function pupil(g: Matrix4, i: number, r: () => number) {
  P(g, 'stone', 0, 0.45, 0, 0.72, 0.05, 0.34, WOOD);
  for (const e of [-1, 1]) P(g, 'stone', e * 0.3, 0.22, 0, 0.05, 0.44, 0.28, DARK);
  P(g, 'box', 0.1, 0.49, 0, 0.24, 0.02, 0.18, any([PALE, '#8fb0c9', '#d98f7c'], r), 0, 0.2);
  P(g, 'stone', 0, 0.25, 0.36, 0.62, 0.05, 0.2, WOOD);
  for (const e of [-1, 1]) P(g, 'stone', e * 0.24, 0.12, 0.36, 0.05, 0.24, 0.16, DARK);
  seat(g, 0, 0.36, 0, -2, i % 2 ? 'read' : 'sit', false, i % 2 ? { ...guest, kit: 'book' } : guest);
}
/** A small boat upside down on two trestles */
export function dinghy(g: Matrix4) {
  for (const x of [-0.5, 0.5]) {
    P(g, 'stone', x, 0.36, 0, 0.08, 0.08, 0.6, DARK);
    for (const z of [-0.22, 0.22]) P(g, 'stone', x, 0.17, z, 0.07, 0.36, 0.07, DARK);
  }
  for (let k = 0; k < 5; k++) {
    const a = (k - 2) * 0.55,
      [y, z] = [Math.cos(a), Math.sin(a)];
    P(g, 'stone', 0, 0.5 + y * 0.17, z * 0.27, 1.4, 0.05, 0.17, k % 2 ? '#bd7e40' : '#c98a4a', a);
    for (const e of [-1, 1]) P(g, 'bud', e * 0.74, 0.5 + y * 0.1, z * 0.12, 0.34, 0.14, 0.16, '#b5763b');
  }
  P(g, 'stone', 0, 0.72, 0, 1.6, 0.07, 0.07, DARK);
  seat(g, -0.3, -0.65, -0.3, 0, 'craft', false, crew);
  seat(g, 0.4, 0.62, 0.4, 0, 'scrub', false, { ...crew, kit: 'brush' });
}
/** Shelves and the like along the round wall behind: `n` of them, as far as `reach` to each side */
export function around(c: Matrix4, R: number, n: number, reach: number, each: (g: Matrix4, i: number) => void) {
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (n > 1 ? (i / (n - 1) - 0.5) * 2 : 0) * reach;
    each(mul(c, RY(a), T(0, 0, R), RY(Math.PI)), i);
  }
}
