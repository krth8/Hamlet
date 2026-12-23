import type { Matrix4 } from 'three/webgpu';
import type { House } from '../core/types';
import { outside } from '../core/terrain';
import { BLOCK, HALL } from '../core/uses';
import { GATE, TOWER, type Corner, type Fort, type Stretch } from '../world/fort';
import * as D from './details';
import { blocks } from './masonry';
import { P, RY, T, any, begin, clear, faces, ground, mul, now, spot } from './kit';
import { BURNS, setBorn } from './parts';
import type { Plan } from './plan';
import { roof } from './roof';
import { FH } from './style';
import { drum, flag, spire } from './tower';
import { PASS_TOP, storey, type Gaps } from './walls';

const IRON = '#4b545b',
  WOOD = '#94785c',
  DARK = '#6d5440',
  CLOTH = ['#d26a58', '#6f9ab5', '#dda94e', '#8f7fb5'];

/** Teeth along the edge of a flat roof, on a frame with z pointing out */
function teeth(m: Matrix4, x0: number, x1: number, y: number, z: number) {
  const { style, lod } = now,
    len = x1 - x0,
    n = Math.max(1, Math.round(len / 0.78)),
    r = spot(800, Math.round(x0 * 9 + y));
  P(m, 'block', (x0 + x1) / 2, y + 0.2, z, len, 0.42, 0.26, lod ? style.far : style.stone[0]!);
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) / n) * len;
    P(
      m,
      'block',
      x,
      y + 0.6,
      z,
      (len / n) * 0.56,
      0.44,
      0.28,
      lod ? style.far : any(style.stone, r),
      0,
      0,
      0,
      0.95 + r() * 0.1,
    );
    if (!lod) P(m, 'block', x, y + 0.84, z, (len / n) * 0.64, 0.08, 0.36, style.stone[2]!);
  }
  if (lod) return;
  for (let i = 0, k = Math.round(len / 0.52); i < k; i++)
    P(m, 'block', x0 + ((i + 0.5) / k) * len, y - 0.14, z - 0.02, 0.2, 0.26, 0.34, any(style.stone, r), 0, 0.25);
}
function ringOfTeeth(m: Matrix4, R: number, y: number) {
  const { style, lod } = now;
  if (lod) return P(m, 'drum', 0, y + 0.25, 0, R * 2 + 0.3, 0.6, R * 2 + 0.3, style.far);
  P(m, 'cyl', 0, y - 0.02, 0, R * 2 + 0.1, 0.1, R * 2 + 0.1, style.stone[3]!);
  for (let k = 0, n = Math.max(6, Math.round(R * 6)); k < n; k++) {
    const g = mul(m, RY((k / n) * 6.283)),
      wide = (6.283 * R) / n;
    P(g, 'block', 0, y - 0.12, R + 0.04, wide * 0.55, 0.26, 0.3, any(style.stone), 0, 0.25);
    P(g, 'block', 0, y + 0.18, R + 0.06, wide + 0.02, 0.36, 0.26, any(style.stone));
    P(g, 'block', 0, y + 0.55, R + 0.06, wide * 0.55, 0.42, 0.28, any(style.stone));
  }
}
/** A long banner hanging down a wall */
function banner(m: Matrix4, x: number, y: number, z: number, h: number, color: string) {
  P(m, 'box', x, y, z + 0.03, 0.62, 0.06, 0.06, WOOD);
  P(m, 'box', x, y - h / 2, z, 0.5, h, 0.03, color);
  for (const e of [-1, 1]) P(m, 'box', x + e * 0.125, y - h - 0.05, z, 0.24, 0.2, 0.03, color, 0, 0, e * 0.6);
  P(m, 'bud', x, y - h * 0.42, z + 0.025, 0.24, 0.24, 0.03, '#f3e8cf');
  P(m, 'box', x, y - 0.12, z + 0.02, 0.5, 0.05, 0.02, '#f3e8cf');
}
function torch(m: Matrix4, x: number, y: number, z: number) {
  P(m, 'box', x, y - 0.1, z - 0.05, 0.07, 0.34, 0.07, DARK, 0, 0.35);
  P(m, 'cyl', x, y + 0.07, z + 0.03, 0.17, 0.12, 0.17, IRON);
  P(m, 'glass', x, y + 0.2, z + 0.03, 0.12, 0.17, 0.12, 0, 0, 0, 0.6, BURNS);
}

