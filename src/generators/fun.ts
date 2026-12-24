import {
  ARCHERY,
  BENCHES,
  BUTTS,
  CAMP,
  DECK,
  JETTY,
  JETTY_LONG,
  JETTY_WIDE,
  LOGS,
  MAYPOLE,
  PICNIC,
  PLAYGROUND,
  POLE,
  SEESAW,
  STAGE,
  SWINGS,
  boards,
  from,
  planks,
} from '../core/fun';
import { H, samp } from '../core/grid';
import { pick, rng } from '../core/math';
import type { Fun, Rand } from '../core/types';
import { TRADES } from '../core/trades';
import { craft } from './craft';
import { frame, put, setBorn, setLeast } from './parts';
import { PLACES } from './places';
import { STONE } from './style';
import { TRADESMEN } from './trades';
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
  [CAMP](_, r, up) {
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
    for (const [u, v, turn] of LOGS)
      put('trunk', u, up(u, v) + 0.14, v, 0.29, 1.35, 0.29, pick(['#7a5b41', '#866449'], r), 0.2, 0, turn, HALF);
    // a tent on two poles, open towards the fire
    const c = pick(CLOTHS, r),
      [back, front, wide, high] = [-3, -1.42, 0.82, 1.42],
      y = Math.min(up(0, back), up(0, front)),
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
          0.045,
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
    // firewood
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [2, 0],
      [0.5, 1],
      [1.5, 1],
    ] as const)
      put('trunk', 1.5 + i * 0.17, up(1.6, -1.3) + 0.09 + j * 0.15, -1.45, 0.16, 0.6, 0.16, WOOD, 0.3, HALF);
  },
  [PLAYGROUND](_, r, up) {
    const y = up(0, 0) + SWINGS.y,
      c = pick(CLOTHS, r);
    for (const u of [-2.75, -0.05]) {
      for (const e of [-1, 1]) pole([u, up(u, e * 0.75) - 0.1, e * 0.78], [u, y + 0.16, e * -0.05], 0.115, WOOD, 0.05);
      put('box', u, up(u, 0) + 0.78, 0, 0.07, 0.08, 0.95, DARK, 0.12);
      put('cyl', u, y + 0.02, 0, 0.2, 0.09, 0.2, c, 0.25, 0, 0, HALF);
    }
    put('trunk', -1.4, y + 0.06, 0, 0.12, 3, 0.12, '#7d624a', 0.2, 0, 0, HALF);
    // pennants along the beam
    for (let k = 0; k < 9; k++)
      put('cone', -2.5 + k * 0.275, y - 0.1, 0.09, 0.17, 0.2, 0.03, CLOTHS[k % 4]!, 0.3 + k * 0.03, Math.PI);
    const m = up(SEESAW.u, 0);
    for (const e of [-1, 1])
      pole([SEESAW.u + e * 0.2, m - 0.05, e * 0.12], [SEESAW.u + e * 0.2, m + SEESAW.y + 0.06, 0], 0.13, DARK, 0.1);
    put('trunk', SEESAW.u, m + SEESAW.y, 0, 0.1, 0.56, 0.1, '#5b4636', 0.15, 0, 0, HALF);
    // a ball, and a hoop somebody left
    put('bud', 0.55, up(0.55, 1.1) + 0.13, 1.1, 0.27, 0.27, 0.27, c, 0.4);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * 6.283;
      put(
        'box',
        0.6 + Math.cos(a) * 0.27,
        up(0.6, -1) + 0.3 + Math.sin(a) * 0.27,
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
  },
  [PICNIC](_, r, up) {
    const c = pick(CLOTHS, r),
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
  },
  [JETTY](f, r, up) {
    const y = planks(f) - samp(H, f.x, f.z),
      w = JETTY_WIDE;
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
  [ARCHERY](_, r, up) {
    BUTTS.u.forEach((u) => {
      const v = BUTTS.far,
        y = up(u, v);
      for (const e of [-1, 1]) pole([u + e * 0.42, y - 0.05, v + 0.05], [u + e * 0.1, y + 1.62, v + 0.12], 0.075, WOOD);
      pole([u, y - 0.05, v + 0.75], [u, y + 1.55, v + 0.14], 0.075, WOOD, 0.05);
      const rings = [LINEN, '#c4685a', LINEN, '#c4685a', '#e3b34f'];
      put('cyl', u, y + BUTTS.y, v, 1.06, 0.16, 1.06, STRAW[1]!, 0.15, HALF - 0.07);
      rings.forEach((c, i) => {
        const s = 0.94 - i * 0.19;
        put('cyl', u, y + BUTTS.y, v - 0.085 - i * 0.006, s, 0.02, s, c, 0.2 + i * 0.05, HALF - 0.07);
      });
      for (let k = 0; k < 2; k++) {
        const [a, b] = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5];
        put('box', u + a, y + BUTTS.y + b, v - 0.3, 0.02, 0.02, 0.42, '#a8845f', 0.5, 0.05);
        put('box', u + a, y + BUTTS.y + b, v - 0.48, 0.07, 0.07, 0.09, LINEN, 0.5, 0.05, 0, 0.78);
      }
    });
    // hay behind, and a line to stand at
    for (const [u, k] of [
      [-1.5, 0],
      [-0.5, 0],
      [0.5, 0],
      [1.5, 0],
      [-1, 1],
      [0, 1],
      [1, 1],
    ] as const)
      put(
        'stone',
        u,
        up(u, 4.55) + 0.22 + k * 0.42,
        4.55,
        0.96,
        0.42,
        0.5,
        pick(STRAW, r),
        0.1 + k * 0.1,
        0,
        r() * 0.1,
      );
    for (let k = 0; k < 16; k++) {
      const [u, v] = [(r() - 0.5) * 3.8, 4.3 + r() * 0.6];
      put('straw', u, up(u, v), v, 0.4, 0.3 + r() * 0.2, 0.4, pick(STRAW, r), 0.3, (r() - 0.5) * 0.8, r() * 6);
    }
    for (const e of [-1, 1]) put('trunk', e * 1.6, up(e * 1.6, -3) + 0.2, -3, 0.1, 0.55, 0.1, WOOD, 0.1);
    put('box', 0, up(0, -3) + 0.38, -3, 3.2, 0.04, 0.04, '#d2bd8c', 0.2);
    // a barrel of arrows
    const y = up(1.75, -3.7);
    put('cyl', 1.75, y + 0.25, -3.7, 0.36, 0.5, 0.36, '#a07a52', 0.2);
    for (const h of [0.12, 0.4]) put('cyl', 1.75, y + h, -3.7, 0.38, 0.05, 0.38, '#5e4a3a', 0.2);
    for (let k = 0; k < 6; k++) {
      const [a, b] = [(r() - 0.5) * 0.2, (r() - 0.5) * 0.2];
      put('box', 1.75 + a, y + 0.6, -3.7 + b, 0.02, 0.4, 0.02, '#c4a273', 0.3, b, 0, -a);
      put('box', 1.75 + a * 1.2, y + 0.78, -3.7 + b * 1.2, 0.06, 0.1, 0.06, pick(CLOTHS, r), 0.3, b, 0.6, -a);
    }
  },
  [MAYPOLE](_, r, up) {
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
    const N = 6,
      R = 2.75,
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
        put('box', x, y, z, R / 9 + 0.03, 0.02, 0.02, '#d2bd8c', 0.35, 0, turn, (yb - ya - 1.2 * (1 - 2 * t)) / R);
        put('cone', x, y - 0.1, z, 0.17, 0.2, 0.025, CLOTHS[(i + k) % 4]!, 0.4, Math.PI, -turn);
      }
    }
  },
  [STAGE](f, r, up) {
    const y = boards(f) - samp(H, f.x, f.z),
      { w, d, v } = DECK,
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
    for (const [u, q] of BENCHES) {
      const low = up(u, q);
      put('stone', u, low + 0.25, q, 1.5, 0.07, 0.3, pick(PLANK, r), 0.2);
      for (const e of [-0.55, 0.55]) put('stone', u + e, low + 0.09, q, 0.1, 0.28, 0.25, DARK, 0.2);
    }
  },
};
/** `lod` is 0 close by and 2 far away. Only what is drawn by hand knows of it. */
export function fun(f: Fun, lod = 0) {
  const y = samp(H, f.x, f.z);
  setBorn(f.born);
  frame(f.x, y, f.z, f.a);
  const up = (u: number, v: number) => samp(H, ...from(f, u, v)) - y;
  const by = PLACES[f.k ?? 0] ?? TRADESMEN[f.k ?? 0];
  if (by) {
    craft(f.s, lod);
    setLeast(lod * 0.16);
    by(up, f, y);
    setLeast(0);
  } else if (WORK[f.k ?? 0]) WORK[f.k!]!(f, rng(f.s), up, pole);
  else BUILD[f.k ?? 0]?.(f, rng(f.s), up);
}
/** Changes when the ground it stands on does */
export function groundUnder(f: Fun) {
  let h = 7 + tide(f);
  const [a, b] = TRADES[f.k ?? 0] ? [6, 6] : [3, 4.5];
  for (let u = -a; u <= a; u += 1.5)
    for (let v = -b; v <= b; v += 1.5) h = (Math.imul(h, 31) + Math.round(samp(H, ...from(f, u, v)) * 50)) | 0;
  return h;
}
