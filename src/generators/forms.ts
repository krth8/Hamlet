import type { Matrix4 } from 'three/webgpu';
import { clamp } from '../core/math';
import { SMITHY } from '../core/uses';
import * as D from './details';
import { GLAZES } from './looks';
import { P, RY, T, any, faces, ground, mul, now, spot, type Face } from './kit';
import { bracket, stack } from './marks';
import { EMBERS } from './parts';
import { covered, offSide, onSide, roundAt, type Plan } from './plan';
import { leanRoof, roof } from './roof';
import { roomy, turretSize } from './shape';
import { FH, type Wall } from './style';
import { drum, spire } from './tower';
import { storey, type Gaps } from './walls';

/**
 * What sets the shape of one house apart from another: the things that stand beside it, on its ground, and roofs that are
 * out of the ordinary. All of them take their size from the plan, so they follow when the house is stretched.
 */
const post = (g: Matrix4, x: number, z: number, y0: number, y1: number, k = 0.2) =>
  P(g, 'trunk', x, (y0 + y1) / 2, z, k, y1 - y0, k, now.style.wood);
const beam = (g: Matrix4, x: number, y: number, z: number, w: number, d: number, k = 0.18) =>
  P(g, 'stone', x, y, z, w, k, d, now.style.wood);

/** `low`: the walls of the ground floor. `top`: where the roof begins. */
export function annex(p: Plan, low: Face[], walls: Wall[], top: number) {
  if (!p.beside) return;
  const { s, size } = p.beside,
    f = low[s]!,
    /** x away from the house, z along it */
    out = mul(f.m, T(0, 0, size / 2), RY(-Math.PI / 2));
  if (p.shape === 'oven' || p.shape === 'kiln') round(p, f, size / 1.3);
  else if (p.shape === 'turret') turret(p, size / 0.7, top);
  else if (p.shape === 'catslide') catslide(p, f, walls[0]!, size, top);
  else if (p.shape === 'glasshouse') glasshouse(out, size, f.len);
  else if (p.shape === 'boatshed') boatshed(out, size, f.len);
  else if (p.shape === 'belfry') belltower(p, f, size / 0.8, top);
  else open(p, f, size, top);
}

/** The doors and windows side by side along a gallery, on a wall so long */
export const alongGallery = (len: number) => {
  const n = Math.max(2, Math.round(len / 0.95));
  return Array.from({ length: n }, (_, k) => ({ u: ((k + 0.5) / n - 0.5) * (len - 0.3), door: k % 2 === 0 }));
};