/** Stones here and there on a plain face, thickest at the foot. Goes along x from x0 to x1. */
function stones(
  m: Matrix4,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z: number,
  low: (x: number) => number,
  seed: number,
) {
  const { style } = now,
    e = Math.sign(z);
  for (const { x, y, w, h, r } of blocks(x0, x1, y0, y1 - 0.12, 820 + seed, [], { unit: 0.27 })) {
    const g = low(x),
      s = r();
    if (y + h / 2 < g - 0.25 || r() > (y < g + 0.6 ? 0.92 : 0.6)) continue;
    P(
      m,
      'block',
      x,
      y,
      z - e * 0.03,
      w - 0.045,
      h - 0.045,
      0.14 + s * 0.13,
      any(style.stone, r),
      (r() - 0.5) * 0.05,
      (r() - 0.5) * 0.05,
      (r() - 0.5) * 0.06,
      0.9 + r() * 0.18,
    );
  }
}

/** A wall around a castle: towers at its corners and a gatehouse wherever a path goes through */
export function fortify(f: Fort, style: number, lod = 0) {
  const w = f.wall,
    foot = Math.min(...f.corners.map((c) => c.low));
  begin(
    { x: 0, z: 0, y: 0, a: 0, w: 1, d: 1, n: 1, s: w.s, c: 0 } as House,
    { style, color: w.s % 4, near: [] as Plan['near'] } as Plan,
    lod,
  );
  setBorn(w.born, foot);
  const cloth = CLOTH[w.s % CLOTH.length]!;
  now.door = cloth;
  f.sides.forEach((s, i) => (f.wood ? stakes : curtain)(s, i, cloth));
  f.corners.forEach((c, i) => (f.wood ? lookout : turret)(c, i, w.s));
}
/** x along the stretch, z out of the castle, y as in the world */
const frameOf = (s: Stretch) => mul(T(s.a[0], 0, s.a[1]), RY(Math.atan2(-(s.b[1] - s.a[1]), s.b[0] - s.a[0])));

function curtain(s: Stretch, k: number, cloth: string) {
  const { style, lod } = now,
    m = frameOf(s),
    top = (x: number) => s.ya + ((s.yb - s.ya) * x) / s.len;
  // the free runs between gates
  const cuts = [...s.gates].sort((a, b) => a.at - b.at);
  let from = 0;
  for (const g of [...cuts, null]) {
    const to = g ? g.at - GATE + 0.1 : s.len,
      n = Math.max(1, Math.round((to - from) / 1.6)),
      bay = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const x = from + (i + 0.5) * bay,
        y = top(x),
        low = Math.min(...[-0.5, 0, 0.5].flatMap((e) => [-0.5, 0.5].map((z) => ground(m, x + e * bay, z)))) - 0.4,
        r = spot(840 + k, Math.round(x * 3));
      P(m, 'box', x, (low + y) / 2, 0, bay + 0.01, y - low, 1, lod ? style.far : style.mortar);
      P(m, 'block', x, y + 0.03, -0.05, bay + 0.02, 0.12, 1.16, style.stone[2]!, 0, 0, 0, 0.96 + r() * 0.08);
      teeth(m, x - bay / 2, x + bay / 2, y + 0.06, 0.5);
      if (lod) continue;
      for (const z of [-0.5, 0.5])
        stones(m, x - bay / 2, x + bay / 2, low, y, z, (u) => ground(m, u, z), k * 40 + i * 2 + (z > 0 ? 1 : 0));
      if (i % 2 && bay > 1.2) {
        P(m, 'block', x, y - 1.05, 0.5, 0.36, 0.8, 0.14, style.stone[2]!);
        P(m, 'box', x, y - 1.05, 0.56, 0.11, 0.6, 0.06, '#3f3a36');
      }
    }
    if (!g) break;
    gatehouse(mul(m, T(g.at, 0, 0)), g.y, Math.max(top(g.at) + 1, g.y + 3.9), cloth);
    from = g.at + GATE - 0.1;
  }
}

