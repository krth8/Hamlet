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
  LINE,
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
import type { Pt } from '../core/types';
import {
  DARK,
  HALF,
  PLANK,
  STONES,
  WOOD,
  afar,
  any,
  barrel,
  bush,
  chimney,
  crate,
  disc,
  dome,
  door,
  drum,
  flag,
  gable,
  heap,
  ladder,
  pole,
  put,
  r,
  ring,
  sack,
  walls,
  window,
} from './craft';
import { BURNS, EMBERS } from './parts';
import { BLUE, CLAY, COPPER, CREAM, GOLD, GREEN, INK, LOGS, RED, SHINGLE, SLATE, TURF, type Draw } from './places';

/** What the places in core/holdings look like. Each has a roof of a shape or a colour that none of the others has. */
const STRAW = ['#dcbd74', '#cfae64', '#e6cc8a'],
  TAR = ['#57504a', '#4d4641', '#625a53'],
  WHITE = ['#f1eadb', '#e8dfcc', '#f6f1e4'],
  ROPE = '#d2bd8c',
  OCHRE = ['#c98549', '#bd763d', '#d49458', '#b56c3a'],
  FRESH = ['#dcb980', '#d2ac70', '#e6c793'],
  WINE = '#8c3f52',
  IRON = '#5c5650';

/** A bench to sit on, looking the way +z does */
function bench(x: number, z: number, long = 1.2) {
  put('stone', x, 0.27, z, long, 0.07, 0.36, PLANK);
  put('stone', x, 0.6, z - 0.2, long, 0.24, 0.05, PLANK);
  for (const e of [-1, 1]) put('block', x + e * long * 0.38, 0.13, z, 0.12, 0.26, 0.32, STONES[1]!);
}
/** Boards, sorted and stacked, with sticks between the layers */
function stack(x: number, z: number, color: readonly string[], layers = 4) {
  for (let i = 0; i < layers; i++) {
    for (let j = 0; j < 4; j++) put('stone', x, 0.14 + i * 0.17, z - 0.36 + j * 0.24, 1.3, 0.1, 0.22, color);
    if (!afar()) for (const e of [-0.45, 0.45]) put('box', x + e, 0.06 + i * 0.17, z, 0.08, 0.07, 0.95, DARK);
  }
}
function logs(x: number, z: number) {
  for (let k = 0; k < 3; k++)
    for (let j = 0; j < 3 - k; j++) {
      const [y, q] = [0.17 + k * 0.28, z - 0.33 + j * 0.33 + k * 0.165];
      pole([x - 0.7, y, q], [x + 0.7, y, q], 0.32, LOGS);
      for (const e of [-1, 1]) put('cyl', x + e * 0.71, y, q, 0.24, 0.02, 0.24, '#dcb984', 0, 0, HALF);
    }
}
/** A barrel on its side, with its end towards +z */
function keg(x: number, y: number, z: number, s = 1) {
  put('cyl', x, y + 0.24 * s, z, 0.46 * s, 0.66 * s, 0.46 * s, '#9b7148', HALF);
  for (const e of [-0.2, 0.2]) put('cyl', x, y + 0.24 * s, z + e * s, 0.5 * s, 0.05, 0.5 * s, IRON, HALF);
}
/** Flowers in the grass */
function blooms(x: number, z: number, n: number, wide: number, deep: number, colors: readonly string[]) {
  for (let i = 0; i < (afar() ? n / 3 : n); i++) {
    const [p, q] = [x + (r() - 0.5) * wide, z + (r() - 0.5) * deep];
    put('leaf', p, 0.05, q, 0.22, 0.12, 0.22, TURF, 0, r() * 6);
    put('bud', p, 0.2, q, 0.16, 0.11, 0.16, colors);
  }
}