/** Something round against the wall, near the street: the oven of a bakery, or the kiln of a potter */
function round(p: Plan, f: Face, R: number) {
  const { lod, style } = now,
    u = onSide(p.beside!.s, ...offSide(p.front, 0, roundAt(p.w, p.d, p.beside!.s, p.beside!.size)))[0],
    // turned so that its mouth looks the way the front of the house does
    t = mul(f.m, T(u, 0, R * 0.3), RY(((p.front - p.beside!.s) * Math.PI) / 2));
  if (p.shape === 'kiln') {
    const h = 3.1 + R,
      wide = (y: number) => R * (1 - 0.72 * clamp((y / h - 0.28) / 0.55, 0, 1) ** 0.85),
      r = spot(762),
      // washed with lime, and with a belt of glazed tiles, or it would be taken for the oven of a bakery
      lime = ['#efe3c8', '#e6d7b8', '#f4ead3', '#dccba9'],
      belt = (y: number) => y > 1.55 && y < 2.25,
      step = lod ? 0.72 : 0.19;
    drum(t, R + 0.05, -p.base, 0.35, []);
    for (let y = 0.3, i = 0; y < h; y += step, i++) {
      const q = wide(y),
        n = Math.max(7, Math.round((6.283 * q) / 0.38));
      P(
        t,
        'cyl',
        0,
        y + step / 2,
        0,
        q * (lod ? 2 : 1.86),
        step + 0.01,
        q * (lod ? 2 : 1.86),
        lod ? (belt(y + step / 2) ? GLAZES[0]! : lime[0]!) : '#b59f80',
      );
      for (let k = 0; !lod && k < n; k++) {
        const a = ((k + (i % 2) / 2) / n) * 6.283;
        // the mouth
        if (y < 1.35 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * q < 0.36) continue;
        P(
          mul(t, RY(a)),
          'block',
          0,
          y + 0.095,
          q - 0.05,
          (6.283 * q) / n - 0.02,
          0.175,
          0.2,
          belt(y) ? (Math.floor(y / step + k) % 3 ? GLAZES[0]! : GLAZES[1]!) : any(lime, r),
          0,
          0,
          0,
          0.9 + r() * 0.2,
        );
      }
    }
    P(t, 'cyl', 0, h + 0.02, 0, wide(h) * 2.3, 0.16, wide(h) * 2.3, GLAZES[0]!);
    P(t, 'glass', 0, 0.78, R - 0.07, 0.62, 0.85, 0.14, 0, 0, 0, 0, EMBERS);
    P(t, 'block', 0, 1.32, R, 0.95, 0.2, 0.24, style.stone[2]!);
    return;
  }
  drum(t, R, -p.base, 2.1, [[0, 0.75, 0.8, 0.7]]);
  spire(t, R + 0.28, 2.1, R * 1.1);
  // the mouth of the oven, and bread on the sill
  P(t, 'glass', 0, 0.8, R - 0.02, 0.72, 0.56, 0.2, 0, 0, 0, 0, EMBERS);
  P(t, 'block', 0, 0.42, R + 0.16, 1.1, 0.14, 0.5, style.stone[2]!);
  for (const [x, c] of [
    [-0.28, '#c98a45'],
    [0, '#b8743a'],
    [0.28, '#d29a54'],
  ] as const)
    P(t, 'bud', x, 0.56, R + 0.2, 0.26, 0.2, 0.34, c);
  if (p.chimney) stack(now.m, p, p.chimney[0], p.chimney[1], 2.5, p.chimney[2]);
}

/** A round turret with stairs grows out of the corner */
function turret(p: Plan, R: number, top: number) {
  const [x, z] = offSide(p.beside!.s, 0, (p.beside!.s % 2 ? p.w : p.d) / 2),
    [a, b] = offSide(p.front, 0, (p.front % 2 ? p.w : p.d) / 2),
    t = mul(now.m, T(x + a, 0, z + b), RY((p.front * Math.PI) / 2)),
    e = p.beside!.s === (p.front + 1) % 4 ? 1 : -1,
    high = top + 0.75,
    open: [number, number, number, number][] = [];
  for (let y = 1.15, i = 0; y < high - 0.5; y += 1.3, i++) open.push([e * (i % 2 ? 1.35 : 0.25), y, 0.5, 0.74]);
  drum(t, R, -p.base, high, open);
  for (const [q, y] of open) D.windowAt(mul(t, RY(q), T(0, 0, R)), 0, y, 0.4, 0.64);
  spire(t, R + 0.3, high, R * 2.4);
}

/** The roof runs on down behind until it nearly meets the ground */
function catslide(p: Plan, f: Face, wall: Wall, size: number, top: number) {
  const { lod, style } = now,
    // of a tall house it only takes the last two floors
    full = Math.max(0, p.n - 2) * FH,
    low = full + 1.05,
    w = f.len + (p.n > 1 ? style.jetty * 2 : 0),
    b = mul(f.m, T(0, 0, size / 2 - 0.15)),
    rows = lod ? 2 : 7,
    h = top - low,
    fill = style.name === 'stone' ? style.far : now.wall;
  storey(wall, b, f.len, size + 0.3, 0, low, {}, { foot: p.stilts ? 0 : p.base });
  for (let i = 0; i < rows; i++) {
    const deep = size * (1 - (i + 0.6) / rows);
    P(f.m, 'box', 0, low + ((i + 0.5) * h) / rows, deep / 2, w - 0.06, h / rows + 0.01, deep, fill);
  }
  leanRoof(mul(f.m, T(0, 0, -0.05)), w + style.end * 2, size + 0.32, top + 0.14, low - 0.08);
}