function gatehouse(m: Matrix4, y0: number, y1: number, cloth: string) {
  const { style, lod } = now,
    half = 1.12,
    deep = 1.9,
    arch = y0 + 1.75,
    crown = arch + half,
    side = GATE - half;
  for (const e of [-1, 1]) {
    const x = e * (half + side / 2),
      low = Math.min(...[-1, 1].flatMap((z) => [-0.5, 0.5].map((u) => ground(m, x + u, z)))) - 0.4;
    P(m, 'box', x, (low + y1) / 2, 0, side, y1 - low, deep, lod ? style.far : style.mortar);
    if (!lod)
      for (const z of [-deep / 2, deep / 2])
        stones(m, x - side / 2, x + side / 2, low, y1, z, (u) => ground(m, u, z), 900 + (e + 1) * 2 + (z > 0 ? 1 : 0));
    // corner stones
    for (let y = low + 0.2, i = 0; !lod && y < y1 - 0.2; y += 0.4, i++)
      for (const z of [-1, 1])
        P(
          m,
          'block',
          e * (GATE - (i % 2 ? 0.2 : 0.13)),
          y,
          z * (deep / 2 - (i % 2 ? 0.13 : 0.2)),
          i % 2 ? 0.5 : 0.34,
          0.37,
          i % 2 ? 0.34 : 0.5,
          any(style.stone),
        );
  }
  P(m, 'box', 0, (crown + y1) / 2, 0, half * 2 + 0.02, y1 - crown, deep, lod ? style.far : style.mortar);
  // the shoulders over the arch, and its stones
  for (const e of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.5) / 4) * (Math.PI / 2),
        w = half - Math.cos(a) * half + 0.02,
        h = half / 4;
      P(
        m,
        'box',
        e * (half - w / 2),
        arch + (i + 0.5) * h,
        0,
        w,
        h + 0.02,
        deep - 0.05,
        lod ? style.far : style.mortar,
      );
    }
  if (!lod)
    for (const z of [-1, 1])
      for (let i = 0; i < 11; i++) {
        const a = (Math.PI * (i + 0.5)) / 11;
        P(
          m,
          'block',
          Math.cos(a) * (half + 0.12),
          arch + Math.sin(a) * (half + 0.12),
          z * (deep / 2),
          0.32,
          0.4,
          0.24,
          any(style.stone),
          0,
          0,
          a - Math.PI / 2 + Math.PI / 2,
          1.05,
        );
      }
  // the grille goes up and down in it, see life/doors
  P(m, 'grille', 0, crown, deep / 2 - 0.35, half * 2, crown - y0 + 0.02, 1, IRON);
  P(m, 'block', 0, y1 + 0.03, 0, GATE * 2 + 0.1, 0.12, deep + 0.1, style.stone[2]!);
  const box = faces(m, GATE * 2, deep);
  for (const f of box) teeth(f.m, -f.len / 2, f.len / 2, y1 + 0.06, -0.02);
  for (const s of [0, 2]) {
    const f = box[s]!;
    for (const e of [-1, 1]) {
      banner(f.m, e * (half + side / 2), y1 - 0.45, 0.13, 1.5, cloth);
      torch(f.m, e * (half + 0.3), y0 + 1.45, 0.2);
    }
    // a shield over the way in
    P(f.m, 'stone', 0, y1 - 0.55, 0.06, 0.46, 0.42, 0.12, '#f3e8cf');
    P(f.m, 'cone', 0, y1 - 0.9, 0.06, 0.46, 0.34, 0.12, '#f3e8cf', Math.PI);
    P(f.m, 'box', 0, y1 - 0.6, 0.13, 0.12, 0.5, 0.03, cloth);
    P(f.m, 'box', 0, y1 - 0.55, 0.13, 0.42, 0.12, 0.03, cloth);
  }
  for (const e of [-1, 1]) flag(mul(m, T(e * (GATE - 0.25), 0, 0)), y1 + 0.1);
}

