import {
  ATELIER,
  BLOWING,
  BOARDS,
  BOOT,
  CANDLE,
  CHANDLER,
  COBBLING,
  CONE,
  DIPPING,
  FOOT,
  GLASSWORKS,
  LEANTO,
  LEG,
  PIT,
  PLAYHOUSE,
  SALES,
  SEWING,
  SHOEMAKER,
  TAILOR,
  TANHOUSE,
  TANNERY,
  TANNING,
  AISLE,
  ROW,
  THEATRE,
  along,
  bootIn,
  glassIn,
  sewIn,
  tanIn,
  theatreIn,
  waxIn,
} from '../core/makers';
import { sizeIn } from '../core/size';
import {
  DARK,
  HALF,
  PLANK,
  STONES,
  WOOD,
  afar,
  barrel,
  chimney,
  crate,
  disc,
  dome,
  door,
  drum,
  flag,
  gable,
  heap,
  pole,
  put,
  r,
  ring,
  smooth,
  walls,
  window,
} from './craft';
import { BURNS, EMBERS } from './parts';
import { BLUE, CREAM, GOLD, GREEN, INK, RED, type Draw } from './places';

/** What the places in core/makers look like: each a thing one knows from far away, and only then a house */
const HIDE = ['#c98f5a', '#b87a48', '#d9a874', '#a5683c'],
  /** what the pits are full of */
  DYES = ['#dba233', '#b2442c', '#74452b', '#ebe2cc', '#8c8a3e', '#c96f33'],
  LEATHER = ['#a4603c', '#97563a', '#b06c46'],
  SOLE = '#463730',
  DRESS = ['#7fa3b8', '#c4685a', '#dfb25c', '#8aa870', '#a783b0', '#e9d9b8', '#cf8f9e'],
  WAX = ['#f6ecd0', '#efe2be', '#faf3de'],
  AMBER = ['#c98a3a', '#b97a30', '#d69a4a'],
  BRICKS = ['#b5583f', '#a54c36', '#c26a4e'],
  GLASS = ['#4f93b0', '#5f9d6c', '#d08a3c', '#a8577c', '#7fc0b6'],
  /** red for the curtain alone, or there is no end to it */
  VELVET = ['#a8323a', '#97292f', '#b53f45'],
  TEAL = '#3f6468',
  LINEN = ['#e6d6b4', '#dccaa4', '#eee1c4'],
  /** cushions that somebody has sewn from what there was */
  CUSHIONS = ['#d9c49a', '#d9c49a', '#cdb488', '#c9a25a', '#7f9a94'];

/** A bottle, a jar or a vase, `s` high */
function vessel(x: number, y: number, z: number, s: number, kind: number, c: string) {
  if (kind === 1) {
    put('cyl', x, y + s * 0.36, z, s * 0.55, s * 0.72, s * 0.55, c);
    put('cyl', x, y + s * 0.78, z, s * 0.6, s * 0.12, s * 0.6, c);
    return;
  }
  put('bud', x, y + s * 0.34, z, s * (kind ? 0.75 : 0.55), s * 0.68, s * (kind ? 0.75 : 0.55), c);
  put('cyl', x, y + s * 0.74, z, s * 0.18, s * 0.5, s * 0.18, c);
}
/** Leaning ahead by so much and then turned, as the angles that `put` takes: it leans after it has turned */
const leaning = (turn: number, lean: number): [number, number, number] => {
  const [s, c, p, q] = [Math.sin(turn), Math.cos(turn), Math.sin(lean), Math.cos(lean)];
  return [Math.atan2(p, c * q), Math.asin(s * q), Math.atan2(-s * p, c)];
};
/** A face to laugh or to weep with, looking the way +z does */
function mask(x: number, y: number, z: number, s: number, color: string, glad: boolean) {
  put('bud', x, y, z, s, s * 1.2, s * 0.3, color);
  const o = z + s * 0.13;
  for (const e of [-1, 1])
    put('box', x + e * s * 0.2, y + s * 0.15, o, s * 0.2, s * 0.1, 0.06, INK, 0, 0, e * (glad ? 0.3 : -0.3));
  for (const e of [-1, 0, 1])
    put(
      'box',
      x + e * s * 0.17,
      y - s * 0.25 + Math.abs(e) * s * (glad ? 0.06 : -0.06),
      o,
      s * 0.2,
      s * 0.1,
      0.06,
      INK,
      0,
      0,
      e * (glad ? 0.6 : -0.6),
    );
}

