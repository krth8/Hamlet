import { from } from '../core/fun';
import type { Fun, Rand } from '../core/types';
import { rng } from '../core/math';
import { frame, put as lay, type PartName } from './parts';
import { FRAME, LOG } from '../core/made';
import { STONE, blend } from './style';

/**
 * Tools to build with where each building is drawn by hand instead of worked out from a plan, see generators/places. It
 * all stands on level ground, with the door towards +z. Seen from afar walls and roofs are painted in one piece.
 */
export const HALF = Math.PI / 2,
  WOOD = '#8a6a4c',
  DARK = '#5e4534',
  PLANK = ['#b39067', '#a8855d', '#bd9b72'],
  STONES = STONE;
export type P3 = readonly [x: number, y: number, z: number];
type Tint = string | readonly string[];
export type Wall = 'stone' | 'plank' | 'log' | 'plaster' | 'timber';

/** Random numbers of the building in progress, and how much of it is seen: 0 is all, and 1 and 2 are from afar */
export let r: Rand = rng(1);
let far = 0;
/** Which one of several side by side is being built */
export let nth = 0;
export function craft(seed: number, lod: number, which = 0) {
  nth = which;
  r = rng(seed * 13 + 7);
  far = lod;
}
/** What the player wants the walls of the building in progress to be made of, see core/made. 0 is as it was drawn. */
let chosen = 0;
export const setMade = (m: number) => void (chosen = m);
const LIME = ['#efe4cd', '#e9dcc2'],
  TIMBER = ['#8d6545', '#7f5a3e', '#9a7150'],
  /** a little of the colour it had stays in it, so that one still knows which it is */
  tinged = (l: readonly string[], was: Tint, k: number) => l.map((c) => blend(c, one(was), k));
/** What a wall that was drawn as one thing is instead */
function instead(how: Wall, color: Tint): [how: Wall, color: Tint] {
  if (chosen === FRAME) return ['timber', how === 'plaster' || how === 'timber' ? color : tinged(LIME, color, 0.3)];
  if (chosen === LOG) return ['log', tinged(TIMBER, color, 0.22)];
  return ['stone', tinged(STONES, color, 0.25)];
}
export const afar = () => far > 0;
export const any = <V>(l: readonly V[]): V => l[Math.floor(r() * l.length)]!;
const pick = (c: Tint) => (typeof c === 'string' ? c : any(c)),
  one = (c: Tint) => (typeof c === 'string' ? c : c[0]!);