function turret(c: Corner, i: number, seed: number) {
  const m = T(c.x, 0, c.z);
  // a slight bend is only filled in
  if (!c.tower) {
    P(m, 'cyl', 0, (c.low - 0.4 + c.top) / 2, 0, 1.12, c.top - c.low + 0.4, 1.12, now.style.far);
    P(m, 'cyl', 0, c.top + 0.05, 0, 1.26, 0.1, 1.26, now.style.stone[2]!);
    return;
  }
  const top = c.top + 1.1,
    a0 = spot(860, i)() * 6,
    open = [0, 1, 2].map((k): [number, number, number, number] => [a0 + k * 2.094, top - 1.2, 0.5, 0.8]);
  drum(m, TOWER, c.low - 0.4, top, now.lod ? [] : open);
  for (const [a, y] of open) D.windowAt(mul(m, RY(a), T(0, 0, TOWER)), 0, y, 0.3, 0.6);
  ringOfTeeth(m, TOWER, top);
  if ((i + seed) % 2 === 0) {
    const y = top + 0.75;
    if (!now.lod)
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * 6.283;
        P(m, 'stone', Math.sin(a) * TOWER * 0.85, top + 0.4, Math.cos(a) * TOWER * 0.85, 0.13, 0.9, 0.13, WOOD);
      }
    spire(m, TOWER + 0.35, y, 2.5);
    flag(m, y + 2.5);
  } else flag(m, top);
}

/** Sharpened logs side by side */
function stakes(s: Stretch, k: number, cloth: string) {
  const { lod } = now,
    m = frameOf(s),
    n = Math.round(s.len / (lod ? 0.62 : 0.31)),
    r = spot(880, k),
    logs = ['#a5805e', '#94714f', '#b58f6b', '#9c7a58'];
  const free = (x: number, room: number) => !s.gates.some((g) => Math.abs(g.at - x) < room);
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n) * s.len;
    if (!free(x, 1.35)) continue;
    const y = ground(m, x, 0),
      h = 2.05 + r() * 0.3,
      w = (s.len / n) * (1.05 + r() * 0.1),
      c = any(logs, r);
    P(m, 'trunk', x, y + h / 2 - 0.2, (r() - 0.5) * 0.05, w, h + 0.4, 0.32, c, 0, r() * 6);
    P(m, 'cone', x, y + h + 0.14, 0, w * 0.92, 0.36, 0.3, '#d9bd92');
  }
  const bays = Math.max(1, Math.round(s.len / 1.6));
  for (let i = 0; i < bays; i++) {
    const [x0, x1] = [(i / bays) * s.len, ((i + 1) / bays) * s.len],
      x = (x0 + x1) / 2;
    if (!free(x, 1.35 + (x1 - x0) / 2)) continue;
    const [y0, y1] = [ground(m, x0, 0), ground(m, x1, 0)];
    for (const h of [0.7, 1.55])
      for (const z of [-0.2, 0.2])
        P(
          m,
          'box',
          x,
          (y0 + y1) / 2 + h,
          z,
          Math.hypot(x1 - x0, y1 - y0) + 0.05,
          0.12,
          0.08,
          DARK,
          0,
          0,
          Math.atan2(y1 - y0, x1 - x0),
        );
  }
  for (const g of s.gates) {
    const q = mul(m, T(g.at, g.y, 0));
    for (const e of [-1, 1]) {
      P(q, 'trunk', e * 1.3, 1.45, 0, 0.38, 3.7, 0.38, logs[1]!);
      P(q, 'cone', e * 1.3, 3.42, 0, 0.38, 0.4, 0.38, '#d9bd92');
      torch(q, e * 1.3, 1.75, 0.25);
      // the leaves stand open
      const d = mul(q, T(e * 1.12, 0, -0.1), RY(e * 1.25));
      for (let i = 0; i < 4; i++) P(d, 'stone', -e * (0.13 + i * 0.26), 1.05, 0, 0.25, 2, 0.1, logs[i % 4]!);
      for (const h of [0.45, 1.65]) P(d, 'box', -e * 0.52, h, 0.07, 1, 0.12, 0.05, IRON);
    }
    P(q, 'trunk', 0, 2.75, 0, 0.3, 3.3, 0.3, logs[2]!, 0, 0, Math.PI / 2);
    banner(q, 0, 2.6, 0.16, 0.7, cloth);
  }
}
/** A platform on four legs at the corner of a palisade */
function lookout(c: Corner, i: number, seed: number) {
  const m = T(c.x, 0, c.z);
  if (!c.tower) return;
  const y = c.top + 0.1,
    w = 0.85;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const h = y + 1.75 - c.low + 0.4;
      P(m, 'trunk', a * w, c.low - 0.4 + h / 2, b * w, 0.22, h, 0.22, WOOD);
    }
  P(m, 'box', 0, y, 0, w * 2 + 0.4, 0.14, w * 2 + 0.4, '#b08c66');
  const f = faces(m, w * 2 + 0.2, w * 2 + 0.2);
  for (const q of f) {
    P(q.m, 'box', 0, y + 0.62, 0, q.len, 0.1, 0.09, WOOD);
    for (let k = 0; !now.lod && k < 6; k++)
      P(q.m, 'stone', ((k + 0.5) / 6 - 0.5) * q.len, y + 0.33, 0, 0.26, 0.55, 0.06, k % 2 ? '#a5805e' : '#b58f6b');
    const long = Math.min(2.4, y - c.low - 0.4);
    if (!now.lod)
      for (const e of [-1, 1])
        P(
          q.m,
          'box',
          0,
          y - 0.2 - long / 2,
          -0.08,
          0.09,
          Math.hypot(long, w * 1.8),
          0.07,
          DARK,
          0,
          0,
          e * Math.atan2(w * 1.8, long),
        );
  }
  spire(m, w * 1.6, y + 1.7, 1.25);
  if ((i + seed) % 2 === 0) flag(m, y + 2.95);
}

