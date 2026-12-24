import { BALLOON, BATH, CAROUSEL, DAIS, FOUNTAIN, HEDGE, HEDGES, MAZE, PAVILION, SKITTLES } from '../core/trades';
import type { Fun } from '../core/types';
import {
  DARK,
  HALF,
  PLANK,
  STONES,
  WOOD,
  bush,
  dome,
  door,
  drum,
  flag,
  gable,
  pole,
  put,
  r,
  ring,
  walls,
  window,
} from './craft';

/** Places that are only for fun. What moves in them is in life/leisure. */
export const RED = '#c4685a',
  BLUE = '#6f94ad',
  GOLD = '#d9a94f',
  GREEN = '#7f9a68',
  CREAM = '#f1e5ca',
  INK = '#4d443d',
  LOGS = ['#8d6545', '#7f5a3e', '#9a7150'],
  SHINGLE = ['#7d6a56', '#6f5d4b', '#8a7762'],
  SLATE = ['#6d7a80', '#5f6b72', '#7c898e'],
  CLAY = ['#b3573f', '#a34c37', '#c2664b'],
  TURF = ['#7f9a4c', '#8fa957', '#728c44'],
  COPPER = ['#6fa79a', '#7fb5a6', '#5f978b'],
  POOL = '#6fb4c0';
/** Draws it in its own frame, on level ground at 0. That is `foot` over the sea, and `up` is the ground elsewhere. */
export type Draw = (up: (u: number, v: number) => number, f: Fun, foot: number) => void;

/** Something to sit on, looking the way `a` points */
function bench(x: number, z: number, a: number, long = 1.2) {
  put('stone', x, 0.26, z, long, 0.07, 0.36, PLANK, 0, a);
  for (const e of [-1, 1])
    put(
      'block',
      x + Math.cos(a) * e * long * 0.38,
      0.12,
      z - Math.sin(a) * e * long * 0.38,
      0.18,
      0.26,
      0.32,
      STONES[1]!,
      0,
      a,
    );
}