export const put = (
  n: PartName,
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  c: number,
  color: Tint | number,
  rx = 0,
  ry = 0,
  rz = 0,
  shade = 1,
) => lay(n, x, y, z, a, b, c, typeof color === 'number' ? color : pick(color), 0, rx, ry, rz, shade);
/** Something drawn in a frame of its own, moved and turned within the place, which stands so high */
export function apart(f: Fun, foot: number, u: number, v: number, turn: number, fn: () => void) {
  const [x, z] = from(f, u, v);
  frame(x, foot, z, f.a + turn);
  fn();
  frame(f.x, foot, f.z, f.a);
}
/** So many of something, evenly around a middle */
export function ring(n: number, R: number, fn: (x: number, z: number, a: number, i: number) => void, start = 0) {
  for (let i = 0; i < n; i++) {
    const a = start + (i / n) * Math.PI * 2;
    fn(Math.sin(a) * R, Math.cos(a) * R, a, i);
  }
}
/** A round stick from one point to another */
export function pole(a: P3, b: P3, thick: number, color: Tint, part: PartName = 'trunk') {
  const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    long = Math.hypot(x, y, z) || 1,
    lean = Math.acos(y / long),
    way = Math.atan2(x, z),
    // exactly level and straight back it could lean any way there is
    flat = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
  put(
    part,
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
    (a[2] + b[2]) / 2,
    thick,
    long,
    thick,
    color,
    Math.asin(Math.sin(lean) * Math.cos(way)),
    0,
    -Math.atan2(flat(Math.sin(lean) * Math.sin(way)), flat(Math.cos(lean))),
  );
}
/** Four walls around a middle, from a height and up */
export function walls(
  x: number,
  z: number,
  w: number,
  d: number,
  y: number,
  h: number,
  how: Wall,
  color: Tint,
  wood: Tint = DARK,
) {
  // what is below is a foundation, and stays one
  if (chosen && y > -0.5 && (h > 0.75 || how !== 'stone')) {
    [how, color] = instead(how, color);
    wood = DARK;
  }
  if (far && how === 'stone') return put('wall', x, y + h / 2, z, w + 0.1, h, d + 0.1, one(color));
  const thick = how === 'plank' || how === 'log' ? 0.02 : 0.06;
  // a little lower than the beam on top of it, or the two would flicker
  const solid = how === 'timber' ? h - 0.03 : h;
  put(
    'box',
    x,
    y + solid / 2,
    z,
    w - thick,
    solid,
    d - thick,
    one(color),
    0,
    0,
    0,
    far && how !== 'plaster' ? 0.94 : 0.86,
  );
  if (far > 1) return;
  for (const [sx, sz, long, a] of [
    [0, d / 2, w, 0],
    [0, -d / 2, w, 0],
    [w / 2, 0, d, HALF],
    [-w / 2, 0, d, HALF],
  ] as const) {
    const on = (u: number): [number, number] => [x + sx + (a ? 0 : u), z + sz + (a ? u : 0)];
    if (how === 'stone') {
      const rows = Math.max(1, Math.round(h / 0.28));
      for (let i = 0; i < rows; i++)
        for (let u = -long / 2 - (i % 2) * 0.12; u < long / 2 - 0.05;) {
          const l = Math.min(0.3 + r() * 0.24, long / 2 - u + 0.06),
            [p, q] = on(u + l / 2),
            [s, t] = [l - 0.02, 0.18];
          put(
            'block',
            p,
            y + (i + 0.5) * (h / rows),
            q,
            a ? t : s,
            h / rows - 0.015,
            a ? s : t,
            color,
            0,
            0,
            0,
            0.94 + r() * 0.1,
          );
          u += l;
        }
    } else if (how === 'plank' && !far) {
      const n = Math.round(long / 0.24);
      for (let i = 0; i < n; i++) {
        const [p, q] = on(((i + 0.5) / n - 0.5) * long);
        put('stone', p, y + h / 2, q, long / n - 0.015, h, 0.08, color, 0, a, 0, 0.92 + r() * 0.12);
      }
    } else if (how === 'log') {
      const n = Math.max(1, Math.round(h / 0.24)),
        [p, q] = on(0),
        t = h / n + 0.02;
      for (let i = 0; i < n; i++)
        put(
          'trunk',
          p,
          y + (i + 0.5) * (h / n) + (a ? 0.1 : 0),
          q,
          t,
          long + 0.36,
          t,
          color,
          a,
          0,
          a ? 0 : HALF,
          0.92 + r() * 0.12,
        );
    } else if (how === 'timber') {
      const n = Math.max(2, Math.round(long / 1.1)),
        [p, q] = on(0);
      for (let i = 0; i <= n; i++) {
        const [s, t] = on((i / n - 0.5) * long);
        put('stone', s, y + h / 2, t, 0.13, h, 0.13, wood, 0, a);
      }
      for (const v of [0.06, h * 0.52, h - 0.06]) put('stone', p, y + v, q, long, 0.12, 0.12, wood, 0, a);
    }
  }
  if (how === 'plaster')
    for (const a of [-1, 1])
      for (const b of [-1, 1]) put('stone', x + (a * w) / 2, y + h / 2, z + (b * d) / 2, 0.16, h, 0.16, wood);
}
interface Roof {
  /** which way the ridge runs */
  along?: 'x' | 'z';
  /** what the ends under it are filled with */
  wall?: Tint;
  wood?: Tint;
  eave?: number;
  end?: number;
  size?: number;
  /** grass on earth instead of tiles */
  turf?: boolean;
}
/** A roof with two slopes on top of walls */
export function gable(
  x: number,
  z: number,
  w: number,
  d: number,
  y: number,
  rise: number,
  color: Tint,
  { along = 'x', wall, wood = DARK, eave = 0.3, end = 0.28, size = 0.34, turf }: Roof = {},
) {
  const X = along === 'x',
    L = (X ? w : d) + end * 2,
    half = (X ? d : w) / 2,
    reach = half + eave,
    lean = Math.atan2(rise, half),
    slope = reach / Math.cos(lean),
    rows = Math.max(4, Math.round(slope / (size * 0.95))),
    n = Math.round(L / size);
  if (wall && chosen) wall = instead('plank', wall)[1];
  if (wall)
    for (let i = 0; i < (far ? 4 : 9); i++) {
      const k = far ? 4 : 9,
        v = (i + 0.5) / k,
        q = 2 * half * (1 - v) * 0.98,
        // the boards reach a little over each other, and take turns at standing out
        long = (X ? w : d) - 0.1 + (i % 2) * 0.012;
      if (far) put('box', x, y + v * rise, z, X ? long : q, rise / k + 0.01, X ? q : long, one(wall));
      else
        for (const e of [-1, 1])
          put(
            'box',
            x + (X ? (e * long) / 2 : 0),
            y + v * rise,
            z + (X ? 0 : (e * long) / 2),
            X ? 0.1 : q,
            rise / k + 0.01,
            X ? q : 0.1,
            wall,
          );
    }
  for (const e of [-1, 1]) {
    const [mx, my, mz] = [
      x + (X ? 0 : (e * reach) / 2),
      y + rise - (reach / 2) * Math.tan(lean),
      z + (X ? (e * reach) / 2 : 0),
    ];
    const way = X ? (e > 0 ? 0 : Math.PI) : e * HALF;
    if (turf) {
      const [rx, ry, rz] = downhill(way, lean);
      put('turf', mx, my + 0.05, mz, L, 0.26, slope, '#ffffff', rx, ry, rz);
      const a = Math.max(1, Math.round(L / 0.8)),
        b = Math.max(1, Math.round(slope / 0.8));
      for (let i = 0; !far && i < a * b; i++) {
        const q = (((i % a) + 0.5) / a - 0.5) * L,
          s = (Math.floor(i / a) + 0.5) / b,
          o = e * s * reach;
        put(
          'sward',
          x + (X ? q : o),
          y + rise - s * reach * Math.tan(lean) + 0.05 + 0.12 / Math.cos(lean),
          z + (X ? o : q),
          L / a,
          0.8 + r() * 0.5,
          slope / b,
          r() < 0.22 ? ['#f3d35e', '#f3efe2', '#d98aa0'][i % 3]! : '#ffffff',
          rx,
          ry,
          rz,
        );
      }
      continue;
    }
    if (far) {
      put('slab', mx, my + 0.03, mz, L, 0.14, slope, one(color), ...downhill(way, lean));
      continue;
    }
    put(
      'box',
      mx,
      my - 0.02,
      mz,
      X ? L - 0.06 : slope,
      0.06,
      X ? slope : L - 0.06,
      wood,
      X ? e * lean : 0,
      0,
      X ? 0 : -e * lean,
    );
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < n; j++) {
        const s = (i + 0.5) / rows,
          q = ((j + 0.5) / n - 0.5) * L + (i % 2 ? 0.05 : -0.05),
          o = e * s * reach,
          yy = y + rise - s * reach * Math.tan(lean) + 0.07 + r() * 0.015;
        // each tile lies with its foot down the slope
        put(
          'tile',
          x + (X ? q : o),
          yy,
          z + (X ? o : q),
          L / n - 0.015,
          0.07,
          slope / rows + 0.1,
          color,
          ...downhill(way, lean - 0.06),
          0.93 + r() * 0.13,
        );
      }
  }
  put('stone', x, y + rise + 0.1, z, X ? L : 0.2, 0.14, X ? 0.2 : L, turf ? '#5e452f' : color, 0, 0, 0, 0.85);
}
/** Turned to look the way `a`, and then leaned forward: the three angles of such a part */
function downhill(a: number, lean: number): [number, number, number] {
  // about its own x after it was turned about y, written as turns about x, y and z in that order
  const [ca, sa, cl, sl] = [Math.cos(a), Math.sin(a), Math.cos(lean), Math.sin(lean)];
  return [Math.atan2(sl, ca * cl), Math.asin(sa * cl), Math.atan2(-sa * sl, ca)];
}
type Profile = readonly (readonly [radius: number, height: number])[];
/** A round roof of any outline, tile by tile from its foot and up. With `strips` its colours change around it. */
export function dome(
  x: number,
  z: number,
  y: number,
  line: Profile,
  color: Tint | readonly (readonly string[])[],
  { wide = 0.32, strips = 0, thick = 0.07 } = {},
) {
  const striped = typeof color !== 'string' && typeof color[0] !== 'string',
    of = (a: number): Tint =>
      striped
        ? (color as readonly (readonly string[])[])[Math.floor((a / 6.2832) * strips + 1e-6) % color.length]!
        : (color as Tint);
  for (let i = 0; i + 1 < line.length; i++) {
    const [ra, ya] = line[i]!,
      [rb, yb] = line[i + 1]!,
      long = Math.hypot(ra - rb, yb - ya),
      lean = Math.atan2(yb - ya, ra - rb),
      rows = Math.max(1, Math.round(long / (far ? 0.6 : 0.3)));
    for (let k = 0; k < rows; k++) {
      const s = (k + 0.5) / rows,
        R = ra + (rb - ra) * s,
        yy = y + ya + (yb - ya) * s,
        high = (yb - ya) / rows,
        n = Math.max(6, Math.round((R * 6.2832) / wide));
      put(
        'cyl',
        x,
        yy,
        z,
        R * (far ? 2.05 : 1.96),
        high + 0.02,
        R * (far ? 2.05 : 1.96),
        one(of(0)),
        0,
        0,
        0,
        far ? 0.95 : 0.75,
      );
      if (far) continue;
      for (let j = 0; j < n; j++) {
        const a = ((j + (k % 2) / 2) / n) * 6.2832;
        put(
          'tile',
          x + Math.sin(a) * R,
          yy + 0.04,
          z + Math.cos(a) * R,
          (R * 6.2832) / n - 0.01,
          thick,
          long / rows + 0.1,
          of(a),
          ...downhill(a, lean),
          0.93 + r() * 0.13,
        );
      }
    }
  }
}
/** The same round wall of wood: plaster between posts, or boards side by side */
function tub(x: number, z: number, y: number, h: number, ra: number, rb: number, how: Wall, color: Tint) {
  const rows = far ? 2 : Math.max(2, Math.round(h / 0.7)),
    frame = how === 'timber',
    at = (s: number) => ra + (rb - ra) * s;
  for (let i = 0; i < rows; i++) {
    const R = at((i + 0.5) / rows) * 2 - 0.02;
    put('cyl', x, y + ((i + 0.5) / rows) * h, z, R, h / rows + 0.02, R, one(color), 0, 0, 0, 0.94);
  }
  if (far > 1 || (far && !frame)) return;
  const n = frame ? Math.round(ra * 5) : Math.round((ra * 6.2832) / 0.3),
    lean = Math.atan2(ra - rb, h);
  for (let j = 0; j < n; j++) {
    const a = ((j + 0.5) / n) * 6.2832,
      [s, c] = [Math.sin(a), Math.cos(a)],
      [p, q] = [Math.sin(-lean), Math.cos(-lean)],
      // leaned inwards first, and then turned to look out
      turn = [Math.atan2(p, c * q), Math.asin(s * q), Math.atan2(-s * p, c)] as const,
      // each in pieces, as only what is small enough goes with the wall it is on when that is cut open
      k = far ? 1 : rows;
    for (let i = 0; i < k; i++) {
      const v = (i + 0.5) / k,
        R = at(v);
      const wide = frame ? 0.13 : (R * 6.2832) / n - 0.012;
      put(
        'stone',
        ...([x + s * R, y + v * h, z + c * R, wide, h / k + 0.01, 0.1] as const),
        frame ? DARK : color,
        ...turn,
        frame ? 1 : 0.92 + ((j * 7) % 5) * 0.03,
      );
    }
  }
  if (!frame) return;
  for (const v of [0.02, 0.5, 0.98]) {
    const R = at(v),
      m = far ? 12 : Math.round(R * 12);
    for (let j = 0; j < m; j++) {
      const a = (j / m) * 6.2832;
      put(
        'stone',
        x + Math.sin(a) * R,
        y + v * h,
        z + Math.cos(a) * R,
        (R * 6.2832) / m + 0.03,
        0.13,
        0.11,
        DARK,
        0,
        a,
      );
    }
  }
}
/** The same without a seam, for what is not built of stones at all: wax, or leather. In pieces, so that it can be cut. */
export function smooth(x: number, z: number, y: number, h: number, ra: number, rb: number, color: Tint) {
  if (chosen) return drum(x, z, y, h, ra, rb, color);
  const rows = Math.max(1, Math.round(h / (far ? 1.2 : 0.45)));
  for (let i = 0; i < rows; i++) {
    const R = 2 * (ra + ((rb - ra) * (i + 0.5)) / rows);
    put('cyl', x, y + ((i + 0.5) / rows) * h, z, R, h / rows + 0.01, R, one(color));
  }
}
/** A round wall of stones that may be wider below than above */
export function drum(
  x: number,
  z: number,
  y: number,
  h: number,
  ra: number,
  rb: number,
  color: Tint,
  core = one(color),
) {
  if (chosen && h > 1) {
    const [how, tint] = instead('stone', color);
    if (how !== 'stone') return tub(x, z, y, h, ra, rb, how, tint);
    [color, core] = [tint, blend(one(tint), DARK, 0.2)];
  }
  const rows = Math.max(1, Math.round(h / (far ? 1 : 0.3)));
  for (let i = 0; i < rows; i++) {
    const s = (i + 0.5) / rows,
      R = ra + (rb - ra) * s,
      n = Math.round((R * 6.2832) / 0.42);
    if (far) {
      put('drum', x, y + s * h, z, R * 2 + 0.1, h / rows + 0.02, R * 2 + 0.1, one(color));
      continue;
    }
    put('cyl', x, y + s * h, z, R * 2 - 0.08, h / rows + 0.02, R * 2 - 0.08, core, 0, 0, 0, 0.86);
    for (let j = 0; j < n; j++) {
      const a = ((j + (i % 2) / 2) / n) * 6.2832;
      put(
        'block',
        x + Math.sin(a) * R,
        y + s * h,
        z + Math.cos(a) * R,
        (R * 6.2832) / n - 0.02,
        h / rows - 0.015,
        0.16,
        color,
        0,
        a,
        0,
        0.95 + r() * 0.08,
      );
    }
  }
}
/** Beside and in front of a point, for what looks another way than +z */
const beside = (x: number, z: number, a: number, u: number, o: number): [number, number] => [
  x + Math.cos(a) * u + Math.sin(a) * o,
  z - Math.sin(a) * u + Math.cos(a) * o,
];
export function door(x: number, y: number, z: number, w: number, h: number, color: Tint, a = 0, wood: Tint = DARK) {
  for (let i = 0; i < 3; i++) {
    const [p, q] = beside(x, z, a, ((i + 0.5) / 3 - 0.5) * w, 0.07);
    put('stone', p, y + h / 2, q, w / 3 - 0.01, h, 0.07, color, 0, a, 0, 0.92 + r() * 0.12);
  }
  for (const e of [-1, 1]) {
    const [p, q] = beside(x, z, a, e * (w / 2 + 0.05), 0.08);
    put('stone', p, y + h / 2, q, 0.11, h + 0.1, 0.14, wood, 0, a);
  }
  const [p, q] = beside(x, z, a, 0, 0.09);
  put('stone', p, y + h + 0.05, q, w + 0.3, 0.12, 0.16, wood, 0, a);
  const [s, t] = beside(x, z, a, w * 0.32, 0.12);
  put('bud', s, y + h * 0.48, t, 0.08, 0.08, 0.06, '#3b3430');
}
/** `y` is its middle */
export function window(x: number, y: number, z: number, w = 0.42, h = 0.55, a = 0, wood: Tint = DARK, shutter?: Tint) {
  const at = (u: number, o: number) => beside(x, z, a, u, o);
  let [p, q] = at(0, 0.05);
  put('stone', p, y, q, w + 0.16, h + 0.16, 0.1, wood, 0, a);
  [p, q] = at(0, 0.085);
  put('glass', p, y, q, w, h, 0.06, 0, 0, a);
  [p, q] = at(0, 0.12);
  put('stone', p, y, q, 0.045, h, 0.03, wood, 0, a);
  put('stone', p, y, q, w, 0.045, 0.03, wood, 0, a);
  if (shutter)
    for (const e of [-1, 1]) {
      [p, q] = at(e * (w / 2 + 0.2), 0.07);
      put('stone', p, y, q, 0.22, h + 0.08, 0.05, shutter, 0, a);
    }
}
export function chimney(x: number, z: number, low: number, high: number, w = 0.45, color: Tint = STONES) {
  for (let y = low; y < high; y += 0.25) put('block', x, y + 0.12, z, w, 0.26, w, color, 0, (r() - 0.5) * 0.2);
  put('block', x, high + 0.06, z, w + 0.12, 0.12, w + 0.12, color);
}
export function barrel(x: number, y: number, z: number, s = 1, color: Tint = '#9b7148') {
  put('cyl', x, y + 0.27 * s, z, 0.42 * s, 0.54 * s, 0.42 * s, color);
  for (const v of [0.12, 0.42]) put('cyl', x, y + v * s, z, 0.45 * s, 0.05 * s, 0.45 * s, '#5c5650');
}
export function sack(x: number, y: number, z: number, color: Tint = '#d8c39a') {
  put('bud', x, y + 0.2, z, 0.42, 0.44, 0.36, color, 0, r() * 3);
  put('bud', x, y + 0.44, z, 0.16, 0.14, 0.16, color);
}
export function crate(x: number, y: number, z: number, s = 0.6, color: Tint = '#b08a58') {
  put('box', x, y + s / 2, z, s - 0.04, s, s - 0.04, color, 0, 0, 0, 0.9);
  for (const v of [0.08, 0.92]) {
    put('stone', x, y + v * s, z + s / 2, s, 0.08, 0.05, color);
    put('stone', x + s / 2, y + v * s, z, 0.05, 0.08, s, color);
  }
}
export function flag(x: number, y: number, z: number, color: Tint, h = 1.1) {
  put('trunk', x, y + h / 2, z, 0.07, h, 0.07, WOOD);
  for (let i = 0; i < 4; i++)
    put('box', x + 0.13 + i * 0.2, y + h - 0.22 - i * 0.03, z + Math.sin(i) * 0.05, 0.21, 0.4 - i * 0.07, 0.03, color);
}
/** Boards on a rail, from point to point */
export function fence(line: readonly (readonly [number, number])[], color: Tint = PLANK, h = 0.7) {
  for (let k = 0; k + 1 < line.length; k++) {
    const [a, b] = [line[k]!, line[k + 1]!],
      long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.round(long / 0.28),
      turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    for (let i = 0; i <= n; i++)
      put(
        'stone',
        a[0] + ((b[0] - a[0]) * i) / n,
        h / 2,
        a[1] + ((b[1] - a[1]) * i) / n,
        0.13,
        h,
        0.05,
        color,
        0,
        turn,
      );
    for (const y of [h * 0.35, h * 0.72])
      put('stone', (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, long, 0.07, 0.05, color, 0, turn, 0, 0.9);
  }
}
export function sails(x: number, y: number, z: number, size: number, a = 0) {
  const [p, q] = beside(x, z, a, 0, -0.4);
  pole([p, y, q], [x, y, z], 0.24, DARK);
  put('spar', x, y, z, size, size, 1, '#7d624a', 0, a);
  put('sail', x, y, z, size, size, 1, '#f3e8cf', 0, a);
}
export const bush = (x: number, z: number, s: number, color: Tint = '#6f9440', y = 0) =>
  put('leaf', x, y + s * 0.4, z, s, s * 0.9, s, color, 0, r() * 6);
/** A raised bed with herbs in it */
export function bed(x: number, z: number, w: number, d: number, blooms: readonly string[]) {
  put('box', x, 0.1, z, w, 0.22, d, '#6d4d37');
  for (const e of [-1, 1]) {
    put('stone', x, 0.13, z + (e * d) / 2, w + 0.1, 0.28, 0.08, PLANK);
    put('stone', x + (e * w) / 2, 0.13, z, 0.08, 0.28, d + 0.1, PLANK);
  }
  for (let i = 0; i < w * d * 14; i++) {
    const [p, q, s] = [x + (r() - 0.5) * (w - 0.2), z + (r() - 0.5) * (d - 0.2), 0.14 + r() * 0.12];
    put('leaf', p, 0.26, q, s * 1.3, s * 1.4, s * 1.3, ['#7d9a4e', '#6a8a4a', '#8fa863']);
    if (r() < 0.6) put('bud', p, 0.38, q, s * 0.7, s * 0.7, s * 0.7, blooms);
  }
}
/** Rungs between two rails, from a point on the ground to one higher up */
export function ladder(a: P3, b: P3, wide = 0.42, color: Tint = DARK) {
  for (const e of [-0.5, 0.5]) pole([a[0] + e * wide, a[1], a[2]], [b[0] + e * wide, b[1], b[2]], 0.08, color);
  const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.4);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    put(
      'box',
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
      wide + 0.06,
      0.05,
      0.06,
      color,
    );
  }
}
/** Something round lying down, looking the way +z does: a shield, a clock or a grindstone */
export const disc = (x: number, y: number, z: number, wide: number, thick: number, color: Tint) =>
  put('cyl', x, y, z, wide, thick, wide, color, HALF);
/** A heap of lumps */
export function heap(x: number, z: number, wide: number, high: number, n: number, size: number, color: Tint) {
  for (let i = 0; i < (far ? n / 2 : n); i++) {
    const y = r(),
      R = (1 - y) * wide,
      a = r() * 6.2832,
      q = Math.sqrt(r()) * R;
    put(
      'block',
      x + Math.sin(a) * q,
      size * 0.35 + y * high,
      z + Math.cos(a) * q,
      size,
      size * 0.85,
      size,
      color,
      r(),
      r(),
    );
  }
}