/** The great tower of a castle: thick walls, a turret at each corner and a second tier on the roof */
export function keep(h: House, p: Plan, lod = 0) {
  begin(h, p, lod);
  setBorn(h.born, h.y);
  if (p.form === BLOCK || p.form === HALL) return piece(h, p);
  if (now.style.name === 'norse') return blockhouse(h, p);
  const { m, style } = now,
    { w, d } = p,
    n = Math.max(2, p.n),
    top = n * FH + 0.3,
    cloth = CLOTH[h.c % CLOTH.length]!;
  now.door = cloth;
  const spread = (len: number) => {
    const k = Math.max(1, Math.floor((len - 1.6) / 1.5));
    return Array.from({ length: k }, (_, i) => ((i + 0.5) / k - 0.5) * (len - 1.4));
  };
  for (let f = 0; f < n; f++) {
    const gaps: Gaps = {};
    for (let s = 0; s < 4; s++) {
      const len = s % 2 ? d : w,
        way = p.pass && p.pass.axis === s % 2 ? (s === 0 || s === 3 ? p.pass.u : -p.pass.u) : null;
      if (!f && way !== null)
        (gaps[s] ??= []).push({ u: way, y: PASS_TOP / 2 - 0.3, w: p.pass!.w, h: PASS_TOP + 0.6, arch: true });
      if (!f) for (const [q, u] of p.doors) if (q === s) (gaps[s] ??= []).push({ u, y: 0.8, w: 1.12, h: 1.8 });
      for (const u of f ? spread(len) : []) {
        (gaps[s] ??= []).push({ u, y: f * FH + 1.05, w: 0.6, h: 1.2 });
        D.windowAt(faces(m, w, d)[s]!.m, u, f * FH + 1.05, 0.36, 0.95);
      }
    }
    storey('stone', m, w, d, f * FH, f === n - 1 ? top : (f + 1) * FH, gaps, {
      foot: f ? 0 : p.base,
      pass: f ? null : p.pass,
    });
  }
  const walls = faces(m, w, d);
  for (const [s, u] of p.doors) {
    D.doorAt(walls[s]!.m, u);
    for (const e of [-1, 1])
      if (Math.abs(u + e * 1.05) < walls[s]!.len / 2 - 0.5) torch(walls[s]!.m, u + e * 0.95, 1.35, 0.16);
  }
  for (const f of walls) {
    teeth(f.m, -f.len / 2 + 0.5, f.len / 2 - 0.5, top, 0.02);
    if (f.len > 3.4) banner(f.m, 0, top - 0.5, 0.2, 1.35, cloth);
  }
  P(m, 'box', 0, top + 0.02, 0, w, 0.1, d, style.stone[3]!);
  // a turret grows out of each corner
  const R = 0.72;
  for (const [i, [a, b]] of (
    [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ] as const
  ).entries()) {
    const g = mul(m, T((a * w) / 2, 0, (b * d) / 2)),
      e = g.elements;
    if (!clear(g, 0, top, 0) || !Number.isFinite(e[12]!)) continue;
    const y0 = top - 1.5,
      y1 = top + 1.25;
    P(g, 'cone', 0, y0 - 0.45, 0, R * 2, 0.95, R * 2, style.stone[3]!, Math.PI);
    drum(g, R, y0, y1, []);
    D.windowAt(mul(g, RY(Math.atan2(a, b)), T(0, 0, R)), 0, y1 - 0.75, 0.26, 0.55);
    spire(g, R + 0.26, y1, 2.1);
    if (i % 2 === 0) flag(g, y1 + 2.1);
  }
  // and a smaller tier stands on the roof
  const [u, v] = [w * 0.46, d * 0.46];
  if (Math.min(u, v) < 1.3) return flag(m, top);
  const up = top + FH * 0.95;
  storey('stone', m, u, v, top, up, {});
  for (const f of faces(m, u, v)) {
    D.windowAt(f.m, 0, top + 1.05, 0.4, 0.8);
    teeth(f.m, -f.len / 2, f.len / 2, up, -0.02);
  }
  P(m, 'box', 0, up + 0.02, 0, u, 0.1, v, style.stone[3]!);
  flag(m, up);
}

