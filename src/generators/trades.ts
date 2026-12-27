import { from, planks, slipAt, gradeOf } from '../core/fun';
import { N, W, flow, gx, samp } from '../core/grid';
import type { Fun, Pt } from '../core/types';
import {
  BARRACKS,
  BEACON,
  BOATYARD,
  BREWERY,
  CARTWRIGHT,
  CHARCOAL,
  DOCTOR,
  HARBOUR,
  HERBS,
  HOSPITAL,
  HUNTER,
  LIBRARY,
  LOFT,
  LOOKOUT,
  MARKET,
  MINE,
  QUAY,
  SCHOOL,
  SLIPS,
  SMELTER,
  STOREHOUSE,
  WAREHOUSES,
  WATERMILL,
  WINDMILL,
  WING,
  FURNACES,
  KILNS,
} from '../core/trades';
import {
  BREW,
  DRILL,
  GARDEN,
  SQUARE,
  WARDS,
  YARD,
  brewIn,
  drillIn,
  gardenIn,
  marketIn,
  schoolIn,
  wardsIn,
} from '../core/plots';
import { sizeIn } from '../core/size';
import {
  DARK,
  HALF,
  PLANK,
  STONES,
  WOOD,
  any,
  barrel,
  bed,
  bush,
  chimney,
  crate,
  disc,
  dome,
  door,
  drum,
  fence,
  flag,
  gable,
  heap,
  ladder,
  pole,
  put,
  r,
  ring,
  sack,
  sails,
  walls,
  window,
  apart,
  nth,
} from './craft';
import { BURNS, EMBERS } from './parts';
import { BLUE, CLAY, COPPER, CREAM, GOLD, GREEN, INK, LOGS, RED, SHINGLE, SLATE, TURF, type Draw } from './places';

/** Buildings with people of their own, see life/trades. Each has an outline, a roof and a sign that no other has. */
const WHITE = ['#efe6d3', '#f4ecdb', '#e6dcc6'],
  SAGE = ['#8fa88f', '#9db59b', '#819a82'],
  SOOT = ['#6e6660', '#7b726a', '#5f5852'],
  ORE = ['#a5573a', '#8e4a34', '#b8683f'],
  ROCK = ['#8f867b', '#7d756c', '#9c9285'],
  ROPE = '#d2bd8c',
  PALE = '#f2ead9',
  WATER = '#7fb6c4';

/** A shield, red or gold, with a boss of iron */
function shield(x: number, y: number, z: number, color: string) {
  disc(x, y, z, 0.78, 0.1, color);
  disc(x, y, z + 0.05, 0.5, 0.1, CREAM);
  put('bud', x, y, z + 0.12, 0.2, 0.2, 0.14, '#8f979c');
}
/** A wheel for a cart, standing on its rim. `a` is the way it looks, and `lean` how far back it leans. */
function cartwheel(x: number, y: number, z: number, R: number, a = 0, lean = 0) {
  const at = (t: number, q: number): [number, number, number] => {
      const [u, v] = [Math.cos(t) * q, Math.sin(t) * q * Math.cos(lean)],
        o = -Math.sin(t) * q * Math.sin(lean);
      return [x + Math.cos(a) * u + Math.sin(a) * o, y + v, z - Math.sin(a) * u + Math.cos(a) * o];
    },
    n = 12;
  for (let i = 0; i < n; i++) {
    pole(at((i / n) * 6.2832, R), at(((i + 1) / n) * 6.2832, R), 0.12, DARK);
    if (i % 2) pole(at((i / n) * 6.2832, 0.05), at((i / n) * 6.2832, R), 0.07, '#a5805a');
  }
  put('bud', x, y, z, 0.24, 0.24, 0.24, INK);
}

/** Which way the water runs past the wheel of a mill: 1 if it goes the way the house looks, and else -1 */
function streams(f: Fun) {
  const [x, z] = from(f, 3.05, 0.3),
    c = Math.round(gx(z)) * N + Math.round(gx(x));
  return flow[c * 2]! * Math.sin(f.a) + flow[c * 2 + 1]! * Math.cos(f.a) < 0 ? -1 : 1;
}

/** What fills the room that is left over between mills and storehouses: sheaves, and goods on their way in */
export const SPARE: Record<number, (x: number, z: number, n: number) => void> = {
  [WINDMILL](x, z) {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + r();
      pole(
        [x + Math.sin(a) * 0.3, 0, z + Math.cos(a) * 0.3],
        [x + Math.sin(a) * 0.06, 0.85, z + Math.cos(a) * 0.06],
        0.2,
        ['#dcbd74', '#cfae64'],
      );
    }
    put('cone', x, 0.95, z, 0.5, 0.35, 0.5, '#e6cc8a', Math.PI);
    put('cyl', x, 0.62, z, 0.36, 0.06, 0.36, '#b08a4c');
  },
  [STOREHOUSE](x, z, n) {
    if (n % 3 === 0) {
      crate(x, 0, z, 0.7);
      crate(x + 0.05, 0.62, z, 0.5, '#a07a4c');
    } else if (n % 3 === 1) {
      barrel(x, 0, z);
      barrel(x + 0.45, 0, z + 0.15);
    } else {
      sack(x, 0, z);
      sack(x - 0.38, 0, z + 0.1, '#cdb488');
      sack(x - 0.15, 0.32, z + 0.05);
    }
  },
};

function hopscotch(x: number, z: number) {
  for (let i = 0; i < 6; i++)
    put('box', x, 0.04, z + i * 0.36, i % 3 === 1 ? 0.8 : 0.4, 0.03, 0.32, i % 2 ? CREAM : '#e8a9b6');
}