export const MADE: Record<number, Draw> = {
  // round pits full of colours, before a tall dark house where the wind goes through the hides
  [TANNERY](_, f) {
    const [w, d] = sizeIn(TANNING, f),
      { at, front, pits, frames } = tanIn(w, d),
      [x, z] = at,
      [W, D] = TANHOUSE,
      LOW = 1.8,
      HIGH = 1.7,
      B = ['#7b5138', '#6d4731', '#885b40'];
    walls(x, z, W - 0.1, D - 0.1, 0, LOW, 'stone', ['#c9b594', '#bba684', '#d4c2a3']);
    walls(x, z, W, D, LOW, HIGH, 'plank', B);
    put('stone', x, LOW, front, W + 0.2, 0.16, 0.16, DARK);
    // boards on the slant all around the loft, that let the air in and keep the rain out
    for (let i = 0; i < 4; i++) {
      const y = LOW + 0.35 + i * 0.36;
      for (const e of [-1, 1]) {
        put('stone', x, y, z + e * (D / 2 + 0.08), W + 0.1, 0.05, 0.26, B, e * 0.6);
        put('stone', x + e * (W / 2 + 0.08), y, z, 0.26, 0.05, D + 0.1, B, 0, 0, -e * 0.6);
      }
    }
    gable(x, z, W, D, LOW + HIGH, 1.35, ['#96392c', '#883226', '#a54636'], {
      wall: B,
      eave: 0.55,
      end: 0.45,
      size: 0.4,
    });
    door(x, 0, front - 0.03, 1, 1.45, '#96392c');
    for (const e of [-1, 1]) window(x + e * 1.45, 1.05, front - 0.03, 0.5, 0.5);
    // hides hang over the beam in front of the loft
    for (const [e, i] of [-1.75, -1.05, 1.05, 1.75].entries())
      put('box', x + i, LOW - 0.25 + (e % 2) * 0.12, front + 0.2, 0.5, 0.95, 0.04, HIDE[e]!, 0.06);
    pits.forEach(([a, b], i) => {
      ring(afar() ? 8 : 15, PIT - 0.05, (u, v, t) =>
        put('block', a + u, 0.16, b + v, afar() ? 0.58 : 0.32, 0.34, 0.2, STONES, 0, t),
      );
      const c = DYES[(i * 5 + (i >> 2)) % DYES.length]!;
      put('cyl', a, 0.2, b, PIT * 1.75, 0.08, PIT * 1.75, c);
      // the corner of a hide that lies in it
      if (i % 2) put('bud', a + 0.2, 0.25, b - 0.1, 0.62, 0.1, 0.44, HIDE[i % 4]!, 0, i);
      if (i % 3 === 0) pole([a - 0.4, 0.2, b + 0.1], [a + 0.55, 1.15, b - 0.45], 0.06, WOOD);
    });
    frames.forEach(([a, b], i) => {
      for (const e of [-0.72, 0.72]) pole([a + e, 0, b], [a + e, 1.85, b], 0.1, WOOD);
      for (const y of [0.3, 1.72]) pole([a - 0.85, y, b], [a + 0.85, y, b], 0.08, WOOD);
      const c = HIDE[i % 4]!;
      put('box', a, 1.02, b, 0.72, 0.95, 0.04, c);
      put('box', a, 1.44, b, 0.95, 0.24, 0.04, c);
      put('box', a, 0.6, b, 0.98, 0.24, 0.04, c);
      put('box', a, 1.62, b, 0.24, 0.16, 0.04, c);
      for (const e of [-1, 1])
        for (const y of [0.6, 1.44])
          pole([a + e * 0.45, y, b], [a + e * 0.72, y + (y > 1 ? 0.2 : -0.2), b], 0.03, CREAM);
    });
  },

  // a boot, with a door in its heel and a roof where the leg goes in
  [SHOEMAKER](_, f) {
    const { at, cells } = bootIn(...sizeIn(COBBLING, f)),
      z = at[1],
      x = at[0] + LEG.u,
      u = at[0] + FOOT.u,
      toe = u + FOOT.w / 2 - FOOT.d / 2,
      from = x + 0.4,
      R = FOOT.d / 2,
      TOP = 3.4,
      ROOF = ['#5f7d56', '#54704c', '#6d8c62'];
    // the sole goes under all of it
    put('cyl', x, 0.1, z, LEG.r * 2.12, 0.2, LEG.r * 2.12, SOLE);
    put('box', (from + toe) / 2, 0.1, z, toe - from, 0.2, FOOT.d + 0.2, SOLE);
    put('cyl', toe, 0.1, z, FOOT.d + 0.2, 0.2, FOOT.d + 0.2, SOLE);
    smooth(x, z, 0.2, TOP - 0.2, LEG.r - 0.02, LEG.r - 0.14, LEATHER);
    walls((from + toe) / 2, z, toe - from, FOOT.d - 0.05, 0.2, 1.1, 'plaster', LEATHER[0]!, LEATHER[1]!);
    smooth(toe, z, 0.2, 1.1, R, R, LEATHER);
    // over the toes it is round, and it rises towards the leg
    const n = 11,
      m = 5,
      long = (toe - from + 0.1) / m;
    for (let k = 0; k < m; k++) {
      const high = 1.45 - (k / (m - 1)) * 0.55;
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n - 0.5) * Math.PI,
          [p, q] = [Math.sin(a), Math.cos(a)],
          lean = Math.atan2(high * p, R * q),
          wide = (Math.PI / n) * Math.hypot(R * q, high * p);
        put('stone', from + (k + 0.5) * long, 1.28 + q * high, z + p * R, long + 0.02, 0.1, wide + 0.03, LEATHER, lean);
      }
    }
    for (let i = 0; i < 9; i++) {
      const wide = 2 * (R + 0.04) * Math.sqrt(1 - ((i + 0.3) / 9) ** 2);
      put('cyl', toe, 1.28 + (i + 0.5) * 0.105, z, wide, 0.11, wide, LEATHER[1]!);
    }
    // a seam where the toe cap begins
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.5) / 9 - 0.5) * Math.PI;
      put('box', toe - 0.1, 1.33 + Math.cos(a) * 0.93, z + Math.sin(a) * (R + 0.05), 0.06, 0.06, 0.2, CREAM, a);
    }
    // the cuff, and the roof in it
    smooth(x, z, TOP, 0.55, LEG.r + 0.1, LEG.r + 0.14, ['#e7cd9d', '#dcbf8c', '#efd9b0']);
    dome(
      x,
      z,
      TOP + 0.5,
      [
        [LEG.r + 0.2, 0],
        [0.85, 0.65],
        [0.05, 1.75],
      ],
      ROOF,
    );
    put('bud', x, TOP + 2.25, z, 0.18, 0.22, 0.18, GOLD);
    // laces over the door
    const lace = z + LEG.r - 0.03;
    for (let i = 0; i < 4; i++)
      for (const e of [-1, 1]) {
        const y = 1.95 + i * 0.34;
        put('box', x, y, lace, 0.72, 0.07, 0.06, CREAM, 0, 0, e * 0.42);
        put('bud', x + e * 0.36, y + e * 0, lace - 0.03, 0.12, 0.12, 0.08, GOLD);
      }
    for (const e of [-1, 1]) {
      put('bud', x + e * 0.24, 3.28, lace + 0.06, 0.42, 0.2, 0.1, CREAM, 0, 0, e * 0.4);
      put('box', x + e * 0.14, 3.02, lace + 0.06, 0.05, 0.4, 0.04, CREAM, 0, 0, e * 0.3);
    }
    door(x, 0.05, z + LEG.r + 0.02, 0.85, 1.4, ROOF[1]!);
    put('stone', x, 0.06, z + LEG.r + 0.3, 1.1, 0.12, 0.4, STONES[1]!);
    for (const e of [-0.45, 0.5]) window((from + toe) / 2 + e + 0.1, 0.85, z + R - 0.02, 0.42, 0.5, 0, CREAM);
    window(x - LEG.r + 0.08, 2.5, z, 0.4, 0.6, -HALF, CREAM);
    chimney(toe - 0.6, z - 0.75, 1.9, 3.1, 0.36);
    cells.forEach(([a, b], i) => {
      if (i % 3 === 2) {
        // leather in rolls
        for (const [e, y] of [
          [-0.3, 0.18],
          [0.1, 0.18],
          [-0.1, 0.5],
        ] as const) {
          put('cyl', a + e, y, b, 0.36, 0.9, 0.36, HIDE[(i + (y > 0.3 ? 1 : 0)) % 4]!, HALF);
          put('cyl', a + e, y, b, 0.14, 0.92, 0.14, SOLE, HALF);
        }
        return;
      }
      for (const e of [-0.62, 0.62]) pole([a + e, 0, b], [a + e, 1.45, b], 0.09, WOOD);
      for (const y of [0.32, 0.88]) {
        put('stone', a, y, b, 1.35, 0.06, 0.46, PLANK);
        if (afar() && y > 0.5) continue;
        for (let k = 0; k < 4; k++) {
          const q = a - 0.48 + k * 0.32,
            c = ['#8a4f34', '#4f3a30', '#b5432f', '#c98f5a', '#6f94ad'][(k + i + (y > 0.5 ? 2 : 0)) % 5]!;
          put('cyl', q, y + 0.21, b - 0.06, 0.15, 0.36, 0.17, c);
          put('bud', q, y + 0.09, b + 0.06, 0.16, 0.14, 0.36, c);
        }
      }
    });
  },

  // a quilt for a roof, with a reel of thread on top of it
  [TAILOR](_, f) {
    const { at, front, cells } = sewIn(...sizeIn(SEWING, f)),
      [x, z] = at,
      [w, d] = ATELIER,
      H = 2.35,
      RISE = 1.6,
      eave = 0.42,
      end = 0.32,
      WALL = '#eac9b8';
    walls(x, z, w - 0.1, d - 0.1, 0, H, 'timber', WALL, '#8f5f55');
    gable(x, z, w - 0.1, d - 0.1, H, RISE, CREAM, { wall: WALL, eave: eave - 0.05, end: end - 0.03, size: 0.62 });
    const half = d / 2,
      reach = half + eave,
      lean = Math.atan2(RISE, half),
      L = w + end * 2,
      [n, m] = [7, 4],
      long = reach / Math.cos(lean) / m;
    for (const e of [-1, 1])
      for (let j = 0; j < m; j++)
        for (let i = 0; i < n; i++) {
          const s = (j + 0.5) / m,
            q = ((i + 0.5) / n - 0.5) * L,
            y = H + RISE - s * reach * Math.tan(lean) + 0.17,
            v = z + e * s * reach,
            c = DRESS[(i * 3 + j * 5 + (e > 0 ? 0 : 2)) % DRESS.length]!;
          put('stone', x + q, y, v, L / n - 0.02, 0.08, long - 0.02, c, e * lean);
          if (afar()) continue;
          // stitches along one side, and a patch on some of the patches
          for (const k of [-0.3, 0, 0.3])
            put('box', x + q + L / n / 2, y + 0.05, v + k * long * Math.cos(lean), 0.17, 0.03, 0.05, CREAM, e * lean);
          if ((i + j * 2) % 5 === 0)
            put('box', x + q, y + 0.05, v, 0.3, 0.04, 0.32, DRESS[(i + j + 3) % DRESS.length]!, e * lean, 0, 0);
        }
    // the reel, and a needle through it
    const top = H + RISE + 0.12,
      X = x + 0.95,
      T = ['#a8436a', '#9c3b60', '#b54f77'];
    for (const y of [0.08, 1.12]) put('cyl', X, top + y, z, 1.15, 0.16, 1.15, PLANK);
    for (let i = 0; i < 6; i++)
      put('cyl', X, top + 0.24 + i * 0.15, z, 0.9 + (i % 2) * 0.05, 0.145, 0.9 + (i % 2) * 0.05, T);
    put('cyl', X, top + 1.2, z, 0.3, 0.05, 0.3, INK);
    pole([X - 1, top + 0.1, z + 0.6], [X + 0.95, top + 1.5, z + 0.5], 0.07, '#cfd6d8');
    pole([X + 0.9, top + 1.45, z + 0.5], [X + 1.25, top + 0.5, z + 0.5], 0.04, T[0]!);
    door(x, 0, front - 0.03, 0.85, 1.45, '#a8436a', 0, '#8f5f55');
    // a window to show things in
    const s = x - 1.42;
    put('box', s, 0.35, front + 0.12, 1.15, 0.7, 0.4, '#8f5f55');
    put('glass', s, 1.2, front + 0.12, 1.05, 1, 0.36, 0);
    for (const e of [-0.55, 0, 0.55]) put('stone', s + e, 1.2, front + 0.31, 0.07, 1.05, 0.06, CREAM);
    put('stone', s, 1.76, front + 0.16, 1.35, 0.1, 0.56, '#a8436a', 0.12);
    window(x + 1.42, 1.25, front - 0.03, 0.55, 0.7, 0, '#8f5f55', '#a8436a');
    chimney(x - 1.3, z - 0.9, H + 0.5, H + RISE + 0.7, 0.36);
    cells.forEach(([a, b], i) => {
      if (i % 3 === 0) {
        // clothes on stands, as long as nobody is in them
        for (const e of [-0.42, 0.42]) {
          const c = DRESS[(i * 2 + (e > 0 ? 3 : 0)) % DRESS.length]!;
          pole([a + e, 0, b], [a + e, 1.5, b], 0.07, WOOD);
          put('cyl', a + e, 0.03, b, 0.36, 0.06, 0.36, DARK);
          put('cone', a + e, 0.62, b, 0.62, 0.85, 0.5, c);
          put('bud', a + e, 1.08, b, 0.36, 0.5, 0.28, c);
          put('cyl', a + e, 0.92, b, 0.27, 0.07, 0.24, CREAM);
          put('bud', a + e, 1.5, b, 0.15, 0.17, 0.15, '#cda878');
        }
      } else if (i % 3 === 1) {
        // cloth on rolls
        for (const e of [-0.55, 0.55]) put('stone', a + e, 0.3, b, 0.08, 0.6, 0.6, DARK);
        put('stone', a, 0.6, b, 1.35, 0.07, 0.72, PLANK);
        for (let k = 0; k < 5; k++)
          put('cyl', a - 0.48 + k * 0.24, 0.75, b, 0.22, 0.75, 0.22, DRESS[(i + k * 3) % 7]!, HALF);
        for (let k = 0; k < 2; k++)
          put('cyl', a - 0.2 + k * 0.3, 0.95, b, 0.22, 0.75, 0.22, DRESS[(i + k + 1) % 7]!, HALF);
      } else {
        for (const e of [-0.7, 0.7]) pole([a + e, 0, b], [a + e, 1.6, b], 0.09, WOOD);
        pole([a - 0.8, 1.55, b], [a + 0.8, 1.55, b], 0.06, WOOD);
        // a quilt that is not done
        for (let p = 0; p < 4; p++)
          for (let q = 0; q < 3; q++)
            put('box', a - 0.48 + p * 0.32, 1.38 - q * 0.33, b, 0.31, 0.32, 0.04, DRESS[(p * 3 + q * 2 + i) % 7]!);
      }
    });
  },

  // a candle as high as a tower, that is lit every evening
  [CHANDLER](_, f) {
    const { at, front, cells } = waxIn(...sizeIn(DIPPING, f)),
      z = at[1],
      x = at[0] + CANDLE.u,
      u = at[0] + LEANTO.u,
      H = 3.9,
      R = CANDLE.r;
    // the dish it stands in
    put('cyl', x, 0.12, z, 2.84, 0.24, 2.84, '#b98a3f');
    smooth(x, z, 0.2, H - 0.2, R - 0.05, R - 0.09, WAX);
    put('cyl', x, H + 0.06, z, 2 * R + 0.02, 0.24, 2 * R + 0.02, WAX[2]!);
    put('cyl', x, H + 0.19, z, 1.8, 0.04, 1.8, '#f7dd98');
    // wax that has run down
    ring(13, R, (a, b, t, i) => {
      const long = [0.55, 1.35, 0.8, 1.8, 0.45, 1.1, 0.7][i % 7]!;
      // not over the door of the house beside it
      if (Math.sin(t) > 0.75) return;
      put('trunk', x + a, H + 0.1 - long / 2, z + b, 0.3, long, 0.24, WAX[2]!, 0, t);
      put('bud', x + a, H + 0.1 - long, z + b, 0.33, 0.42, 0.27, WAX[2]!, 0, t);
    });
    put('trunk', x, H + 0.35, z, 0.1, 0.35, 0.1, INK);
    // life/trades has the flame, and this is what is left of it from afar
    put('glass', x, H + 0.62, z, 0.24, 0.4, 0.24, 0, 0, HALF / 2, 0, EMBERS);
    window(x, 2.4, z + R - 0.03, 0.42, 0.62, 0, '#b98a3f');
    window(x - R + 0.05, 1.6, z, 0.42, 0.62, -HALF, '#b98a3f');
    const [w, d, low] = [LEANTO.w, LEANTO.d, 1.95];
    walls(u, z, w - 0.1, d - 0.1, 0, low, 'plaster', '#e9b765', '#8a5a34');
    gable(u + 0.05, z, w, d - 0.1, low, 1.15, AMBER, { wall: '#e9b765', eave: 0.35, end: 0.15, size: 0.3 });
    const wall = z + d / 2 - 0.05;
    door(u, 0, wall, 0.85, 1.4, '#7a4a30');
    for (const e of [-1, 1]) window(u + e, 1.1, wall, 0.4, 0.5, 0, '#8a5a34');
    chimney(u + 0.95, z - 0.6, low + 0.4, low + 1.9, 0.36);
    // the copper with wax in it, by the wall
    const [p, q] = [x - 0.2, front + 0.55];
    ring(7, 0.33, (a, b, t) => put('block', p + a, 0.13, q + b, 0.28, 0.26, 0.16, BRICKS, 0, t));
    put('glass', p, 0.14, q, 0.4, 0.16, 0.4, 0, 0, 0, 0, EMBERS);
    put('cyl', p, 0.44, q, 0.74, 0.36, 0.74, '#b5713f');
    put('cyl', p, 0.63, q, 0.62, 0.03, 0.62, '#f0c95a');
    cells.forEach(([a, b], i) => {
      if (i % 4 === 3) {
        // cakes of wax as the bees left it
        for (let k = 0; k < 5; k++)
          put('cyl', a - 0.4 + (k % 3) * 0.42 + (k > 2 ? 0.2 : 0), 0.12 + (k > 2 ? 0.22 : 0), b, 0.4, 0.2, 0.4, AMBER);
        return;
      }
      const c = [WAX[0]!, '#c4685a', WAX[0]!, '#e3b34f', '#7f9a68'][i % 5]!;
      for (const e of [-0.68, 0.68]) {
        pole([a + e, 0, b - 0.28], [a + e, 1.5, b], 0.08, WOOD);
        pole([a + e, 0, b + 0.28], [a + e, 1.5, b], 0.08, WOOD);
      }
      for (const v of [-0.17, 0.17]) {
        pole([a - 0.75, 1.3, b + v], [a + 0.75, 1.3, b + v], 0.05, WOOD);
        for (let k = 0; k < (afar() ? 4 : 7); k++) {
          const g = afar() ? 1.7 : 1,
            q = a - 0.54 + (k * 0.18 + 0) * g;
          put('cyl', q, 0.88, b + v, 0.1 * g, 0.62, 0.1, c);
          if (!afar()) put('cone', q, 1.23, b + v, 0.1, 0.1, 0.1, c);
        }
      }
    });
  },

  // a cone of bricks with fire in its foot, and glass in all colours beside it
  [GLASSWORKS](_, f) {
    const { at, cells } = glassIn(...sizeIn(BLOWING, f)),
      [u, z] = at,
      x = u + CONE.u,
      R = CONE.r,
      ROOF = ['#3f7f86', '#377178', '#4b8d93'];
    drum(x, z, 0, 1.95, R - 0.08, R - 0.32, BRICKS);
    dome(
      x,
      z,
      1.95,
      [
        [R - 0.26, 0],
        [1.3, 1.4],
        [0.92, 2.9],
        [0.72, 4.3],
      ],
      BRICKS,
      { wide: 0.36, thick: 0.1 },
    );
    for (const [y, s] of [
      [1.95, R - 0.2],
      [6.3, 0.8],
    ] as const)
      ring(afar() ? 10 : 20, s, (a, b, t) =>
        put('block', x + a, y, z + b, (s * 6.4) / (afar() ? 10 : 20), 0.2, 0.24, '#e2c9a0', 0, t),
      );
    put('cyl', x, 6.32, z, 1.1, 0.1, 1.1, INK);
    // holes to the fire, where the glass is taken out
    for (const t of [0, -1.15, -2.3, 2.6]) {
      const [s, c] = [Math.sin(t), Math.cos(t)],
        o = R - 0.12,
        by = (e: number, more = 0): [number, number] => [x + s * (o + more) + c * e, z + c * (o + more) - s * e];
      const [a, b] = by(0);
      put('glass', a, 0.86, b, 0.8, 0.85, 0.12, 0, 0, t, 0, EMBERS);
      put('glass', a, 1.32, b, 0.5, 0.26, 0.12, 0, 0, t, 0, EMBERS);
      for (let i = 0; i < 7; i++) {
        const q = (i / 6 - 0.5) * Math.PI,
          [p, v] = by(Math.sin(q) * 0.54, 0.05);
        put('block', p, 1.05 + Math.cos(q) * 0.46, v, 0.24, 0.26, 0.26, '#e2c9a0', 0, t);
      }
      for (const e of [-0.56, 0.56]) {
        const [p, v] = by(e, 0.05);
        put('block', p, 0.55, v, 0.22, 1, 0.26, '#e2c9a0', 0, t);
      }
      const [p, v] = by(0, 0.12);
      put('stone', p, 0.38, v, 1.2, 0.1, 0.36, STONES[1]!, 0, t);
    }
    // where it is sold
    const [a, b] = [u + SALES.u, z + SALES.v],
      [w, d] = [SALES.w, SALES.d],
      wall = b + d / 2 - 0.05,
      W = '#d5e3d8';
    walls(a, b, w - 0.1, d - 0.1, 0, 2.1, 'plaster', W, '#4f6f70');
    gable(a, b, w - 0.1, d - 0.1, 2.1, 1.45, ROOF, { along: 'z', wall: W, eave: 0.35, end: 0.3, size: 0.3 });
    door(a, 0, wall, 0.85, 1.4, '#c98a3a', 0, '#4f6f70');
    // a round window of many colours in the gable
    disc(a, 2.75, wall + 0.04, 0.95, 0.12, '#4f6f70');
    ring(8, 0.27, (p, q, t, i) => put('box', a + p, 2.75 + q, wall + 0.11, 0.2, 0.2, 0.04, GLASS[i % 5]!, 0, 0, -t));
    disc(a, 2.75, wall + 0.12, 0.2, 0.06, GOLD);
    for (const e of [-1, 1]) {
      window(a + e * 1.03, 1.15, wall, 0.5, 0.7, 0, '#4f6f70');
      put('stone', a + e * 1.03, 0.7, wall + 0.15, 0.7, 0.06, 0.26, PLANK);
      for (let k = 0; k < 3; k++)
        vessel(a + e * 1.03 - 0.2 + k * 0.2, 0.73, wall + 0.17, 0.3, k, GLASS[(k + (e > 0 ? 2 : 0)) % 5]!);
    }
    cells.forEach(([p, q], i) => {
      if (i % 4 === 1) {
        // panes in a frame, leaning on each other
        for (const e of [-1, 1]) {
          put('stone', p, 0.6, q + e * 0.17, 1.3, 1.15, 0.05, DARK, -e * 0.24);
          for (let k = 0; k < 6; k++)
            put(
              'box',
              p - 0.4 + (k % 3) * 0.4,
              0.36 + (k > 2 ? 0.5 : 0),
              q + e * (k > 2 ? 0.14 : 0.26),
              0.36,
              0.44,
              0.05,
              GLASS[(k * 2 + i) % 5]!,
              -e * 0.24,
            );
        }
      } else if (i % 4 === 3) {
        // sand and coal, that it is made of
        heap(p - 0.3, q, 0.42, 0.5, 16, 0.26, ['#ecdcae', '#e2cf9c']);
        heap(p + 0.45, q, 0.32, 0.35, 12, 0.24, ['#4a4440', '#5a524c']);
      } else {
        for (const e of [-0.66, 0.66]) pole([p + e, 0, q], [p + e, 1.5, q], 0.09, WOOD);
        for (const y of [0.3, 0.78, 1.26]) {
          put('stone', p, y, q, 1.42, 0.05, 0.4, PLANK);
          for (let k = 0; k < (afar() ? 3 : 5); k++)
            vessel(
              p - 0.5 + k * (afar() ? 0.5 : 0.25),
              y + 0.03,
              q,
              0.3 + r() * 0.1,
              (k + i) % 3,
              GLASS[(k * 2 + i + Math.round(y * 4)) % 5]!,
            );
        }
      }
    });
    crate(u + 0.65, 0, z + 2, 0.5);
  },

  // a stage with a house behind it, and galleries around the benches
  [THEATRE](_, f) {
    const [w, d] = sizeIn(PLAYHOUSE, f),
      { house: h, front, inner, deck, lip, tiers, benches, gate } = theatreIn(w, d),
      WALL = '#f0dfbd',
      BEAM = '#5e3b34',
      ROOF = ['#3f4a76', '#37416a', '#4a5684'],
      H = 4.4;
    walls(0, h.v, h.w - 0.1, h.d - 0.1, 0, H, 'timber', WALL, BEAM);
    gable(0, h.v, h.w - 0.1, h.d - 0.1, H, 1.35, ROOF, { wall: WALL, eave: 0.35, end: 0.2, size: 0.36 });
    // a round front with the two faces on it
    const R = Math.min(2.6, deck.w / 2 - 0.2);
    for (let i = 0; i < 9; i++) {
      const y = (i + 0.5) / 9,
        half = Math.sqrt(1 - y * y) * R;
      put('box', 0, 4 + y * 2.1, front + 0.18, half * 2, 2.1 / 9 + 0.01, 0.22, TEAL);
      for (const e of [-1, 1]) put('box', e * half, 4 + y * 2.1, front + 0.2, 0.2, 2.1 / 9 + 0.03, 0.3, GOLD);
    }
    put('stone', 0, 4, front + 0.24, R * 2 + 0.5, 0.2, 0.4, GOLD);
    put('bud', 0, 6.2, front + 0.2, 0.3, 0.34, 0.3, GOLD);
    mask(-0.72, 4.85, front + 0.34, 1.05, CREAM, true);
    mask(0.78, 4.75, front + 0.34, 0.95, '#86a9bd', false);
    // the scene: a sky with hills, that somebody has painted
    const S = deck.w - 0.1,
      y0 = BOARDS;
    put('box', 0, y0 + 1.45, front + 0.04, S, 2.9, 0.08, '#a9cbd6');
    put('bud', S * 0.24, y0 + 2.1, front + 0.08, 0.62, 0.62, 0.06, '#f6dc8a');
    for (let i = 0; i < 5; i++) {
      const p = (i / 4 - 0.5) * S * 0.72;
      put('bud', p, y0 + 0.45, front + 0.09 + (i % 2) * 0.02, S * 0.34, 1.1 + (i % 3) * 0.35, 0.07, [
        '#8fae6a',
        '#7a9c5e',
        '#a3bd78',
      ]);
    }
    // the curtain, drawn to both sides, and what hangs over it
    for (const e of [-1, 1])
      for (let i = 0; i < 5; i++)
        put(
          'trunk',
          e * (S / 2 - 0.06 - i * 0.17),
          y0 + 1.5,
          front + 0.24 + (i % 2) * 0.07,
          0.22,
          3 - i * 0.06,
          0.22,
          VELVET,
        );
    const n = Math.round(S / 0.5);
    for (let i = 0; i < n; i++) {
      const p = ((i + 0.5) / n - 0.5) * S;
      put('box', p, y0 + 2.95, front + 0.36, S / n - 0.02, 0.42, 0.1, VELVET);
      put('bud', p, y0 + 2.72, front + 0.37, S / n, 0.26, 0.12, VELVET);
      put('bud', p, y0 + 2.58, front + 0.4, 0.09, 0.12, 0.09, GOLD);
    }
    // the boards
    put('box', 0, y0 / 2 - 0.05, deck.v, deck.w - 0.06, y0 - 0.1, deck.d - 0.06, BEAM);
    const rows = afar() ? 1 : Math.round(deck.w / 0.3);
    for (let i = 0; i < rows; i++) {
      const wide = (deck.w + 0.04) / rows;
      put('stone', (i + 0.5 - rows / 2) * wide, y0 - 0.05, deck.v, wide - 0.015, 0.1, deck.d, PLANK);
    }
    const m = Math.round(deck.w / 0.95);
    for (let i = 0; i < m; i++) {
      const p = ((i + 0.5) / m - 0.5) * deck.w;
      put('box', p, 0.36, lip, deck.w / m - 0.14, 0.44, 0.05, i % 2 ? LINEN[0]! : GOLD);
      put('cyl', p, y0 + 0.03, lip - 0.12, 0.17, 0.08, 0.17, INK);
      put('glass', p, y0 + 0.12, lip - 0.12, 0.11, 0.13, 0.11, 0, 0, 0, 0, BURNS);
    }
    door(-inner + 0.6, 0, front - 0.02, 0.8, 1.45, TEAL, 0, BEAM);
    window(inner - 0.6, 1.2, front - 0.02, 0.45, 0.6, 0, BEAM);
    // rows of stone around the stage, each higher than the one before, with cushions on the benches
    const top = tiers.at(-1);
    for (const o of tiers)
      for (const [i, { at, out, long }] of along(o, lip, afar() ? 2.2 : 1.1, AISLE).entries()) {
        const block = (off: number, y: number, h: number, deep: number, c: string | readonly string[], less = 0) => {
          const [x, z] = at(off);
          // each lies a little over the next
          put(
            'stone',
            x,
            y + (i % 2) * 0.008,
            z,
            long * (1 + Math.max(0, off) / o.b) + 0.06 - less,
            h,
            deep,
            c,
            0,
            out,
          );
        };
        block(0, o.high / 2, o.high, ROW, STONES);
        block(0.22, o.high + 0.16, 0.26, 0.1, DARK, 0.2);
        block(0.22, o.high + 0.31, 0.06, 0.4, PLANK, 0.06);
        block(0.22, o.high + 0.36, 0.05, 0.34, CUSHIONS, 0.16);
      }
    // a low wall behind the last of them, with lanterns on it
    if (top)
      along(top, lip, 1.15, 1.5).forEach(({ at, out, long }, i) => {
        const [x, z] = at(0.62),
          wide = long * (1 + 0.62 / top.b) + 0.05,
          high = top.high + 0.95;
        put('box', x, high / 2, z, wide, high, 0.12, WALL, 0, out, 0, 0.95);
        put('stone', x, high, z, wide + 0.02, 0.12, 0.22, BEAM, 0, out);
        put('stone', x, high / 2, z, 0.14, high, 0.2, BEAM, 0, out);
        if (i % 2) return;
        put('stone', x, high + 0.42, z, 0.09, 0.8, 0.09, BEAM);
        put('glass', x, high + 0.9, z, 0.18, 0.24, 0.18, 0, 0, 0, 0, BURNS);
      });
    // sails of linen over the rows on both sides, from masts behind the last of them. The middle is open to the sky.
    if (top && tiers.length > 1) {
      const deep = ROW * Math.min(2.5, tiers.length - 0.6),
        low = top.high + 2.15,
        rise = 0.7,
        all = along(top, lip, 0.4, top.a * 0.7),
        side = all.length / 2,
        sails = Math.max(2, Math.round((side * all[0]!.long) / 2.7)),
        strips = afar() ? 2 : 7;
      for (let i = 0; i < 2; i++) {
        const masts = Array.from({ length: sails + 1 }, (_, k) => {
          const o = all[i * side + Math.round((k / sails) * (side - 1))]!;
          return [o.at(0.6), o.at(0.6 - deep)] as const;
        });
        // a mast behind, and a thinner one in front
        for (const [[x, z], [u, v]] of masts) {
          pole([x, 0, z], [x, low + 0.35, z], 0.13, BEAM);
          put('bud', x, low + 0.42, z, 0.17, 0.2, 0.17, GOLD);
          pole([u, 0, v], [u, low + rise + 0.08, v], 0.08, BEAM);
        }
        // the cloth between two and two of them, sewn from strips and tight as a drum
        for (let k = 0; k < sails; k++) {
          const [[a0, b0], [a1, b1]] = [masts[k]!, masts[k + 1]!],
            between = (p: readonly number[], q: readonly number[], t: number) =>
              [p[0]! + (q[0]! - p[0]!) * t, p[1]! + (q[1]! - p[1]!) * t] as const,
            wide = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]),
            narrow = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]);
          // all of it in one plane, that faces the way the masts do
          const side = Math.sign((a1[1] - a0[1]) * (a0[0] - b0[0]) - (a1[0] - a0[0]) * (a0[1] - b0[1])),
            [m, n] = [(side * (a1[1] - a0[1])) / wide, (-side * (a1[0] - a0[0])) / wide],
            turn = Math.atan2(m, n),
            pieces = afar() ? 2 : 4;
          for (let q = 0; q < strips; q++) {
            const t = (q + 0.5) / strips,
              [x, z] = between(a0, a1, t),
              [u, v] = between(b0, b1, t),
              reach = (x - u) * m + (z - v) * n,
              c = LINEN[(q % 2) * 2]!;
            for (let i = 0; i < pieces; i++) {
              const f = (i + 0.5) / pieces;
              put(
                'box',
                x + (u - x) * f,
                low + rise * f + ((q + i) % 2) * 0.008,
                z + (v - z) * f,
                (wide + (narrow - wide) * f) / strips + 0.02,
                0.03,
                Math.hypot(reach, rise) / pieces + 0.01,
                c,
                ...leaning(turn, Math.atan2(rise, reach)),
              );
            }
            if (!afar()) put('cone', u, low + rise - 0.1, v, narrow / strips, 0.24, 0.03, c, Math.PI, turn);
          }
        }
      }
    }
    // what is played this week, beside the way in
    if (top)
      for (const [k, u] of [-2.35, 2.35].entries()) {
        const v = gate + 0.38;
        put('box', u, 1.05, v, 0.95, 1.4, 0.05, DARK);
        put('box', u, 1.05, v + 0.02, 0.83, 1.28, 0.05, k ? '#86a9bd' : '#e3b34f');
        mask(u, 1.25, v + 0.08, 0.46, CREAM, !k);
        for (const [y, l] of [
          [0.72, 0.56],
          [0.57, 0.4],
        ] as const)
          put('box', u, y, v + 0.04, l, 0.07, 0.04, INK);
        for (const e of [-0.44, 0.44]) put('stone', u + e, 0.95, v - 0.02, 0.08, 1.9, 0.08, BEAM);
      }
    for (const [a, b] of benches) {
      put('stone', a, 0.3, b, 1.5, 0.07, 0.36, PLANK);
      put('box', a, 0.35, b, 1.4, 0.05, 0.3, CUSHIONS);
      for (const e of [-0.6, 0.6]) put('stone', a + e, 0.14, b, 0.09, 0.28, 0.32, DARK);
    }
    // the way in
    for (const e of [-1, 1]) {
      put('stone', e * 1.6, 1.3, gate, 0.26, 2.6, 0.26, BEAM);
      put('block', e * 1.6, 0.18, gate, 0.44, 0.36, 0.44, STONES);
      put('glass', e * 1.6, 1.95, gate + 0.24, 0.17, 0.24, 0.17, 0, 0, 0, 0, BURNS);
      flag(e * 1.6, 2.6, gate, e < 0 ? RED : BLUE, 1);
    }
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.5) / 9 - 0.5) * 2.1;
      put(
        'stone',
        Math.sin(a) * 1.85,
        1.75 + Math.cos(a) * 1.25,
        gate,
        0.5,
        0.42,
        0.16 + (i % 2) * 0.012,
        i % 2 ? CREAM : TEAL,
        0,
        0,
        -a,
      );
    }
    mask(0, 3.05, gate + 0.16, 0.6, CREAM, true);
    flag(-h.w / 2 + 0.5, H + 1.3, h.v, GOLD, 1.2);
    flag(h.w / 2 - 0.5, H + 1.3, h.v, GREEN, 1.2);
    barrel(inner - 0.5, 0, lip - 0.6, 0.8);
  },
};