/** Where a flat roof has an open edge: not where a neighbour stands on it, or carries on at the same height */
function edges(m: Matrix4, len: number, top: number): [number, number][] {
  const n = Math.max(2, Math.round(len / 0.2)),
    out: [number, number][] = [];
  let from: number | null = null;
  for (let i = 0; i <= n; i++) {
    const e = i < n ? mul(m, T(((i + 0.5) / n - 0.5) * len, 0, -0.05)).elements : null,
      free = !!e && !now.plan.near.some((b) => outside(b, e[12]!, e[14]!) < 0.02 && b.top > e[13]! + top - 0.45),
      x = (i / n - 0.5) * len;
    if (free && from === null) from = x;
    if (free || from === null) continue;
    if (x - from > 0.55) out.push([from, x]);
    from = null;
  }
  return out;
}
/** Sharpened logs along the edge of a flat roof */
function spikes(m: Matrix4, x0: number, x1: number, y: number) {
  const n = Math.max(2, Math.round((x1 - x0) / (now.lod ? 0.6 : 0.3))),
    w = (x1 - x0) / n,
    r = spot(870, Math.round(x0 * 9 + y)),
    logs = ['#a5805e', '#94714f', '#b58f6b', '#9c7a58'];
  for (let i = 0; i < n; i++) {
    const h = 0.72 + r() * 0.1,
      x = x0 + (i + 0.5) * w;
    P(m, 'trunk', x, y + h / 2 - 0.25, 0.02, w * 1.08, h + 0.5, 0.26, any(logs, r), 0, r() * 6);
    P(m, 'cone', x, y + h + 0.11, 0.02, w * 0.9, 0.24, 0.24, '#d9bd92');
  }
  P(m, 'box', (x0 + x1) / 2, y + 0.42, -0.12, x1 - x0, 0.1, 0.07, DARK);
}
/** Where the way up to a flat roof comes out: near the middle, and never under a neighbour */
export const HATCH = 0.95;
/**
 * One part of a castle to put together by hand: a box with a flat roof and battlements, or a hall with a pitched roof.
 * Where a path goes through there is a gate with a grille.
 */
