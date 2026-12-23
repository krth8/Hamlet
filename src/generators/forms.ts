import type { Matrix4 } from 'three/webgpu';
import type { House } from '../core/types';
import { BAKERY, FISHER, FLORIST, PUB, SMITHY } from '../core/uses';
import * as D from './details';
import { P, RY, T, any, begin, faces, mul, now, spot, type Face } from './kit';
import { bracket, pretzel, stack } from './marks';
import { BURNS, setBorn } from './parts';
import type { Plan } from './plan';
import { leanRoof, roof } from './roof';
import { FH, type Wall } from './style';
import { drum, spire } from './tower';
import { storey, type Gaps } from './walls';

/** Sketches of houses that differ in how they are put together. Not used by the game yet. */

interface Body {
  /** one for each floor, from the lowest */
  walls: Wall[];
  /** null: no roof of its own */
  rise: number | null;
  hip?: number;
  /** the gables look to the front */
  turned?: boolean;
  doors?: [s: number, u: number][];
  /** sides without windows */
  blind?: number[];
  y0?: number;
  /** each floor reaches this much further out than the one below */
  jetty?: number;
  one?: boolean;
  flowers?: boolean;
  attic?: boolean;
}
/** A box with floors, windows, doors and a roof. Gives back its sides at the lowest and the highest floor. */
function body(g: Matrix4, w: number, d: number, o: Body): { low: Face[]; high: Face[]; top: number } {
  const y0 = o.y0 ?? 0,
    n = o.walls.length,
    grow = (f: number) => (o.jetty ?? now.style.jetty) * 2 * f,
    doors = o.doors ?? [];
  const windows: [f: number, s: number, u: number, w: number][] = [];
  for (let f = 0; f < n; f++)
    for (let s = 0; s < 4; s++) {
      if (o.blind?.includes(s)) continue;
      const len = (s % 2 ? d : w) + grow(f),
        k = Math.max(1, Math.floor((len - 0.4) / 1.35));
      for (let i = 0; i < k; i++) {
        const u = ((i + 0.5) / k - 0.5) * len;
        if (f || !doors.some((q) => q[0] === s && Math.abs(q[1] - u) < 1)) windows.push([f, s, u, 0.56]);
      }
    }
  for (let f = 0; f < n; f++) {
    const gaps: Gaps = {};
    for (const [q, s, u, k] of windows)
      if (q === f) (gaps[s] ??= []).push({ u, y: y0 + f * FH + 1.1, w: k + 0.2, h: 1 });
    if (!f) for (const [s, u] of doors) (gaps[s] ??= []).push({ u, y: y0 + 0.8, w: 1.12, h: 1.8 });
    storey(o.walls[f]!, g, w + grow(f), d + grow(f), y0 + f * FH, y0 + (f + 1) * FH, gaps, {
      foot: f || y0 ? 0 : 0.6,
      over: f > 0 && grow(f) > 0,
    });
  }
  const at = (f: number) => faces(g, w + grow(f), d + grow(f)),
    top = y0 + n * FH;
  for (const [f, s, u, k] of windows)
    D.windowAt(at(f)[s]!.m, u, y0 + f * FH + 1.1, k, 0.8, { flowers: !!o.flowers && s === 0 });
  for (const [s, u] of doors) D.doorAt(at(0)[s]!.m, u, y0, !y0);
  if (o.rise !== null) {
    const [W, K] = [w + grow(n - 1), d + grow(n - 1)],
      attic = o.attic === false || o.hip || o.rise < 1.3 ? undefined : o.rise * 0.32;
    roof(o.turned ? mul(g, RY(-Math.PI / 2)) : g, o.turned ? K : W, o.turned ? W : K, top, {
      rise: o.rise,
      hip: o.hip,
      window: attic,
      one: o.one,
    });
    if (attic)
      for (const s of o.turned ? (o.one ? [0] : [0, 2]) : [1, 3])
        D.windowAt(at(n - 1)[s]!.m, 0, top + attic, 0.42, 0.5);
  }
  return { low: at(0), high: at(n - 1), top };
}
const post = (g: Matrix4, x: number, z: number, y0: number, y1: number, k = 0.2) =>
  P(g, 'trunk', x, (y0 + y1) / 2, z, k, y1 - y0, k, now.style.wood);