/** Ground beside the house under the same roof: a forge, a shed, a loft where cloth dries, or a walk along the street */
function open(p: Plan, f: Face, size: number, top: number) {
  const { lod, style } = now,
    len = f.len,
    rooms = roomy(p.shape) && p.n > 1,
    high = rooms ? FH : top,
    gallery = p.shape === 'gallery',
    n = Math.max(1, Math.round(len / (p.shape === 'arcade' || gallery ? 1.25 : 2.1))),
    z = size - 0.14,
    arcade = p.shape === 'arcade' || gallery;
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * (len - 0.2);
    // nothing in the way of the door
    if (arcade && i % n && p.doors.some((o) => o[0] === f.s && Math.abs(o[1] - x) < 0.6)) continue;
    // people walk in and out of a workshop
    if (!arcade && i % n && n === 2) continue;
    if (style.name === 'stone' && !lod && !gallery)
      for (let y = Math.min(0, ground(f.m, x, z)) - 0.1; y < high - 0.05; y += 0.29)
        P(f.m, 'block', x, y + 0.14, z, 0.36, 0.28, 0.36, any(style.stone, spot(900 + i, Math.round(y * 9))));
    else post(f.m, x, z, Math.min(0, ground(f.m, x, z)) - 0.15, high, 0.25);
    if (lod) continue;
    for (const e of [-1, 1])
      if (Math.abs(x + e * 0.35) < len / 2)
        P(f.m, 'stone', x + e * 0.26, high - 0.34, z, 0.1, 0.1, 0.7, style.wood, -0.8 * e, Math.PI / 2, 0);
  }
  beam(f.m, 0, high - 0.02, z, len + 0.1, 0.24, 0.22);
  if (!lod && !arcade) for (const x of [-0.5, 0, 0.5]) beam(f.m, x * (len - 0.3), high - 0.04, size / 2, 0.16, size);
  // what one stands on
  P(f.m, 'box', 0, -0.02, size / 2, len - 0.05, 0.1, size, p.use === SMITHY ? '#6d6257' : style.stone[1]!);
  // the floor of the rooms above, or the boards the roof stands on
  if (rooms) {
    P(f.m, 'box', 0, FH - 0.06, size / 2 + 0.05, len + 0.16, 0.16, size + 0.1, style.wood);
    return;
  }
  if (gallery) {
    // a door to every room, with a window and a lamp beside it
    for (let q = 1; q < p.n; q++) {
      D.deck(f.m, 0, q * FH + 0.02, len, size - 0.05, { rail: true });
      // the walls stand further out the higher up they are
      const wall = mul(f.m, T(0, 0, style.jetty * Math.min(q, 2)));
      for (const { u, door } of alongGallery(len))
        if (door) D.doorAt(wall, u, q * FH + 0.03, false);
        else D.windowAt(wall, u, q * FH + 1.05, 0.5, 0.7);
      if (lod < 2) D.wallLamp(wall, 0, q * FH + 1.5);
    }
    return;
  }
  if (p.shape !== 'loft') return;
  const dye = ['#d98474', '#8fb0c9', '#efc872', '#a3bf88', '#b79ac4', '#cf9fae'],
    r = spot(905);
  for (let q = 1; q < p.n; q++) D.deck(f.m, 0, q * FH + 0.02, len, size - 0.05, { rail: true });
  // long lengths of cloth, on every floor above the ground, or high up over it when there is none
  for (let q = Math.min(1, p.n - 1); q < p.n; q++) {
    const y = (q + 1) * FH - 0.2,
      many = Math.max(3, Math.round(len / 0.62));
    beam(f.m, 0, y, size * 0.55, len, 0.07, 0.07);
    for (let k = 0; k < many; k++) {
      const long = p.n > 1 ? 1 + r() * 0.35 : 0.55 + r() * 0.2;
      P(
        f.m,
        'box',
        ((k + 0.5) / many - 0.5) * (len - 0.3),
        y - long / 2,
        size * 0.55,
        len / many - 0.16,
        long,
        0.035,
        dye[(k * 2 + q + now.h.s) % 6]!,
        0.04 * ((k % 3) - 1),
      );
    }
  }
}