function piece(h: House, p: Plan) {
  const { m, style, lod } = now,
    { w, d, n } = p,
    logs = style.name === 'norse',
    hall = p.form === HALL,
    slim = Math.min(w, d) < 3.4,
    // two that stand side by side do not flicker where their roofs meet
    top = n * FH + (hall ? 0 : 0.3) + (h.s % 7) * 0.003,
    cloth = CLOTH[h.c % CLOTH.length]!,
    walls = faces(m, w, d);
  now.door = cloth;
  // the parts belong together, whatever each of them came to be painted
  if (logs) now.wall = '#9a7a5c';
  const spread = (len: number, every: number) => {
    const k = Math.max(1, Math.floor((len - 1.1) / every));
    return Array.from({ length: k }, (_, i) => ((i + 0.5) / k - 0.5) * (len - 0.9));
  };
  const wayIn = (s: number) => (p.pass && p.pass.axis === s % 2 ? (s === 0 || s === 3 ? p.pass.u : -p.pass.u) : null);
  for (let f = 0; f < n; f++) {
    const gaps: Gaps = {},
      // the hall itself has tall windows, and further down there are only slits
      tall = hall && f === n - 1,
      [wide, high] = tall ? [0.62, 1.25] : f ? [0.4, 0.95] : [0.16, 0.85];
    for (const { m: at, len, s } of walls) {
      const list = (gaps[s] ??= []),
        way = wayIn(s);
      if (!f && way !== null)
        list.push({ u: way, y: PASS_TOP / 2 - 0.3, w: p.pass!.w, h: PASS_TOP + 0.6, arch: !logs });
      if (!f) for (const [q, u] of p.doors) if (q === s) list.push({ u, y: 0.8, w: 1.12, h: 1.8 });
      for (const u of spread(len, tall ? 1.35 : f ? 1.7 : 2.4)) {
        const y = f * FH + 1.1;
        if (!f && list.some((g) => g.w > 1 && Math.abs(g.u - u) < g.w / 2 + 0.45)) continue;
        if (!clear(at, u, y, 0.1)) continue;
        list.push({ u, y, w: wide + 0.22, h: high + 0.24 });
        if (f) D.windowAt(at, u, y, wide, high);
        else P(at, 'box', u, y, -0.02, wide, high, 0.08, '#3f3a36');
      }
    }
    storey(logs ? 'logs' : 'stone', m, w, d, f * FH, f === n - 1 ? top : (f + 1) * FH, gaps, {
      foot: f ? 0 : p.base,
      pass: f ? null : p.pass,
    });
  }
  // a band of stone or a beam around it shows where the floors are
  for (let f = 1; !lod && f < n; f++)
    for (const q of walls)
      P(q.m, logs ? 'box' : 'block', 0, f * FH, 0.03, q.len + 0.12, 0.13, 0.14, logs ? style.wood : style.stone[2]!);
  if (p.pass) {
    const s = p.pass.axis,
      q = walls[s]!,
      u = wayIn(s)!;
    P(q.m, 'grille', u, PASS_TOP, -0.35, p.pass.w, PASS_TOP + 0.02, 0.8, IRON);
    for (const e of [-1, 1])
      if (Math.abs(u) + p.pass.w / 2 + 0.5 < q.len / 2) torch(q.m, u + e * (p.pass.w / 2 + 0.35), 1.35, 0.16);
  }
  for (const [s, u] of p.doors) {
    const q = walls[s]!;
    if (!clear(q.m, u, 0.8, 0.3)) continue;
    D.doorAt(q.m, u);
    for (const e of [-1, 1]) if (Math.abs(u + e) < q.len / 2 - 0.3) torch(q.m, u + e * 0.8, 1.35, 0.16);
  }
  for (const q of walls)
    if (q.len > 3.4 && n > 1 && h.s % 2 === 0)
      for (const e of [-1, 1])
        if (clear(q.m, (e * q.len) / 2 - e * 0.55, top - 1, 0.2))
          banner(q.m, (e * q.len) / 2 - e * 0.55, top - 0.4, 0.17, 1.3, cloth);
  if (hall) {
    const [r, a, b] = p.ridge ? [mul(m, RY(Math.PI / 2)), d, w] : [m, w, d];
    roof(r, a, b, top, { rise: p.rise, sag: 0 });
    if (p.chimney) D.chimneyAt(m, p.chimney[0], p.chimney[1], top + p.rise * 0.5, p.chimney[2]);
    return;
  }
  P(m, 'box', 0, top + 0.02, 0, w, 0.1, d, logs ? '#b08c66' : style.stone[3]!);
  for (const q of walls)
    for (const [a, b] of edges(q.m, q.len, top))
      if (logs) spikes(q.m, a, b, top);
      else teeth(q.m, a, b, top + 0.02, -0.02);
  // a trapdoor to come up through
  if (Math.min(w, d) > 2 && clear(m, 0, top + 0.3, 0)) {
    P(m, 'box', 0, top + 0.1, 0, HATCH, 0.1, HATCH, '#7a5b41');
    for (const e of [-1, 1]) P(m, 'box', e * 0.26, top + 0.155, 0, 0.07, 0.03, HATCH, IRON);
  }
  // a tower is seen from afar
  if (slim && n > 2) {
    const g = mul(m, T(w / 2 - 0.2, 0, d / 2 - 0.2));
    if (clear(g, 0, top + 0.5, 0)) flag(g, top + 0.25);
  }
}