export const PLACES: Record<number, Draw> = {
  [CAROUSEL]() {
    put('cyl', 0, 0.12, 0, 5.5, 0.16, 5.5, RED);
    put('cyl', 0, 0.17, 0, 5.2, 0.26, 5.2, PLANK[0]!);
    // a pillar of painted panels and small mirrors
    put('cyl', 0, 1.6, 0, 1.1, 2.8, 1.1, CREAM);
    ring(8, 0.55, (x, z, a, i) => {
      put('box', x, 1.6, z, 0.3, 2.5, 0.06, i % 2 ? GOLD : BLUE, 0, a);
      put('glass', x * 1.06, 1.75, z * 1.06, 0.18, 0.6, 0.05, 0, 0, a);
    });
    const line = [
      [2.85, 0],
      [0.3, 1.7],
    ] as const;
    dome(
      0,
      0,
      2.9,
      line,
      [
        ['#c4685a', '#b85c4e'],
        ['#f1e5ca', '#f6ecd6'],
      ],
      { strips: 16, wide: 0.36 },
    );
    put('cyl', 0, 2.88, 0, 5.75, 0.12, 5.75, GOLD);
    ring(24, 2.82, (x, z, a, i) => {
      put('cone', x, 2.66, z, 0.7, 0.42, 0.06, i % 2 ? GOLD : BLUE, Math.PI, -a);
      if (i % 2) put('glass', x * 1.02, 2.9, z * 1.02, 0.09, 0.09, 0.09, 0);
    });
    put('bud', 0, 4.75, 0, 0.4, 0.4, 0.4, GOLD);
    flag(0, 4.8, 0, BLUE, 1);
  },

  [FOUNTAIN]() {
    const S = ['#d9ceb4', '#cfc3a6', '#e3d9c1'];
    put('cyl', 0, 0.03, 0, 7, 0.08, 7, '#b9ab92');
    for (let R = 1; R < 5; R++) {
      const q = 1.6 + R * 0.38;
      ring(Math.round(q * 13), q, (x, z, a) => put('block', x, 0.06, z, 0.44, 0.1, 0.34, STONES, 0, a));
    }
    drum(0, 0, 0, 0.6, 1.7, 1.75, S);
    put('cyl', 0, 0.56, 0, 3.3, 0.12, 3.3, POOL);
    put('cyl', 0, 0.9, 0, 0.5, 1.4, 0.5, S[0]!);
    put('cone', 0, 1.55, 0, 2, 0.55, 2, S[0]!, Math.PI);
    put('cyl', 0, 1.84, 0, 2.05, 0.12, 2.05, S[2]!);
    put('cyl', 0, 1.9, 0, 1.85, 0.05, 1.85, POOL);
    put('cyl', 0, 2.2, 0, 0.3, 0.8, 0.3, S[0]!);
    put('cone', 0, 2.6, 0, 1, 0.35, 1, S[0]!, Math.PI);
    put('cyl', 0, 2.79, 0, 0.92, 0.05, 0.92, POOL);
    // a goose on top, and water that falls
    const G = '#b98a3f';
    put('bud', 0, 3.1, 0, 0.32, 0.4, 0.55, G);
    pole([0, 3.2, 0.15], [0, 3.7, 0.25], 0.12, G);
    put('bud', 0, 3.75, 0.32, 0.17, 0.17, 0.28, G);
    ring(16, 1, (x, z) => {
      for (const [R, y, q] of [
        [1.05, 1.75, 0.3],
        [1.15, 1.35, 0.4],
        [1.22, 0.9, 0.5],
      ] as const)
        put('bud', x * R, y, z * R, 0.09, q, 0.09, '#cfe8ea');
    });
    ring(4, 3.1, (x, z, a) => bench(x, z, a), 0.8);
  },

  [PAVILION]() {
    const W = '#f4ecdb';
    drum(0, 0, 0, 0.6, 2.3, 2.3, STONES);
    put('cyl', 0, DAIS - 0.05, 0, 4.7, 0.1, 4.7, PLANK[0]!);
    ring(
      8,
      2,
      (x, z, a, i) => {
        put('cyl', x, 1.8, z, 0.15, 2.4, 0.15, W);
        const b = a + HALF / 4,
          at = (u: number): [number, number] => [
            Math.sin(b) * 1.86 + Math.cos(b) * u,
            Math.cos(b) * 1.86 - Math.sin(b) * u,
          ],
          [p, q] = at(0);
        // a railing all around but for the way in
        if (i !== 7) {
          put('stone', p, 1.25, q, 1.5, 0.07, 0.07, W, 0, b);
          for (let j = -3; j < 4; j++) {
            const [m, n] = at(j * 0.2);
            put('stone', m, 0.95, n, 0.05, 0.6, 0.05, W, 0, b);
          }
        }
        put('stone', p, 2.82, q, 1.6, 0.3, 0.06, W, 0, b);
        put('glass', p, 2.45, q, 0.2, 0.26, 0.2, 0);
      },
      HALF / 4,
    );
    dome(
      0,
      0,
      2.95,
      [
        [2.6, 0],
        [2.0, 0.35],
        [1.5, 0.85],
        [0.95, 1.05],
        [0.75, 1.5],
        [0.3, 1.95],
        [0.05, 2.5],
      ],
      ['#7a86b8', '#6c78aa', '#8893c2'],
      { wide: 0.3 },
    );
    put('bud', 0, 5.6, 0, 0.24, 0.24, 0.24, GOLD);
    for (let i = 0; i < 3; i++) put('block', 0, 0.1 + i * 0.17, 3 - i * 0.28, 1.4, 0.2, 0.4, STONES[2]!);
    for (let i = 0; i < 14; i++) {
      const a = 0.5 + i * 0.4;
      bush(Math.sin(a) * 2.7, Math.cos(a) * 2.7, 0.5, ['#6f9440', '#7da04c']);
      put('bud', Math.sin(a) * 2.8, 0.45, Math.cos(a) * 2.8, 0.2, 0.2, 0.2, ['#e8a9b6', '#f5efe4', '#b9a4d6']);
    }
  },

  [SKITTLES]() {
    put('box', 0, 0.06, 0, 2, 0.12, 9, WOOD);
    for (let i = 0; i < 6; i++) put('stone', -0.7 + i * 0.28, 0.14, 0, 0.27, 0.06, 8.8, PLANK);
    for (const e of [-1, 1]) put('trunk', e * 1.05, 0.22, 0, 0.24, 9, 0.24, WOOD, HALF);
    // a roof over the pins, open towards those who play
    for (const x of [-1.5, 1.5]) for (const z of [-4.6, -2.6]) pole([x, 0, z], [x, 2.4, z], 0.17, DARK);
    gable(0, -3.6, 3.2, 2.2, 2.4, 0.9, ['#6f8f5a', '#62824f', '#7d9d66'], { along: 'z' });
    put('box', 0, 0.9, -4.7, 3, 1.5, 0.12, '#a8855d');
    for (let i = 0; i < 12; i++)
      put(
        'cone',
        -1.5 + i * 0.27,
        2.3 - Math.sin((i / 11) * Math.PI) * 0.25,
        -2.45,
        0.2,
        0.26,
        0.04,
        [RED, GOLD, BLUE, GREEN][i % 4]!,
        Math.PI,
      );
    // more balls on their rack, a board to count on and benches for those who wait
    put('box', 1.7, 0.5, 2.8, 0.55, 0.1, 1.5, WOOD);
    for (const z of [2.2, 3.4]) put('box', 1.7, 0.25, z, 0.45, 0.5, 0.1, DARK);
    [RED, BLUE, DARK].forEach((c, i) => put('bud', 1.7, 0.75, 2.4 + i * 0.42, 0.38, 0.38, 0.38, c));
    for (const z of [0.65, 2.65]) bench(-2.3, z, HALF, 1.3);
    pole([2.4, 0, -1], [2.4, 2, -1], 0.1, WOOD);
    put('box', 2.4, 1.6, -0.93, 0.9, 0.7, 0.06, '#3f5a4c');
    for (let i = 0; i < 4; i++) put('box', 2.15 + i * 0.13, 1.62, -0.88, 0.03, 0.3, 0.02, CREAM);
  },

  [BALLOON]() {
    for (const [x, z] of [
      [-3, 2],
      [3, 2.2],
      [2.4, -2.6],
      [-2.6, -2.4],
    ] as const) {
      pole([x, 0, z], [x * 1.05, 0.6, z * 1.05], 0.12, WOOD);
      put('cyl', x, 0.16, z, 0.5, 0.12, 0.5, '#d2bd8c');
    }
    // where it stands, with a step up and a ring of white stones around it
    put('cyl', 0, 0.12, 0, 1.9, 0.24, 1.9, PLANK[0]!);
    put('cyl', 0, 0.06, 0, 2.4, 0.12, 2.4, PLANK[1]!);
    ring(20, 3.6, (x, z, a) => put('block', x, 0.06, z, 0.5, 0.14, 0.3, '#efe6d3', 0, a));
    // which way the wind blows
    pole([3.6, 0, -0.8], [3.6, 2.8, -0.8], 0.1, WOOD);
    put('cone', 4.1, 2.6, -0.8, 0.42, 1.1, 0.42, RED, 0, 0, -HALF);
    for (const [x, z] of [
      [-2, -1.2],
      [-1.6, -1.6],
      [1.8, -1.5],
    ] as const)
      put('bud', x, 0.18, z, 0.4, 0.42, 0.36, '#d8c39a', 0, r() * 3);
  },

  [MAZE]() {
    const c = ['#5f8240', '#567a3b', '#688c46'];
    HEDGES.forEach((l, j) =>
      [...l].forEach((w, i) => {
        const [x, z] = [(i - 5) * HEDGE, (j - 5) * HEDGE];
        if (w !== '#') return put('box', x, 0.02, z, 0.74, 0.05, 0.74, '#d9c79c');
        put('box', x, 0.5, z, 0.7, 1, 0.7, c);
        for (let n = 0; n < 2; n++)
          put('leaf', x + (r() - 0.5) * 0.3, 0.92 + r() * 0.12, z + (r() - 0.5) * 0.3, 0.66, 0.4, 0.66, c, 0, r() * 6);
      }),
    );
    for (const [i, j] of [
      [0, 0],
      [10, 0],
      [0, 10],
      [10, 10],
      [4, 10],
      [6, 10],
    ] as const) {
      const [x, z] = [(i - 5) * HEDGE, (j - 5) * HEDGE];
      put('leaf', x, 1.55, z, 1, 1, 1, c[0]!);
      put('leaf', x, 2.25, z, 0.55, 0.6, 0.55, c[2]!);
    }
    // a golden ball on a pillar, for whoever finds the way
    put('cyl', -0.3, 0.9, -0.3, 0.3, 1.8, 0.3, '#d9ceb4');
    put('bud', -0.3, 2.05, -0.3, 0.5, 0.5, 0.5, GOLD);
  },

  [BATH]() {
    const T = ['#5fa3a8', '#6fb1b3', '#4f9298'],
      W = ['#ead9bd', '#e2cfae', '#f1e3ca'];
    walls(-0.6, -1.2, 5.6, 3, 0, 2, 'stone', W);
    put('box', -0.6, 2.05, -1.2, 5.9, 0.18, 3.3, '#f4ead4');
    for (const [x, R] of [
      [-2.6, 0.62],
      [-0.6, 1.2],
      [1.4, 0.62],
    ] as const) {
      drum(x, -1.2, 2.1, 0.35, R, R, W);
      const line = [
        [R * 1.05, 0],
        [R * 0.95, R * 0.45],
        [R * 0.6, R * 0.85],
        [0.06, R * 1.05],
      ] as const;
      dome(x, -1.2, 2.45, line, T, { wide: 0.28 });
      put('bud', x, 2.6 + R * 1.05, -1.2, 0.2, 0.26, 0.2, GOLD);
    }
    door(-0.6, 0, 0.32, 0.9, 1.5, '#4f9298', 0, RED);
    for (const x of [-2.4, 1.2]) window(x, 1.3, 0.34, 0.5, 0.7, 0, RED);
    // the warm pool outside, with tiles around it
    for (const e of [-1, 1]) {
      put('stone', 0, 0.12, 2.9 + e * 1.27, 5.1, 0.28, 0.36, W);
      put('stone', e * 2.4, 0.12, 2.9, 0.36, 0.28, 2.2, W);
    }
    put('box', 0, 0.06, 2.9, 4.6, 0.24, 2.3, '#58b0b4');
    for (let i = 0; i < 26; i++)
      put('box', -2.4 + (i >> 1) * 0.4, 0.27, 2.9 + (i % 2 ? 1 : -1) * 1.27, 0.2, 0.05, 0.2, T[i % 3]!, 0, HALF / 2);
    for (const e of [-1, 1]) {
      put('cyl', e * 3.1, 0.25, 4.4, 0.5, 0.5, 0.5, '#b0705a');
      bush(e * 3.1, 4.4, 0.8, '#6f9440', 0.4);
    }
    for (const x of [2.7, 3.9]) pole([x, 0, 0.6], [x, 1.5, 0.6], 0.08, WOOD);
    pole([2.7, 1.45, 0.6], [3.9, 1.45, 0.6], 0.06, WOOD);
    [CREAM, RED, BLUE].forEach((c, i) => put('box', 2.92 + i * 0.38, 1.05, 0.6, 0.32, 0.8, 0.05, c));
  },
};