/** Panes in a white frame, full of green, with flowers up against the glass. x away from the house. */
function glasshouse(m: Matrix4, w: number, len: number) {
  const { lod } = now,
    r = spot(910),
    d = Math.min(len - 0.1, 7),
    [h, up] = [1.3, 0.78],
    white = '#f4f0e4',
    a = Math.atan2(up, d / 2),
    long = Math.hypot(up, d / 2) + 0.1;
  storey('stone', m, w, d, 0, 0.45, {}, { foot: now.plan.base });
  P(m, 'box', 0, 0.8, 0, w - 0.24, 0.75, d - 0.24, '#6f9650');
  for (let i = 0, n = Math.round(w * d * (lod ? 1.5 : 9)); i < n; i++) {
    const s = (0.24 + r() * 0.3) * (lod ? 1.7 : 1);
    P(
      m,
      'bud',
      (r() - 0.5) * (w - 0.35),
      0.95 + r() * 0.6,
      (r() - 0.5) * (d - 0.35),
      s,
      s,
      s,
      r() < 0.45
        ? any(['#e8788a', '#f3c14e', '#f6efe2', '#d65a4a', '#b983c9'], r)
        : any(['#6a9440', '#7fa64c', '#5b8438'], r),
    );
  }
  for (const f of faces(m, w, d)) {
    const n = Math.round(f.len / (lod ? 1.3 : 0.62));
    for (let i = 0; i <= n; i++) P(f.m, 'box', (i / n - 0.5) * f.len, 0.45 + h / 2, 0, 0.075, h, 0.075, white);
    for (const y of [0.5, 1.15, 0.45 + h]) P(f.m, 'box', 0, y, 0, f.len + 0.07, y === 1.15 ? 0.05 : 0.1, 0.1, white);
  }
  for (const e of [-1, 1]) {
    const s = mul(m, T(0, 0.45 + h + up, 0), RY(e > 0 ? 0 : Math.PI)),
      n = lod ? 2 : Math.max(3, Math.round(w / 0.62));
    P(s, 'box', 0, -up / 2, d / 4, w, 0.03, long, '#b9dad0', a);
    for (let i = 0; i <= n; i++) P(s, 'box', (i / n - 0.5) * w, -up / 2 + 0.03, d / 4, 0.07, 0.07, long, white, a);
    P(s, 'box', 0, -up / 2 + 0.04, d / 4, w, 0.05, 0.06, white, a);
    // the gable of glass
    if (e < 0) continue;
    const q = mul(m, T(w / 2, 0.45 + h, 0));
    for (let i = 0; i < 6; i++)
      P(q, 'box', 0, ((i + 0.5) * up) / 6, 0, 0.03, up / 6, d * (1 - (i + 0.5) / 6), '#a9cfc2');
    P(q, 'box', 0, up / 2, 0, 0.07, up, 0.07, white);
  }
  P(m, 'box', 0, 0.45 + h + up + 0.03, 0, w + 0.1, 0.12, 0.14, white);
}