export const TRADESMEN: Record<number, Draw> = {
  // white and tall, to be seen from everywhere
  [WINDMILL]() {
    drum(0, 0, 0, 1, 2.05, 1.9, STONES);
    drum(0, 0, 1, 4.4, 1.85, 1.25, WHITE, '#efe6d3');
    ring(20, 2.05, (x, z, a, i) => put('stone', x, 1.95 + (i % 2) * 0.012, z, 0.78, 0.12, 0.96, PLANK, 0, a));
    ring(16, 2.4, (x, z, a, i) => {
      put('stone', x, 2.3, z, 0.08, 0.7, 0.08, WOOD);
      put('stone', x, 2.65, z, 0.98, 0.07, 0.08, WOOD, 0, a);
      if (i % 2) pole([x * 0.95, 1.9, z * 0.95], [x * 0.78, 1.1, z * 0.78], 0.1, WOOD);
    });
    const line = [
      [1.55, 0],
      [1.4, 0.55],
      [0.95, 1.15],
      [0.08, 1.55],
    ] as const;
    dome(0, 0, 5.3, line, [['#4f6f8a', '#5b7d99', '#466279'], CLAY, COPPER][nth]!);
    put('bud', 0, 6.95, 0, 0.3, 0.3, 0.3, GOLD);
    sails(0.55, 5.35, 1.95, 3.3, 0.28);
    door(0, 0, 1.98, 0.75, 1.4, BLUE);
    window(0, 3.7, 1.46, 0.36, 0.5);
    for (const e of [-1, 1]) window(e * 1.53, 3.4, 0, 0.36, 0.5, e * HALF);
    sack(1.3, 0, 2.1);
    sack(1.7, 0, 1.8, '#cdb488');
  },

  // low and heavy, all wheel
  [WATERMILL](up, f, foot) {
    walls(-0.6, 0, 5, 3.4, 0, 2, 'stone', STONES);
    // it goes down to the water on that side
    walls(1.2, 0, 1.4, 3.4, -1.1, 1.1, 'stone', STONES);
    gable(-0.6, 0, 5, 3.4, 2, 1.9, SLATE, { wall: ['#a78560', '#b08f69'] });
    door(-1.8, 0, 1.72, 1, 1.5, '#7c5a3c');
    window(-0.2, 1.2, 1.72);
    window(1, 1.2, 1.72);
    window(1.95, 2.6, 0.6, 0.5, 0.6, HALF);
    // it stands in the brook, which drags its foot along
    const way = streams(f);
    put('wheel', 3.05, 1.35, 0.3, 2, 2, 0.95, '#7a5636', 0, HALF * way);
    pole([1.7, 1.35, 0.3], [3.85, 1.35, 0.3], 0.24, DARK);
    for (const e of [-1, 1]) pole([3.8, up(3.8, 0.3 + e * 0.8) - 0.3, 0.3 + e * 0.8], [3.8, 1.4, 0.3], 0.16, DARK);
    const top = Math.max(up(3.05, 0.3), samp(W, ...from(f, 3.05, 0.3)) - foot);
    for (let i = 0; i < 16; i++) {
      const s = 0.12 + r() * 0.18;
      put('bud', 2.6 + r() * 0.9, top + 0.02, 0.3 + way * (0.7 + r() * 0.8), s * 1.4, s * 0.5, s * 1.8, '#e6f2f0');
    }
    sack(-3.5, 0, 2);
    sack(-3.2, 0, 2.45);
    sack(-2.9, 0, 2.05, '#cdb488');
    // a millstone that is worn out
    put('cyl', 0.6, 0.5, 2.05, 1.1, 0.22, 1.1, '#a99a83', HALF - 0.2);
    put('cyl', 0.6, 0.52, 2.13, 0.24, 0.22, 0.24, INK, HALF - 0.2);
  },

  // on staddle stones, and wider above than below
  [STOREHOUSE]() {
    for (const x of [-1.2, 1.2])
      for (const z of [-1, 1]) {
        put('cone', x, 0.42, z, 0.62, 0.9, 0.62, STONES[1]!);
        put('cyl', x, 0.86, z, 0.86, 0.14, 0.86, STONES[2]!);
      }
    put('stone', 0, 1.02, 0, 3.1, 0.2, 2.7, DARK);
    walls(0, 0, 2.7, 2.3, 1.1, 1.6, 'log', LOGS);
    put('stone', 0, 2.8, 0, 3.9, 0.2, 3.5, DARK);
    walls(0, 0, 3.6, 3.2, 2.9, 1.5, 'plank', ['#a5714a', '#97653f', '#b17d55']);
    gable(0, 0, 3.6, 3.2, 4.4, 1.35, TURF, { eave: 0.4, end: 0.4, wall: LOGS, turf: true });
    door(0, 1.1, 1.2, 0.7, 1.25, [RED, BLUE, GOLD][nth]!);
    for (const x of [-1.1, 0, 1.1]) window(x, 3.65, 1.62, 0.3, 0.42);
    for (let i = 0; i < 4; i++) put('stone', 0, 0.12 + i * 0.24, 2.6 - i * 0.28, 1, 0.12, 0.34, PLANK);
    sack(1.9, 0, 2.3);
    sack(2.3, 0, 1.9, '#cdb488');
    barrel(-1.9, 0, 2.2);
    barrel(-2.4, 0, 1.9);
    crate(2.6, 0, 2.7);
  },

  // a roof that goes all the way down, and antlers
  [HUNTER]() {
    gable(0, 0, 4.4, 3.6, 0.35, 3.5, SHINGLE, { along: 'z', eave: 0.25, end: 0.5, wall: LOGS });
    walls(0, 0, 3.4, 3.3, 0, 0.6, 'stone', STONES);
    door(0, 0.05, 1.85, 0.75, 1.35, '#5f7048');
    for (const e of [-1, 1]) {
      window(e * 0.95, 1.05, 1.84, 0.34, 0.4);
      const horn = (x: number, y: number, z: number, p: number, q: number, t: number) =>
        pole([e * x, y, z], [e * p, q, t], 0.08, '#e6d9bc');
      horn(0, 2.2, 2.3, 0.55, 2.75, 2.45);
      horn(0.3, 2.47, 2.38, 0.28, 2.95, 2.5);
      horn(0.55, 2.75, 2.45, 0.5, 3.2, 2.55);
      horn(0.5, 2.7, 2.44, 0.85, 2.95, 2.55);
    }
    put('bud', 0, 2.1, 2.25, 0.32, 0.46, 0.3, '#8a5f42');
    chimney(-1.1, -0.9, 1.2, 3.9);
    // hides stretched to dry, and the catch on a rail
    for (const [x, z, c] of [
      [3.1, 1.2, '#b88a5e'],
      [3.5, -0.6, '#8d6446'],
    ] as const) {
      for (const e of [-1, 1]) pole([x, 0, z + e * 0.65], [x, 1.7, z + e * 0.65], 0.09, WOOD);
      for (const y of [0.3, 1.65]) pole([x, y, z - 0.75], [x, y, z + 0.75], 0.08, WOOD);
      put('box', x, 0.98, z, 0.05, 1.05, 0.72, c);
      put('box', x, 0.98, z, 0.045, 0.5, 1.08, c);
    }
    for (const x of [-3.7, -2.1]) pole([x, 0, 2.4], [x, 1.35, 2.4], 0.09, WOOD);
    pole([-3.8, 1.3, 2.4], [-2, 1.3, 2.4], 0.08, WOOD);
    for (let i = 0; i < 4; i++) {
      const x = -3.45 + i * 0.36;
      put('bud', x, 0.95, 2.4, 0.2, 0.46, 0.18, i % 2 ? '#7d6a4a' : '#5f7a6a');
      put('bud', x, 0.68, 2.4, 0.13, 0.13, 0.13, i % 2 ? RED : '#3f5a4c');
    }
  },

  // two kilns with white cowls, and hops along their poles
  [BREWERY](_, f, foot) {
    const { at, tap, pairs, hops } = brewIn(...sizeIn(BREW, f)),
      B = ['#b8704f', '#a9623f', '#c27c5a'],
      cap = [
        [1.4, 0],
        [0.35, 2.6],
      ] as const;
    apart(f, foot, ...at, 0, () => {
      walls(-1.6, 0, 3.8, 3.4, 0, 2.2, 'stone', B);
      gable(-1.6, 0, 3.8, 3.4, 2.2, 1.7, SHINGLE, { wall: B });
      for (let i = 0; i < pairs * 2; i++) {
        const [x, z] = [(i % 2 ? 2.2 : 1.6) + (i >> 1) * 4.9, i % 2 ? -1.5 : 0.9];
        drum(x, z, 0, 2.5, 1.2, 1.15, B);
        dome(x, z, 2.5, cap, CLAY);
        put('cone', x, 5.75, z, 0.95, 1.5, 0.95, '#f3ead8', 0.12);
        put('box', x + 0.25, 5.5, z + 0.2, 0.5, 0.08, 0.35, '#f3ead8', 0.3, 0.8);
      }
      door(-1.6, 0, 1.72, 1.3, 1.6, '#4f6b4a');
      window(-3, 1.3, 1.72);
      window(-0.3, 1.3, 1.72);
      for (let i = 0; i < 3; i++) barrel(-3.4 + i * 0.5, 0, 2.6);
      for (let i = 0; i < 2; i++) barrel(-3.15 + i * 0.5, 0.54, 2.6);
      barrel(0.4, 0, 2.8, 1.4);
      for (const [x, z] of [...[2.6, 1.5, 0.4, -0.7, -1.8].map((v): Pt => [4.2, v]), ...hops]) {
        pole([x, 0, z], [x, 2.7, z], 0.08, WOOD);
        for (let j = 0; j < 7; j++)
          put('leaf', x + (r() - 0.5) * 0.2, 0.3 + j * 0.37, z, 0.46, 0.44, 0.46, TURF, 0, r() * 6);
      }
      pole([4.2, 2.6, 2.7], [4.2, 2.6, -1.9], 0.04, ROPE);
      if (tap) {
        // where it is tapped, with a jug over the door
        const W = ['#a78560', '#b08f69', '#9a7955'];
        walls(-5.7, -0.2, 3.2, 4.2, 0, 1.9, 'plank', W);
        gable(-5.7, -0.2, 3.2, 4.2, 1.9, 1.6, SHINGLE, { along: 'z', wall: W });
        door(-5.7, 0, 1.94, 1.1, 1.5, '#4f6b4a');
        for (const e of [-1, 1]) window(-5.7 + e * 1.1, 1.2, 1.94, 0.4, 0.5);
        for (const v of [-1.2, 0.6]) window(-7.34, 1.2, v, 0.5, 0.5, -HALF);
        put('cyl', -5.7, 2.35, 2.05, 0.4, 0.5, 0.4, GOLD);
        put('bud', -5.7, 2.64, 2.05, 0.46, 0.24, 0.46, CREAM);
        put('box', -5.42, 2.38, 2.05, 0.2, 0.28, 0.08, GOLD);
        barrel(-7, 0, 2.7, 1.3);
        barrel(-7.1, 0, 2.15);
      }
      // more coal for more kilns
      for (let i = 1; i < pairs; i++) heap(1.6 + i * 4.9, 2.35, 0.55, 0.35, 12, 0.26, ['#3a322c', '#4a4038']);
    });
  },

  // only a roof with a clock, and colour under it
  [MARKET](_, f, foot) {
    const [w, d] = sizeIn(SQUARE, f),
      { stalls, hall, posts, poles } = marketIn(w, d);
    put('box', 0, 0.03, hall, w - 0.6, 0.06, 4.4, STONES[0]!);
    for (const x of posts)
      for (const z of [hall - 1.7, hall + 1.7]) {
        put('block', x, 0.2, z, 0.5, 0.4, 0.5, STONES[2]!);
        pole([x, 0.3, z], [x, 2.9, z], 0.24, WOOD);
        for (const e of [-1, 1])
          if (Math.abs(x + e * 0.8) < w / 2 - 0.6) pole([x, 2.1, z], [x + e * 0.7, 2.85, z], 0.12, WOOD);
      }
    for (const e of [-1.7, 1.7]) put('stone', 0, 2.95, hall + e, w - 1.1, 0.22, 0.22, DARK);
    gable(0, hall, w - 1.4, 3.6, 3, 2.1, ['#c98a4a', '#bb7c3f', '#d6995a'], {
      wall: ['#e9dcc0'],
      eave: 0.55,
      end: 0.45,
    });
    // the clock has a small tower of its own
    walls(0, hall, 1, 1, 4.6, 1.5, 'plaster', PALE);
    disc(0, 5.6, hall + 0.54, 0.74, 0.06, CREAM);
    put('box', 0.08, 5.66, hall + 0.6, 0.28, 0.05, 0.03, INK, 0, 0, 0.6);
    put('box', 0, 5.72, hall + 0.6, 0.04, 0.28, 0.03, INK);
    const line = [
      [0.85, 0],
      [0.06, 1.1],
    ] as const;
    dome(0, hall, 6.1, line, COPPER, { wide: 0.24 });
    const wares = [
      [RED, '#e0a04a', '#b05a7a'],
      ['#8fb3c6', '#a9c3cc', '#d8e0dc'],
      ['#e6cc8a', '#d6a85a', '#c98a4a'],
      ['#8fa957', '#6f9440', '#d9d6a0'],
    ];
    const stall = (k: number) => {
      const c = [RED, BLUE, GOLD, GREEN][k]!;
      put('box', 0, 0.45, 0, 1.25, 0.1, 0.8, PLANK[0]!);
      for (const e of [-1, 1]) {
        put('box', e * 0.55, 0.22, 0, 0.08, 0.45, 0.7, WOOD);
        pole([e * 0.62, 0, 0.5], [e * 0.62, 1.6, 0.5], 0.07, WOOD);
      }
      for (let i = 0; i < 6; i++)
        put('box', -0.62 + (i + 0.5) * 0.21, 1.78, 0, 0.21, 0.05, 1.3, i % 2 ? CREAM : c, 0.32);
      for (let i = 0; i < 14; i++) put('bud', r() - 0.5, 0.58, (r() - 0.5) * 0.55, 0.19, 0.19, 0.19, wares[k]!);
    };
    stalls.forEach(({ u, v, a }, i) => apart(f, foot, u, v, a, () => stall((i + (i >> 2)) % 4)));
    // pennants from the hall out to poles at the corners
    for (const [x, z] of poles) {
      const q = Math.sign(z - hall),
        end = hall + q * 1.9,
        long = Math.abs(z - end),
        n = Math.max(3, Math.round(long / 0.5)),
        at = (t: number): [number, number, number] => [
          x,
          2.95 + 0.1 * t - Math.min(1.4, long * 0.3) * t * (1 - t),
          z + (end - z) * t,
        ];
      pole([x, 0, z], [x, 3, z], 0.12, WOOD);
      put('bud', x, 3.1, z, 0.22, 0.22, 0.22, GOLD);
      for (let i = 0; i < n; i++) {
        pole(at(i / n), at((i + 1) / n), 0.03, ROPE);
        const [a, b, c] = at((i + 0.5) / n);
        put('cone', a, b - 0.12, c, 0.2, 0.24, 0.03, [RED, GOLD, BLUE, GREEN][i % 4]!, Math.PI, Math.PI / 2);
      }
    }
  },

  // a round hut under a crooked green hat
  [HERBS](_, f, foot) {
    const { hut, beds, hives } = gardenIn(...sizeIn(GARDEN, f)),
      moss = ['#6d7f45', '#7c8d4e', '#5f713c'],
      line = [
        [2.35, 0],
        [2.15, 0.35],
        [1.6, 0.95],
        [1.1, 1.75],
        [0.7, 2.6],
        [0.4, 3.3],
        [0.1, 3.9],
      ] as const;
    apart(f, foot, ...hut, 0, () => {
      drum(-0.8, -1, 0, 1.6, 1.6, 1.7, WHITE, '#e6dcc6');
      dome(-0.8, -1, 1.5, line, moss, { wide: 0.3, thick: 0.1 });
      put('cone', -0.6, 5.5, -1, 0.42, 0.9, 0.42, moss[2]!, 0, 0, -0.55);
      door(-0.8, 0, 0.72, 0.75, 1.3, '#7a5a8a');
      window(0.45, 0.9, 0.12, 0.4, 0.4, 0.85);
      window(-2.05, 0.9, 0.12, 0.4, 0.4, -0.85);
      chimney(0.5, -1.7, 1.8, 4.1, 0.4);
      // bundles hung up to dry under a beam
      for (const z of [-0.9, 1.3]) pole([-3.9, 0, z], [-3.9, 1.6, z], 0.09, WOOD);
      pole([-3.9, 1.55, -1], [-3.9, 1.55, 1.4], 0.08, WOOD);
      const dry = ['#b9a4d6', '#7d9a4e', '#e8a9b6', '#d9c46a'];
      for (let i = 0; i < 6; i++) put('cone', -3.9, 1.22, -0.8 + i * 0.4, 0.3, 0.5, 0.3, dry[i % 4]!, Math.PI);
      // something green in a pot
      put('cyl', -2.3, 0.35, 2.2, 0.85, 0.5, 0.85, INK);
      put('cyl', -2.3, 0.61, 2.2, 0.68, 0.05, 0.68, '#8fbf6a');
      ring(7, 0.6, (x, z) => put('block', -2.3 + x, 0.08, 2.2 + z, 0.25, 0.2, 0.25, STONES));
      ring(4, 0.3, (x, z) => put('bud', -2.3 + x, 0.1, 2.2 + z, 0.16, 0.12, 0.16, '#e88a42'));
    });
    const C = [
      ['#b9a4d6', '#9a86c4'],
      ['#f3d58a', '#f5efe4'],
      ['#8fb0d6', '#f5efe4'],
      ['#e8a9b6', '#e08f78'],
    ];
    beds.forEach((o, i) => bed(o.u, o.v, o.w, o.d, C[(i * 3 + (i >> 2)) % 4]!));
    if (beds.length > 5) {
      // somebody has to look after so many of them
      const { u: x, v: z } = beds[Math.floor(beds.length / 3)]!;
      pole([x, 0, z], [x, 1.7, z], 0.09, WOOD);
      pole([x - 0.55, 1.25, z], [x + 0.55, 1.25, z], 0.08, WOOD);
      put('cone', x, 0.95, z, 0.75, 0.9, 0.5, '#9a7ba8');
      put('bud', x, 1.6, z, 0.34, 0.36, 0.34, '#e6cc8a');
      put('cone', x, 1.92, z, 0.6, 0.36, 0.6, '#d6b45a');
    }
    // hives of straw on a bench under a small roof of their own
    for (const { u: x, v: z, w } of hives) {
      for (const e of [-1, 1]) {
        put('stone', x + e * w * 0.36, 0.2, z, 0.14, 0.4, 0.5, DARK);
        pole([x + e * (w / 2 + 0.05), 0, z - 0.3], [x + e * (w / 2 + 0.05), 1.75, z - 0.3], 0.1, WOOD);
      }
      put('stone', x, 0.42, z, w, 0.08, 0.7, PLANK[1]!);
      const n = Math.max(1, Math.floor(w / 0.72));
      for (let i = 0; i < n; i++) {
        const u = x + ((i + 0.5) / n - 0.5) * w;
        for (const [y, q] of [
          [0.55, 0.56],
          [0.7, 0.58],
          [0.85, 0.5],
          [0.99, 0.36],
        ] as const)
          put('cyl', u, y, z, q, 0.17, q, ['#dcbd74', '#cfae64', '#e6cc8a']);
        put('bud', u, 1.1, z, 0.24, 0.16, 0.24, '#cfae64');
        put('box', u, 0.55, z + 0.28, 0.14, 0.09, 0.04, INK);
      }
      put('stone', x, 1.72, z - 0.1, w + 0.5, 0.07, 1.1, SHINGLE, 0.3);
    }
  },

  // narrow, white and tall
  [DOCTOR]() {
    const G = '#5f8f86',
      D = '#3f655f';
    walls(0, 0, 2.6, 3, 0, 0.7, 'stone', STONES);
    walls(0, 0, 2.5, 2.9, 0.7, 4.9, 'plaster', PALE, G);
    for (const y of [2.5, 4.1]) put('stone', 0, y, 0, 2.7, 0.14, 3.1, G);
    gable(0, 0, 2.6, 3, 5.6, 1.9, COPPER, { along: 'z', wall: WHITE, size: 0.3 });
    door(-0.45, 0.25, 1.52, 0.75, 1.5, G, 0, D);
    put('stone', -0.45, 0.12, 1.95, 1.2, 0.24, 0.6, STONES[2]!);
    // a bay with bottles in it
    put('box', 0.65, 1.35, 1.65, 0.95, 1.1, 0.5, PALE);
    window(0.65, 1.4, 1.88, 0.74, 0.8, 0, G);
    put('box', 0.65, 1.98, 1.7, 1.15, 0.12, 0.7, COPPER[0]!);
    [RED, GOLD, GREEN, BLUE].forEach((c, i) => put('bud', 0.38 + i * 0.18, 1.12, 2.04, 0.13, 0.2, 0.08, c));
    for (const y of [3.3, 4.9]) for (const x of [-0.6, 0.6]) window(x, y, 1.47, 0.42, 0.8, 0, D);
    for (const y of [1.9, 3.3, 4.9])
      for (const z of [-0.7, 0.7]) for (const e of [-1, 1]) window(e * 1.27, y, z, 0.42, 0.7, e * HALF, D);
    // mortar and pestle, larger than life
    pole([-1.35, 2.95, 1.4], [-1.35, 2.95, 2.75], 0.08, INK);
    put('cone', -1.35, 2.2, 2.4, 0.8, 0.7, 0.8, GOLD, Math.PI);
    put('cyl', -1.35, 2.45, 2.4, 0.84, 0.2, 0.84, GOLD);
    pole([-1.35, 2.4, 2.4], [-1.0, 3.1, 2.5], 0.12, CREAM);
    put('trunk', 1.9, 1, 2.3, 0.1, 2, 0.1, INK);
    put('glass', 1.9, 2.15, 2.3, 0.3, 0.4, 0.3, 0, 0, 0, 0, BURNS);
    put('cone', 1.9, 2.45, 2.3, 0.46, 0.25, 0.46, G);
    for (const x of [-2, 2.2]) bush(x, 1.2, 0.7);
  },

  // three wings around a garden
  [HOSPITAL](_, f) {
    const { side, long, deep, back, front, beds, rests } = wardsIn(...sizeIn(WARDS, f)),
      [door0, inner] = [back + 1.3, side - 1.3],
      // so many windows in a wall between two corners
      even = (a: number, b: number) => {
        const n = Math.max(1, Math.round((b - a) / 1.5));
        return Array.from({ length: n }, (_, i) => a + ((i + 0.5) / n) * (b - a));
      },
      T = '#a0876a',
      wing = (x: number, z: number, w: number, d: number, along: 'x' | 'z') => {
        walls(x, z, w, d, 0, 2.7, 'plaster', PALE, T);
        gable(x, z, w, d, 2.7, 1.5, SAGE, { along, wall: WHITE, size: 0.4 });
      };
    wing(0, back, long, 2.6, 'x');
    wing(-side, 0.6, 2.6, deep, 'z');
    wing(side, 0.6, 2.6, deep, 'z');
    for (const e of [-1, 1]) {
      for (const z of even(0.6 - deep / 2 - 0.3, front - 0.3)) window(e * (side + 1.33), 1.6, z, 0.5, 0.9, e * HALF);
      for (const z of even(door0 + 1.1, front - 0.3)) window(e * (inner - 0.03), 1.6, z, 0.5, 0.9, -e * HALF);
      window(e * side, 1.6, front + 0.03, 0.6, 1);
      window(e * side, 3.3, front + 0.03, 0.4, 0.4);
      // the walk along the garden, with columns as far as it goes
      for (let x = 0.75; x < inner - 0.3; x += 1.15) {
        put('cyl', e * x, 1, door0 + 0.88, 0.2, 2, 0.2, '#e6dcc6');
        put('cyl', e * x, 2, door0 + 0.88, 0.32, 0.12, 0.32, '#d8c9a8');
      }
      for (let x = 2.2; x < inner - 0.5; x += 1.9) window(e * x, 1.3, door0 + 0.03, 0.5, 0.9);
    }
    put('box', 0, 2.2, door0 + 0.5, 2 * inner, 0.1, 1.1, SAGE[2]!, 0.3);
    door(0, 0, door0, 0.95, 1.6, '#8a5f42');
    // a lantern on the roof
    walls(0, back, 1.5, 1.5, 3.6, 1.6, 'plaster', PALE, T);
    window(0, 4.6, back + 0.77, 0.6, 0.8);
    window(0.77, 4.6, back, 0.6, 0.8, HALF);
    const line = [
      [1.1, 0],
      [0.95, 0.5],
      [0.5, 0.95],
      [0.06, 1.3],
    ] as const;
    dome(0, back, 5.2, line, SAGE);
    put('bud', 0, 6.65, back, 0.25, 0.25, 0.25, GOLD);
    for (const [u, v] of beds) bed(u, v, 1, 1.6, u < 0 ? ['#b9a4d6', '#f5efe4'] : ['#e8a9b6', '#f3d58a']);
    put('cyl', 0, 0.2, 3, 1, 0.4, 1, STONES[2]!);
    put('cyl', 0, 0.41, 3, 0.8, 0.04, 0.8, WATER);
    // a bush by each bed at the front, but for where there are flowers
    if (beds.every(([, v]) => v < 3)) for (const [u] of rests) bush(u, 3.3, 0.6);
  },

  // a frame with a wheel over a black mouth in the rock
  [MINE](up) {
    const TOP = -1.4;
    for (let i = 0; i < 52; i++) {
      const a = (r() - 0.5) * 3.4,
        R = 2 + r() * 1.6,
        k = r(),
        [x, z] = [Math.sin(a) * R * 1.15, TOP - Math.cos(a) * R * 0.7 + (1 - k) * 0.7],
        y = Math.max(0, up(x, z)) * 0.6 + 0.4 + k * 2.2 * (1 - Math.abs(a) / 3.2);
      put('block', x, y, z, 1.5, 1.4, 1.5, ROCK, r(), r() * 6, r());
    }
    put('box', 0, 0.95, 0.05, 1.5, 1.9, 0.5, '#1d1916');
    for (const e of [-1, 1]) pole([e * 0.95, 0, 0.45], [e * 0.78, 2.1, 0.45], 0.24, WOOD);
    pole([-1.15, 2.15, 0.45], [1.15, 2.15, 0.45], 0.26, WOOD);
    for (const z of [-1, 1]) {
      for (const x of [-1, 1]) pole([x * 1.1, 1.9, TOP + z * 0.9], [x * 0.4, 5.4, TOP + z * 0.4], 0.18, DARK);
      for (const y of [3.2, 4.4]) put('stone', 0, y, TOP + z * (0.95 - y * 0.1), 1.9 - y * 0.2, 0.12, 0.12, DARK);
    }
    put('wheel', 0, 5.7, TOP, 1, 1, 0.16, '#6b5140', 0, 0.2);
    put('box', 0, 5.3, TOP, 1.1, 0.16, 1.1, DARK);
    // the rope goes down to a drum that somebody turns
    pole([0.3, 6.4, TOP], [2.9, 0.9, 1], 0.05, ROPE);
    pole([2.35, 0.8, 1], [3.45, 0.8, 1], 0.5, WOOD);
    for (const x of [2.4, 3.4]) put('stone', x, 0.4, 1, 0.12, 0.8, 0.5, DARK);
    pole([3.45, 0.8, 1], [3.6, 1.15, 1], 0.07, DARK);
    // rails, and ore as red as rust
    for (const e of [-1, 1]) put('box', e * 0.32, 0.1, 2.4, 0.07, 0.09, 4.4, '#6e6a68');
    for (let i = 0; i < 9; i++) put('stone', 0, 0.05, 0.6 + i * 0.5, 1, 0.08, 0.16, DARK);
    heap(-3, 2, 0.95, 0.8, 34, 0.42, ORE);
  },

  // a black dome that smokes among stacks of wood
  [CHARCOAL](_, f) {
    const line = [
      [2.2, 0],
      [2.05, 0.6],
      [1.6, 1.25],
      [0.9, 1.75],
      [0.25, 1.95],
    ] as const;
    for (const u of KILNS.slice(0, 1 + gradeOf(f))) {
      dome(u, 0, 0, line, ['#4a413a', '#3d3630', '#574c43'], { wide: 0.45, thick: 0.14 });
      put('cyl', u, 2, 0, 0.5, 0.2, 0.5, '#e8954a');
      ring(9, 2.16, (x, z) => put('glass', u + x, 0.25, z, 0.16, 0.13, 0.16, 0, 0, 0, 0, EMBERS));
      ladder([u + 1.2, 0, 2.7], [u + 0.35, 2, 0.9], 0.44, WOOD);
    }
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 9 - k; i++) {
        const [y, z] = [0.17 + k * 0.29, -1.4 + i * 0.34 + k * 0.17];
        pole([-4.7, y, z], [-3.1, y, z], 0.32, LOGS);
      }
    for (let i = 0; i < 4; i++) sack(3 + (i % 2) * 0.5, 0, 0.6 + i * 0.35, '#57504a');
    // where they sleep, for it has to be watched at night as well
    gable(3.6, -2.4, 2, 2, 0, 1.9, TURF, { along: 'z', eave: 0.1, end: 0.15, wall: LOGS, turf: true });
    put('box', 3.6, 0.55, -1.36, 0.75, 1.1, 0.08, '#2a231d');
  },

  // a tapering stack that glows
  [SMELTER](_, f) {
    for (const u of FURNACES.slice(0, 1 + gradeOf(f))) {
      const X = u - 0.4;
      drum(X, 0, 0, 4.8, 1.75, 0.95, SOOT, '#3b3430');
      drum(X, 0, 4.8, 0.5, 1.15, 1.15, SOOT, '#3b3430');
      put('glass', X, 5.3, 0, 1.3, 0.08, 1.3, 0, 0, 0, 0, EMBERS);
      put('box', X, 0.7, 1.6, 1.1, 1.3, 0.36, '#231c18');
      put('glass', X, 0.55, 1.79, 0.75, 0.8, 0.06, 0, 0, 0, 0, EMBERS);
      put('block', X, 1.45, 1.75, 1.5, 0.3, 0.4, SOOT[1]!);
      // iron runs out, and cools on the way
      for (let i = 0; i < 6; i++)
        put(
          'box',
          X,
          0.06,
          2 + i * 0.36,
          0.26,
          0.08,
          0.36,
          ['#ffb04a', '#f99a3c', '#ee8234', '#d2682f', '#a8553a', '#7d5a50'][i]!,
        );
      for (const y of [2, 3.4]) put('cyl', X, y, 0, 3.72 - y * 0.333, 0.12, 3.72 - y * 0.333, '#4a4643');
    }
    // the bellows under a roof, and a room behind them
    for (const x of [1.6, 4.2]) pole([x, 0, 1.3], [x, 2, 1.3], 0.16, DARK);
    walls(2.9, -0.8, 2.6, 1.2, 0, 2, 'plank', PLANK);
    gable(2.9, 0, 2.8, 2.8, 2, 1.1, SHINGLE, { wall: PLANK });
    door(3.3, 0, -0.2, 0.7, 1.4, '#5a4636');
    put('box', 1.75, 0.3, 0.5, 0.5, 0.6, 0.5, STONES[1]!);
    pole([1.5, 0.75, 0.5], [0.8, 0.6, 0.4], 0.16, '#4a4643');
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3 - i; j++)
        put('box', -3.2 + j * 0.42 + i * 0.2, 0.12 + i * 0.22, 1.9, 0.38, 0.2, 0.9, '#8f979c');
    heap(-3, -0.4, 0.85, 0.6, 20, 0.36, ORE);
  },

  // red and white with a bell, and chalk outside
  [SCHOOL](_, f, foot) {
    const { main, back, front, out, wings, toys } = schoolIn(...sizeIn(YARD, f)),
      W = '#f4ecdb',
      R = ['#b5503f', '#a94838', '#c05c49'];
    apart(f, foot, main, back, 0, () => {
      walls(0, 0, 5.4, 3.2, 0.25, 2.2, 'plank', R);
      put('box', 0, 0.14, 0, 5.6, 0.28, 3.4, STONES[1]!);
      gable(0, 0, 5.4, 3.2, 2.45, 1.5, SLATE, { wall: R, wood: W });
      for (const x of [-2.7, 2.7]) for (const z of [-1.6, 1.6]) put('stone', x, 1.35, z, 0.18, 2.2, 0.18, W);
      for (const x of [-1.9, -1, 1, 1.9]) window(x, 1.55, 1.64, 0.5, 1, 0, W);
      // where there is no other room on that side
      for (const z of [-0.7, 0.7])
        for (const e of [-1, 1]) if (!wings.some((o) => o.e === e)) window(e * 2.74, 1.55, z, 0.5, 1, e * HALF, W);
      // the porch, with the bell above it
      walls(0, 1.9, 1.3, 0.9, 0.2, 3.6, 'plank', W);
      door(0, 0.2, 2.36, 0.75, 1.45, '#4f6f8a', 0, W);
      window(0, 2.75, 2.36, 0.4, 0.5, 0, '#4f6f8a');
      for (const x of [-1, 1]) for (const z of [-1, 1]) put('stone', x * 0.5, 4.3, 1.9 + z * 0.34, 0.13, 1, 0.13, W);
      put('box', 0, 3.85, 1.9, 1.4, 0.12, 1, SLATE[0]!);
      put('cone', 0, 4.35, 1.9, 0.5, 0.6, 0.5, GOLD);
      const line = [
        [0.85, 0],
        [0.06, 1.2],
      ] as const;
      dome(0, 1.9, 4.8, line, SLATE, { wide: 0.24 });
      // hopscotch and a blackboard
      hopscotch(2.4, 2.3);
      for (const e of [-1, 1]) pole([-2.6 + e * 0.5, 0, 3.4], [-2.6 + e * 0.4, 1.4, 3.2], 0.07, WOOD);
      put('box', -2.6, 0.95, 3.34, 1.1, 0.75, 0.06, '#3f5a4c', -0.14);
      for (let i = 0; i < 3; i++)
        put('box', -2.85 + i * 0.22, 0.98 + (i % 2) * 0.12, 3.38, 0.12, 0.03, 0.02, CREAM, -0.14);
    });
    // a room more on each side, lower than the first and with a door of its own
    wings.forEach(({ u, e, last }, i) =>
      apart(f, foot, u, back, 0, () => {
        const x = 0;
        walls(x, 0, 3.2, 2.9, 0.25, 1.77, 'plank', R);
        put('box', x, 0.13, 0, 3.38, 0.26, 3.08, STONES[1]!);
        gable(x, 0, 3.2, 2.9, 2.02, 1.35, SLATE, { along: 'z', wall: R, wood: W });
        for (const z of [-1.45, 1.45]) put('stone', x + e * 1.6, 1.15, z, 0.18, 1.8, 0.18, W);
        door(x, 0.2, 1.49, 0.7, 1.35, [GOLD, '#6f9440', '#b9a4d6', BLUE][(i + (e < 0 ? 1 : 0)) % 4]!, 0, W);
        put('stone', x, 0.1, 1.75, 0.9, 0.18, 0.45, STONES[2]!);
        for (const q of [-1, 1]) window(x + q * 1.05, 1.35, 1.49, 0.5, 0.85, 0, W);
        for (const z of last ? [-0.65, 0.65] : []) window(x + e * 1.64, 1.35, z, 0.5, 0.85, e * HALF, W);
        window(x, 2.6, 1.5, 0.4, 0.4, 0, W);
      }),
    );
    for (const e of [-1, 1])
      fence(
        [
          [e * out, 1 + back],
          [e * out, front],
          [main + e * 0.8, front],
        ],
        W,
      );
    // trees to sit under, and more to hop on
    for (const { u, v, tree } of toys) {
      if (!tree) {
        hopscotch(u, v - 0.9);
        continue;
      }
      put('trunk', u, 0.9, v, 0.3, 1.8, 0.3, '#7a5f48');
      for (const [p, y, q, w] of [
        [0, 2.3, 0, 1.8],
        [0.5, 1.9, 0.3, 1.2],
        [-0.5, 2, -0.2, 1.3],
      ] as const)
        put('leaf', u + p, y, v + q, w, w * 0.8, w, ['#6f9440', '#7da04c', '#86a84f'], 0, r() * 6);
      ring(6, 0.55, (x, z, a) => put('stone', u + x, 0.3, v + z, 0.6, 0.07, 0.3, PLANK, 0, a));
    }
  },

  // a green dome with a glass to see the stars in
  [LIBRARY](_, f) {
    const W = ['#e0cfa9', '#d6c49c', '#e8d9b8'],
      P = '#f2e7cd',
      half = HALF / 6;
    drum(0, 0, 0, 0.5, 2.5, 2.5, STONES);
    drum(0, 0, 0.5, 3.6, 2.05, 2, W, W[1]!);
    ring(
      12,
      2.2,
      (x, z, a, i) => {
        put('cyl', x, 2.2, z, 0.24, 3.4, 0.24, P);
        // but for the one over the door
        if (i !== 11) window(Math.sin(a + half) * 2.02, 2.5, Math.cos(a + half) * 2.02, 0.42, 1.6, a + half, '#6b5140');
      },
      half,
    );
    put('cyl', 0, 4.05, 0, 5.1, 0.28, 5.1, P);
    drum(0, 0, 4.2, 0.7, 1.9, 1.9, W);
    const line = [
      [2.05, 0],
      [1.95, 0.6],
      [1.6, 1.2],
      [1, 1.7],
      [0.1, 1.95],
    ] as const;
    dome(0, 0, 4.9, line, COPPER, { wide: 0.36 });
    // a room to read in at one side, and then at the other
    for (const e of [1, -1].slice(0, gradeOf(f))) {
      const { u, v, w, d } = WING,
        x = e * u;
      walls(x, v, w + 0.2, d + 0.2, 0, 0.5, 'stone', STONES);
      walls(x, v, w, d, 0.5, 2.5, 'plaster', W, '#a68a5c');
      put('box', x, 3.05, v, w + 0.3, 0.16, d + 0.3, P);
      gable(x, v, w, d, 3.1, 1.15, COPPER, { wall: W, eave: 0.25, end: 0.2 });
      for (const i of [-1.15, 0.05, 1.25]) {
        window(x + e * i + e * 0.35, 1.85, v + d / 2 + 0.03, 0.55, 1.6, 0, '#6b5140');
        put('cyl', x + e * i + e * 0.95, 1.75, v + d / 2 + 0.08, 0.2, 2.5, 0.2, P);
      }
      window(x + e * (w / 2 + 0.03), 1.85, v, 0.8, 1.6, e * HALF, '#6b5140');
    }
    pole([0.2, 5.8, 0.6], [1.35, 7.35, 2.0], 0.44, '#b98a3f', 'cyl');
    pole([1.25, 7.22, 1.88], [1.5, 7.55, 2.2], 0.56, GOLD, 'cyl');
    door(0, 0.5, 2.12, 0.9, 1.7, '#7a4a3a');
    for (let i = 0; i < 3; i++) put('block', 0, 0.1 + i * 0.14, 3.3 - i * 0.28, 2 - i * 0.2, 0.18, 0.5, STONES[2]!);
    for (const e of [-1, 1]) {
      put('trunk', e * 1.6, 0.7, 3.2, 0.1, 1.4, 0.1, INK);
      put('glass', e * 1.6, 1.55, 3.2, 0.26, 0.34, 0.26, 0, 0, 0, 0, BURNS);
      put('cone', e * 1.6, 1.82, 3.2, 0.36, 0.2, 0.36, INK);
      bush(e * 2.9, 1.8, 0.8);
    }
  },

  // long and low with shields, and a yard to train in
  [BARRACKS](_, f, foot) {
    const { main, back, front, long, left, right, wings, straw } = drillIn(...sizeIn(DRILL, f)),
      logs = ['#6f5038', '#644732', '#7b5a40'],
      roof = ['#8c4a3a', '#7d4032', '#9a5644'];
    apart(f, foot, main, back, 0, () => {
      walls(0, -1.6, long, 2.6, 0, 1.7, 'log', logs);
      gable(0, -1.6, long, 2.6, 1.7, 1.5, roof, { wall: LOGS });
      door(0, 0, -0.2, 0.9, 1.3, INK);
      for (let x = 1.5, i = 0; x < long / 2 - 0.35; x += 1.2, i++)
        for (const e of [-1, 1]) shield(e * x, 1, -0.12, i % 2 ? RED : GOLD);
      for (const e of [-1, 1]) flag(e * (long / 2 + 0.4), 0, 0.6, RED, 3.8);
      // a rack of spears
      pole([-0.7, 0.85, 1.05], [0.7, 0.85, 1.05], 0.08, WOOD);
      for (const e of [-1, 1]) pole([e * 0.6, 0, 1.05], [e * 0.6, 0.9, 1.05], 0.09, WOOD);
      for (let i = 0; i < 5; i++) {
        const x = -0.5 + i * 0.25;
        pole([x, 0, 1.3], [x, 1.7, 0.9], 0.05, WOOD);
        put('cone', x, 1.78, 0.88, 0.11, 0.25, 0.05, '#9aa3a8', -0.25);
      }
    });
    const stake = (x: number, z: number) => {
      const c = any(LOGS);
      put('trunk', x, 0.5, z, 0.28, 1, 0.28, c);
      put('cone', x, 1.12, z, 0.28, 0.3, 0.28, c);
    };
    for (let x = left; x <= right + 0.01; x += 0.3) if (Math.abs(x - main) > 0.9) stake(x, front);
    // where more of them sleep there is a house instead of the stakes
    for (let z = 0.6 + back; z < front - 0.1; z += 0.3) {
      if (!wings[0]) stake(left, z);
      if (!wings[1]) stake(right, z);
    }
    for (const { u: x, e } of wings) {
      const deep = 5.2 - 2 * back,
        end = 1.1 + deep / 2;
      walls(x, 1.1, 2.6, deep, 0, 1.7, 'log', logs);
      gable(x, 1.1, 2.6, deep, 1.7, 1.4, roof, { along: 'z', wall: LOGS });
      door(x - e * 1.36, 0, 1.1, 0.85, 1.3, INK, -e * HALF);
      for (let z = 1.8; z < deep / 2 - 0.5; z += 1.8)
        for (const q of [-1, 1]) window(x - e * 1.36, 1.05, 1.1 + q * z, 0.42, 0.45, -e * HALF);
      shield(x, 1.75, end + 0.16, e < 0 ? GOLD : RED);
      chimney(x + e * 0.5, 2 - deep / 2, 1.8, 3.9);
    }
    // people of straw
    for (const [x, z] of straw) {
      pole([x, 0, z], [x, 1.5, z], 0.12, WOOD);
      pole([x - 0.5, 1.05, z], [x + 0.5, 1.05, z], 0.1, WOOD);
      put('cyl', x, 0.95, z, 0.45, 0.65, 0.45, '#dcbd74');
      put('bud', x, 1.5, z, 0.34, 0.36, 0.34, '#e6cc8a');
    }
  },

  // on legs, with a beacon at its foot
  [LOOKOUT]() {
    for (const x of [-1, 1]) for (const z of [-1, 1]) pole([x * 1.4, 0, z * 1.4], [x * 0.8, 5.4, z * 0.8], 0.22, WOOD);
    for (const y of [0.4, 2, 3.6]) {
      const [w, v] = [1.4 - y * 0.111, 1.4 - (y + 1.6) * 0.111];
      for (const e of [-1, 1]) {
        pole([-w, y, e * w], [w, y, e * w], 0.12, WOOD);
        pole([e * w, y, -w], [e * w, y, w], 0.12, WOOD);
        pole([-w, y, e * w], [v, y + 1.6, e * v], 0.09, WOOD);
        pole([e * w, y, w], [e * v, y + 1.6, -v], 0.09, WOOD);
      }
    }
    put('stone', 0, 5.4, 0, 2.7, 0.16, 2.7, PLANK[1]!);
    for (const e of [-1, 1]) {
      put('stone', 0, 5.85, e * 1.25, 2.6, 0.7, 0.08, PLANK[0]!);
      put('stone', e * 1.25, 5.85, 0, 0.08, 0.7, 2.6, PLANK[2]!);
      for (const z of [-1, 1]) pole([e * 1.15, 5.4, z * 1.15], [e * 1.1, 7.4, z * 1.1], 0.13, DARK);
    }
    const line = [
      [1.95, 0],
      [0.08, 1.35],
    ] as const;
    dome(0, 0, 7.3, line, CLAY);
    flag(0, 8.6, 0, GOLD, 1.2);
    ladder([0.2, 0, 2.3], [0.2, 5.5, 1.3], 0.46);
    pole([2.9, 0, 1.6], [2.9, 1.6, 1.6], 0.14, DARK);
    put('cone', 2.9, 1.75, 1.6, 0.8, 0.6, 0.8, INK, Math.PI);
  },

  // a crane on the quay, with a wheel to walk in. The ship is in life/trades.
  [HARBOUR](up, f, foot) {
    const land = up(0, -1.9),
      deck = planks(f) - foot,
      { half, out } = QUAY;
    for (let i = 0; i < 22; i++)
      put('stone', -half + 0.2 + i * 0.4, deck - 0.07, out / 2 - 0.15, 0.38, 0.12, out + 0.3, PLANK);
    for (let i = 0; i < 8; i++)
      for (const z of [0.5, out - 0.15]) {
        const x = -half + 0.2 + i * 1.2;
        pole([x, up(x, z) - 0.4, z], [x, deck + (z > 1 && i % 2 ? 0.5 : -0.1), z], 0.24, DARK);
      }
    // over from the land
    for (let i = 0; i < 6; i++) {
      const [a, b, x] = [up(-2.6 + i * 1.05, -1), deck - 0.02, -2.6 + i * 1.05];
      put('stone', x, (a + b) / 2 - 0.02, -0.5, 1, 0.1, Math.hypot(1.1, b - a), PLANK, Math.atan2(a - b, 1.1));
    }
    const S = ['#7f93a0', '#73879a', '#8a9ea8'];
    walls(-1.6, -1.9, 2.4, 2.2, land, 2.6, 'plank', S);
    gable(-1.6, -1.9, 2.4, 2.2, land + 2.6, 1.6, SHINGLE, { along: 'z', wall: S });
    door(-1.6, land, -0.8, 0.8, 1.5, CREAM);
    window(-1.6, land + 2.9, -0.78, 0.45, 0.5);
    window(-0.38, land + 1.4, -1.9, 0.4, 0.5, HALF);
    // the crane stands on the quay, and the wheel that lifts behind it
    const [cx, cz] = [1.4, 0.7];
    pole([cx, deck, cz], [cx, deck + 3.2, cz], 0.32, WOOD);
    pole([cx, deck + 0.9, cz], [cx, deck + 4.6, cz + 2.7], 0.24, WOOD);
    pole([cx, deck + 3.1, cz], [cx, deck + 4.5, cz + 2.6], 0.12, DARK);
    pole([cx, deck + 4.5, cz + 2.65], [cx, deck + 2.6, cz + 2.65], 0.05, ROPE);
    crate(cx, deck + 2, cz + 2.65, 0.6);
    put('wheel', 1.4, land + 1.35, -1.9, 1.25, 1.25, 0.7, '#8a6a4c', 0, HALF);
    for (const x of [0.75, 2.05])
      for (const e of [-1, 1]) pole([x, land - 0.1, -1.9 + e * 0.7], [x, land + 1.4, -1.9], 0.12, DARK);
    pole([1.4, land + 1.4, -1.9], [cx, deck + 3.1, cz], 0.05, ROPE);
    for (const [x, z] of [
      [-3.8, 0.8],
      [-3.2, 0.6],
      [-3.5, 1.3],
    ] as const)
      barrel(x, deck, z);
    crate(3.7, deck, 0.6, 0.7, '#a07a4c');
    crate(3, deck, 0.5);
    sack(3.7, deck, 1.3);
    // where goods wait for the next ship, with a hoist up to the loft
    for (const [i, [x, z]] of WAREHOUSES.slice(0, gradeOf(f)).entries()) {
      const color = [
        ['#b8694f', '#ab5e46', '#c4775c'],
        ['#d3a55c', '#c79a52', '#dcb26c'],
      ][i]!;
      walls(x, z, 4, 2.8, land, 3.1, 'plank', color);
      gable(x, z, 4, 2.8, land + 3.1, 2, i ? SHINGLE : SLATE, { along: 'z', wall: color, end: 0.35 });
      for (const e of [-0.42, 0.42]) door(x + e, land, z + 1.42, 0.8, 1.6, CREAM);
      for (const e of [-1.45, 1.45]) window(x + e, land + 1.3, z + 1.43, 0.42, 0.5);
      door(x, land + 2.3, z + 1.42, 0.8, 1.2, DARK);
      pole([x, land + 4.3, z + 1.2], [x, land + 4.3, z + 2.3], 0.14, DARK);
      pole([x, land + 4.3, z + 2.2], [x, land + 3, z + 2.2], 0.05, ROPE);
      sack(x, land + 2.6, z + 2.2);
      crate(x + 1.6, land, z + 1.75, 0.5);
    }
    if (gradeOf(f) > 1) {
      const [x, z] = BEACON;
      for (let i = 0; i < 5; i++)
        drum(
          x,
          z,
          land + i * 1.15,
          1.16,
          0.95 - i * 0.06,
          0.89 - i * 0.06,
          i % 2 ? [RED, '#b95f52'] : [CREAM, '#e8dabb'],
        );
      const top = land + 5.75;
      disc(x, top + 0.05, z, 1.75, 0.14, DARK);
      ring(8, 0.78, (u, v) => put('trunk', x + u, top + 0.3, z + v, 0.05, 0.42, 0.05, INK));
      put('glass', x, top + 0.45, z, 0.75, 0.75, 0.75, 0, 0, 0, 0, BURNS);
      put('cone', x, top + 1.1, z, 1.3, 0.6, 1.3, RED);
      put('bud', x, top + 1.45, z, 0.18, 0.18, 0.18, GOLD);
      door(x, land, z + 0.9, 0.6, 1.3, '#8f4f3c');
      window(x, land + 3, z + 0.82, 0.3, 0.5);
      // and what the nets are full of, on the other side
      for (const [u, v] of [
        [5.2, -2.6],
        [5.8, -2.2],
        [5.3, -1.8],
      ] as const)
        barrel(u, up(u, v), v);
      for (const [u, v, s] of [
        [5.4, -4.3, 0.7],
        [5.6, -5.1, 0.6],
      ] as const)
        crate(u, up(u, v), v, s);
    }
    // a light for those who come home late
    pole([-4, deck, out - 0.4], [-4, deck + 2, out - 0.4], 0.1, INK);
    put('glass', -4, deck + 2.15, out - 0.4, 0.3, 0.4, 0.3, 0, 0, 0, 0, BURNS);
    put('cone', -4, deck + 2.45, out - 0.4, 0.46, 0.25, 0.46, RED);
  },

  // a slip down into the water, and a roof like a keel turned upside down. The hull is in life/trades.
  [BOATYARD](up, f, foot) {
    const land = up(0, -3.6),
      B = ['#6f94ad', '#6488a2', '#7d9fb5'];
    walls(-3, -3.6, 2.6, 2.6, land, 1.5, 'plank', B);
    const keel = [
      [1.65, 0],
      [1.5, 0.7],
      [1.1, 1.35],
      [0.5, 1.85],
      [0.06, 2.1],
    ] as const;
    for (const e of [-1, 1])
      for (let i = 0; i + 1 < keel.length; i++) {
        const [[a, y0], [b, y1]] = [keel[i]!, keel[i + 1]!],
          long = Math.hypot(a - b, y1 - y0),
          lean = e * Math.atan2(a - b, y1 - y0);
        for (let k = 0; k < 7; k++)
          put(
            'stone',
            -3 + (e * (a + b)) / 2,
            land + 1.45 + (y0 + y1) / 2,
            -3.6 + (k - 3) * 0.47,
            0.09,
            long + 0.05,
            0.46,
            ['#8a5a3c', '#7d5034', '#976647'],
            0,
            0,
            lean,
          );
      }
    for (const z of [-4.85, -2.36])
      for (let i = 0; i < 9; i++) {
        // as wide as the roof is at the top of each board
        const top = (i + 1) * 0.22,
          k = keel.findIndex(([, y]) => y >= top),
          [[a, y0], [b, y1]] = [keel[k - 1]!, keel[k]!];
        put(
          'box',
          -3,
          land + 1.34 + top,
          z,
          2 * (a + ((b - a) * (top - y0)) / (y1 - y0)),
          0.23,
          0.12 + (i % 2) * 0.012,
          B,
        );
      }
    pole([-3, land + 3.6, -5.6], [-3, land + 3.6, -1.7], 0.16, DARK);
    door(-3, land, -2.28, 1, 1.5, CREAM);
    disc(-3, land + 2.3, -2.28, 0.6, 0.08, RED);
    disc(-3, land + 2.3, -2.24, 0.34, 0.08, CREAM);
    // the slip, with logs for the hull to roll on
    for (const u of SLIPS.slice(0, gradeOf(f) > 1 ? 2 : 1)) {
      const slip = (v: number) => slipAt(f, v, u) - foot;
      for (const x of [u - 0.5, u + 0.5])
        for (let z = -5.2; z < 2; z += 0.9) pole([x, slip(z) - 0.06, z], [x, slip(z + 0.9) - 0.06, z + 0.9], 0.2, DARK);
      for (let i = 0; i < 9; i++) {
        const z = -4.9 + i * 0.8;
        pole([u - 1, slip(z), z], [u + 1, slip(z), z], 0.16, LOGS);
      }
    }
    if (gradeOf(f)) {
      // where the sails are sewn, one of them out to dry, and masts beside it
      const [x, z] = LOFT,
        C = ['#ead9b4', '#e0cda4', '#f1e3c4'];
      walls(x, z, 5.6, 2.8, land, 2.2, 'plank', C);
      gable(x, z, 5.6, 2.8, land + 2.2, 1.7, ['#8a5a3c', '#7d5034', '#976647'], { wall: C });
      for (const e of [-0.45, 0.45]) door(x + e, land, z + 1.42, 0.85, 1.6, '#6f94ad');
      for (const e of [-1.9, 1.9]) window(x + e, land + 1.3, z + 1.43, 0.8, 0.7);
      for (const u of [2.5, 3.3]) {
        for (const v of [-9.2, -7.4]) put('block', u, land + 0.2, v, 0.5, 0.4, 0.3, DARK);
        pole([u, land + 0.5, -9.9], [u, land + 0.5, -6.7], 0.26, '#c79d6c');
      }
      pole([4.1, land, -9.4], [4.1, land + 4.4, -9.4], 0.14, WOOD);
      pole([4.1, land + 1, -9.4], [4.1, land + 1, -7], 0.09, WOOD);
      for (let i = 0; i < 7; i++) {
        const k = i / 7;
        put(
          'box',
          4.1,
          land + 1.2 + k * 3,
          -9.35 + (1 - k) * 1.1,
          0.05,
          0.44,
          (1 - k) * 2.2,
          i % 3 === 1 ? RED : CREAM,
        );
      }
    }
    // timber, straight and bent, and a pot of tar
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4 - i; j++)
        put('stone', 3.4 + j * 0.3 + i * 0.15, land + 0.08 + i * 0.15, -3.4, 0.28, 0.13, 2.6, PLANK);
    for (let i = 0; i < 5; i++) {
      const [x, z] = [3.6, -1.2 - i * 0.16];
      pole([3, land, z], [x, land + 0.8, z], 0.1, LOGS);
      pole([x, land + 0.8, z], [3.1, land + 1.5, z], 0.1, LOGS);
    }
    put('cyl', -1.1, land + 0.3, -1.4, 0.6, 0.4, 0.6, INK);
    ring(5, 0.42, (x, z) => put('block', -1.1 + x, land + 0.08, -1.4 + z, 0.22, 0.18, 0.22, STONES));
    put('glass', -1.1, land + 0.08, -1.4, 0.4, 0.1, 0.4, 0, 0, 0, 0, EMBERS);
  },

  // a broad gable with a wheel on it, open to the street
  [CARTWRIGHT]() {
    const [X, Z] = [-1, -0.8],
      T = '#7a5236',
      W = '#e8cf9f';
    walls(X, Z, 4.4, 3, 0, 1.9, 'timber', W, T);
    gable(X, Z, 4.4, 3, 1.9, 2.1, ['#a8794f', '#9a6d45', '#b5865b'], { along: 'z', wall: W, wood: T, end: 0.5 });
    // two doors wide enough for a cart
    for (const e of [-1, 1]) {
      door(X + e * 0.45, 0, 0.72, 0.85, 1.6, '#8f4f3c', 0, T);
      window(X + e * 1.6, 1.15, 0.72, 0.45, 0.5, 0, T);
    }
    cartwheel(X, 2.95, 1.0, 0.72);
    // what is done, and what is not
    cartwheel(1.75, 0.5, 0.35, 0.5, HALF, -0.25);
    cartwheel(1.95, 0.42, -0.5, 0.42, HALF, -0.25);
    cartwheel(-3.35, 0.5, 0.2, 0.5, -HALF, -0.2);
    for (let i = 0; i < 5; i++) put('stone', 2.4, 0.6, 1.75 + i * 0.22, 1, 0.07, 0.2, PLANK);
    for (const e of [-1, 1]) {
      const x = 2.4 + e * 0.38;
      put('stone', 2.4 + e * 0.5, 0.72, 2.2, 0.07, 0.2, 1.2, WOOD);
      pole([x, 0.6, 2.7], [x, 0.35, 3.7], 0.09, WOOD);
      for (const z of [1.9, 2.5]) pole([x, 0, z], [x, 0.58, z], 0.12, DARK);
    }
    // a bench with a wheel laid out on it
    put('stone', -2.1, 0.55, 2.6, 1.1, 0.1, 0.9, PLANK[0]!);
    for (const x of [-2.5, -1.7]) for (const z of [2.3, 2.9]) pole([x, 0, z], [x, 0.52, z], 0.1, DARK);
    put('cyl', -2.1, 0.64, 2.6, 0.8, 0.08, 0.8, DARK);
    put('cyl', -2.1, 0.65, 2.6, 0.62, 0.09, 0.62, '#c9a673');
    for (let i = 0; i < 5; i++)
      pole([2.8 + (i % 2) * 0.16, 0, -1.6 + i * 0.16], [2.7, 2 + r() * 0.3, -1.4 + i * 0.1], 0.1, LOGS);
  },
};
