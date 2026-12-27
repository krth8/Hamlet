import { PLAYHOUSE, openAir, theatreIn } from '../core/makers';
import { sizeIn } from '../core/size';
import {
  ARCHERY,
  BUTT,
  CABIN,
  CAMP,
  JETTY,
  JETTY_LONG,
  JETTY_WIDE,
  MAYPOLE,
  PICNIC,
  PLAYGROUND,
  POLE,
  SEESAW,
  RESTS,
  SANDBOX,
  SLIDE,
  SWINGS,
  TABLE,
  TOWER,
  TREEHOUSE,
  HEAD,
  HEADS,
  lawnOf,
  toysOf,
  boards,
  campOf,
  gradeOf,
  landOf,
  postsAt,
  rangeOf,
  from,
  planks,
} from '../core/fun';
import { altered } from '../core/size';
import { H, samp } from '../core/grid';
import { pick, rng } from '../core/math';
import type { Fun, Rand } from '../core/types';
import type { Toy } from '../core/plots';
import { TRADES, gridOf } from '../core/trades';
import { apart, craft, ladder, setMade } from './craft';
import { madeOf } from '../core/made';
import { BURNS, frame, put, setBorn, setLeast } from './parts';
import { PLACES } from './places';
import { STONE } from './style';
import { HELD } from './holdings';
import { MADE } from './makers';
import { SPARE, TRADESMEN } from './trades';
import { WORK, tide } from './work';

const WOOD = '#8a6a4c',
  DARK = '#6b5140',
  PLANK = ['#b39067', '#a8855d', '#bd9b72'],
  LINEN = '#f1e5ca',
  STRAW = ['#dcbd74', '#cfae64', '#e6cc8a'],
  CLOTHS = ['#c4685a', '#6f94ad', '#d9a94f', '#7f9a68'],
  FLOWERS = ['#e8a9b6', '#f3d58a', '#f5efe4', '#b9a4d6', '#e08f78'],
  HALF = Math.PI / 2;

/** A pole from one point to another */
function pole(a: [number, number, number], b: [number, number, number], thick: number, color: string, delay = 0) {
  const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l = Math.hypot(x, y, z),
    // turned about the way it goes, and then leaned over
    lean = Math.acos(y / l),
    way = Math.atan2(x, z);
  put(
    'trunk',
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
    (a[2] + b[2]) / 2,
    thick,
    l,
    thick,
    color,
    delay,
    Math.asin(Math.sin(lean) * Math.cos(way)),
    0,
    -Math.atan2(Math.sin(lean) * Math.sin(way), Math.cos(lean)),
  );
}

