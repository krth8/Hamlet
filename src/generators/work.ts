import {
  BENCH,
  BUCK,
  CRANE,
  BENCH2,
  BUCK2,
  FISHERY,
  LOGGING,
  PIER_LONG,
  PIER_WIDE,
  QUARRY,
  RACK,
  faceOf,
  gradeOf,
  hutOf,
  racksOf,
  sawmill,
  type Box,
  from,
  planks,
} from '../core/fun';
import { H, W, samp } from '../core/grid';
import { pick } from '../core/math';
import { BOATYARD, HARBOUR } from '../core/trades';
import type { Fun, Rand } from '../core/types';
import { walls } from './craft';
import { BURNS, put } from './parts';
import { section } from './section';
import { STONE } from './style';

/** The places people work at, see life/work: a fishery, a logging camp and a quarry */
const WOOD = '#8a6a4c',
  DARK = '#6b5140',
  PLANK = ['#b39067', '#a8855d', '#bd9b72'],
  HALF = Math.PI / 2;
type Up = (u: number, v: number) => number;
export type Pole = (
  a: [number, number, number],
  b: [number, number, number],
  thick: number,
  color: string,
  delay?: number,
) => void;

interface Look {
  walls: string[];
  roof: string[];
  door: string;
  high: number;
  /** its walls were chosen by the player, see core/made */
  made?: boolean;
  /** open to the front, only a roof on posts */
  open?: boolean;
  /** no roof at all, for one to look past it into the hut */
  bare?: boolean;
  /** a stove inside, and room under the roof */
  grade?: number;
}
/** A hut of upright boards under a roof of shingles, on posts where the ground falls away. Its door is towards +v. */
function hut({ u, v, w, d }: Box, r: Rand, up: Up, o: Look) {
  const corners = [-1, 1].flatMap((e) => [-1, 1].map((g): [number, number] => [u + (e * w) / 2, v + (g * d) / 2])),
    y = Math.max(...corners.map((c) => up(...c))) + 0.12,
    top = y + o.high;
  for (const [a, b] of corners) {
    const low = up(a, b) - 0.3;
    put('trunk', a, (low + top) / 2, b, 0.15, top - low, 0.15, DARK, 0.05);
  }
  if (!o.open) put('stone', u, y - 0.03, v, w + 0.12, 0.1, d + 0.12, WOOD, 0.08);
  /** boards from one corner to the next, but for a door or a window */
  const side = (a: [number, number], b: [number, number], gap?: [number, number, number]) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]),
      n = Math.round(long / 0.25);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
        c = pick(o.walls, r),
        lit = 0.92 + r() * 0.14;
      if (gap && Math.abs(t * long - gap[0]) < gap[1] / 2) {
        // only what is over it
        const h = o.high - gap[2];
        put('stone', x, top - h / 2, z, long / n - 0.012, h, 0.07, c, 0.12, 0, turn, 0, lit);
      } else put('stone', x, y + o.high / 2, z, long / n - 0.012, o.high, 0.07, c, 0.1 + t * 0.1, 0, turn, 0, lit);
    }
  };
  const [bl, fl, br, fr] = corners as [number, number][];
  if (o.open)
    for (const e of o.bare ? [] : [-1, 1]) {
      put('stone', u, top - 0.06, v + (e * d) / 2, w + 0.2, 0.13, 0.13, DARK, 0.2);
      put('stone', u + (e * w) / 2, top - 0.06, v, 0.13, 0.13, d + 0.2, DARK, 0.2);
    }
  else {
    if (o.made) walls(u, v, w, d, y, o.high, 'plank', o.walls);
    else {
      side(bl!, br!);
      side(bl!, fl!);
      side(br!, fr!);
      side(fl!, fr!, [w / 2, 0.52, 1.02]);
    }
    put('stone', u, y + 0.5, v + d / 2 - 0.02, 0.56, 1.02, 0.05, o.door, 0.25);
    for (const e of [-1, 1]) put('stone', u + e * 0.31, y + 0.52, v + d / 2 + 0.03, 0.07, 1.08, 0.08, DARK, 0.25);
    put('stone', u, y + 1.07, v + d / 2 + 0.03, 0.74, 0.08, 0.1, DARK, 0.25);
    put('cyl', u + 0.17, y + 0.5, v + d / 2 + 0.03, 0.05, 0.05, 0.05, '#c9a14a', 0.3, HALF);
    // a small window with a lamp behind it
    for (const e of w > 2.6 ? [-1, 1] : w > 1.8 ? [-1] : []) {
      put('stone', u + e * w * 0.34, y + 0.8, v + d / 2 + 0.03, 0.36, 0.4, 0.05, DARK, 0.28);
      put('glass', u + e * w * 0.34, y + 0.8, v + d / 2 + 0.045, 0.26, 0.3, 0.04, 0, 0.3, 0, 0, 0, BURNS);
    }
    if (o.grade) {
      // smoke comes out of a stone chimney, and there is a bench by the door
      const [a, b] = [u - w * 0.28, v - d * 0.2],
        tip = top + d * 0.42 + 0.5;
      for (let k = 0; y + k * 0.24 < tip; k++)
        put('block', a, y + k * 0.24 + 0.12, b, 0.42, 0.25, 0.42, pick(STONE, r), 0.4 + k * 0.02, 0, (r() - 0.5) * 0.2);
      put('block', a, tip + 0.02, b, 0.52, 0.1, 0.52, pick(STONE, r), 0.7);
    }
    const low = up(u, v + d / 2 + 0.3);
    if (y - low > 0.14) put('stone', u, (y + low) / 2 - 0.02, v + d / 2 + 0.24, 0.7, (y - low) * 0.6, 0.34, WOOD, 0.2);
  }
  // two slopes of long shingles, a little ragged
  const rise = d * 0.42,
    reach = d / 2 + 0.24,
    lean = Math.atan2(rise, d / 2),
    rows = Math.max(4, Math.round(reach / 0.27)),
    slope = reach / Math.cos(lean);
  for (const e of o.bare ? [] : [-1, 1])
    for (let i = 0; i < rows; i++) {
      const n = Math.round((w + 0.5) / 0.38),
        t = (i + 0.5) / rows;
      for (let j = 0; j < n; j++)
        put(
          'tile',
          u + ((j + 0.5) / n - 0.5) * (w + 0.5) + (i % 2 ? 0.05 : -0.05),
          top + rise - t * reach * Math.tan(lean) + 0.07 + r() * 0.012,
          v + e * t * reach,
          (w + 0.5) / n - 0.015,
          0.055,
          slope / rows + 0.09,
          pick(o.roof, r),
          0.3 + (1 - t) * 0.12,
          e * (lean - 0.06),
          0,
          (r() - 0.5) * 0.03,
          0.93 + r() * 0.13,
        );
    }
  if ((o.grade ?? 0) > 1) {
    // a dormer with light in it
    const z = v + d * 0.27,
      h = top + rise * 0.55;
    put('box', u + w * 0.12, h + 0.12, z - 0.15, 0.7, 0.62, 0.75, pick(o.walls, r), 0.5);
    put('stone', u + w * 0.12, h + 0.14, z + 0.23, 0.4, 0.42, 0.05, DARK, 0.52);
    put('glass', u + w * 0.12, h + 0.14, z + 0.25, 0.3, 0.32, 0.04, 0, 0.54, 0, 0, 0, BURNS);
    for (const e of [-1, 1])
      put('stone', u + w * 0.12 + e * 0.22, h + 0.54, z - 0.05, 0.58, 0.07, 1, pick(o.roof, r), 0.55, 0, 0, -e * 0.62);
  }
  if (!o.bare) put('trunk', u, top + rise + 0.09, v, 0.13, w + 0.56, 0.13, DARK, 0.45, 0, 0, HALF);
  for (const e of o.open ? [] : [-1, 1])
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4;
      put('stone', u + (e * w) / 2, top + t * rise, v, 0.06, rise / 4 + 0.01, d * (1 - t), pick(o.walls, r), 0.25);
    }
  return { y, top: top + rise };
}
/** A barrel, standing */
function barrel(x: number, y: number, z: number, c = '#a57c50') {
  put('cyl', x, y + 0.22, z, 0.34, 0.44, 0.34, c, 0.35);
  for (const h of [0.08, 0.35]) put('cyl', x, y + h, z, 0.36, 0.045, 0.36, '#5d5550', 0.37);
}