/** The same of logs: a storey of planks with a gallery's view reaches out over the others, under a grass roof and a turret */
function blockhouse(h: House, p: Plan) {
  const { m, style, lod } = now,
    { w, d } = p,
    n = Math.max(2, p.n),
    last = (n - 1) * FH,
    top = n * FH,
    out = 0.35,
    [wide, deep] = [w + out * 2, d + out * 2],
    cloth = CLOTH[h.c % CLOTH.length]!;
  now.door = cloth;
  const spread = (len: number, every: number) => {
    const k = Math.max(1, Math.floor((len - 0.8) / every));
    return Array.from({ length: k }, (_, i) => ((i + 0.5) / k - 0.5) * (len - 0.6));
  };
  for (let f = 0; f < n; f++) {
    const high = f === n - 1,
      [a, b] = high ? [wide, deep] : [w, d],
      gaps: Gaps = {};
    for (const s of [0, 1, 2, 3]) {
      const len = s % 2 ? b : a,
        list = (gaps[s] ??= []),
        way = p.pass && p.pass.axis === s % 2 ? (s === 0 || s === 3 ? p.pass.u : -p.pass.u) : null;
      if (!f && way !== null) list.push({ u: way, y: PASS_TOP / 2 - 0.3, w: p.pass!.w, h: PASS_TOP + 0.6 });
      if (!f) for (const [q, u] of p.doors) if (q === s) list.push({ u, y: 0.8, w: 1.12, h: 1.8 });
      for (const u of f ? spread(len, high ? 1.25 : 1.8) : []) {
        list.push({ u, y: f * FH + 1.1, w: 0.56, h: 0.8 });
        D.windowAt(faces(m, a, b)[s]!.m, u, f * FH + 1.1, 0.4, 0.62);
      }
    }
    storey(high ? 'planks' : 'logs', m, a, b, f * FH, (f + 1) * FH, gaps, {
      foot: f ? 0 : p.base,
      pass: f ? null : p.pass,
    });
  }
  const walls = faces(m, w, d);
  for (const [s, u] of p.doors) {
    D.doorAt(walls[s]!.m, u);
    for (const e of [-1, 1])
      if (Math.abs(u + e * 1.05) < walls[s]!.len / 2 - 0.4) torch(walls[s]!.m, u + e * 0.95, 1.35, 0.16);
  }
  for (const f of walls) {
    // what carries the storey that reaches out
    const k = Math.max(2, Math.round(f.len / 1.1));
    for (let i = 0; !lod && i <= k; i++)
      P(f.m, 'stone', (i / k - 0.5) * (f.len - 0.2), last - 0.3, out * 0.55, 0.15, 0.62, 0.15, style.wood, 0.75);
    if (f.len > 3.4) for (const e of [-1, 1]) banner(f.m, (e * f.len) / 4, last - 0.45, 0.2, 1.1, cloth);
  }
  const along = wide >= deep,
    [a, b] = along ? [wide, deep] : [deep, wide],
    r = along ? m : mul(m, RY(Math.PI / 2)),
    rise = b * 0.42;
  roof(r, a, b, top, { rise, hip: 1, eave: 0.4, sag: 0 });
  // a turret to look out from
  const t = Math.min(1.7, b * 0.34),
    y = top + rise * 0.55,
    up = top + rise + 1;
  storey('planks', m, t, t, y, up, {});
  for (const f of faces(m, t, t)) D.windowAt(f.m, 0, up - 0.5, 0.4, 0.5);
  spire(m, t * 0.95, up, 1.6);
  flag(m, up + 1.6);
}