type Build = (f: Fun, r: Rand, up: (u: number, v: number) => number) => void;
const BUILD: Record<number, Build> = {
  [CAMP](f, r, up) {
    const { tents, logs, large, gate } = campOf(f),
      foot = samp(H, f.x, f.z);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * 6.283,
        [x, z] = [Math.sin(a) * 0.47, Math.cos(a) * 0.47];
      put('block', x, up(x, z) + 0.06, z, 0.26 + r() * 0.08, 0.2, 0.22, pick(STONE, r), k * 0.02, 0, a, 0, 0.8);
    }
    put('cyl', 0, 0.03, 0, 0.8, 0.06, 0.8, '#4d443d', 0.1);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + 0.3;
      pole([Math.sin(a) * 0.34, 0.06, Math.cos(a) * 0.34], [0, 0.46, 0], 0.095, k % 2 ? DARK : '#594538', 0.15);
    }
    for (const { u, v, a: turn } of logs)
      put('trunk', u, up(u, v) + 0.14, v, 0.29, 1.35, 0.29, pick(['#7a5b41', '#866449'], r), 0.2, 0, turn, HALF);
    // tents on two poles each, open towards the fire
    const first = Math.floor(r() * CLOTHS.length);
    tents.forEach(({ u, v, a }, i) => {
      const turn = a - Math.PI,
        [mu, mv] = [u - Math.sin(a) * 1.42, v - Math.cos(a) * 1.42],
        [tc, ts] = [Math.cos(turn), Math.sin(turn)],
        low = (u: number, v: number) => up(mu + tc * u + ts * v, mv + tc * v - ts * u);
      apart(f, foot, mu, mv, turn, () => {
        const c = CLOTHS[(first + i) % CLOTHS.length]!,
          [back, front, wide, high] = [-3, -1.42, 0.82, 1.42],
          y = Math.min(low(0, back), low(0, front)),
          lean = Math.atan2(wide, high),
          side = Math.hypot(wide, high),
          n = 5,
          deep = (front - back) / n;
        for (const e of [-1, 1]) {
          for (let k = 0; k < n; k++)
            put(
              'box',
              (e * wide) / 2,
              y + high / 2,
              back + (k + 0.5) * deep,
              0.045 + (k % 2) * 0.01,
              side + 0.04,
              deep + 0.01,
              k % 2 ? LINEN : c,
              0.2 + k * 0.05,
              0,
              0,
              e * lean,
            );
          pole([e * wide * 1.06, y - 0.05, front + 0.03], [e * -0.09, y + high + 0.16, front + 0.03], 0.065, WOOD, 0.3);
          pole([e * wide * 1.06, y - 0.05, back - 0.03], [e * -0.09, y + high + 0.16, back - 0.03], 0.065, WOOD, 0.3);
        }
        for (let k = 0; k < 6; k++) {
          const w = wide * 2 * (1 - (k + 0.5) / 6);
          put('box', 0, y + ((k + 0.5) / 6) * high, back, w, high / 6 + 0.01, 0.04, LINEN, 0.3, 0, 0, 0, 0.9);
        }
        put('box', 0, y + 0.06, (back + front) / 2, 1.15, 0.06, 1.25, '#7b8f78', 0.35);
        put('cyl', 0, y + 0.16, back + 0.3, 0.2, 0.7, 0.2, '#d8c39a', 0.35, 0, 0, HALF);
      });
    });
    if (large) {
      // a pot over the fire, on three legs
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094 + 0.5,
          [x, z] = [Math.sin(a) * 0.62, Math.cos(a) * 0.62];
        pole([x, up(x, z) - 0.05, z], [Math.sin(a) * -0.05, 1.5, Math.cos(a) * -0.05], 0.07, WOOD, 0.4);
      }
      put('box', 0, 1.2, 0, 0.025, 0.5, 0.025, '#4d443d', 0.45);
      put('bud', 0, 0.84, 0, 0.46, 0.4, 0.46, '#4d443d', 0.45);
      put('cyl', 0, 0.99, 0, 0.4, 0.05, 0.4, '#5f5852', 0.46);
      put('cyl', 0, 1.015, 0, 0.32, 0.02, 0.32, '#b5784a', 0.47);
    }
    if (gate) {
      // lanterns on poles where one comes in
      for (const e of [-1, 1]) {
        const [x, z] = [e * 1.25, gate];
        put('trunk', x, up(x, z) + 0.85, z, 0.09, 1.8, 0.09, WOOD, 0.4);
        put('glass', x, up(x, z) + 1.88, z, 0.2, 0.26, 0.2, 0, 0.5, 0, 0, 0, BURNS);
        put('cone', x, up(x, z) + 2.08, z, 0.32, 0.16, 0.32, '#4d443d', 0.5);
      }
    }
    // firewood beside the tent across the fire
    const [wu, wv] = [1.28, tents[0]!.v - 0.2];
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [2, 0],
      [0.5, 1],
      [1.5, 1],
    ] as const)
      put('trunk', wu + i * 0.17, up(wu + 0.2, wv) + 0.09 + j * 0.15, wv, 0.16, 0.6, 0.16, WOOD, 0.3, HALF);
  },
  [PLAYGROUND](f, r, up0) {
    const foot = samp(H, f.x, f.z),
      first = CLOTHS.indexOf(pick(CLOTHS, r)),
      /** each of them on the ground where it stands, and in its own colour */
      each = (what: Toy, make: (up: typeof up0, c: string, i: number) => void) =>
        toysOf(f, what).forEach(([mu, mv], i) => {
          const low = up0(mu, mv);
          apart(f, foot + low, mu, mv, 0, () =>
            make((u, v) => up0(mu + u, mv + v) - low, CLOTHS[(first + i) % CLOTHS.length]!, i),
          );
        });
    each('swings', (up, c) => {
      const y = SWINGS.y;
      for (const u of [-1.35, 1.35]) {
        for (const e of [-1, 1])
          pole([u, up(u, e * 0.75) - 0.1, e * 0.78], [u, y + 0.16, e * -0.05], 0.115, WOOD, 0.05);
        put('box', u, up(u, 0) + 0.78, 0, 0.07, 0.08, 0.95, DARK, 0.12);
        put('cyl', u, y + 0.02, 0, 0.2, 0.09, 0.2, c, 0.25, 0, 0, HALF);
      }
      put('trunk', 0, y + 0.06, 0, 0.12, 3, 0.12, '#7d624a', 0.2, 0, 0, HALF);
      // pennants along the beam
      for (let k = 0; k < 9; k++)
        put('cone', -1.1 + k * 0.275, y - 0.1, 0.09, 0.17, 0.2, 0.03, CLOTHS[k % 4]!, 0.3 + k * 0.03, Math.PI);
    });
    each('slide', (up, c) => {
      // planks worn smooth, with a ladder up to them
      const { foot: a, top, end, high } = SLIDE,
        z = 0,
        long = Math.hypot(end[0] - top[0] - 0.3, high - 0.12),
        fall = Math.atan2(high - 0.12, end[0] - top[0] - 0.3),
        mid = (top[0] + 0.3 + end[0]) / 2;
      ladder([a[0] + 0.05, up(...a), z], [top[0] - 0.3, high + 0.05, z], 0.5, WOOD);
      put('stone', top[0], high - 0.05, z, 0.66, 0.1, 0.72, PLANK[0]!, 0.2);
      for (const e of [-1, 1]) {
        for (const q of [-0.28, 0.28])
          put('trunk', top[0] + q, high / 2 + 0.2, z + e * 0.34, 0.1, high + 0.75, 0.1, WOOD, 0.1);
        put('stone', top[0], high + 0.52, z + e * 0.34, 0.66, 0.07, 0.06, c, 0.3);
        put('stone', mid, (high + 0.12) / 2 + 0.07, z + e * 0.3, long, 0.2, 0.06, c, 0.3, 0, 0, -fall);
        pole([mid, up(mid, z) - 0.05, z + e * 0.26], [mid, high / 2, z + e * 0.26], 0.08, WOOD, 0.2);
      }
      put('stone', mid, (high + 0.06) / 2, z, long, 0.06, 0.56, '#d9b98a', 0.3, 0, 0, -fall);
      put('stone', end[0] + 0.12, up(...end) + 0.09, z, 0.5, 0.06, 0.56, '#d9b98a', 0.3);
    });
    each('sand', (up, c) => {
      // sand between boards, a castle that is nearly done, and what it is made with
      const { w, d } = SANDBOX,
        [u, v, low] = [0, 0, up(0, 0)];
      put('box', u, low + 0.05, v, w, 0.12, d, '#e6cf9a', 0.1);
      for (const e of [-1, 1]) {
        put('stone', u, low + 0.11, v + (e * d) / 2, w + 0.16, 0.22, 0.13, WOOD, 0.2);
        put('stone', u + (e * w) / 2, low + 0.11, v, 0.13, 0.22, d, WOOD, 0.2);
      }
      for (const [p, q, h] of [
        [0, 0, 0.26],
        [-0.17, 0.1, 0.17],
        [0.16, 0.12, 0.2],
        [0.02, 0.2, 0.13],
      ] as const) {
        put('cyl', u + p, low + 0.1 + h / 2, v + q, 0.17, h, 0.17, '#dcc088', 0.3);
        put('cone', u + p, low + 0.15 + h, v + q, 0.18, 0.12, 0.18, '#e6cf9a', 0.35);
      }
      put('cone', u, low + 0.52, v, 0.02, 0.22, 0.02, DARK, 0.4);
      put('cone', u + 0.06, low + 0.56, v, 0.08, 0.12, 0.02, c, 0.4, 0, 0, -HALF);
      put('cone', u - 0.65, low + 0.2, v - 0.55, 0.22, 0.24, 0.22, CLOTHS[1]!, 0.4, Math.PI);
    });
    each('tree', (up, c) => {
      // an old tree with a hut in it
      const { v, high } = TREEHOUSE,
        u = 0,
        low = up(u, v),
        leaf = ['#6f9440', '#7da04c', '#86a84f'];
      put('trunk', u, high / 2, v, 0.62, high + 0.4, 0.62, '#7a5f48', 0.05);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.257;
        pole([u, low + 0.1, v], [u + Math.sin(a) * 0.6, low - 0.08, v + Math.cos(a) * 0.6], 0.24, '#7a5f48', 0.05);
        pole([u, high - 0.8, v], [u + Math.sin(a) * 0.8, high - 0.1, v + Math.cos(a) * 0.8], 0.1, WOOD, 0.1);
      }
      for (let k = 0; k < 8; k++)
        put('stone', u - 1 + (k + 0.5) * 0.25, high - 0.05, v, 0.235, 0.1, 2, pick(PLANK, r), 0.15 + k * 0.02);
      // the hut takes the back half, and there is a rail in front
      const back = v - 0.35;
      for (const e of [-1, 1])
        for (let k = 0; k < 4; k++)
          put('stone', u + e * 0.8, high + 0.45, back - 0.45 + k * 0.27, 0.06, 0.9, 0.25, pick(PLANK, r), 0.25);
      for (let k = 0; k < 6; k++)
        put('stone', u - 0.67 + k * 0.27, high + 0.45, back - 0.58, 0.25, 0.9, 0.06, pick(PLANK, r), 0.25);
      for (let k = 0; k < 6; k++)
        if (k < 2 || k > 3) put('stone', u - 0.67 + k * 0.27, high + 0.45, back + 0.5, 0.25, 0.9, 0.06, c, 0.25);
      put('stone', u, high + 0.98, back + 0.5, 1.66, 0.18, 0.07, c, 0.28);
      for (const e of [-1, 1])
        for (let k = 0; k < 4; k++)
          put(
            'tile',
            u + e * (0.13 + k * 0.25),
            high + 1.42 - k * 0.15,
            back,
            0.36,
            0.06,
            1.5,
            pick(['#a8674f', '#b57358', '#9c5d49'], r),
            0.35,
            0,
            0,
            -e * 0.54,
          );
      for (const [p, q] of [
        [-0.95, 0.95],
        [-0.42, 0.95],
        [0.42, 0.95],
        [0.95, 0.95],
        [-0.95, 0.3],
        [0.95, 0.3],
      ] as const)
        put('trunk', u + p, high + 0.3, v + q, 0.07, 0.65, 0.07, WOOD, 0.3);
      for (const e of [-1, 1]) {
        put('stone', u + e * 0.68, high + 0.58, v + 0.95, 0.56, 0.06, 0.06, WOOD, 0.3);
        put('stone', u + e * 0.95, high + 0.58, v + 0.62, 0.06, 0.06, 0.66, WOOD, 0.3);
      }
      ladder([TREEHOUSE.foot[0], up(...TREEHOUSE.foot), TREEHOUSE.foot[1]], [u, high + 0.1, v + 0.95], 0.5, WOOD);
      // the crown is around and above it
      pole([u, high, v - 0.75], [u - 0.1, high + 1.9, v - 0.95], 0.4, '#7a5f48', 0.1);
      for (const [p, y0, q, w] of [
        [0, 2.3, -0.6, 2.3],
        [-1.05, 1.75, -0.8, 1.6],
        [1.05, 1.8, -0.75, 1.7],
        [0.1, 2, 0.35, 1.5],
        [0, 3, -0.7, 1.5],
        [-0.7, 1.2, -1.3, 1.2],
        [0.75, 1.15, -1.3, 1.2],
      ] as const)
        put('leaf', u + p, high + y0, v + q, w, w * 0.72, w, pick(leaf, r), 0.4, 0, r() * 6);
    });
    each('seesaw', (up, c, i) => {
      const m = up(0, 0);
      for (const e of [-1, 1]) pole([e * 0.2, m - 0.05, e * 0.12], [e * 0.2, m + SEESAW.y + 0.06, 0], 0.13, DARK, 0.1);
      put('trunk', 0, m + SEESAW.y, 0, 0.1, 0.56, 0.1, '#5b4636', 0.15, 0, 0, HALF);
      if (i) return;
      // a ball, and a hoop somebody left
      put('bud', -0.95, up(-0.95, 1.1) + 0.13, 1.1, 0.27, 0.27, 0.27, c, 0.4);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * 6.283;
        put(
          'box',
          -0.9 + Math.cos(a) * 0.27,
          up(-0.9, -1) + 0.3 + Math.sin(a) * 0.27,
          -1.05 + Math.sin(a) * 0.1,
          0.19,
          0.03,
          0.045,
          '#c49a5e',
          0.4,
          0,
          0,
          a + HALF,
        );
      }
    });
  },
  [PICNIC](f, r, up0) {
    const first = Math.floor(r() * CLOTHS.length);
    const { blankets, tables } = lawnOf(f);
    blankets.forEach(([mu, mv], i) =>
      apart(f, samp(H, f.x, f.z), mu, mv, 0, () => {
        const up: typeof up0 = (u, v) => up0(mu + u, mv + v),
          c = CLOTHS[(first + i) % CLOTHS.length]!,
          [n, m] = [7, 5],
          s = 0.27;
        for (let i = 0; i < n; i++)
          for (let j = 0; j < m; j++) {
            const [u, v] = [(i - (n - 1) / 2) * s, (j - (m - 1) / 2) * s],
              slope = (a: number, b: number) => (up(u + a, v + b) - up(u - a, v - b)) / 0.4;
            put(
              'box',
              u,
              up(u, v) + 0.045,
              v,
              s + 0.012,
              0.03,
              s + 0.012,
              i === 0 || j === 0 || i === n - 1 || j === m - 1 || (i + j) % 2 ? c : LINEN,
              (i + j) * 0.02,
              -Math.atan(slope(0, 0.2)),
              0,
              Math.atan(slope(0.2, 0)),
              (i + j) % 2 ? 1 : 1.06,
            );
          }
        const y = up(0, 0) + 0.06;
        // a basket with a lid ajar, bread, cheese, a jug and apples
        put('box', 0.02, y + 0.12, -0.05, 0.36, 0.22, 0.25, '#b98d56', 0.25);
        put('box', 0.02, y + 0.25, -0.12, 0.38, 0.035, 0.27, '#a2784a', 0.3, -0.5);
        for (const e of [-1, 1]) put('box', 0.02 + e * 0.17, y + 0.3, -0.03, 0.025, 0.24, 0.025, '#8f6a42', 0.3);
        put('box', 0.02, y + 0.42, -0.03, 0.37, 0.025, 0.025, '#8f6a42', 0.3);
        put('bud', -0.34, y + 0.06, 0.05, 0.3, 0.13, 0.15, '#d29a55', 0.35, 0, 0.5);
        put('cyl', 0.36, y + 0.04, 0.08, 0.19, 0.08, 0.19, '#eccb6c', 0.35);
        put('cyl', -0.22, y + 0.1, -0.24, 0.13, 0.2, 0.13, '#b0705a', 0.35);
        put('cyl', -0.22, y + 0.22, -0.24, 0.08, 0.06, 0.08, '#b0705a', 0.35);
        for (const [u, v] of [
          [0.24, 0.27],
          [0.32, 0.22],
          [0.29, 0.31],
        ] as const)
          put('bud', u, y + 0.04, v, 0.09, 0.09, 0.09, '#c4574a', 0.4);
      }),
    );
    // long tables with a cloth on them, benches on both sides, and a cake
    tables.forEach(([u, v], i) => {
      const { w, d } = TABLE,
        y = up0(u, v);
      put('stone', u, y + 0.6, v, w, 0.07, d, PLANK[0]!, 0.2);
      for (let k = 0; k < 9; k++)
        put(
          'box',
          u + (k - 4) * (w / 9.4),
          y + 0.645,
          v,
          w / 9.4 + 0.004,
          0.02,
          d * 0.72,
          k % 2 ? LINEN : CLOTHS[(first + 2 + i) % 4]!,
          0.25,
        );
      for (const e of [-1, 1]) {
        for (const q of [-1, 1])
          pole([u + e * w * 0.38, y - 0.05, v + q * 0.3], [u + e * w * 0.38, y + 0.6, v - q * 0.2], 0.09, WOOD, 0.1);
        put('stone', u, up0(u, v + e * 0.6) + 0.26, v + e * 0.6, w, 0.07, 0.28, pick(PLANK, r), 0.2);
        for (const q of [-1.3, 0, 1.3])
          put('stone', u + q, up0(u + q, v + e * 0.6) + 0.1, v + e * 0.6, 0.1, 0.28, 0.24, DARK, 0.15);
      }
      for (let k = 0; k < 8; k++) {
        const [a, b] = [u - 1.2 + (k >> 1) * 0.8, v + (k % 2 ? 0.2 : -0.2)];
        put('cyl', a, y + 0.67, b, 0.19, 0.025, 0.19, '#f2ead9', 0.35);
        put('bud', a, y + 0.7, b, 0.11, 0.07, 0.11, pick(['#d29a55', '#c4574a', '#eccb6c', '#8fa957'], r), 0.4);
      }
      put('cyl', u, y + 0.74, v, 0.36, 0.17, 0.36, '#f3e3cf', 0.4);
      put('cyl', u, y + 0.86, v, 0.22, 0.1, 0.22, '#e8a9b6', 0.42);
      for (const q of [-0.8, 0.8]) {
        put('cyl', u + q, y + 0.77, v, 0.13, 0.22, 0.13, '#b0705a', 0.4);
        for (let k = 0; k < 3; k++)
          put('bud', u + q + (k - 1) * 0.08, y + 0.95, v, 0.12, 0.14, 0.12, pick(FLOWERS, r), 0.45);
      }
    });
  },
  [JETTY](f, r, up) {
    const y = planks(f) - samp(H, f.x, f.z),
      w = JETTY_WIDE,
      g = gradeOf(f),
      half = HEADS[g]!;
    if (g) {
      // the end widens into a deck with room for many
      for (let v = HEAD + 0.1, k = 0; v < JETTY_LONG; v += 0.235, k++)
        for (const e of [-1, 1])
          put(
            'stone',
            (e * (half + w)) / 2,
            y - 0.045,
            v,
            half - w + 0.02 + r() * 0.08,
            0.075,
            0.215,
            pick(PLANK, r),
            0.4 + k * 0.03,
            0,
            0,
            0,
            0.94 + r() * 0.1,
          );
      for (const q of [HEAD + 0.15, JETTY_LONG - 0.15]) put('box', 0, y - 0.14, q, half * 2, 0.12, 0.11, DARK, 0.3);
      for (const u of g > 1 ? [-half, -half / 2, half / 2, half] : [-half, half])
        for (const q of [HEAD + 0.15, JETTY_LONG - 0.12]) {
          const out = Math.abs(u) === half,
            top = y + (out ? 0.5 : -0.05),
            low = up(u, q) - 0.4;
          put('trunk', u, (top + low) / 2, q, 0.15, top - low, 0.15, WOOD, 0.4);
          if (out) put('cone', u, top + 0.04, q, 0.18, 0.1, 0.18, '#d9cdb4', 0.45);
        }
      for (const e of [-1, 1])
        put('box', e * half, y + 0.4, (HEAD + JETTY_LONG) / 2, 0.035, 0.035, 1.15, '#d2bd8c', 0.5);
      // towels for those who lie in the sun
      for (const e of [-1, 1])
        put(
          'box',
          g > 1 ? (e < 0 ? -0.75 : 0.85) : e * 1.05,
          y + 0.01,
          3.5,
          0.5,
          0.025,
          1,
          CLOTHS[e < 0 ? 1 : 2]!,
          0.55,
        );
    }
    if (g > 1) {
      // a striped hut to change in
      const { u, v, w: a, d } = CABIN;
      for (let k = 0; k < 6; k++) {
        const t = (k + 0.5) / 6 - 0.5,
          c = k % 2 ? LINEN : '#6f94ad';
        put('stone', u + t * a, y + 0.75, v - d / 2, a / 6, 1.5, 0.05, c, 0.5);
        if (k < 2 || k > 3) put('stone', u + t * a, y + 0.75, v + d / 2, a / 6, 1.5, 0.05, c, 0.5);
        for (const e of [-1, 1]) put('stone', u + (e * a) / 2, y + 0.75, v + t * d, 0.05, 1.5, d / 6, c, 0.5);
      }
      put('stone', u, y + 0.6, v + d / 2 + 0.01, 0.32, 1.2, 0.04, '#c4685a', 0.55);
      put('stone', u, y + 1.36, v + d / 2, 0.36, 0.28, 0.05, LINEN, 0.55);
      put('cone', u, y + 1.82, v, 1.5, 0.66, 1.36, '#c4685a', 0.6, 0, 0);
      put('bud', u, y + 2.16, v, 0.13, 0.13, 0.13, '#e3b34f', 0.65);
      // and a tower to jump from
      const { u: p, v: q, high } = TOWER;
      for (const e of [-0.3, 0.3])
        for (const o of [-0.3, 0.3]) put('trunk', p + e, y + high / 2, q + o, 0.1, high, 0.1, WOOD, 0.5);
      put('stone', p, y + high - 0.03, q + 0.12, 0.76, 0.08, 1, PLANK[0]!, 0.55);
      ladder([p - 0.75, y, q], [p - 0.32, y + high + 0.05, q], 0.42, WOOD);
      for (const o of [-0.34, 0.34]) {
        put('trunk', p + 0.34, y + high + 0.3, q + o, 0.06, 0.65, 0.06, WOOD, 0.6);
      }
      put('stone', p + 0.34, y + high + 0.6, q, 0.06, 0.06, 0.8, WOOD, 0.6);
    }
    for (let v = -0.45, k = 0; v < JETTY_LONG; v += 0.235, k++)
      put(
        'stone',
        (r() - 0.5) * 0.07,
        y - 0.045 - (v < 0 ? 0.03 : 0),
        v,
        w * 2 + r() * 0.12,
        0.075,
        0.215,
        pick(PLANK, r),
        k * 0.03,
        0,
        (r() - 0.5) * 0.06,
        0,
        0.94 + r() * 0.1,
      );
    for (const e of [-1, 1]) {
      put('box', e * w * 0.72, y - 0.14, JETTY_LONG / 2 - 0.15, 0.11, 0.12, JETTY_LONG + 0.4, DARK, 0.05);
      for (const v of [0.5, 1.75, 3, JETTY_LONG - 0.1]) {
        const top = y + (v > 4 ? 0.52 : v < 1 ? 0.4 : -0.03),
          low = up(e * w, v) - 0.4;
        put('trunk', e * (w + 0.03), (top + low) / 2, v, 0.15, top - low, 0.15, WOOD, 0.1 + v * 0.06);
        if (v > 4 || v < 1) put('cone', e * (w + 0.03), top + 0.04, v, 0.18, 0.1, 0.18, '#d9cdb4', 0.3 + v * 0.06);
      }
      // a rope from post to post
      for (let k = 0; k < 7; k++) {
        const t = (k + 0.5) / 7,
          at = 0.5 + t * (JETTY_LONG - 0.6),
          sag = 0.3 * 4 * t * (1 - t);
        put(
          'box',
          e * (w + 0.03),
          y + 0.36 + t * 0.1 - sag,
          at,
          0.035,
          0.035,
          0.62,
          '#d2bd8c',
          0.4,
          Math.atan((0.3 * 4 * (1 - 2 * t)) / (JETTY_LONG - 0.6)),
        );
      }
    }
    // a ladder into the water, and a towel on the rail
    for (const e of [-1, 1]) put('box', w * 0.45 * e, y - 0.32, JETTY_LONG + 0.08, 0.05, 0.95, 0.05, WOOD, 0.4, 0.06);
    for (const k of [0, 1, 2]) put('box', 0, y - 0.2 - k * 0.22, JETTY_LONG + 0.09, w, 0.045, 0.06, WOOD, 0.45);
    put('box', w * 0.55, y + 0.02, 1.35, 0.34, 0.03, 0.6, pick(CLOTHS, r), 0.5, 0, 0.12);
    put('cyl', -w * 0.6, y + 0.12, 1, 0.24, 0.24, 0.24, '#a8845f', 0.5);
  },
  [ARCHERY](f, r, up) {
    const { all, line, far } = rangeOf(f),
      /** how far out the outermost is, more than when there are only two */
      wide = all[all.length - 1]! - 0.85;
    all.forEach((u) => {
      const v = far,
        y = up(u, v);
      for (const e of [-1, 1]) pole([u + e * 0.42, y - 0.05, v + 0.05], [u + e * 0.1, y + 1.62, v + 0.12], 0.075, WOOD);
      pole([u, y - 0.05, v + 0.75], [u, y + 1.55, v + 0.14], 0.075, WOOD, 0.05);
      const rings = [LINEN, '#c4685a', LINEN, '#c4685a', '#e3b34f'];
      put('cyl', u, y + BUTT, v, 1.06, 0.16, 1.06, STRAW[1]!, 0.15, HALF - 0.07);
      rings.forEach((c, i) => {
        const s = 0.94 - i * 0.19;
        put('cyl', u, y + BUTT, v - 0.085 - i * 0.006, s, 0.02, s, c, 0.2 + i * 0.05, HALF - 0.07);
      });
      for (let k = 0; k < 2; k++) {
        const [a, b] = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5];
        put('box', u + a, y + BUTT + b, v - 0.3, 0.02, 0.02, 0.42, '#a8845f', 0.5, 0.05);
        put('box', u + a, y + BUTT + b, v - 0.48, 0.07, 0.07, 0.09, LINEN, 0.5, 0.05, 0, 0.78);
      }
    });
    // hay behind, and a line to stand at
    const n = 4 + Math.round(wide * 2);
    for (const [u, k] of [
      ...Array.from({ length: n }, (_, i) => [i - (n - 1) / 2, 0] as const),
      ...Array.from({ length: n - 1 }, (_, i) => [i - (n - 2) / 2, 1] as const),
    ])
      put(
        'stone',
        u,
        up(u, far + 0.85) + 0.22 + k * 0.42,
        far + 0.85,
        0.96,
        0.42,
        0.5,
        pick(STRAW, r),
        0.1 + k * 0.1,
        0,
        r() * 0.1,
      );
    for (let k = 0; k < 16; k++) {
      const [u, v] = [(r() - 0.5) * (3.8 + wide * 2), far + 0.6 + r() * 0.6];
      put('straw', u, up(u, v), v, 0.4, 0.3 + r() * 0.2, 0.4, pick(STRAW, r), 0.3, (r() - 0.5) * 0.8, r() * 6);
    }
    for (const e of [-1, 1])
      put('trunk', e * (1.6 + wide), up(e * (1.6 + wide), line + 0.5) + 0.2, line + 0.5, 0.1, 0.55, 0.1, WOOD, 0.1);
    put('box', 0, up(0, line + 0.5) + 0.38, line + 0.5, 3.2 + wide * 2, 0.04, 0.04, '#d2bd8c', 0.2);
    // pennants between tall poles at both ends, when it is a contest
    if (wide > 2)
      for (const e of [-1, 1]) {
        const x = e * (1.6 + wide);
        put('trunk', x, up(x, far + 0.8) + 1.4, far + 0.8, 0.1, 2.9, 0.1, WOOD, 0.2);
        for (let k = 0; k < 3; k++)
          put(
            'box',
            x - e * (0.2 + k * 0.24),
            up(x, far + 0.8) + 2.55 - k * 0.03,
            far + 0.8,
            0.25,
            0.5 - k * 0.12,
            0.03,
            CLOTHS[e < 0 ? 0 : 1]!,
            0.4,
          );
      }
    // a barrel of arrows
    const x0 = 1.75 + wide,
      y = up(x0, line - 0.2);
    put('cyl', x0, y + 0.25, line - 0.2, 0.36, 0.5, 0.36, '#a07a52', 0.2);
    for (const h of [0.12, 0.4]) put('cyl', x0, y + h, line - 0.2, 0.38, 0.05, 0.38, '#5e4a3a', 0.2);
    for (let k = 0; k < 6; k++) {
      const [a, b] = [(r() - 0.5) * 0.2, (r() - 0.5) * 0.2];
      put('box', x0 + a, y + 0.6, line - 0.2 + b, 0.02, 0.4, 0.02, '#c4a273', 0.3, b, 0, -a);
      put('box', x0 + a * 1.2, y + 0.78, line - 0.2 + b * 1.2, 0.06, 0.1, 0.06, pick(CLOTHS, r), 0.3, b, 0.6, -a);
    }
  },
  [MAYPOLE](f, r, up) {
    const g = gradeOf(f);
    const top = POLE.y + 0.75;
    put('trunk', 0, top / 2, 0, 0.17, top, 0.17, '#e9dcc0');
    for (let k = 0; k < 9; k++) put('cyl', 0, 0.35 + k * 0.38, 0, 0.19, 0.1, 0.19, CLOTHS[k % 4]!, k * 0.04, 0.32);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 6.283;
      put('block', Math.sin(a) * 0.24, 0.04, Math.cos(a) * 0.24, 0.24, 0.18, 0.2, pick(STONE, r), 0.05, 0, a);
    }
    // the wreath, with flowers in it
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * 6.283,
        [x, z] = [Math.sin(a) * 0.42, Math.cos(a) * 0.42];
      put('leaf', x, POLE.y - 0.02, z, 0.27, 0.22, 0.27, k % 2 ? '#7c9a3f' : '#6b8c42', 0.4 + k * 0.02);
      if (k % 2) put('bud', x * 1.22, POLE.y + 0.04, z * 1.22, 0.15, 0.15, 0.15, pick(FLOWERS, r), 0.6);
    }
    for (let k = 0; k < 4; k++)
      pole([Math.sin(k * 1.571) * 0.4, POLE.y, Math.cos(k * 1.571) * 0.4], [0, POLE.y + 0.5, 0], 0.03, '#d9cba8', 0.5);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05;
      put(
        'bud',
        Math.sin(a) * 0.09,
        top + 0.02 + (k % 2) * 0.07,
        Math.cos(a) * 0.09,
        0.17,
        0.17,
        0.17,
        pick(FLOWERS, r),
        0.65,
      );
    }
    // strings of pennants between posts around the ring
    const N = 6 + 2 * g,
      R = postsAt(g),
      /** how far it is from one to the next */
      span = 2 * R * Math.sin(Math.PI / N),
      at = (k: number): [number, number] => [
        Math.sin((k / N) * 6.283 + 0.52) * R,
        Math.cos((k / N) * 6.283 + 0.52) * R,
      ];
    for (let k = 0; k < N; k++) {
      const a = at(k),
        b = at(k + 1),
        [ya, yb] = [up(...a) + 1.72, up(...b) + 1.72];
      put('trunk', a[0], ya - 0.85, a[1], 0.085, 1.85, 0.085, WOOD, 0.1);
      put('bud', a[0], ya + 0.1, a[1], 0.15, 0.15, 0.15, pick(FLOWERS, r), 0.3);
      const turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      for (let i = 0; i < 9; i++) {
        const t = (i + 0.5) / 9,
          y = ya + (yb - ya) * t - 0.3 * 4 * t * (1 - t),
          [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        put(
          'box',
          x,
          y,
          z,
          span / 9 + 0.03,
          0.02,
          0.02,
          '#d2bd8c',
          0.35,
          0,
          turn,
          (yb - ya - 1.2 * (1 - 2 * t)) / span,
        );
        put('cone', x, y - 0.1, z, 0.17, 0.2, 0.025, CLOTHS[(i + k) % 4]!, 0.4, Math.PI, -turn);
      }
    }
    if (g > 1) {
      // benches to rest on, and a small floor for those who play
      for (const [u, v, turn] of RESTS) {
        put('stone', u, up(u, v) + 0.25, v, 1.4, 0.07, 0.32, pick(PLANK, r), 0.3, 0, turn);
        for (const e of [-0.5, 0.5]) {
          const [x, z] = [u + Math.cos(turn) * e, v - Math.sin(turn) * e];
          put('stone', x, up(x, z) + 0.09, z, 0.1, 0.28, 0.26, DARK, 0.3, 0, turn);
        }
      }
      for (const e of [-1, 1]) {
        put('cyl', e * 1, up(e, -3.9) + 0.22, -3.9, 0.36, 0.44, 0.36, '#a57c50', 0.35);
        for (let k = 0; k < 5; k++)
          put(
            'bud',
            e + Math.sin(k * 1.257) * 0.12,
            up(e, -3.9) + 0.52,
            -3.9 + Math.cos(k * 1.257) * 0.12,
            0.17,
            0.17,
            0.17,
            pick(FLOWERS, r),
            0.4,
          );
      }
    }
  },
};
/** A theatre with room for a stage and no more: a curtain, a striped awning, and benches on the grass */
const stage: Build = (f, r, up) => {
  const y = boards(f) - samp(H, f.x, f.z),
    [wide, deep] = sizeIn(PLAYHOUSE, f),
    {
      deck: { w, d, v },
      lip,
      benches,
    } = theatreIn(wide, deep),
    c = pick(CLOTHS, r);
  for (let k = 0; k < 13; k++)
    put(
      'stone',
      (k - 6) * (w / 13),
      y - 0.04,
      v,
      w / 13 - 0.015,
      0.09,
      d + r() * 0.08,
      pick(PLANK, r),
      k * 0.02,
      0,
      0,
      0,
      0.94 + r() * 0.1,
    );
  for (const e of [-1, 0, 1])
    for (const q of [-1, 1]) {
      const [a, b] = [e * (w / 2 - 0.1), v + q * (d / 2 - 0.08)],
        low = up(a, b) - 0.2;
      put('box', a, (y + low) / 2 - 0.05, b, 0.15, y - low, 0.15, DARK, 0.05);
    }
  put('box', 0, y - 0.15, v + d / 2 - 0.05, w, 0.13, 0.07, WOOD, 0.1);
  put('box', 0, y - 0.15, v - d / 2 + 0.05, w, 0.13, 0.07, WOOD, 0.1);
  // a drape under the front edge
  for (let k = 0; k < 13; k++)
    put('cone', (k - 6) * (w / 13), y - 0.22, v + d / 2 + 0.02, 0.33, 0.24, 0.03, k % 2 ? LINEN : c, 0.3, Math.PI);
  // curtain, poles and a striped awning
  const high = 2.25,
    back = v - d / 2 + 0.12;
  for (const e of [-1, 1]) {
    put('trunk', e * (w / 2 - 0.06), y + high / 2, back, 0.11, high, 0.11, WOOD, 0.15);
    put('trunk', e * (w / 2 - 0.06), y + high / 2 + 0.14, v + 0.5, 0.11, high + 0.28, 0.11, WOOD, 0.15);
    put('cone', e * (w / 2 - 0.06), y + high + 0.38, v + 0.5, 0.17, 0.26, 0.17, '#e3b34f', 0.4);
  }
  for (let k = 0; k < 11; k++)
    put(
      'cyl',
      (k - 5) * ((w - 0.2) / 11),
      y + high / 2 - 0.02,
      back,
      0.38,
      high - 0.12,
      0.13,
      k % 2 ? LINEN : c,
      0.2 + k * 0.02,
      0,
      0,
      0,
      0.92,
    );
  const long = 0.5 - (back - v) + 0.35;
  for (let k = 0; k < 11; k++) {
    const x = (k - 5) * ((w + 0.1) / 11);
    put(
      'box',
      x,
      y + high + 0.16,
      back + long / 2 - 0.15,
      (w + 0.1) / 11 + 0.004,
      0.045,
      long,
      k % 2 ? LINEN : c,
      0.35 + k * 0.02,
      -0.17,
    );
    put('cone', x, y + high + 0.2, back + long - 0.17, 0.35, 0.24, 0.035, k % 2 ? LINEN : c, 0.4, Math.PI);
  }
  // steps up at the sides, and a stool
  for (const e of [-1, 1])
    put('stone', e * (w / 2 + 0.22), up(e * (w / 2 + 0.2), v) + 0.12, v, 0.42, 0.26, 0.8, WOOD, 0.1);
  put('cyl', 0, y + 0.2, v - 0.35, 0.34, 0.07, 0.34, '#a07a52', 0.3);
  for (let k = 0; k < 3; k++)
    put('box', Math.sin(k * 2.1) * 0.1, y + 0.09, v - 0.35 + Math.cos(k * 2.1) * 0.1, 0.045, 0.2, 0.045, DARK, 0.3);
  if (wide > 4.6) {
    // painted trees at the sides, and lights along the front
    for (const e of [-1, 1]) {
      const x = e * (w / 2 + 0.5),
        low = up(x, back);
      put('stone', x, low + 0.95, back, 0.9, 1.9, 0.06, '#8fb3c6', 0.4);
      put('stone', x, low + 0.5, back + 0.05, 0.14, 0.9, 0.04, '#7a5f48', 0.42);
      put('bud', x, low + 1.35, back + 0.05, 0.78, 0.95, 0.06, '#7da04c', 0.44);
      put('bud', x - 0.12, low + 1.5, back + 0.08, 0.4, 0.45, 0.05, '#93b35c', 0.46);
      for (const q of [-1, 1]) put('trunk', x + q * 0.45, low + 1, back, 0.08, 2.1, 0.08, WOOD, 0.4);
    }
    for (let k = 0; k < 6; k++) {
      put('cyl', (k - 2.5) * 0.6, y + 0.05, v + d / 2 - 0.12, 0.16, 0.1, 0.16, '#4d443d', 0.5);
      put('glass', (k - 2.5) * 0.6, y + 0.13, v + d / 2 - 0.12, 0.1, 0.1, 0.1, 0, 0.5, 0, 0, 0, BURNS);
    }
  }
  if (wide > 7) {
    // lanterns on lines over those who look on
    const line: [number, number][] = [
      [-wide / 2 + 0.15, lip + 0.65],
      [wide / 2 - 0.15, lip + 0.65],
      [wide / 2 - 0.15, deep / 2 - 0.1],
      [-wide / 2 + 0.15, deep / 2 - 0.1],
    ];
    line.forEach((a, i) => {
      const b = line[(i + 1) % 4]!,
        [ya, yb] = [up(...a) + 2.7, up(...b) + 2.7];
      put('trunk', a[0], ya - 1.35, a[1], 0.12, 2.9, 0.12, WOOD, 0.3);
      put('bud', a[0], ya + 0.15, a[1], 0.2, 0.2, 0.2, '#e3b34f', 0.4);
      if (!i) return;
      const n = i === 2 ? 12 : 7,
        long = Math.hypot(b[0] - a[0], b[1] - a[1]),
        turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n,
          [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
          q = ya + (yb - ya) * t - 0.45 * 4 * t * (1 - t);
        put(
          'box',
          x,
          q,
          z,
          long / n + 0.03,
          0.025,
          0.025,
          '#5e4a3a',
          0.45,
          0,
          turn,
          (yb - ya - 1.8 * (1 - 2 * t)) / long,
        );
        if (k % 2) put('cone', x, q - 0.12, z, 0.17, 0.2, 0.03, CLOTHS[k % 4]!, 0.5, Math.PI, turn);
        else put('glass', x, q - 0.14, z, 0.15, 0.19, 0.15, 0, 0.5, 0, 0, 0, BURNS);
      }
    });
  }
  for (const [u, q] of benches) {
    const low = up(u, q);
    put('stone', u, low + 0.25, q, 1.5, 0.07, 0.3, pick(PLANK, r), 0.2);
    for (const e of [-0.55, 0.55]) put('stone', u + e, low + 0.09, q, 0.1, 0.28, 0.25, DARK, 0.2);
  }
};
/** `lod` is 0 close by and 2 far away. Only what is drawn by hand knows of it. */
export function fun(f: Fun, lod = 0) {
  const y = samp(H, f.x, f.z);
  setBorn(f.born);
  // mills, balloons and lanes side by side are all the same, and yet each a little different
  const grid = gridOf(f);
  if (grid) {
    grid.cells.forEach(([u, v], n) => {
      const [x, z] = from(f, u, v);
      one({ ...f, x, z, s: f.s + n * 7 }, y, lod, n);
    });
    frame(f.x, y, f.z, f.a);
    craft(f.s + 5, lod);
    grid.spare.forEach(([u, v], n) => SPARE[f.k!]?.(u, v, n));
    return;
  }
  one(f, y, lod);
}
function one(f: Fun, y: number, lod: number, nth = 0) {
  frame(f.x, y, f.z, f.a);
  setMade(madeOf(f));
  const up = (u: number, v: number) => samp(H, ...from(f, u, v)) - y;
  const by = openAir(f) ? undefined : (PLACES[f.k ?? 0] ?? TRADESMEN[f.k ?? 0] ?? HELD[f.k ?? 0] ?? MADE[f.k ?? 0]);
  if (openAir(f)) stage(f, rng(f.s), up);
  else if (by) {
    // there are three colours of each
    craft(f.s, lod, nth % 3);
    setLeast(lod * 0.16);
    by(up, f, y);
    setLeast(0);
  } else if (WORK[f.k ?? 0]) {
    craft(f.s, 0);
    WORK[f.k!]!(f, rng(f.s), up, pole);
  } else BUILD[f.k ?? 0]?.(f, rng(f.s), up);
  setMade(0);
}
/** Changes when the ground it stands on does */
export function groundUnder(f: Fun) {
  let h = 7 + tide(f);
  const [a, b] = TRADES[f.k ?? 0] ? [6, 6] : [3, 4.5],
    // further out in steps of the same length, so that a small one looks at what it always did
    [w, d = 0, ahead = 0, side = 0] = landOf(f),
    more = (half: number) => (altered(f) ? 1.5 * Math.ceil(Math.max(0, half) / 1.5) : 0),
    p = a + more(w / 2 + Math.abs(side) - a),
    q = b + more(d / 2 + Math.abs(ahead) - b);
  for (let u = -p; u <= p; u += 1.5)
    for (let v = -q; v <= q; v += 1.5) h = (Math.imul(h, 31) + Math.round(samp(H, ...from(f, u, v)) * 50)) | 0;
  return h;
}