/** A shed for the nets, with a boat for a roof over it. x away from the house. */
function boatshed(b: Matrix4, w: number, len: number) {
  const { lod } = now,
    x1 = w / 2 - 0.12,
    z1 = Math.min(len / 2 - 0.3, 1.5),
    y = 1.55,
    L = Math.min(len + 0.5, 4.4),
    n = lod ? 6 : 15,
    side = lod ? 2 : 5;
  for (const x of [-x1, x1]) {
    for (const z of [-z1, z1]) post(b, x, z, Math.min(0, ground(b, x, z)) - 0.2, y + 0.05, 0.18);
    beam(b, x, y, 0, 0.16, z1 * 2 + 0.3);
  }
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 2 - 1,
      wide = (w / 2 + 0.16) * Math.sqrt(1 - Math.abs(t) ** 2.8),
      up = 0.8 - Math.abs(t) ** 3 * 0.12;
    for (const s of [-1, 1])
      for (let k = 0; k < side; k++) {
        const a = ((k + 0.5) / side) * 1.5;
        P(
          b,
          'stone',
          s * Math.sin(a) * wide,
          y + 0.05 + Math.cos(a) * up,
          (t * L) / 2,
          (1.62 / side) * wide + 0.1,
          0.09,
          L / n + 0.03,
          k === side - 1 ? '#f3e8cf' : k % 2 ? '#b9523f' : '#c65f49',
          0,
          0,
          -s * a,
        );
      }
  }
  P(b, 'stone', 0, y + 0.9, 0, 0.1, 0.13, L * 0.98, '#6d5440');
  if (lod) return;
  // nets on a line, and what they are kept in
  for (let i = 0; i < 9; i++)
    P(b, 'stone', x1, 0.98 - Math.sin((i / 8) * 3.14) * 0.12, (i / 8 - 0.5) * z1 * 1.7, 0.03, 1, 0.12, '#8aa39a');
  P(b, 'box', -0.1, 0.2, -0.4, 0.7, 0.45, 0.6, '#a07a50');
  D.barrel(b, -0.1, 0.55);
}

/** The foot of a tower, as high as the walls. What is above it is made in trade.ts. */
function belltower(p: Plan, f: Face, S: number, top: number) {
  const m = mul(f.m, T(0, 0, S * 0.3)),
    log = now.style.name === 'norse',
    high = top + p.rise + 0.55,
    gaps: Gaps = {};
  // where the roof of the house runs into its sides there are no windows: all the way up at a gable, at the eaves elsewhere
  const gabled = f.s % 2 === (p.ridge ? 0 : 1),
    under = (y: number) => y > top - 0.7 && y < top + (gabled ? p.rise : 1);
  for (let y = 1.6; y < high - 0.9; y += 2)
    for (const s of under(y) ? [0] : [0, 1, 3]) (gaps[s] ??= []).push({ u: 0, y, w: 0.5, h: 0.95 });
  storey(log ? 'planks' : 'stone', m, S, S, 0, high, gaps, { foot: p.base });
  for (const q of faces(m, S, S))
    for (const o of gaps[q.s] ?? []) D.windowAt(q.m, o.u, o.y, 0.36, 0.8, { pointed: true });
}

/** A roof that is bent on its way down, with room for a whole floor under it. `rf` has its ridge along x. */
export function broken(p: Plan, rf: Matrix4, along: number, across: number, top: number, barn: boolean) {
  const { lod, style } = now,
    knee = p.rise * 0.62,
    inset = Math.min(0.62, across * 0.17),
    half = across / 2 - inset,
    rows = lod ? 3 : 9,
    stone = style.name === 'stone';
  for (let i = 0; i < rows; i++) {
    const y = ((i + 0.5) * knee) / rows,
      wide = across - (2 * inset * (i + 0.5)) / rows;
    P(rf, 'box', 0, top + y, 0, along - 0.05, knee / rows + 0.01, wide - 0.1, stone ? style.far : now.wall);
    if (lod) continue;
    const r = spot(920, i),
      many = stone ? Math.round(wide / 0.34) : 1;
    for (const e of [-1, 1])
      for (let k = 0; k < many; k++)
        P(
          rf,
          stone ? 'block' : 'stone',
          (e * along) / 2,
          top + y,
          ((k + 0.5) / many - 0.5) * wide,
          0.1,
          knee / rows - 0.012,
          wide / many - 0.015,
          stone ? any(style.stone, r) : now.wall,
          0,
          0,
          0,
          0.88 + r() * 0.2,
        );
  }
  for (const e of [0, Math.PI])
    leanRoof(mul(rf, RY(e), T(0, 0, half)), along + style.end * 2 + 0.06, inset + 0.36, top + knee + 0.08, top - 0.3);
  roof(rf, along, half * 2, top + knee, { rise: p.rise * 0.38, eave: 0.18, sag: style.sag * 0.5 });
  if (barn) return;
  for (const e of [-1, 1])
    for (const u of across > 3.3 ? [-across * 0.17, across * 0.17] : [0])
      D.windowAt(mul(rf, RY((e * Math.PI) / 2), T(u, 0, along / 2 + 0.02)), 0, top + knee * 0.52, 0.5, 0.68);
}

