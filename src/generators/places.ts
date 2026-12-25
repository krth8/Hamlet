import { gradeOf } from '../core/fun';
import {
  BASIN,
  BALLOON,
  BATH,
  CAROUSEL,
  DAIS,
  FOUNTAIN,
  HEDGE,
  HEDGES,
  MAZE,
  PAVILION,
  SKITTLES,
  STOP,
  gridOf,
} from '../core/trades';
import { ALLEYS, longer } from '../core/plots';
import { sizeIn } from '../core/size';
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
  nth,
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
  [CAROUSEL](_, f) {
    const g = gradeOf(f),
      R = 2.75 + g,
      // the larger ones are higher too
      up = g * 0.25,
      top = 2.85 + up;
    put('cyl', 0, 0.12, 0, R * 2, 0.16, R * 2, RED);
    put('cyl', 0, 0.17, 0, R * 2 - 0.3, 0.26, R * 2 - 0.3, PLANK[0]!);
    // a pillar of painted panels and small mirrors
    put('cyl', 0, 1.6 + up / 2, 0, 1.1, 2.8 + up, 1.1, CREAM);
    ring(8, 0.55, (x, z, a, i) => {
      put('box', x, 1.6 + up / 2, z, 0.3, 2.5 + up, 0.06, i % 2 ? GOLD : BLUE, 0, a);
      put('glass', x * 1.06, 1.75, z * 1.06, 0.18, 0.6, 0.05, 0, 0, a);
    });
    const line = g
      ? ([
          [R + 0.1, 0],
          [R * 0.55, 0.85 + up],
          [0.3, 1.7 + up * 2.4],
        ] as const)
      : ([
          [2.85, 0],
          [0.3, 1.7],
        ] as const);
    dome(
      0,
      0,
      top + 0.05,
      line,
      [
        ['#c4685a', '#b85c4e'],
        ['#f1e5ca', '#f6ecd6'],
      ],
      { strips: 16 + 4 * g, wide: 0.36 },
    );
    put('cyl', 0, top + 0.03, 0, R * 2 + 0.25, 0.12, R * 2 + 0.25, GOLD);
    ring(24 + 8 * g, R + 0.07, (x, z, a, i) => {
      put('cone', x, top - 0.19, z, 0.7, 0.42, 0.06, i % 2 ? GOLD : BLUE, Math.PI, -a);
      if (i % 2) put('glass', x * 1.02, top + 0.05, z * 1.02, 0.09, 0.09, 0.09, 0);
    });
    // posts between the rings of horses hold the roof of a wide one
    for (let k = 0; k < g; k++)
      ring(6 + 2 * k, 2.45 + k, (x, z) => {
        put('cyl', x, (top + 0.3) / 2, z, 0.1, top - 0.3, 0.1, GOLD);
        put('bud', x, 1.9, z, 0.17, 0.24, 0.17, RED);
      });
    const tip = top + 0.05 + line[line.length - 1]![1];
    put('bud', 0, tip + 0.15, 0, 0.4, 0.4, 0.4, GOLD);
    flag(0, tip + 0.2, 0, BLUE, 1);
  },

  [FOUNTAIN](_, f) {
    const S = ['#d9ceb4', '#cfc3a6', '#e3d9c1'],
      g = gradeOf(f),
      B = BASIN.r(g),
      out = BASIN.bench(g);
    put('cyl', 0, 0.03, 0, out * 2 + 0.8, 0.08, out * 2 + 0.8, '#b9ab92');
    for (let R = 1; R < 5 + g; R++) {
      const q = B - 0.15 + R * 0.38;
      ring(Math.round(q * 13), q, (x, z, a) => put('block', x, 0.06, z, 0.44, 0.1, 0.34, STONES, 0, a));
    }
    drum(0, 0, 0, 0.6, B - 0.05, B, S);
    put('cyl', 0, 0.56, 0, B * 2 - 0.2, 0.12, B * 2 - 0.2, POOL);
    // one bowl over the other, and the largest has three
    const up = g * 0.55;
    if (g) {
      put('cyl', 0, 0.75, 0, 0.9, 0.9, 0.9, S[1]!);
      put('cone', 0, 1.3, 0, 2.2 + g * 0.7, 0.6, 2.2 + g * 0.7, S[1]!, Math.PI);
      put('cyl', 0, 1.6, 0, 2.25 + g * 0.7, 0.12, 2.25 + g * 0.7, S[2]!);
      put('cyl', 0, 1.65, 0, 2.05 + g * 0.7, 0.05, 2.05 + g * 0.7, POOL);
    }
    put('cyl', 0, 0.9 + up, 0, 0.5, 1.4 + (g ? 0.4 : 0), 0.5, S[0]!);
    put('cone', 0, 1.55 + up, 0, 2, 0.55, 2, S[0]!, Math.PI);
    put('cyl', 0, 1.84 + up, 0, 2.05, 0.12, 2.05, S[2]!);
    put('cyl', 0, 1.9 + up, 0, 1.85, 0.05, 1.85, POOL);
    put('cyl', 0, 2.2 + up, 0, 0.3, 0.8, 0.3, S[0]!);
    put('cone', 0, 2.6 + up, 0, 1, 0.35, 1, S[0]!, Math.PI);
    put('cyl', 0, 2.79 + up, 0, 0.92, 0.05, 0.92, POOL);
    // a goose on top, and water that falls
    const G = '#b98a3f';
    const goose = (x: number, y: number, z: number, k: number) => {
      put('bud', x, y, z, 0.32 * k, 0.4 * k, 0.55 * k, G);
      pole([x, y + 0.1 * k, z + 0.15 * k], [x, y + 0.6 * k, z + 0.25 * k], 0.12 * k, G);
      put('bud', x, y + 0.65 * k, z + 0.32 * k, 0.17 * k, 0.17 * k, 0.28 * k, G);
    };
    goose(0, 3.1 + up, 0, 1);
    ring(16, 1, (x, z) => {
      for (const [R, y, q] of [
        [1.05, 1.75, 0.3],
        [1.15, 1.35, 0.4],
        [1.22, 0.9, 0.5],
      ] as const)
        if (!g || y > 1.3) put('bud', x * R, y + up, z * R, 0.09, q, 0.09, '#cfe8ea');
    });
    if (g)
      ring(20 + 4 * g, 1.2 + g * 0.35, (x, z) => {
        for (const [R, y] of [
          [1.02, 1.4],
          [1.07, 1.05],
          [1.1, 0.75],
        ] as const)
          put('bud', x * R, y, z * R, 0.09, 0.38, 0.09, '#cfe8ea');
      });
    // goslings around the edge, and trees in tubs between the benches
    if (g > 1) {
      ring(4, B - 0.05, (x, z) => goose(x, 0.78, z, 0.6), 0.6);
      ring(
        4,
        out + 0.05,
        (x, z) => {
          put('cyl', x, 0.25, z, 0.55, 0.45, 0.55, '#b0705a');
          put('trunk', x, 0.7, z, 0.09, 0.6, 0.09, WOOD);
          put('leaf', x, 1.2, z, 0.75, 0.75, 0.75, '#6f9440');
        },
        0.8 + HALF / 4,
      );
    }
    // where life/leisure has people sit down
    ring(4 + 2 * g, out, (x, z, a) => bench(x, z, a), 0.8);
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

  // where one waits for the coach: a bench out of the rain, and a sign with a wheel that is seen from afar
  [STOP]() {
    const PAINT = ['#5f8299', '#b5533f', '#7a8f4c'][nth]!;
    put('box', 0, 0.05, -0.2, 2.9, 0.1, 1.7, STONES[2]!);
    for (const x of [-1.25, 1.25]) {
      pole([x, 0, -0.85], [x, 2.1, -0.85], 0.13, WOOD);
      pole([x, 0, 0.35], [x, 2.1, 0.35], 0.13, WOOD);
      pole([x, 2.05, -0.85], [x, 2.05, 0.35], 0.1, WOOD);
      put('stone', x, 0.75, -0.55, 0.05, 1, 0.5, PAINT);
    }
    for (let i = 0; i < 9; i++) put('stone', -1.12 + i * 0.28, 0.95, -0.85, 0.26, 1.5, 0.05, PAINT);
    put('stone', 0, 1.74, -0.85, 2.5, 0.07, 0.09, CREAM);
    gable(0, -0.25, 2.7, 1.5, 2.1, 0.62, [SHINGLE, CLAY, SLATE][nth]!, { eave: 0.22, end: 0.14, size: 0.3 });
    bench(0, -0.5, 0, 2.1);
    // the sign out by the road
    pole([1.5, 0, 1.05], [1.5, 2.6, 1.05], 0.11, DARK);
    put('bud', 1.5, 2.66, 1.05, 0.16, 0.16, 0.16, GOLD);
    put('cyl', 1.5, 2.12, 1.05, 0.72, 0.07, 0.72, PAINT, HALF);
    put('cyl', 1.5, 2.12, 1.05, 0.5, 0.1, 0.5, CREAM, HALF);
    for (let i = 0; i < 3; i++) put('stone', 1.5, 2.12, 1.05, 0.5, 0.05, 0.13, GOLD, 0, 0, (i * Math.PI) / 3);
    put('cyl', 1.5, 2.12, 1.05, 0.14, 0.16, 0.14, GOLD, HALF);
    // flowers in a tub, and a lantern under the roof
    put('cyl', -1.5, 0.2, 0.75, 0.42, 0.4, 0.42, WOOD);
    bush(-1.5, 0.75, 0.32, ['#6f9440', '#7da04c'], 0.4);
    put('glass', 0, 1.88, 0.3, 0.18, 0.24, 0.18, 0);
  },

  [SKITTLES](_, f) {
    // how much further away each end is
    const e = longer(sizeIn(ALLEYS, f)[1]),
      L = 9 + 2 * e;
    put('box', 0, 0.06, 0, 2, 0.12, L, WOOD);
    for (let i = 0; i < 6; i++) put('stone', -0.7 + i * 0.28, 0.14, 0, 0.27, 0.06, L - 0.2, PLANK);
    for (const q of [-1, 1]) put('trunk', q * 1.05, 0.22, 0, 0.24, L, 0.24, WOOD, HALF);
    // a roof over the pins, open towards those who play
    for (const x of [-1.5, 1.5]) for (const z of [-4.6 - e, -2.6 - e]) pole([x, 0, z], [x, 2.4, z], 0.17, DARK);
    gable(0, -3.6 - e, 3.2, 2.2, 2.4, 0.9, [['#6f8f5a', '#62824f', '#7d9d66'], CLAY, SLATE][nth]!, { along: 'z' });
    put('box', 0, 0.9, -4.7 - e, 3, 1.5, 0.12, '#a8855d');
    for (let i = 0; i < 12; i++)
      put(
        'cone',
        -1.5 + i * 0.27,
        2.3 - Math.sin((i / 11) * Math.PI) * 0.25,
        -2.45 - e,
        0.2,
        0.26,
        0.04,
        [RED, GOLD, BLUE, GREEN][i % 4]!,
        Math.PI,
      );
    // more balls on their rack, a board to count on and benches for those who wait
    put('box', 1.7, 0.5, 2.8 + e, 0.55, 0.1, 1.5, WOOD);
    for (const z of [2.2 + e, 3.4 + e]) put('box', 1.7, 0.25, z, 0.45, 0.5, 0.1, DARK);
    [RED, BLUE, DARK].forEach((c, i) => put('bud', 1.7, 0.75, 2.4 + e + i * 0.42, 0.38, 0.38, 0.38, c));
    for (const z of [0.65 + e, 2.65 + e]) bench(-2.3, z, HALF, 1.3);
    pole([2.4, 0, -1 - e], [2.4, 2, -1 - e], 0.1, WOOD);
    put('box', 2.4, 1.6, -0.93 - e, 0.9, 0.7, 0.06, '#3f5a4c');
    for (let i = 0; i < 4; i++) put('box', 2.15 + i * 0.13, 1.62, -0.88 - e, 0.03, 0.3, 0.02, CREAM);
  },

  [BALLOON](_, f) {
    const { wide, deep } = gridOf(f)!;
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
    // the ring is as wide and deep as there is room for
    const [p, q] = [Math.min(8, wide / 2 - 0.7), Math.min(8, deep / 2 - 0.7)];
    ring(Math.round((p + q) * 2.8), 1, (x, z) =>
      put('block', x * p, 0.06, z * q, 0.5, 0.14, 0.3, '#efe6d3', 0, Math.atan2(x / p, z / q)),
    );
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