/** How high the walls of the huts are */
const HIGH: Record<number, [least: number, more: number]> = {
  [FISHERY]: [1.35, 0.12],
  [LOGGING]: [1.3, 0.15],
  [QUARRY]: [1.2, 0.12],
};
export const highOf = (f: Fun) => {
  const [low, more] = HIGH[f.k!]!;
  return low + gradeOf(f) * more;
};
export const WORK: Record<number, (f: Fun, r: Rand, up: Up, pole: Pole) => void> = {
  [FISHERY](f, r, up, pole) {
    const deck = planks(f) - samp(H, f.x, f.z),
      w = PIER_WIDE;
    const { y } = hut(hutOf(f), r, up, {
      grade: gradeOf(f),
      walls: ['#7ea3ad', '#89adb5', '#7497a3'],
      roof: ['#a8674f', '#b57358', '#9c5d49'],
      door: '#e4d6b4',
      high: highOf(f),
      made: !!f.m,
    });
    // the pier, with a rail of rope only where no boat lies
    for (let v = -0.55, k = 0; v < PIER_LONG; v += 0.235, k++)
      put(
        'stone',
        (r() - 0.5) * 0.08,
        deck - 0.045 - (v < 0 ? 0.04 : 0),
        v,
        w * 2 + r() * 0.14,
        0.075,
        0.215,
        pick(PLANK, r),
        k * 0.02,
        0,
        (r() - 0.5) * 0.05,
        0,
        0.92 + r() * 0.12,
      );
    for (const e of [-1, 1]) {
      put('box', e * w * 0.72, deck - 0.14, PIER_LONG / 2 - 0.15, 0.11, 0.12, PIER_LONG + 0.4, DARK, 0.05);
      for (const [i, v] of [0.4, 1.9, 3.4, 5, PIER_LONG - 0.1].entries()) {
        const tall = i === 2 || i === 4,
          t = deck + (tall ? 0.42 : -0.03),
          low = up(e * w, v) - 0.4;
        put('trunk', e * (w + 0.02), (t + low) / 2, v, 0.17, t - low, 0.17, WOOD, 0.1 + v * 0.05);
        // rope wound around those the boats are tied to
        if (tall) put('cyl', e * (w + 0.02), deck + 0.24, v, 0.21, 0.12, 0.21, '#d2bd8c', 0.3);
      }
      pole([e * (w + 0.06), deck + 0.22, 3.4], [e * (w + 0.36), deck - 0.1, 3.95], 0.035, '#d2bd8c', 0.4);
    }
    // a lantern at the end shows the way home
    const z = PIER_LONG - 0.15;
    put('trunk', -w + 0.1, deck + 0.7, z, 0.09, 1.45, 0.09, DARK, 0.4);
    put('stone', -w + 0.24, deck + 1.38, z, 0.36, 0.05, 0.05, DARK, 0.42);
    put('box', -w + 0.36, deck + 1.18, z, 0.13, 0.19, 0.13, '#4d443d', 0.44);
    put('glass', -w + 0.36, deck + 1.18, z, 0.15, 0.13, 0.15, 0, 0.45, 0, 0, 0, BURNS);
    put('cone', -w + 0.36, deck + 1.32, z, 0.22, 0.12, 0.22, '#4d443d', 0.45);
    // fish hung up to dry
    const { v, long } = RACK;
    for (const u of racksOf(f)) {
      const g = Math.max(up(u, v - long / 2), up(u, v + long / 2));
      for (const e of [-1, 1]) {
        const at = v + (e * long) / 2;
        for (const s of [-1, 1])
          pole([u + s * 0.42, up(u + s * 0.42, at) - 0.05, at], [u, g + 1.5, at], 0.07, WOOD, 0.2);
      }
      for (const [h, s] of [
        [1.46, 0],
        [0.98, 0.17],
        [0.98, -0.17],
      ] as const) {
        put('trunk', u + s, g + h, v, 0.05, long + 0.3, 0.05, '#a5835d', 0.25, HALF);
        for (let i = 0; i < 9; i++) {
          const at = v + ((i + 0.5) / 9 - 0.5) * long + (r() - 0.5) * 0.05,
            c = pick(['#9db7bd', '#c7b9a0', '#8ea7b0', '#d3c4a6'], r);
          put('cone', u + s, g + h - 0.17, at, 0.1, 0.27, 0.05, c, 0.4 + i * 0.03, Math.PI, 0.3);
          put('cone', u + s, g + h - 0.32, at, 0.09, 0.09, 0.04, c, 0.4 + i * 0.03, 0, 0.3, 0, 0.9);
        }
      }
    }
    // a net over the side of the hut, with corks along its edge
    const h = hutOf(f),
      x = h.u + h.w / 2 + 0.07;
    for (let i = 0; i < 6; i++) {
      put('box', x, y + 0.72, h.v - 0.62 + i * 0.22, 0.02, 0.85, 0.022, '#6d7f6b', 0.4, 0.42);
      put('box', x, y + 0.72, h.v - 0.62 + i * 0.22, 0.02, 0.85, 0.022, '#6d7f6b', 0.4, -0.42);
      put('bud', x + 0.03, y + 1.12, h.v - 0.62 + i * 0.22, 0.1, 0.1, 0.1, i % 2 ? '#d9604e' : '#efe4cb', 0.45);
    }
    barrel(0.72, up(0.72, -2.85), -2.85);
    barrel(1.05, up(1.05, -3.2), -3.2, '#b58a5a');
    // an anchor by the door
    const [a, b] = [3.05, -0.2],
      low = up(a, b);
    pole([a, low, b], [a - 0.05, low + 0.8, b - 0.16], 0.07, '#59626a', 0.4);
    put('stone', a - 0.045, low + 0.68, b - 0.14, 0.42, 0.06, 0.06, DARK, 0.42);
    for (const e of [-1, 1])
      put('box', a + e * 0.14, low + 0.09, b + 0.02, 0.34, 0.07, 0.07, '#59626a', 0.42, 0, 0, e * 0.6);
  },
  [LOGGING](f, r, up, pole) {
    const grade = gradeOf(f),
      h = hutOf(f);
    hut(h, r, up, {
      grade,
      walls: ['#a57b52', '#96704b', '#b0875c'],
      roof: ['#7f8f58', '#8a9a60', '#748450'],
      door: '#6f4f38',
      high: highOf(f),
      made: !!f.m,
    });
    // where the trunks are sawn
    for (const { u, v } of grade > 1 ? [BUCK, BUCK2] : [BUCK]) {
      for (const e of [-0.5, 0.5])
        for (const s of [-1, 1]) {
          const y = up(u + e, v);
          pole([u + e, y - 0.04, v + s * 0.3], [u + e, y + 0.78, v - s * 0.24], 0.085, WOOD, 0.2);
        }
      const y = up(u, v);
      put('trunk', u, y + 0.24, v, 0.06, 1.05, 0.06, DARK, 0.25, 0, 0, HALF);
      put('trunk', u + 0.1, y + 0.64, v, 0.27, 1.7, 0.27, '#8f6a48', 0.3, 0, 0, HALF);
      for (const e of [-0.755, 0.955]) put('cyl', u + e, y + 0.64, v, 0.25, 0.02, 0.25, '#e8c993', 0.32, 0, 0, HALF);
      // sawdust
      for (let i = 0; i < 9; i++) {
        const [a, b] = [u - 0.3 + (r() - 0.5) * 0.9, v + (r() - 0.5) * 0.9];
        put('leaf', a, up(a, b) + 0.01, b, 0.3, 0.06, 0.26, '#e3c590', 0.35, 0, r() * 6);
      }
    }
    if (grade) {
      // a roof over it, with boards that are done under it
      const mill = sawmill(grade);
      hut(mill, r, up, {
        walls: ['#a57b52'],
        roof: ['#7f8f58', '#8a9a60', '#748450'],
        door: DARK,
        high: 1.95,
        open: true,
        bare: section.f?.s === f.s,
      });
      const x = mill.u + mill.w / 2 - 0.32,
        z = mill.v + mill.d / 2 - 0.75;
      for (let k = 0; k < 4 * grade; k++)
        put(
          'stone',
          x + (r() - 0.5) * 0.08,
          up(x, z) + 0.08 + k * 0.075,
          z,
          0.34,
          0.06,
          1.3,
          pick(PLANK, r),
          0.5 + k * 0.03,
          0,
          (r() - 0.5) * 0.06,
        );
      // a great blade over the way in tells what is done here
      const y = up(mill.u, mill.v) + 2.25,
        front = mill.v + mill.d / 2 + 0.12;
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * 6.283;
        put(
          'stone',
          mill.u + Math.sin(a) * 0.3,
          y + Math.cos(a) * 0.3,
          front,
          0.13,
          0.13,
          0.05,
          '#8f989c',
          0.6,
          0,
          0,
          0.785 - a,
        );
      }
      put('cyl', mill.u, y, front, 0.58, 0.05, 0.58, '#a3abad', 0.6, HALF);
      put('cyl', mill.u, y, front + 0.03, 0.12, 0.05, 0.12, DARK, 0.62, HALF);
    }
    // the block, with wood that is split already
    const [a, b] = [-0.95, 1.55];
    put('cyl', a, up(a, b) + 0.17, b, 0.46, 0.36, 0.46, '#7f5c40', 0.2);
    put('cyl', a, up(a, b) + 0.355, b, 0.42, 0.02, 0.42, '#dcb984', 0.22);
    for (let i = 0; i < 9; i++) {
      const [x, z] = [a + (r() - 0.5) * 1.2, b + 0.35 + r() * 0.5];
      put('trunk', x, up(x, z) + 0.05, z, 0.1, 0.36, 0.1, pick(['#c79b66', '#e0bd88'], r), 0.3, HALF, r() * 6);
    }
    // firewood under the eaves
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 7 - (i % 2); j++) {
        const x = h.u - h.w / 2 - 0.24,
          z = h.v - 0.62 + j * 0.2 + (i % 2) * 0.1;
        put('trunk', x, up(x, h.v) + 0.12 + i * 0.17, z, 0.18, 0.4, 0.18, '#7f5c40', 0.3 + i * 0.05, 0, 0, HALF);
        put('cyl', x - 0.205, up(x, h.v) + 0.12 + i * 0.17, z, 0.15, 0.012, 0.15, '#e6c792', 0.32, 0, 0, HALF);
      }
    // stakes that keep the pile together
    for (const e of [-0.85, 0.85]) {
      const [x, z] = [grade ? 4.2 : 2.75, -1.1 + e];
      put('trunk', x, up(x, z) + 0.3, z, 0.1, 0.8, 0.1, WOOD, 0.3);
    }
    // stumps of those that stood here before
    for (const [x, z] of [
      [2.6, 1.5],
      [-2.6, 0.9],
      [1.7, 2.1],
    ] as const) {
      if (grade && x > 0) continue;
      const w = 0.3 + r() * 0.14;
      put('trunk', x, up(x, z) + 0.08, z, w, 0.3, w, '#7f5c40', 0.15);
      put('cyl', x, up(x, z) + 0.235, z, w * 0.86, 0.02, w * 0.86, '#dcb984', 0.18);
    }
  },
  [QUARRY](f, r, up, pole) {
    hut(hutOf(f), r, up, {
      grade: gradeOf(f),
      walls: ['#a88a68', '#9c7e5d', '#b39572'],
      roof: ['#8b8f93', '#9a9c9c', '#7f858a'],
      door: '#6f4f38',
      high: highOf(f),
      made: !!f.m,
    });
    // the face: courses of rock, each set back over the one below, and cut away in the middle
    const { u, v, w } = faceOf(f);
    const rows = 4;
    for (let k = 0; k < rows; k++) {
      const wide = w + 0.5 - k * 0.35;
      // some are large and some small, and no joint is over another
      for (let t = -0.5, i = 0; t < 0.46; i++) {
        const part = Math.min(0.5 - t, (0.55 + r() * 0.75 + (i ? 0 : r() * 0.3)) / wide),
          mid = t + part / 2,
          // like the inside of a bowl
          bow = Math.abs(mid) * 1.5,
          high = 0.6 + r() * 0.22,
          x = u + mid * wide,
          z = v - k * 0.24 + bow * 0.5 - 0.35 - r() * 0.12;
        t += part;
        if (k === 3 && mid > -0.28 && mid < 0.12) continue;
        put(
          'block',
          x,
          up(x, z) + k * 0.52 + high / 2 - 0.12,
          z - 0.25,
          part * wide + 0.06,
          high,
          1 + r() * 0.3,
          pick(STONE, r),
          k * 0.08 + r() * 0.1,
          (r() - 0.5) * 0.12,
          (r() - 0.5) * 0.16 - mid * 0.7,
          (r() - 0.5) * 0.09,
          0.88 + r() * 0.18 + (Math.abs(mid) < 0.3 ? 0.06 : 0),
        );
      }
    }
    // earth and grass on top of it
    for (let i = 0, n = 6 + gradeOf(f); i < n; i++) {
      const t = (i + 0.5) / n - 0.5,
        wide = w - 0.45,
        x = u + t * wide,
        z = v - 1.4 + Math.abs(t) * 0.75,
        // it lies on the upper course, and on the one below where that is cut away
        y = up(x, z) + (t > -0.28 && t < 0.12 ? 1.66 : 2.14) + r() * 0.05;
      put('turf', x, y, z, wide / n + 0.12, 0.3, 1.12, '#ffffff', 0.4, 0, -t * 0.7);
      put('sward', x, y + 0.14, z, wide / n, 0.8 + r() * 0.5, 1.05, '#ffffff', 0.4, 0, -t * 0.7);
    }
    // rubble, and blocks that wait
    for (let i = 0; i < 16; i++) {
      const x = u + (r() - 0.5) * w,
        z = v + 0.3 + r() * 0.5,
        s = 0.1 + r() * 0.2;
      put('block', x, up(x, z) + s * 0.25, z, s, s * 0.8, s, pick(STONE, r), 0.4, 0, r() * 6, 0, 0.95);
    }
    // the mast of the crane, held up by four legs. What it lifts with moves, see life/work.
    const y = up(CRANE.u, CRANE.v);
    put('trunk', CRANE.u, y + CRANE.high / 2 - 0.1, CRANE.v, 0.17, CRANE.high, 0.17, DARK, 0.25);
    for (let i = 0; i < 4; i++) {
      const a = i * HALF + 0.78,
        [x, z] = [CRANE.u + Math.sin(a) * 0.55, CRANE.v + Math.cos(a) * 0.55];
      pole([x, up(x, z) - 0.05, z], [CRANE.u, y + 1.05, CRANE.v], 0.1, WOOD, 0.3);
    }
    // the winch
    put('trunk', CRANE.u, y + 0.62, CRANE.v + 0.3, 0.2, 0.55, 0.2, '#b39067', 0.35, 0, 0, HALF);
    for (const e of [-1, 1]) {
      put('stone', CRANE.u + e * 0.33, y + 0.62, CRANE.v + 0.3, 0.04, 0.42, 0.05, DARK, 0.36, 0.5);
      put('stone', CRANE.u + e * 0.33, y + 0.62, CRANE.v + 0.3, 0.04, 0.42, 0.05, DARK, 0.36, 0.5 + HALF);
    }
    // where blocks are dressed
    for (const o of gradeOf(f) ? [BENCH, BENCH2] : [BENCH]) {
      const b = up(o.u, o.v);
      for (const e of [-0.32, 0.32]) put('stone', o.u + e, b + 0.14, o.v, 0.14, 0.34, 0.5, WOOD, 0.3);
      put('stone', o.u, b + 0.33, o.v, 1, 0.07, 0.56, '#a8855d', 0.33);
      put('block', o.u, b + 0.54, o.v, 0.6, 0.38, 0.42, '#d6ccb6', 0.36, 0, 0.1);
    }
    // cut stone ready to go, higher the more that work here
    for (let k = 0; k < gradeOf(f) * 6; k++) {
      const [x, z] = [3.75 + (k % 2) * 0.36, -0.1 - Math.floor((k % 6) / 2) * 0.05 + 2.75];
      put(
        'block',
        x,
        up(x, z) + 0.15 + Math.floor(k / 2) * 0.27,
        z,
        0.35,
        0.27,
        0.6,
        pick(STONE, r),
        0.4 + k * 0.03,
        0,
        (r() - 0.5) * 0.08,
      );
    }
  },
};
/** Changes with the water that the pier stands in */
export const tide = (f: Fun) =>
  f.k === FISHERY || f.k === HARBOUR || f.k === BOATYARD ? Math.round(samp(W, ...from(f, 0, 3)) * 50) : 0;