const beam = (g: Matrix4, x: number, y: number, z: number, w: number, d: number, k = 0.18) =>
  P(g, 'stone', x, y, z, w, k, d, now.style.wood);

/** A low house of one floor under a great roof, and the oven as a round tower of its own */
function bakery(p: Plan) {
  const g = now.m;
  const { top } = body(mul(g, T(-0.75, 0, 0)), 4.1, 3.7, {
    walls: ['patchy'],
    rise: 2.7,
    hip: 0.42,
    doors: [[0, -0.7]],
    blind: [1],
    flowers: true,
  });
  const t = mul(g, T(2.05, 0, 0.35)),
    R = 1.3;
  drum(t, R, -0.6, 2.15, [[0, 0.75, 0.8, 0.7]]);
  spire(t, R + 0.28, 2.15, 1.5);
  // the mouth of the oven, and bread on the sill
  P(t, 'glass', 0, 0.8, R - 0.02, 0.72, 0.56, 0.2, 0, 0, 0, 0, BURNS);
  P(t, 'block', 0, 0.42, R + 0.16, 1.1, 0.14, 0.5, now.style.stone[2]!);
  for (const [x, c] of [
    [-0.28, '#c98a45'],
    [0, '#b8743a'],
    [0.28, '#d29a54'],
  ] as const)
    P(t, 'bud', x, 0.56, R + 0.2, 0.26, 0.2, 0.34, c);
  stack(t, p, 0, 0, 2.7, 5.1);
  const f = mul(g, T(-0.75, 0, 1.85));
  P(f, 'stone', 1.1, top - 0.3, 0.5, 0.1, 0.1, 1.05, now.style.wood);
  pretzel(mul(f, T(1.1, top - 0.85, 0.72)));
}
/** Mostly a roof on posts, with the fire open to the street under it */
function smithy(p: Plan) {
  const g = now.m,
    { wood } = now.style,
    top = 2.35;
  body(mul(g, T(1.75, 0, 0)), 2.2, 3.5, { walls: ['stone'], rise: null, doors: [[0, 0]] });
  P(g, 'box', 1.75, (FH + top) / 2, 0, 2.1, top - FH, 3.4, now.style.far);
  for (const x of [-2.75, -1.05, 0.5])
    for (const z of [-1.6, 1.6]) {
      post(g, x, z, -0.3, top, 0.27);
      for (const e of [-1, 1])
        if (x + e * 0.4 > -2.9)
          P(g, 'stone', x + e * 0.3, top - 0.35, z, 0.1, 0.1, 0.85, wood, 0.8 * -e, Math.PI / 2, 0);
    }
  for (const z of [-1.6, 1.6]) beam(g, 0, top - 0.02, z, 5.9, 0.24, 0.24);
  for (const x of [-2.75, -1.05, 0.5]) beam(g, x, top + 0.05, 0, 0.2, 3.4);
  P(g, 'box', -1.05, 0, 0, 3.5, 0.12, 3.5, '#6d6257');
  roof(g, 5.9, 3.7, top, { rise: 1.75, hip: 1 });
  // the hearth with its chimney goes up through the middle of the roof
  const h = mul(g, T(-1.3, 0, -0.75));
  storey('stone', h, 1.7, 1.2, 0, 0.8, {}, { foot: 0.3 });
  P(h, 'glass', 0, 0.86, 0, 1.2, 0.14, 0.75, 0, 0, 0, 0, BURNS);
  for (const x of [-0.7, 0.7]) P(h, 'block', x, 1.5, -0.1, 0.3, 1.5, 0.9, now.style.stone[1]!);
  P(h, 'cone', 0, 2.5, 0, 2.1, 1.3, 1.6, '#4b4745', 0, Math.PI / 4);
  stack(g, p, -1.3, -0.75, 2.2, 5.3);
  // the anvil on its block
  P(g, 'cyl', -1.6, 0.3, 0.85, 0.5, 0.6, 0.5, wood);
  P(g, 'stone', -1.6, 0.72, 0.85, 0.75, 0.2, 0.26, '#4b545b');
  P(g, 'cone', -2.1, 0.72, 0.85, 0.2, 0.4, 0.2, '#4b545b', 0, 0, Math.PI / 2);
}
/** Large, with a tall gable to the street and a gallery along the rest of it */
function pub(p: Plan) {
  const g = now.m;
  body(mul(g, T(0.9, 0, -0.5)), 4.8, 3.2, {
    walls: ['patchy', 'timber'],
    rise: 2,
    doors: [[0, 0.7]],
    flowers: true,
    jetty: 0,
  });
  const w = mul(g, T(-1.9, 0, 0.35)),
    { high } = body(w, 2.7, 4, {
      walls: ['stone', 'timber', 'timber'],
      rise: 2.2,
      turned: true,
      jetty: 0.13,
      blind: [1],
    });
  // the gallery, with a stair up to it
  const f = mul(g, T(1.55, 0, 1.1));
  D.deck(f, 0, FH + 0.02, 3.6, 1.15, { rail: true });
  for (const x of [-1.6, 0, 1.6]) post(f, x, 1.05, -0.3, FH, 0.2);
  leanRoof(mul(f, T(0, 0, -0.02)), 3.9, 1.2, FH * 2 + 0.12, FH * 2 - 0.42);
  for (const x of [-1.7, 0, 1.7]) post(f, x, 1.1, FH, FH * 2 - 0.4, 0.14);
  // a barrel hangs out from the gable
  const b = bracket(high[0]!, 0, FH * 2 - 0.05);
  P(mul(b, T(0, -0.62, 0.1)), 'cyl', 0, 0, 0, 0.62, 0.8, 0.62, '#a8703f');
  for (const y of [-0.24, 0.24]) P(mul(b, T(0, -0.62, 0.1)), 'cyl', 0, y, 0, 0.67, 0.07, 0.67, '#4b545b');
  D.chimneyAt(g, 2.7, -0.7, FH * 2 + 0.6, FH * 2 + 3.1);
  D.barrel(f, 2.15, 0.4);
  void p;
}
/** A cottage as small as can be, and a glass house larger than it */
function florist() {
  const g = now.m,
    r = spot(761);
  body(mul(g, T(-1.75, 0, -0.1)), 2.5, 3, {
    walls: ['plaster'],
    rise: 2.5,
    turned: true,
    doors: [[0, 0]],
    blind: [1],
    flowers: true,
  });
  D.chimneyAt(g, -2.2, -0.7, 2.9, 5);
  const m = mul(g, T(1.2, 0, 0)),
    [w, d, h, up] = [3.4, 2.7, 1.75, 1.15],
    white = '#f4f0e4',
    a = Math.atan2(up, d / 2),
    long = Math.hypot(up, d / 2) + 0.12;
  storey('stone', m, w, d, 0, 0.5, {}, { foot: 0.5 });
  // full of green, with flowers up against the glass
  P(m, 'box', 0, 0.85, 0, w - 0.24, 0.8, d - 0.24, '#6f9650');
  for (let i = 0; i < 90; i++) {
    const [x, z] = [(r() - 0.5) * (w - 0.35), (r() - 0.5) * (d - 0.35)],
      s = 0.24 + r() * 0.3;
    P(
      m,
      'bud',
      x,
      1.05 + r() * 0.75,
      z,
      s,
      s,
      s,
      r() < 0.45
        ? any(['#e8788a', '#f3c14e', '#f6efe2', '#d65a4a', '#b983c9'], r)
        : any(['#6a9440', '#7fa64c', '#5b8438'], r),
    );
  }
  for (const f of faces(m, w, d)) {
    const n = Math.round(f.len / 0.68);
    for (let i = 0; i <= n; i++) P(f.m, 'box', (i / n - 0.5) * f.len, 0.5 + h / 2, 0, 0.075, h, 0.075, white);
    for (const y of [0.55, 1.35, 0.5 + h]) P(f.m, 'box', 0, y, 0, f.len + 0.07, y === 1.35 ? 0.05 : 0.1, 0.1, white);
  }
  for (const e of [-1, 1]) {
    const s = mul(m, T(0, 0.5 + h + up, 0), RY(e > 0 ? 0 : Math.PI));
    P(s, 'box', 0, -up / 2, d / 4, w, 0.03, long, '#b9dad0', a);
    for (let i = 0; i <= 5; i++) P(s, 'box', (i / 5 - 0.5) * w, -up / 2 + 0.03, d / 4, 0.07, 0.07, long, white, a);
    P(s, 'box', 0, -up / 2 + 0.04, d / 4, w, 0.05, 0.06, white, a);
    // the gable of glass
    const q = mul(m, T((e * w) / 2, 0.5 + h, 0));
    for (let i = 0; i < 6; i++)
      P(q, 'box', 0, ((i + 0.5) * up) / 6, 0, 0.03, up / 6, d * (1 - (i + 0.5) / 6), '#a9cfc2');
    P(q, 'box', 0, up / 2, 0, 0.07, up, 0.07, white);
  }
  P(m, 'box', 0, 0.5 + h + up + 0.03, 0, w + 0.14, 0.12, 0.14, white);
}
/** Narrow and tall, tarred, with a hoist under the gable, a shed for the nets and a boat for a roof over it */
function fisher() {
  const g = now.m,
    m = mul(g, T(-0.75, 0, -0.1)),
    { top, high } = body(m, 2.7, 3.5, {
      walls: ['stone', 'planks', 'planks'],
      rise: 2.3,
      turned: true,
      jetty: 0,
      doors: [[0, 0]],
      blind: [1],
    }),
    f = high[0]!.m;
  P(f, 'stone', 0, top + 1.42, 0.55, 0.16, 0.18, 1.3, now.style.wood);
  P(f, 'stone', 0, top + 0.2, 1.05, 0.035, 2.4, 0.035, '#d8c8a4');
  P(f, 'box', 0, top - 1.2, 1.05, 0.6, 0.42, 0.5, '#a07a50');
  for (const x of [-0.14, 0.08]) P(f, 'bud', x, top - 0.96, 1.05, 0.2, 0.14, 0.44, '#9fb4bd');
  D.chimneyAt(m, 0.7, -0.9, top + 0.3, top + 2.5);
  // upside down on four posts
  const b = mul(g, T(1.95, 0, 0.25));
  for (const x of [-0.75, 0.75]) for (const z of [-1.2, 1.2]) post(b, x, z, -0.3, 1.85, 0.18);
  for (const x of [-0.75, 0.75]) beam(b, x, 1.8, 0, 0.16, 3);
  const L = 4.1,
    n = 15;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 2 - 1,
      wide = 1.12 * Math.sqrt(1 - Math.abs(t) ** 2.8),
      up = 0.98 - Math.abs(t) ** 3 * 0.15;
    for (const s of [-1, 1])
      for (let k = 0; k < 5; k++) {
        const a = ((k + 0.5) / 5) * 1.5;
        P(
          b,
          'stone',
          s * Math.sin(a) * wide,
          1.85 + Math.cos(a) * up,
          (t * L) / 2,
          (1.62 / 5) * wide + 0.1,
          0.09,
          L / n + 0.03,
          k === 4 ? '#f3e8cf' : k % 2 ? '#b9523f' : '#c65f49',
          0,
          0,
          -s * a,
        );
      }
  }
  P(b, 'stone', 0, 2.88, 0, 0.1, 0.13, L * 0.98, '#6d5440');
  // nets on a line, and what they are kept in
  for (let i = 0; i < 9; i++)
    P(b, 'stone', 0.75, 1.15 - Math.sin((i / 8) * 3.14) * 0.12, -1.1 + i * 0.27, 0.03, 1.1, 0.12, '#8aa39a');
  D.barrel(b, -0.1, 0.7);
  P(b, 'box', 0, 0.2, -0.4, 0.8, 0.45, 0.6, '#a07a50');
}