/** Gables that climb in steps, over the ends of the roof */
export function steps(p: Plan, rf: Matrix4, along: number, across: number, top: number) {
  const { style, lod } = now,
    r = spot(930),
    n = Math.max(4, Math.round(across / 0.52)),
    rise = p.rise + 0.35;
  for (const e of [-1, 1]) {
    const f = mul(rf, RY((e * Math.PI) / 2), T(0, 0, along / 2));
    for (let i = 0; i < n; i++) {
      const half = (across / 2 + 0.24) * (1 - i / n) + 0.1,
        y = top + (i * rise) / n - 0.05,
        h = rise / n;
      if (lod) P(f, 'box', 0, y + h / 2, 0.02, half * 2, h, 0.42, style.far);
      else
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
            any(style.stone, r),
            0,
            0,
            0,
            0.9 + r() * 0.18,
          );
      for (const q of [-1, 1]) P(f, 'block', q * (half - 0.14), y + h + 0.05, 0.02, 0.42, 0.13, 0.54, style.stone[2]!);
    }
    D.windowAt(mul(f, T(0, 0, 0.24)), 0, top + p.rise * 0.32, 0.46, 0.66);
  }
}

/** A gallery to sit on over the street, under a roof of its own, and a barrel that hangs from the tall gable */
export function tavern(p: Plan, m: Matrix4, top: number) {
  const { style } = now,
    g = p.gallery;
  if (g) {
    const f = mul(m, T(g.u, 0, 0)),
      w = g.w - 0.08;
    D.doorAt(f, 0, FH + 0.05, false);
    D.deck(f, 0, FH + 0.05, w, 1.05, { rail: true, braces: true });
    for (const x of [-0.5, 0, 0.5]) post(f, x * (w - 0.14), 1, FH, FH * 2 - 0.3, 0.13);
    leanRoof(mul(f, T(0, 0, -0.02)), w + 0.1, 1.12, FH * 2 + 0.08, FH * 2 - 0.36);
  }
  if (!p.wing?.tall) return;
  const face: Face = { m: mul(m, T(p.wing.u, 0, p.wing.out)), len: p.wing.w, s: p.wing.s },
    b = mul(bracket(face, 0, top + FH - 0.12), T(0, -0.62, 0.1));
  P(b, 'cyl', 0, 0, 0, 0.6, 0.78, 0.6, '#a8703f');
  for (const y of [-0.24, 0.24]) P(b, 'cyl', 0, y, 0, 0.65, 0.07, 0.65, '#4b545b');
  for (const x of [-0.2, 0.2]) P(b, 'box', x, 0.45, 0, 0.02, 0.4, 0.02, style.wood);
}

/** Where a floor is, and how large: rooms may reach out over the open ground beside the house */
export function floorAt(p: Plan, f: number, roofs = false) {
  const c = (f && roomy(p.shape)) || roofs ? covered(p) : { x: 0, z: 0, w: p.w, d: p.d };
  return { m: c.x || c.z ? mul(now.m, T(c.x, 0, c.z)) : now.m, w: c.w, d: c.d };
}