export const HELD: Record<number, Draw> = {
  // green curtains higher than a house, and a small dark hut under a hat of straw
  [HOPS](_, f) {
    const { hut, us, vs, poles, ladders } = hopsIn(...sizeIn(POLES, f)),
      [x, z] = hut,
      [w, d] = HOPHUT,
      TOP = 3.3;
    walls(x, z, w, d, 0, 1.6, 'plank', TAR);
    gable(x, z, w, d, 1.6, 1.7, STRAW, { along: 'z', wall: TAR, eave: 0.35, size: 0.4 });
    door(x, 0, z + d / 2 + 0.02, 0.85, 1.35, '#7d9a4e');
    window(x + w / 2 + 0.02, 1, z, 0.4, 0.45, HALF);
    sack(x + 0.9, 0, z + d / 2 + 0.25, '#b9b27a');
    const has = new Set(poles.map((p) => p.join())),
      hop = ['#c3cf7a', '#b3c267', '#d2dc90'],
      n = afar() ? 4 : 15;
    for (const [a, b] of poles) {
      pole([a, 0, b], [a, TOP, b], 0.09, WOOD);
      // wide where the leaves are, and thin at the top
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n,
          s = (afar() ? 0.66 : 0.4 + r() * 0.16) - Math.abs(k - 0.5) * 0.34,
          out = afar() ? 0 : 0.4,
          [p, q] = [a + (r() - 0.5) * out, b + (r() - 0.5) * out];
        put('leaf', p, 0.25 + k * 2.95, q, s, afar() ? 0.95 : s * 0.8, s, TURF, 0, r() * 6);
      }
      if (afar()) continue;
      for (let i = 0; i < 6; i++) {
        const t = r() * 6.3;
        put('cone', a + Math.sin(t) * 0.3, 0.8 + r() * 2, b + Math.cos(t) * 0.3, 0.13, 0.2, 0.13, hop, Math.PI);
      }
    }
    // wires from top to top, both ways
    us.forEach((u, i) =>
      vs.forEach((v, j) => {
        for (const to of [
          [us[i + 1], v],
          [u, vs[j + 1]],
        ])
          if (has.has([u, v].join()) && has.has(to.join())) pole([u, TOP, v], [to[0]!, TOP, to[1]!], 0.035, ROPE);
      }),
    );
    for (const [a, b] of ladders) {
      for (const e of [-0.2, 0.2]) pole([a + 0.75, 0, b + e], [a + 0.1, 2.6, b + e * 0.8], 0.07, WOOD);
      for (let i = 1; i < 7; i++) put('box', a + 0.75 - i * 0.093, i * 0.37, b, 0.05, 0.05, 0.42, WOOD);
    }
  },

  // yellow brick and a blue roof, with a red box on the gable where sacks go up
  [MALTHOUSE](_, f) {
    const { main, kiln, front, mats, stooks } = maltIn(...sizeIn(MALTING, f)),
      B = ['#d9bf84', '#cdb277', '#e3cb95'],
      R = ['#55708c', '#4c667f', '#627d99'],
      { u, v, w } = main;
    walls(u, v, w - 0.1, 3.5, 0, 3, 'stone', B);
    gable(u, v, w - 0.1, 3.5, 3, 1.5, R, { wall: B, end: 0.1 });
    door(u, 0, front + 0.02, 1.1, 1.6, '#4c667f');
    // two rows of small windows, close to each other
    const n = Math.max(2, Math.floor((w / 2 - 1) / 1.05));
    for (const e of [-1, 1])
      for (let i = 0; i < n; i++)
        for (const y of [1.05, 2.3]) window(u + e * (1.15 + i * 1.05), y, front, 0.34, 0.5, 0, '#f0e6cc');
    const x = u + w * 0.32;
    put('box', x, 3.55, front + 0.2, 1.1, 1.3, 1.3, '#a8483a');
    gable(x, front + 0.2, 1.15, 1.3, 4.2, 0.65, R, { along: 'z', wall: '#a8483a', eave: 0.15, end: 0.15 });
    put('box', x, 3.5, front + 0.87, 0.6, 0.85, 0.04, INK);
    pole([x, 4, front + 0.5], [x, 4, front + 1.25], 0.1, DARK);
    pole([x, 4, front + 1.15], [x, 1.9, front + 1.15], 0.04, ROPE);
    sack(x, 1.45, front + 1.15);
    // the kiln is square, with a cap that lets the damp out
    const [a, b] = kiln;
    walls(a, b, 2.5, 2.7, 0, 3.6, 'stone', B);
    for (let i = 0; i < 6; i++) {
      const k = 1 - i / 7.5;
      put('box', a, 3.75 + i * 0.3, b, 2.8 * k, 0.31, 3 * k, R);
    }
    put('box', a, 5.75, b, 0.75, 0.75, 0.75, CREAM);
    for (let i = 0; i < 3; i++) put('box', a, 5.55 + i * 0.2, b, 0.85, 0.05, 0.85, DARK);
    gable(a, b, 0.85, 0.85, 6.1, 0.4, R, { along: 'z', eave: 0.1, end: 0.1 });
    put('box', a, 0.45, front - 0.38, 0.9, 0.85, 0.1, INK);
    put('glass', a, 0.35, front - 0.32, 0.6, 0.45, 0.05, 0, 0, 0, 0, EMBERS);
    for (const e of [-1, 1]) sack(u + e * 1.35, 0, front + 0.25, e < 0 ? '#e0c98f' : '#cda564');
    // barley on mats, golden and brown
    mats.forEach(([p, q], i) => {
      put('box', p, 0.03, q, 2.3, 0.04, 1.15, '#b99a62');
      for (let k = 0; k < (afar() ? 6 : 22); k++) {
        const [s, t] = [p + (r() - 0.5) * 2, q + (r() - 0.5) * 0.9];
        put('bud', s, 0.07, t, 0.36, 0.08, 0.3, i % 2 ? '#c9974f' : '#e2bf6a');
      }
    });
    for (const [p, q] of stooks) {
      put('cone', p, 0.42, q, 0.5, 0.85, 0.5, STRAW);
      put('cone', p, 0.88, q, 0.42, 0.35, 0.42, STRAW[2]!, Math.PI);
      put('cyl', p, 0.6, q, 0.27, 0.06, 0.27, '#b08a4c');
    }
  },

  // a house of drawers in all colours, and boxes in the same out among the flowers
  [APIARY](_, f) {
    const [w, d] = sizeIn(MEADOW, f),
      { house: h, front, hives } = hivesIn(w, d),
      P = ['#e0a03c', '#6f94ad', '#f1e5ca', '#c4685a', '#7f9a68', '#b79ac4'],
      ROOF = ['#e0ab45', '#d49c38', '#eabb5c'];
    walls(h.u, h.v, h.w - 0.1, h.d - 0.1, 0.1, 2, 'plank', ['#8d6545', '#7f5a3e']);
    gable(h.u, h.v, h.w, h.d, 2.1, 1.3, ROOF, { wall: PLANK, eave: 0.55, end: 0.35, size: 0.3 });
    door(0, 0.1, front - 0.03, 0.7, 1.45, '#6f94ad');
    const n = Math.floor((h.w / 2 - 0.5) / 0.52);
    for (const e of [-1, 1])
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 4; j++) {
          const [x, y] = [e * (0.72 + i * 0.52), 0.42 + j * 0.43];
          put('box', x, y, front, 0.47, 0.38, 0.09, P[(i + j * 2 + (e > 0 ? 3 : 0)) % 6]!);
          put('box', x, y - 0.12, front + 0.06, 0.24, 0.05, 0.05, INK);
        }
    hives.forEach(([x, z], i) => {
      const c = P[(i * 5 + (i >> 2)) % 6]!;
      for (const e of [-1, 1])
        for (const q of [-1, 1]) put('box', x + e * 0.2, 0.16, z + q * 0.18, 0.07, 0.32, 0.07, DARK);
      put('box', x, 0.33, z + 0.05, 0.62, 0.06, 0.62, PLANK[0]!);
      put('box', x, 0.55, z, 0.54, 0.38, 0.5, c);
      put('box', x, 0.88, z, 0.54, 0.26, 0.5, i % 3 ? CREAM : c);
      put('box', x, 0.4, z + 0.26, 0.3, 0.05, 0.04, INK);
      put('box', x, 1.05, z, 0.66, 0.08, 0.62, '#b9c0c0');
      if (i % 4 === 1) put('block', x + 0.1, 1.14, z, 0.2, 0.12, 0.18, STONES);
    });
    blooms(0, (front + d / 2) / 2 + 0.5, Math.round(w * d * 0.9), w - 0.6, d / 2 - front - 1.4, [
      '#b9a4d6',
      '#e8a9b6',
      '#f3d58a',
      '#f5efe4',
      '#8fb0d6',
    ]);
    for (const e of [-1, 1]) {
      const x = e * (h.w / 2 + 0.75);
      if (Math.abs(x) + 0.5 < w / 2) bush(x, h.v, 0.95, ['#9a86c4', '#8f7ab8']);
    }
  },

  // low rows in lines, and a round hut of grey stones with a white tip
  [VINEYARD](_, f) {
    const { hut, rows } = vinesIn(...sizeIn(VINES, f)),
      [x, z] = hut,
      G = ['#a9a397', '#9c968a', '#b6b0a4'],
      line = [
        [1.32, 0],
        [1.1, 0.6],
        [0.72, 1.2],
        [0.3, 1.75],
      ] as const;
    drum(x, z, 0, 1.4, 1.15, 1.1, WHITE, '#e6dcc6');
    dome(x, z, 1.35, line, G, { wide: 0.26, thick: 0.12 });
    put('cone', x, 3.2, z, 0.3, 0.5, 0.3, WHITE[2]!);
    put('bud', x, 3.45, z, 0.16, 0.16, 0.16, WHITE[2]!);
    door(x, 0, z + 1.08, 0.65, 1.2, WINE);
    const vine = ['#7f9a4c', '#6f8a42', '#93a857', '#a8a552'],
      grape = ['#6d4478', '#7d4f86', '#5a3a66'];
    rows.forEach(({ v, from: a, to: b }, k) => {
      const long = b - a,
        n = Math.max(2, Math.round(long / 1.2)),
        m = Math.round(long / (afar() ? 0.8 : 0.26));
      for (let i = 0; i <= n; i++) pole([a + (i / n) * long, 0, v], [a + (i / n) * long, 1.25, v], 0.08, WOOD);
      for (const y of [0.6, 1.1]) pole([a, y, v], [b, y, v], 0.03, ROPE);
      for (let i = 0; i < m; i++) {
        const u = a + ((i + 0.5) / m) * long;
        const k = afar() ? 1 : 0.62 + r() * 0.3;
        put('leaf', u, 0.86 + r() * 0.36, v + (r() - 0.5) * 0.22, 0.6 * k, 0.55 * k, 0.5 * k, vine, 0, r() * 6);
        if (afar()) continue;
        if (i % 5 === 0) pole([u, 0, v], [u + 0.06, 0.8, v], 0.09, '#6b4f3a');
        for (const e of [-1, 1])
          if (r() < 0.36) {
            const g = (k + (i >> 3)) % 4 === 3 ? '#c2cc7a' : any(grape),
              q = v + e * 0.24;
            put('bud', u, 0.74, q, 0.17, 0.17, 0.15, g);
            put('bud', u, 0.62, q, 0.11, 0.15, 0.1, g);
          }
      }
      // roses at the ends, which fall ill before the vines do
      bush(b + 0.1, v, 0.5, '#5f8240');
      for (let i = 0; i < 4; i++) {
        const [p, y] = [b + 0.1 + (r() - 0.5) * 0.4, 0.35 + r() * 0.2];
        put('bud', p, y, v + 0.18, 0.13, 0.13, 0.13, RED);
      }
    });
    barrel(x + 0.95, 0, z + 1.1);
  },

  // long and low with red tiles, and vines on a frame before the vats
  [WINERY](_, f) {
    const [w, d] = sizeIn(CELLAR, f),
      { house: h, front, v, bays, casks } = wineIn(w, d);
    walls(h.u, h.v, h.w - 0.1, h.d - 0.1, 0, 1.9, 'plaster', '#ecd9b0', '#c9a97a');
    gable(h.u, h.v, h.w - 0.1, h.d - 0.1, 1.9, 1.15, CLAY, { wall: '#ecd9b0', eave: 0.4, end: 0.15, size: 0.3 });
    // a gate wide enough for the largest cask, under an arch of stone
    door(0, 0, front - 0.04, 1.5, 1.45, WINE, 0, '#6d3040');
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * Math.PI;
      put('block', Math.sin(a) * 0.95, 1.45 + Math.cos(a) * 0.5, front + 0.05, 0.3, 0.26, 0.22, STONES, 0, 0, -a);
    }
    for (let x = 2; x < h.w / 2 - 0.5; x += 1.7)
      for (const e of [-1, 1]) window(e * x, 1.1, front - 0.04, 0.4, 0.55, 0, '#c9a97a', WINE);
    chimney(h.w / 2 - 1, h.v - 0.7, 2, 3.7, 0.4, WHITE);
    // the frame
    const X = w / 2 - 0.5,
      n = Math.max(2, Math.round((2 * X) / 3)),
      Z = v + 1.15;
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * 2 * X;
      pole([x, 0, Z], [x, 2.45, Z], 0.14, WOOD);
      pole([x, 2.45, Z + 0.25], [x, 2.25, front - 0.1], 0.1, WOOD);
    }
    for (const q of [Z - 0.1, Z - 0.9]) pole([-X - 0.2, 2.5, q], [X + 0.2, 2.5, q], 0.1, WOOD);
    for (let i = 0; i < w * (afar() ? 1.5 : 3.4); i++) {
      const [x, z] = [(r() - 0.5) * 2 * X, Z - 0.1 + (r() - 0.6) * 0.5];
      put('leaf', x, 2.55, z, 0.55, 0.3, 0.5, ['#7f9a4c', '#93a857', '#6f8a42'], 0, r() * 6);
      if (i % 3 === 0) put('cone', x, 2.28, z, 0.17, 0.3, 0.17, '#6d4478', Math.PI);
    }
    for (const { u, press } of bays) {
      if (!press) {
        // to be trodden in, with a step up
        put('cyl', u, 0.35, v, 1.5, 0.6, 1.5, '#a5764a');
        for (const y of [0.18, 0.55]) put('cyl', u, y, v, 1.56, 0.07, 1.56, IRON);
        put('cyl', u, 0.64, v, 1.38, 0.05, 1.38, '#6d3a56');
        for (let i = 0; i < 16; i++) {
          const [a, q] = [r() * 6.3, Math.sqrt(r()) * 0.58],
            c = ['#7d4f86', '#6d4478', '#8a5a72'];
          put('bud', u + Math.sin(a) * q, 0.68, v + Math.cos(a) * q, 0.16, 0.12, 0.16, c);
        }
        put('stone', u, 0.14, v + 0.9, 0.6, 0.26, 0.3, PLANK);
        continue;
      }
      for (const e of [-1, 1]) pole([u + e * 0.62, 0, v], [u + e * 0.62, 1.85, v], 0.2, DARK);
      put('stone', u, 1.8, v, 1.6, 0.24, 0.3, DARK);
      put('stone', u, 0.22, v, 1.5, 0.2, 1, DARK);
      put('cyl', u, 1.45, v, 0.17, 1.4, 0.17, '#b39067');
      put('cyl', u, 0.98, v, 0.85, 0.12, 0.85, PLANK[1]!);
      ring(12, 0.42, (x, z, a) => put('stone', u + x, 0.62, v + z, 0.16, 0.62, 0.06, PLANK, 0, a));
      pole([u - 0.8, 1.2, v + 0.35], [u + 0.8, 1.2, v - 0.35], 0.09, WOOD);
      put('cyl', u - 0.35, 0.15, v + 0.65, 0.4, 0.3, 0.4, '#a5764a');
      put('cyl', u - 0.35, 0.3, v + 0.65, 0.32, 0.03, 0.32, WINE);
    }
    casks.forEach(([x, z], i) => {
      keg(x, 0.08, z, 1.35);
      if (i % 2 && !afar()) put('bud', x, 0.4, z + 0.46, 0.14, 0.14, 0.05, WINE);
    });
  },

  // white below and brown above, under a wide roof with stones on it
  [CREAMERY](_, f) {
    const { at, front, cells } = dairyIn(...sizeIn(DAIRYING, f)),
      [x, z] = at,
      [w, d] = CHALET,
      B = ['#8a5a3a', '#7c5033', '#976544'];
    walls(x, z, w - 0.1, d - 0.1, 0, 1.7, 'plaster', WHITE, WHITE);
    walls(x, z, w + 0.1, d + 0.1, 1.7, 1, 'plank', B);
    gable(x, z, w + 0.1, d + 0.1, 2.7, 1.15, SHINGLE, { along: 'z', wall: B, eave: 0.75, end: 0.7, size: 0.4 });
    for (const e of [-1, 1])
      for (let i = 0; i < 3; i++) put('block', x + e * 1.6, 3.2, z - 1.5 + i * 1.5, 0.28, 0.2, 0.28, STONES, 0, r());
    door(x, 0, front - 0.03, 0.9, 1.45, '#6f94ad');
    for (const e of [-1, 1]) {
      window(x + e * 1.35, 0.95, front - 0.03, 0.5, 0.6, 0, '#6f94ad', '#6f94ad');
      window(x + e * 1.2, 2.25, front + 0.08, 0.42, 0.5, 0, CREAM, RED);
    }
    // the balcony, with flowers on it
    put('stone', x, 1.72, front + 0.35, w, 0.09, 0.7, PLANK);
    put('stone', x, 2.15, front + 0.68, w, 0.07, 0.07, B);
    for (let i = 0; i < 15; i++) put('box', x + (i / 14 - 0.5) * (w - 0.1), 1.93, front + 0.68, 0.1, 0.4, 0.04, B);
    for (let i = 0; i < 20; i++) {
      const u = x + ((i + 0.5) / 20 - 0.5) * w;
      put('leaf', u, 2.2, front + 0.75, 0.24, 0.2, 0.22, TURF);
      put('bud', u, 2.27, front + 0.8, 0.13, 0.13, 0.13, [RED, '#e8a9b6', CREAM]);
    }
    // a whole cheese under the ridge, with a slice gone
    disc(x, 3.2, front + 0.12, 0.6, 0.12, '#e8c25a');
    put('box', x, 3.36, front + 0.19, 0.14, 0.3, 0.02, '#c99a3c');
    chimney(x - 1, z - 1, 2.8, 4.2, 0.42, WHITE);
    // the churn, and cans of milk by the wall
    put('cyl', x + 1.7, 0.36, front + 0.55, 0.4, 0.72, 0.4, '#c9a673');
    for (const y of [0.15, 0.55]) put('cyl', x + 1.7, y, front + 0.55, 0.44, 0.05, 0.44, IRON);
    pole([x + 1.7, 0.7, front + 0.55], [x + 1.7, 1.45, front + 0.6], 0.06, WOOD);
    for (const u of [-1.9, -1.55, -1.2]) {
      put('cyl', x + u, 0.24, front + 0.25, 0.27, 0.48, 0.27, '#b9c3c6');
      put('cyl', x + u, 0.54, front + 0.25, 0.17, 0.14, 0.17, '#c9d2d4');
    }
    cells.forEach(([a, b], i) => {
      if (i % 4 === 2) {
        // cans that wait for the cart
        put('stone', a, 0.22, b, 1.4, 0.07, 0.6, PLANK);
        for (const e of [-0.5, 0.5]) put('stone', a + e, 0.1, b, 0.1, 0.2, 0.5, DARK);
        for (const e of [-0.45, 0, 0.45]) {
          put('cyl', a + e, 0.52, b, 0.36, 0.55, 0.36, '#b9c3c6');
          put('cyl', a + e, 0.85, b, 0.22, 0.16, 0.22, '#c9d2d4');
        }
        return;
      }
      // cheese on shelves that the wind blows through, and every fourth is cloths to dry
      for (const e of [-0.6, 0.6])
        for (const q of [b - 0.24, b + 0.24]) pole([a + e, 0, q], [a + e, 1.45, q], 0.07, WOOD);
      if (i % 4 === 3) {
        pole([a - 0.6, 1.4, b], [a + 0.6, 1.4, b], 0.05, WOOD);
        for (const e of [-0.3, 0.02, 0.34]) put('box', a + e, 1.05, b, 0.27, 0.66, 0.04, WHITE);
        return;
      }
      for (const y of [0.35, 0.78, 1.21]) {
        put('stone', a, y, b, 1.3, 0.05, 0.52, PLANK);
        for (let k = 0; k < 4; k++) {
          if (afar() && k % 2) continue;
          put('cyl', a - 0.45 + k * 0.3, y + 0.1, b, 0.28, 0.15, 0.28, ['#e8c25a', '#f0d88a', '#d9a441', '#f3ead0']);
        }
      }
      put('stone', a, 1.62, b, 1.5, 0.06, 0.8, SHINGLE, 0.2);
    });
  },

  // a wound in the ground, as orange as rust, and a horse that goes round and round
  [CLAYPIT](_, f) {
    const { shed, bank, foot, heaps, mill, racks } = clayIn(...sizeIn(DIGGINGS, f)),
      [x, z] = shed;
    put('box', bank.u, 0.02, foot + 0.9, bank.w, 0.05, 2.2, OCHRE[2]!);
    // steps of clay up to the edge, where there still is grass
    const n = Math.round(bank.w / 0.62);
    for (let i = 0; i < n; i++) {
      const u = bank.u + ((i + 0.5) / n - 0.5) * bank.w;
      for (const [y, v, h] of [
        [0.28, 0.25, 0.6],
        [0.72, 0, 0.5],
        [1.1, -0.22, 0.4],
      ] as const)
        put('block', u, y, bank.v + v, 0.7, h, 0.62, OCHRE, (r() - 0.5) * 0.15, (r() - 0.5) * 0.3);
      if (i % 2) put('leaf', u, 1.34, bank.v - 0.3, 0.8, 0.26, 0.5, TURF, 0, r() * 6);
    }
    for (let i = 0; i < bank.w * 2; i++) {
      const [u, v] = [bank.u + (r() - 0.5) * bank.w, foot + 0.4 + r() * 1.4];
      put('block', u, 0.08, v, 0.26, 0.16, 0.24, OCHRE, r(), r() * 6);
    }
    // water gathers where it is deepest
    put('cyl', bank.u + bank.w * 0.28, 0.05, foot + 1.35, 1.5, 0.03, 0.8, '#8fb3b0');
    for (const [a, b] of heaps) heap(a, b, 0.62, 0.55, 22, 0.32, OCHRE);
    walls(x, z, 2.9, 2.1, 0, 1.5, 'plank', PLANK);
    gable(x, z, 2.9, 2.1, 1.5, 0.95, ['#c4754a', '#b5683f', '#d28658'], { wall: PLANK, eave: 0.35 });
    door(x, 0, z + 1.06, 0.9, 1.3, '#a5573a');
    for (const [e, c] of [
      [-1, '#b5653f'],
      [1, '#c98a5a'],
    ] as const) {
      put('bud', x + e * 1.05, 0.26, z + 1.35, 0.42, 0.5, 0.42, c);
      put('cyl', x + e * 1.05, 0.52, z + 1.35, 0.26, 0.1, 0.26, c);
    }
    // the mill: a tub with a shaft in it, and an arm that the horse draws around
    const [a, b] = mill;
    put('cyl', a, 0.02, b, 3.7, 0.05, 3.7, '#b98a5c');
    put('cyl', a, 0.6, b, 1.05, 1.2, 1.05, '#9b7148');
    for (const y of [0.2, 1]) put('cyl', a, y, b, 1.12, 0.08, 1.12, IRON);
    put('cyl', a, 1.2, b, 0.9, 0.06, 0.9, OCHRE[1]!);
    pole([a, 1, b], [a, 2.3, b], 0.18, DARK);
    put('box', a, 0.3, b + 0.62, 0.34, 0.34, 0.3, OCHRE[0]!);
    // bricks and tiles that dry
    racks.forEach(([p, q], k) => {
      if (k % 3 === 2) {
        // and what is done, in a pile
        for (let y = 0; y < 4 - (k % 2); y++)
          for (let i = 0; i < 7 - y; i++)
            put('box', p - 0.84 + (i + y / 2) * 0.28, 0.1 + y * 0.18, q, 0.25, 0.16, 0.55, [
              '#b8623c',
              '#a9552f',
              '#c4714a',
            ]);
        return;
      }
      for (const e of [-1, 0, 1]) for (const o of [-0.2, 0.2]) pole([p + e, 0, q + o], [p + e, 1.1, q + o], 0.07, WOOD);
      for (const y of [0.3, 0.7, 1.08]) {
        put('stone', p, y, q, 2.1, 0.05, 0.45, PLANK);
        if (y > 1) continue;
        for (let i = 0; i < 8; i++)
          put('box', p - 0.88 + i * 0.25, y + 0.11, q, 0.18, 0.16, 0.36, k % 2 ? '#c4754a' : OCHRE);
      }
      put('stone', p, 1.35, q, 2.4, 0.05, 0.75, SHINGLE, 0.22);
    });
  },

  // half a barrel turned over, with hoops and all
  [COOPER](_, f) {
    const { at, front, cells } = cooperIn(...sizeIn(STAVES, f)),
      [x, z] = at,
      [w, d] = VAULT,
      S = ['#a8733f', '#996637', '#b7834c'],
      R = w / 2 + 0.05,
      [low, high] = [1, 2.35],
      n = 15;
    walls(x, z, w - 0.2, d - 0.2, 0, low, 'stone', STONES);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n - 0.5) * Math.PI,
        [p, q] = [Math.sin(a), Math.cos(a)],
        lean = -Math.atan2(high * p, R * q),
        long = (Math.PI / n) * Math.hypot(R * q, high * p);
      put('stone', x + p * R, low + q * high, z, long + 0.02, 0.12, d + 0.5, S, 0, 0, lean);
      for (const e of [-1, -0.36, 0.36, 1]) {
        const v = z + e * (d / 2 + 0.08);
        put('box', x + p * (R + 0.05), low + q * (high + 0.06), v, long + 0.05, 0.08, 0.16, IRON, 0, 0, lean);
      }
    }
    // the ends are its lid
    for (const e of [-1, 1])
      for (let i = 0; i < 9; i++) {
        const y = ((i + 0.5) / 9) * high,
          half = R * Math.sqrt(1 - (y / high) ** 2);
        put('box', x, low + y, z + e * (d / 2 - 0.08), 2 * half, high / 9 - 0.01, 0.1, S);
      }
    door(x, 0, front - 0.02, 1.2, 1.6, '#5f7a6a');
    for (const e of [-1, 1]) window(x + e * 1.25, 1.35, front - 0.02, 0.42, 0.5);
    disc(x, 2.6, front + 0.05, 0.36, 0.14, INK);
    chimney(x - 0.9, z - 0.9, 2.8, 4.1, 0.4);
    for (const e of [0, 0.2]) pole([x - 1.6 + e, 0, front + 0.4], [x - 1.35 + e, 1.3, front], 0.09, FRESH);
    cells.forEach(([a, b], i) => {
      if (i % 3 === 0) {
        // staves piled crosswise, so that the wind gets to them
        for (let k = 0; k < 8; k++)
          for (const e of [-1, 0, 1])
            if (k % 2) put('stone', a + e * 0.36, 0.07 + k * 0.13, b, 0.18, 0.08, 0.95, FRESH);
            else put('stone', a, 0.07 + k * 0.13, b + e * 0.32, 1.05, 0.08, 0.18, FRESH);
      } else if (i % 3 === 1) {
        for (const e of [-0.45, 0.45]) barrel(a + e, 0, b, 1.35, S);
        barrel(a, 0.74, b, 1.25, S);
      } else {
        // one that is not done: it stands open over a fire that bends the wood
        ring(11, 0.4, (u, v, t) => put('stone', a + u, 0.5, b + v, 0.19, 0.95, 0.05, FRESH, 0, t));
        put('cyl', a, 0.75, b, 0.84, 0.07, 0.84, IRON);
        put('glass', a, 0.25, b, 0.4, 0.3, 0.4, 0, 0, 0, 0, EMBERS);
        for (const e of [-0.6, 0.62]) put('cyl', a + e, 0.04, b + 0.15, 0.5, 0.05, 0.5, IRON);
      }
    });
  },

  // a long roof of new boards over a log on its way through the saw
  [SAWMILL](_, f) {
    const { at, cells } = sawIn(...sizeIn(PLANKS, f)),
      [x, z] = at,
      [w, d] = MILLHALL,
      left = x - w / 2,
      mid = left + FILING + (w - FILING) / 2,
      R = left + FILING / 2,
      end = z + d / 2;
    walls(R, z, FILING - 0.1, d - 0.1, 0, 2.2, 'log', LOGS);
    // a roof over the room, and a lower one over the saw
    gable(R, z, FILING, d, 2.35, 1.35, FRESH, { wall: LOGS, eave: 0.45, end: 0.2, size: 0.42 });
    gable(mid + 0.1, z, w - FILING - 0.2, d, 2.2, 1.3, FRESH, { wall: LOGS, eave: 0.45, end: 0.2, size: 0.42 });
    door(R, 0, end + 0.02, 0.85, 1.4, RED);
    window(left - 0.02, 1.2, z, 0.5, 0.5, -HALF);
    // a blade over the door
    disc(R, 2.55, end + 0.52, 0.8, 0.05, '#aab2b6');
    ring(14, 0.42, (a, b, t) => put('cone', R + a, 2.55 + b, end + 0.52, 0.13, 0.16, 0.05, '#aab2b6', 0, 0, -t));
    for (const a of [left + FILING + 0.1, mid, x + w / 2 - 0.1])
      for (const e of [-1.5, 1.5]) {
        pole([a, 0, z + e], [a, 2.25, z + e], 0.18, WOOD);
        if (a > left + FILING + 0.2) pole([a, 1.6, z + e], [a - 0.6, 2.2, z + e], 0.1, WOOD);
      }
    // rails to roll on, and the frame with the blade
    for (const e of [-1, 1]) put('stone', mid, 0.3, z + e * 0.28, 4.2, 0.12, 0.1, DARK);
    for (let i = 0; i < 6; i++) put('stone', mid - 1.9 + i * 0.76, 0.12, z, 0.12, 0.24, 0.8, DARK);
    for (const e of [-1, 1]) pole([mid, 0, z + e * 0.55], [mid, 2.3, z + e * 0.55], 0.16, DARK);
    for (const y of [1.5, 2.1]) put('stone', mid, y, z, 0.16, 0.12, 1.2, DARK);
    put('box', mid, 0.95, z, 0.03, 1.1, 0.16, '#b8c0c4');
    heap(mid + 0.5, z - 0.75, 0.6, 0.35, 16, 0.22, ['#ecd29a', '#e2c488']);
    cells.forEach(([a, b], i) => (i % 2 ? logs(a, b) : stack(a, b, FRESH, 3 + (i % 3))));
  },

  // a tower with a clock in the middle of it all, and a flag on each side
  [TOWNHALL](_, f) {
    const [W, D] = sizeIn(COUNCIL, f),
      { main, front, benches, trees } = hallIn(W, D),
      B = ['#a8584a', '#9c4f42', '#b36455'],
      S = '#ead9b8',
      { v, w } = main,
      X = w / 2 - 0.05;
    walls(0, v, w - 0.1, 3.9, 0, 0.5, 'stone', STONES);
    walls(0, v, w - 0.2, 3.8, 0.5, 3.3, 'stone', B);
    // bands of light stone around it. Only around, or they would be floors in the rooms.
    for (const [y, high] of [
      [2.2, 0.14],
      [3.85, 0.2],
    ] as const)
      for (const e of [-1, 1]) {
        put('box', 0, y, v + e * 1.92, w + 0.04, high, 0.2, S);
        put('box', e * (X - 0.06), y, v, 0.2, high, 3.9, S);
      }
    gable(0, v, w - 0.3, 3.8, 3.9, 1.7, SLATE, { eave: 0.15, end: -0.1 });
    // gables that go up in steps
    for (const e of [-1, 1])
      for (let i = 0; i < 5; i++) {
        put('box', e * (X - 0.05), 4.05 + i * 0.42, v, 0.3 + (i % 2) * 0.012, 0.44, 4 - i * 0.85, B);
        put('box', e * (X - 0.05), 4.29 + i * 0.42, v, 0.38, 0.07, 4.1 - i * 0.85, S);
      }
    const n = Math.max(2, Math.floor((X - 1.4) / 1.15));
    for (const e of [-1, 1])
      for (const y of [1.35, 3]) {
        for (let i = 0; i < n; i++) window(e * (1.4 + ((i + 0.5) / n) * (X - 1.6)), y, front - 0.08, 0.5, 0.95, 0, S);
        for (const q of [-0.9, 0.9]) window(e * X, y, v + q, 0.5, 0.9, e * HALF, S);
      }
    // the tower stands out from the rest, with nothing of it in the rooms
    const z = front + 0.5,
      out = z + 0.8;
    walls(0, z, 2, 1.6, 0, 6.3, 'stone', B);
    for (const y of [2.25, 3.9, 6.35]) put('box', 0, y, z, 2.2, 0.16, 1.8, S);
    door(0, 0.45, out + 0.02, 1, 1.5, '#5f7a6a', 0, S);
    window(0, 3.25, out + 0.02, 0.6, 1, 0, S);
    put('stone', 0, 2.72, out + 0.27, 1.7, 0.1, 0.62, STONES[2]!);
    for (let i = 0; i < 7; i++) put('cyl', -0.75 + i * 0.25, 2.95, out + 0.51, 0.08, 0.4, 0.08, S);
    put('stone', 0, 3.17, out + 0.51, 1.75, 0.08, 0.12, S);
    // a clock to the front and one to each side
    disc(0, 5.2, out + 0.05, 1.25, 0.08, GOLD);
    disc(0, 5.2, out + 0.07, 1.08, 0.12, CREAM);
    put('box', 0, 5.37, out + 0.15, 0.06, 0.38, 0.03, INK);
    put('box', 0.1, 5.14, out + 0.15, 0.07, 0.28, 0.03, INK, 0, 0, 0.9);
    for (const e of [-1, 1]) {
      put('cyl', e * 1.03, 5.2, z, 1.25, 0.08, 1.25, GOLD, 0, 0, HALF);
      put('cyl', e * 1.05, 5.2, z, 1.08, 0.12, 1.08, CREAM, 0, 0, HALF);
      put('box', e * 1.13, 5.37, z, 0.03, 0.38, 0.06, INK);
      put('box', e * 1.13, 5.14, z - e * 0.1, 0.03, 0.28, 0.07, INK, e * 0.9);
    }
    const line = [
      [1.25, 0],
      [0.95, 0.35],
      [0.55, 0.7],
      [0.4, 1.3],
      [0.06, 2.2],
    ] as const;
    dome(0, z, 6.4, line, COPPER, { wide: 0.3 });
    put('bud', 0, 8.7, z, 0.24, 0.24, 0.24, GOLD);
    put('box', 0.2, 8.95, z, 0.6, 0.2, 0.04, GOLD);
    for (let i = 0; i < 3; i++)
      put('block', 0, 0.38 - i * 0.14, out + 0.12 + i * 0.12, 1.7 + i * 0.3, 0.18, 0.36, STONES[2]!);
    for (const e of [-1, 1]) flag(e * (W / 2 - 0.5), 0, D / 2 - 0.4, e < 0 ? BLUE : RED, 4.4);
    // what is new hangs by the door
    put('box', 1.6, 1.05, front + 0.03, 0.85, 0.65, 0.08, DARK);
    for (const [a, y] of [
      [-0.2, 0.1],
      [0.18, 0.06],
      [-0.05, -0.16],
    ] as const)
      put('box', 1.6 + a, 1.05 + y, front + 0.08, 0.24, 0.26, 0.02, WHITE);
    for (const [a, b] of benches) bench(a, b);
    for (const [a, b] of trees) {
      put('cyl', a, 0.2, b, 0.95, 0.4, 0.95, STONES[1]!);
      put('trunk', a, 0.9, b, 0.16, 1.3, 0.16, WOOD);
      put('leaf', a, 1.95, b, 1.15, 1.2, 1.15, ['#6f9440', '#7da04c']);
      if (!afar()) put('leaf', a + 0.15, 2.5, b, 0.75, 0.7, 0.75, '#86a84f');
    }
  },

  // as yellow as butter with a golden horn, and doves that know the way
  [POST](_, f) {
    const { at, front, cells } = postIn(...sizeIn(MAILS, f)),
      [x, z] = at,
      [w, d] = OFFICE,
      Y = '#ecc45c',
      R = ['#8c4a3a', '#7d4032', '#9a5644'];
    walls(x, z, w - 0.1, d - 0.1, 0, 2.3, 'plaster', Y, CREAM);
    put('box', x, 0.16, z, w + 0.1, 0.32, d + 0.1, STONES[1]!);
    gable(x, z, w - 0.1, d - 0.1, 2.3, 1.7, R, { wall: Y, wood: CREAM });
    door(x, 0, front - 0.02, 0.85, 1.55, '#3f6f9e', 0, CREAM);
    for (const u of [-0.95, 0.95, 1.75]) window(x + u, 1.35, front - 0.02, 0.42, 0.75, 0, CREAM);
    for (const e of [-1, 1])
      for (const q of [-0.8, 0.8]) window(x + e * (w / 2 - 0.03), 1.35, z + q, 0.42, 0.75, e * HALF, CREAM);
    // a gable over the door, with the horn in it
    gable(x, front - 0.5, 1.5, 1.2, 2.35, 0.95, R, { along: 'z', wall: Y, eave: 0.2, end: 0.16, size: 0.26 });
    ring(10, 0.2, (a, b) => put('bud', x + a, 2.72 + b, front + 0.22, 0.11, 0.11, 0.08, GOLD));
    put('cone', x + 0.32, 2.66, front + 0.22, 0.24, 0.26, 0.1, GOLD, 0, 0, HALF);
    chimney(x + 1.3, z - 0.8, 2.6, 4.4, 0.4, R);
    // and a red box on the wall, for letters
    put('box', x - 1.7, 0.95, front + 0.12, 0.5, 0.65, 0.28, '#c4483a');
    put('box', x - 1.7, 1.12, front + 0.27, 0.32, 0.05, 0.02, INK);
    put('box', x - 1.7, 1.3, front + 0.13, 0.58, 0.07, 0.36, '#a83a2f');
    cells.forEach(([a, b], i) => {
      // the first is for the cart, see life/holdings
      if (!i) return;
      if (i % 9 === 1) {
        // a house for doves, on a pole
        pole([a, 0, b], [a, 2.1, b], 0.2, CREAM);
        for (const e of [-1, 1]) pole([a + e * 0.45, 0, b], [a, 0.8, b], 0.1, CREAM);
        put('drum', a, 2.5, b, 1, 0.9, 1, CREAM);
        ring(6, 0.5, (p, q, t) => put('box', a + p, 2.5, b + q, 0.2, 0.28, 0.05, INK, 0, t));
        ring(6, 0.6, (p, q, t) => put('box', a + p, 2.3, b + q, 0.34, 0.04, 0.2, PLANK, 0, t));
        const line = [
          [0.75, 0],
          [0.06, 0.8],
        ] as const;
        dome(a, b, 2.95, line, R, { wide: 0.26 });
        for (const [p, y, q] of [
          [0.55, 2.42, 0.32],
          [-0.35, 3.42, 0.28],
          [0.3, 0.09, 0.6],
        ] as const) {
          put('bud', a + p, y, b + q, 0.15, 0.15, 0.26, WHITE);
          put('bud', a + p, y + 0.11, b + q + 0.12, 0.09, 0.09, 0.1, '#b9c3cc');
        }
      } else if (i % 3) {
        crate(a - 0.35, 0, b, 0.65);
        crate(a + 0.35, 0, b, 0.55, '#a07a4c');
        crate(a - 0.2, 0.62, b, 0.45, '#bd9a68');
        put('box', a - 0.35, 0.34, b + 0.34, 0.08, 0.6, 0.02, RED);
      } else {
        for (const e of [-0.4, 0, 0.4]) sack(a + e, 0, b, ['#d8c39a', '#cdb488', '#8fa4b5']);
        sack(a - 0.2, 0.36, b);
      }
    });
  },

  // red gates in a white wall, and a tower to see smoke from
  [FIREHOUSE](_, f) {
    const { tower, main, front, bays, stand, drill } = fireIn(...sizeIn(WATCH, f)),
      F = '#c23f30',
      W = ['#ece5d6', '#e2dac8', '#f3eee2'],
      R = ['#6b6f78', '#5f636c', '#777b84'],
      [x, z] = tower;
    walls(main.u, main.v, main.w - 0.1, main.d - 0.1, 0, 2.5, 'stone', W);
    gable(main.u, main.v, main.w - 0.1, main.d - 0.1, 2.5, 1.5, R, { wall: W, end: 0.12 });
    for (const u of bays) {
      for (const e of [-1, 1]) {
        door(u + e * 0.46, 0, front - 0.02, 0.86, 1.75, F, 0, CREAM);
        put('glass', u + e * 0.46, 1.35, front + 0.1, 0.5, 0.45, 0.04, 0);
      }
      disc(u, 2.2, front + 0.05, 0.42, 0.08, GOLD);
    }
    // open at the top, with a bell under a red hat
    walls(x, z, 1.95, 1.95, 0, 5.2, 'stone', W);
    put('box', x, 0.9, z, 2.13, 0.22, 2.13, F);
    put('box', x, 5.2, z, 2.5, 0.16, 2.5, PLANK[0]!);
    for (const e of [-1, 1]) {
      put('stone', x, 5.75, z + e * 1.15, 2.4, 0.08, 0.08, F);
      put('stone', x + e * 1.15, 5.75, z, 0.08, 0.08, 2.4, F);
      for (const q of [-1, 1]) pole([x + e * 1.1, 5.2, z + q * 1.1], [x + e * 1.1, 7, z + q * 1.1], 0.13, CREAM);
      for (let i = 0; i < 7; i++) {
        put('box', x - 0.9 + i * 0.3, 5.5, z + e * 1.15, 0.05, 0.5, 0.05, CREAM);
        put('box', x + e * 1.15, 5.5, z - 0.9 + i * 0.3, 0.05, 0.5, 0.05, CREAM);
      }
      // clear of the roof beside it
      window(x + e * 0.96, 4.45, z, 0.4, 0.6, e * HALF);
    }
    const line = [
      [1.65, 0],
      [1.1, 0.45],
      [0.06, 1.3],
    ] as const;
    dome(x, z, 6.95, line, [F, '#b03629', '#cf4c3c'], { wide: 0.3 });
    put('bud', x, 8.35, z, 0.22, 0.22, 0.22, GOLD);
    put('cone', x + 0.45, 6.5, z - 0.45, 0.5, 0.55, 0.5, GOLD);
    ladder([x, 0, z + 1.55], [x, 5.3, z + 0.98], 0.46);
    // a pump on wheels: a red tub, a beam for two, and a hose
    for (const u of bays) {
      put('box', u, 0.62, stand, 0.85, 0.5, 0.7, F);
      put('box', u, 0.88, stand, 0.92, 0.06, 0.77, GOLD);
      for (const e of [-0.3, 0.3])
        for (const q of [-1, 1]) {
          put('cyl', u + e, 0.28, stand + q * 0.4, 0.52, 0.08, 0.52, DARK, HALF);
          put('cyl', u + e, 0.28, stand + q * 0.43, 0.2, 0.08, 0.2, GOLD, HALF);
        }
      put('cyl', u, 1.1, stand, 0.24, 0.45, 0.24, GOLD);
      put('bud', u, 1.36, stand, 0.26, 0.22, 0.26, GOLD);
      pole([u - 0.75, 1.32, stand], [u + 0.75, 1.22, stand], 0.08, WOOD);
      for (const e of [-0.75, 0.75]) pole([u + e, 1.27, stand - 0.3], [u + e, 1.27, stand + 0.3], 0.07, WOOD);
      for (let i = 0; i < 3; i++) put('cyl', u, 0.96 + i * 0.06, stand - 0.22, 0.36 - i * 0.05, 0.06, 0.3, '#b08a5c');
    }
    drill.forEach(([a, b], i) => {
      if (i === drill.length - 1) {
        // a basket of iron, where something burns now and then
        ring(6, 0.3, (p, q) => pole([a + p, 0, b + q], [a + p * 1.2, 0.75, b + q * 1.2], 0.05, INK));
        put('cyl', a, 0.3, b, 0.62, 0.06, 0.62, INK);
        for (let k = 0; k < 3; k++) put('trunk', a, 0.42, b, 0.12, 0.55, 0.12, LOGS, HALF, k * 1.1);
      } else if (i % 3 === 1) {
        // a wall to climb
        for (const e of [-0.6, 0.6]) pole([a + e, 0, b], [a + e, 2.1, b], 0.14, DARK);
        for (let k = 0; k < 8; k++) put('stone', a, 0.15 + k * 0.25, b, 1.15, 0.23, 0.07, PLANK);
        ladder([a, 0, b + 0.4], [a, 2.1, b + 0.05], 0.42, F);
      } else {
        for (const e of [-0.4, 0.1]) {
          barrel(a + e, 0, b, 1.2);
          put('cyl', a + e, 0.62, b, 0.42, 0.04, 0.42, '#7fb6c4');
        }
        put('cyl', a + 0.5, 0.17, b, 0.26, 0.32, 0.26, F);
      }
    });
  },

  // a stable with a wheel on its gable, and a long low roof of straw that the carts stand under
  [CARTER](_, f) {
    const { stable, front, left, right, bays, posts, axle, trough, cells } = cartsIn(...sizeIn(HAULAGE, f)),
      { u: x, v: z, w, d } = stable,
      R = ['#4f7468', '#466a5e', '#5a8073'],
      W = ['#d9b98c', '#cfae80', '#e2c69c'],
      back = z - d / 2,
      long = right - left,
      mid = (left + right) / 2,
      hub = (a: number, y: number, b: number, s: number, lean = 0) => {
        put('cyl', a, y, b, s, 0.08, s, '#a5714a', HALF + lean);
        put('cyl', a, y, b + 0.02, s * 0.78, 0.08, s * 0.78, CREAM, HALF + lean);
        for (let i = 0; i < 4; i++)
          put('box', a, y, b + 0.05, 0.06, s * 0.84, 0.06, '#a5714a', lean, 0, (i * Math.PI) / 4);
        put('cyl', a, y, b + 0.06, s * 0.2, 0.12, s * 0.2, RED, HALF + lean);
      };
    walls(x, z, w - 0.1, d - 0.1, 0, 2.1, 'timber', W);
    gable(x, z, w - 0.1, d - 0.1, 2.1, 1.9, R, { along: 'z', wall: W });
    // a door in two halves, the upper one open
    door(x, 0, front - 0.02, 1.15, 0.95, RED);
    put('box', x, 1.32, front + 0.01, 1.05, 0.72, 0.04, INK);
    put('box', x - 0.88, 1.32, front + 0.06, 0.62, 0.72, 0.06, RED);
    for (const e of [-1, 1]) window(x + e * 1.45, 1.25, front - 0.02, 0.4, 0.5, 0);
    for (const q of [-0.9, 0.9]) window(x - w / 2 + 0.03, 1.25, z + q, 0.4, 0.5, -HALF);
    hub(x, 2.95, front + 0.12, 0.95);
    // the beam that hay is hoisted by
    put('stone', x, 3.72, front + 0.35, 0.12, 0.12, 0.9, WOOD);
    // a wall behind the carts, posts in front, and one slope of straw over them all
    walls(mid, back + 0.05, long, 0.12, 0, 2.3, 'plank', W);
    for (const u of posts) {
      pole([u, 0, front - 0.1], [u, 1.95, front - 0.1], 0.17, WOOD);
      if (!afar())
        for (const e of [-1, 1])
          if (u + e * 0.5 > left && u + e * 0.5 < right)
            pole([u, 1.45, front - 0.1], [u + e * 0.5, 1.95, front - 0.1], 0.1, WOOD);
      pole([u, 1.95, front - 0.1], [u, 2.4, back], 0.13, WOOD);
    }
    put('stone', mid, 1.98, front - 0.1, long, 0.15, 0.15, WOOD);
    const lean = Math.atan2(0.75, d + 0.4),
      deep = (d + 0.55) / Math.cos(lean),
      rows = afar() ? 1 : 6;
    for (let k = 0; k < rows; k++) {
      const t = (k + 0.5) / rows - 0.5,
        n = afar() ? 1 : Math.round(long / 0.7);
      for (let i = 0; i < n; i++)
        put(
          'stone',
          left + (long + 0.3) * ((i + 0.5) / n) - 0.15,
          2.36 - t * deep * Math.sin(lean) + (k % 2) * 0.02 + (i % 2) * 0.008,
          z + 0.02 + t * deep * Math.cos(lean),
          (long + 0.3) / n + 0.03,
          0.17,
          deep / rows + 0.1,
          STRAW,
          lean,
          0,
          0,
          0.94 + r() * 0.1,
        );
    }
    for (const u of bays) {
      // harness on the wall, and straw on the ground
      put('cyl', u + 0.75, 1.5, back + 0.2, 0.42, 0.09, 0.5, '#6d4a33', HALF);
      put('cyl', u + 0.75, 1.5, back + 0.23, 0.24, 0.09, 0.32, W, HALF);
      if (!afar())
        for (let i = 0; i < 5; i++)
          put('bud', u + (r() - 0.5) * 1.5, 0.03, axle + 1.2 + (r() - 0.5) * 1.2, 0.5, 0.06, 0.36, STRAW, 0, r() * 3);
    }
    const [a, b] = trough;
    put('box', a, 0.26, b, 1.25, 0.46, 0.5, WOOD);
    put('box', a, 0.47, b, 1.1, 0.06, 0.36, '#7fb6c4');
    cells.forEach(([p, q], i) => {
      if (i % 3 === 0)
        for (let k = 0; k < (afar() ? 4 : 12); k++)
          put(
            'bud',
            p + (r() - 0.5) * 0.9,
            0.2 + (k % 4) * 0.16,
            q + (r() - 0.5) * 0.6,
            0.62,
            0.42,
            0.55,
            STRAW,
            0,
            r() * 3,
          );
      else if (i % 3 === 1) {
        crate(p - 0.35, 0, q, 0.6);
        for (const e of [0.2, 0.55]) sack(p + e, 0, q, ['#d8c39a', '#cdb488']);
      } else for (const e of [-0.3, 0.3]) hub(p + e, 0.45, q + e * 0.3, 0.85, -0.2);
    });
  },

  // a roof around a pool, white sheets on lines, and steam
  [WASHHOUSE](_, f) {
    const { boiler, pool, left, right, mid, lines } = washIn(...sizeIn(LAUNDRY, f)),
      R = ['#9db9c2', '#8eacb6', '#aec8cf'],
      { u: x, v: z, w, d } = boiler,
      long = right - left,
      m = (left + right) / 2;
    walls(x, z, w - 0.1, d - 0.1, 0, 1.9, 'stone', WHITE);
    gable(x, z, w - 0.1, d - 0.1, 1.9, 1.2, R, { along: 'z', wall: WHITE });
    door(x, 0, z + d / 2 - 0.02, 0.8, 1.45, '#5f8f9c');
    window(x - w / 2 + 0.02, 1.1, z, 0.45, 0.5, -HALF);
    chimney(x - 0.6, z - 1, 2.1, 4, 0.5, ['#b8704f', '#a9623f', '#c27c5a']);
    // the pool, with slabs that slope down into it to scrub on
    put('box', m, 0.03, mid, long, 0.06, 3.7, STONES[2]!);
    for (const e of [-1, 1]) {
      put('stone', pool.u, 0.24, mid + e * 0.6, pool.w, 0.5, 0.2, STONES[1]!);
      put('stone', pool.u + e * (pool.w / 2 - 0.1), 0.24, mid, 0.2, 0.5, 1.3, STONES[1]!);
      put('stone', pool.u, 0.52, mid + e * 0.62, pool.w + 0.1, 0.07, 0.42, STONES[2]!, e * 0.3);
    }
    put('box', pool.u, 0.2, mid, pool.w - 0.3, 0.34, 1, '#77b7c6');
    for (let i = 0; i < pool.w * 3; i++) {
      const [a, b] = [pool.u + (r() - 0.5) * (pool.w - 0.6), mid + (r() - 0.5) * 0.7];
      put('bud', a, 0.39, b, 0.24, 0.07, 0.2, '#eef6f6');
    }
    // a roof on both sides, open to the sky in the middle
    for (const e of [-1, 1]) {
      for (const a of [left, right]) {
        pole([a, 0, mid + e * 1.8], [a, 2.1, mid + e * 1.8], 0.2, WHITE[1]!, 'cyl');
        pole([a, 2.12, mid], [a, 2.12, mid + e * 1.8], 0.14, WOOD);
      }
      put('stone', m, 2.12, mid + e * 1.8, long + 0.1, 0.16, 0.16, WOOD);
      put('stone', m, 2.12, mid + e * 0.95, long + 0.1, 0.12, 0.12, WOOD);
      gable(m, mid + e * 1.4, long, 0.9, 2.2, 0.5, R, { eave: 0.22, end: 0.12, size: 0.28 });
    }
    put('glass', left, 1.7, mid + 1.95, 0.18, 0.24, 0.18, 0, 0, 0, 0, BURNS);
    barrel(x + 0.8, 0, z + d / 2 + 0.3);
    for (let i = 0; i < 3; i++) {
      const [y, q] = [0.12 + i * 0.16, z + d / 2 + 0.28];
      pole([x - 1.1, y, q], [x - 0.6, y, q], 0.17, LOGS);
    }
    lines.forEach(([a, b], i) => {
      for (const e of [-LINE, LINE]) {
        pole([a + e, 0, b], [a + e, 1.75, b], 0.1, WOOD);
        put('stone', a + e, 1.68, b, 0.07, 0.07, 0.5, WOOD);
      }
      pole([a - LINE, 1.66, b], [a + LINE, 1.66, b], 0.03, ROPE);
      // sheets most of all, and something with colours between them
      let u = -LINE + 0.2;
      for (let k = i; u < LINE - 0.4; k++) {
        const small = k % 3 === 2,
          wide = Math.min(small ? 0.34 : 0.85, LINE - 0.15 - u),
          high = small ? 0.55 : 1.05,
          c = small ? [RED, BLUE, GOLD, GREEN] : WHITE;
        put('box', a + u + wide / 2, 1.64 - high / 2, b, wide, high, 0.035, c, (r() - 0.5) * 0.14);
        u += wide + 0.08;
      }
      put('cyl', a, 0.12, b, 0.45, 0.22, 0.4, '#c9a673');
    });
  },
};