/** The roof runs on down behind until it nearly meets the ground */
function catslide() {
  const m = mul(now.m, T(0, 0, 0.6)),
    { low, top } = body(m, 4.6, 2.6, {
      walls: ['patchy', 'timber'],
      rise: 1.7,
      jetty: 0,
      doors: [[0, 0.8]],
      blind: [2],
      flowers: true,
    }),
    b = low[2]!.m;
  storey('stone', mul(now.m, T(0, 0, -1.6)), 4.6, 1.9, 0, 1.1, {}, { foot: 0.6 });
  for (let i = 0; i < 6; i++)
    P(b, 'box', 0, 1.1 + (i + 0.5) * 0.44, 0.95 * (1 - (i + 0.5) / 6), 4.5, 0.46, 1.9 * (1 - (i + 0.5) / 6), now.wall);
  leanRoof(mul(b, T(0, 0, -0.05)), 5.2, 2.15, top + 0.12, 1.05);
  D.chimneyAt(m, -1.3, -0.2, top + 0.6, top + 2.8);
  D.porch(low[0]!.m, 0.8);
}
/** Narrow, of stone, with a gable that climbs in steps */
function stepped() {
  const w = 2.9,
    d = 4,
    rise = 2.6,
    { high, top } = body(now.m, w, d, {
      walls: ['stone', 'stone', 'stone'],
      rise,
      turned: true,
      jetty: 0,
      doors: [[0, 0.4]],
      flowers: true,
      attic: false,
    }),
    r = spot(90);
  for (const s of [0, 2]) {
    const f = high[s]!.m,
      n = 6;
    for (let i = 0; i < n; i++) {
      const half = (w / 2 + 0.28) * (1 - i / n) + 0.08,
        y = top + (i * (rise + 0.35)) / n - 0.05,
        h = (rise + 0.35) / n;
      for (let k = 0, c = Math.max(2, Math.round(half / 0.24)); k < c; k++)
        P(
          f,
          'block',
          ((k + 0.5) / c - 0.5) * 2 * half,
          y + h / 2,
          0.02,
          (2 * half) / c - 0.02,
          h - 0.02,
          0.42,
          any(now.style.stone, r),
          0,
          0,
          0,
          0.9 + r() * 0.18,
        );
      for (const e of [-1, 1])
        P(f, 'block', e * (half - 0.14), y + h + 0.05, 0.02, 0.42, 0.13, 0.54, now.style.stone[2]!);
    }
    D.windowAt(mul(f, T(0, 0, 0.24)), 0, top + 0.75, 0.5, 0.72);
  }
  D.chimneyAt(now.m, 0.75, -0.7, top + 0.9, top + 3.4);
}
/** A round turret grows out of the corner */
function turret() {
  const m = mul(now.m, T(-0.4, 0, -0.2)),
    { top } = body(m, 4.2, 3.4, { walls: ['stone', 'timber'], rise: 2.1, jetty: 0, doors: [[0, -0.7]], flowers: true }),
    t = mul(m, T(2.1, 0, 1.6)),
    R = 1.05;
  drum(t, R, -0.6, FH * 2 + 0.95, []);
  for (const [a, y] of [
    [0.2, 1.1],
    [1.3, 2.4],
    [0.2, 3.6],
    [1.5, 4],
  ] as const)
    D.windowAt(mul(t, RY(a), T(0, 0, R)), 0, y, 0.42, 0.66);
  spire(t, R + 0.32, FH * 2 + 0.95, 2.7);
  D.chimneyAt(m, -1.2, -0.4, top + 0.6, top + 3);
}
/** A farm with a broken roof, wide enough for a floor of its own under it */
function gambrel() {
  const w = 5,
    d = 3.8,
    m = now.m,
    { low, high, top } = body(m, w, d, { walls: ['planks'], rise: null, jetty: 0, doors: [[0, 0]], flowers: true }),
    knee = 1.55,
    half = d / 2 - 0.62;
  // the ends, under the bend of the roof
  for (let i = 0; i < 9; i++) {
    const y = ((i + 0.5) * knee) / 9,
      wide = 2 * (d / 2 - (0.62 * (i + 0.5)) / 9);
    P(m, 'box', 0, top + y, 0, w - 0.05, knee / 9 + 0.01, wide - 0.1, now.wall);
    for (const e of [-1, 1])
      P(m, 'stone', (e * w) / 2, top + y, 0, 0.1, knee / 9 - 0.01, wide, now.wall, 0, 0, 0, 0.88 + (i % 3) * 0.08);
  }
  for (const e of [0, Math.PI]) leanRoof(mul(m, RY(e), T(0, 0, half)), w + 0.5, 0.95, top + knee + 0.06, top - 0.32);
  roof(m, w, half * 2, top + knee, { rise: 0.95, eave: 0.18, end: 0.25 });
  for (const s of [1, 3]) for (const u of [-0.7, 0.7]) D.windowAt(high[s]!.m, u, top + 0.75, 0.52, 0.72);
  for (const e of [-1, 1]) D.dormer(m, e * 1.35, top + 0.35, d / 2 + 0.02);
  D.chimneyAt(m, 1.6, 0, top + knee + 0.4, top + knee + 2.3);
  D.porch(low[0]!.m, 0);
}
/** The rooms are above, and below them one walks between posts */
function arcade() {
  const m = now.m,
    [w, d] = [4.6, 3.6];
  body(mul(m, T(0, 0, -0.75)), w, d - 1.5, { walls: ['stone'], rise: null, doors: [[0, -0.9]] });
  P(m, 'box', 0, 0.02, 0.9, w, 0.14, 2, now.style.stone[1]!);
  const { top } = body(m, w + 0.3, d + 0.3, { walls: ['timber'], rise: 2.2, y0: FH, flowers: true, jetty: 0 });
  P(m, 'box', 0, FH - 0.05, 0, w + 0.3, 0.2, d + 0.3, now.style.wood);
  for (let i = 0; i < 5; i++) {
    const x = (i / 4 - 0.5) * (w - 0.1);
    post(m, x, d / 2 - 0.05, -0.4, FH, 0.26);
    for (const e of [-1, 1])
      if (Math.abs(x + e * 0.4) < w / 2)
        P(m, 'stone', x + e * 0.27, FH - 0.36, d / 2 - 0.05, 0.1, 0.1, 0.7, now.style.wood, -0.8 * e, Math.PI / 2, 0);
  }
  D.dormer(m, 0, top + 0.35, d / 2 - 0.25);
  D.chimneyAt(m, -1.3, -0.5, top + 0.6, top + 3);
}

export const FORMS: Record<string, (p: Plan) => void> = {
  bakery,
  smithy,
  pub,
  florist,
  fisher,
  catslide,
  stepped,
  turret,
  gambrel,
  arcade,
};
export const FORM_OF = {
  [BAKERY]: 'bakery',
  [SMITHY]: 'smithy',
  [PUB]: 'pub',
  [FLORIST]: 'florist',
  [FISHER]: 'fisher',
};
export function form(h: House, p: Plan, which: string) {
  begin(h, { ...p, near: [], ridge: 0 }, 0);
  setBorn();
  FORMS[which]!(now.plan);
}
