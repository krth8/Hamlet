import type { Matrix4 } from 'three/webgpu';
import { CHAPEL } from '../core/uses';
import * as D from './details';
import { P, RX, RY, RZ, T, any, clear, ground, mul, now, spot, type Face } from './kit';
import type { Plan } from './plan';
import { leanRoof } from './roof';
import { DARK, GOLD, IRON, PALE, WOOD } from './trade';

/**
 * What stands outside a place of work. All of it lies in a frame on the wall with z pointing out, around the same spots
 * that `posts` in trade.ts gives to the people there.
 */
const CLAY = ['#c98873', '#b5735d', '#d59a80', '#8f9c94', '#d8c2a0'],
  PETALS = ['#e8788a', '#f3c14e', '#f0ece0', '#d65a4a', '#b983c9', '#8fa8d6'],
  LEAVES = ['#6a9440', '#7fa64c', '#5b8438'];

/** Half a roof on posts, open on three sides */
function shelter(g: Matrix4, w: number, out: number) {
  const { style, lod } = now;
  leanRoof(g, w + 0.3, out, 1.92, 1.56);
  for (const x of w > 2.6 ? [-w / 2, 0, w / 2] : [-w / 2, w / 2]) {
    const y = ground(g, x, out - 0.12);
    // the middle one would stand in the way
    if (x) P(g, 'stone', x, (1.5 + y) / 2 - 0.05, out - 0.12, 0.13, 1.6 - y, 0.13, style.wood);
    if (x && !lod)
      P(g, 'stone', x - Math.sign(x) * 0.25, 1.3, out - 0.12, 0.09, 0.62, 0.09, style.wood, 0, 0, -Math.sign(x) * 0.8);
  }
  P(g, 'stone', 0, 1.52, out - 0.12, w + 0.3, 0.13, 0.13, style.wood);
}
/** Flat stones to walk on, laid in the grass */
function flags(g: Matrix4, w: number, out: number) {
  if (now.lod) return;
  const r = spot(730),
    k = 0.46;
  for (let z = 0.25; z < out; z += k)
    for (let x = -w / 2 + k / 2 + (Math.round(z / k) % 2) * 0.12; x < w / 2; x += k)
      if (r() < 0.93)
        P(
          g,
          'block',
          x,
          ground(g, x, z) - 0.015,
          z,
          k - 0.04 - r() * 0.05,
          0.1,
          k - 0.04 - r() * 0.05,
          any(now.style.stone, r),
          0,
          (r() - 0.5) * 0.2,
          0,
          0.95 + r() * 0.12,
        );
}
export function mug(g: Matrix4, x: number, y: number, z: number) {
  P(g, 'cyl', x, y + 0.08, z, 0.12, 0.16, 0.12, GOLD);
  P(g, 'bud', x, y + 0.17, z, 0.14, 0.07, 0.14, '#fffaf0');
}
export function stool(g: Matrix4, x: number, y: number, z: number) {
  P(g, 'trunk', x, y + 0.14, z, 0.2, 0.3, 0.2, DARK);
  P(g, 'cyl', x, y + 0.3, z, 0.34, 0.07, 0.34, WOOD);
}
/** A barrel on its side */
export function keg(g: Matrix4, x: number, y: number, z: number, s = 1) {
  const m = mul(g, T(x, y, z), RX(Math.PI / 2));
  P(m, 'cyl', 0, 0, 0, 0.44 * s, 0.56 * s, 0.44 * s, '#8d5f38');
  for (const e of [-0.18, 0.18]) P(m, 'cyl', 0, e * s, 0, 0.47 * s, 0.05, 0.47 * s, IRON);
}

/** A bar under half a roof, with barrels behind it, stools before it and tables further out */
export function taproom(g: Matrix4, color: number) {
  const { lod } = now,
    y = (x: number, z: number) => ground(g, x, z),
    h = y(0, 1.05),
    r = spot(731);
  shelter(g, 3.1, 1.85);
  flags(g, 3.4, 3.5);
  // the bar
  P(g, 'stone', 0, h + 0.72, 1.02, 2.3, 0.08, 0.46, WOOD);
  for (let i = 0, n = lod ? 1 : 8; i < n; i++)
    P(
      g,
      'stone',
      ((i + 0.5) / n - 0.5) * 2.1,
      h + 0.33,
      1.1,
      2.1 / n - 0.015,
      0.74,
      0.08,
      DARK,
      0,
      0,
      0,
      0.9 + r() * 0.2,
    );
  for (const x of [-1.05, 1.05]) P(g, 'stone', x, h + 0.33, 0.95, 0.09, 0.74, 0.34, DARK);
  for (const x of [-1, 1]) {
    const e = x * 0.95,
      b = y(e, 2.8);
    P(g, 'trunk', e, b + 0.24, 2.8, 0.16, 0.5, 0.16, DARK);
    P(g, 'cyl', e, b + 0.52, 2.8, 0.84, 0.08, 0.84, WOOD);
    if (lod) continue;
    for (const q of [-0.62, 0.55]) stool(g, x > 0 ? e - q : e + q, y(e + q, 2.8), 2.8);
    mug(g, e - 0.2, b + 0.56, 2.7);
    mug(g, e + 0.17, b + 0.56, 2.92);
    P(g, 'cyl', e, b + 0.58, 2.75, 0.26, 0.03, 0.26, PALE);
    P(g, 'bud', e, b + 0.63, 2.75, 0.18, 0.11, 0.14, '#d9a05a');
  }
  if (lod) return;
  for (const x of [-0.45, 0.45]) stool(g, x, y(x, 1.5), 1.5);
  for (const x of [-0.62, 0.3, 0.75]) mug(g, x, h + 0.76, 1.05);
  // barrels on a rack, and a shelf with jugs over them
  for (const x of [-1.12, 1.12]) keg(g, x, h + 0.5, 0.34);
  for (const x of [-1.12, 1.12]) P(g, 'stone', x, h + 0.2, 0.34, 0.5, 0.16, 0.4, DARK);
  P(g, 'stone', 0, 1.18, 0.14, 1.9, 0.05, 0.2, WOOD);
  for (let k = 0; k < 7; k++)
    P(
      g,
      'cyl',
      -0.8 + k * 0.27,
      1.29,
      0.14,
      0.11,
      0.14 + (k % 3) * 0.03,
      0.11,
      any(['#c98873', PALE, '#8fb0c9', GOLD], r),
    );
  // coloured flags on a string between two poles
  for (const x of [-1.7, 1.7]) P(g, 'trunk', x, y(x, 3.5) + 1, 3.5, 0.09, 2.2, 0.09, WOOD);
  const cloth = [
    ['#e08f7e', '#f0c878'],
    ['#8fb7c9', PALE],
    ['#a3bf88', '#f0c878'],
    ['#cf9fae', PALE],
  ][color % 4]!;
  for (let k = 0; k < 15; k++) {
    const t = (k + 0.5) / 15 - 0.5,
      f = mul(g, T(t * 3.4, y(0, 3.5) + 1.98 - 0.35 * (0.25 - t * t) * 4, 3.5));
    P(f, 'box', 0, 0.1, 0, 0.24, 0.02, 0.02, PALE, 0, 0, t * 0.5);
    P(f, 'cone', 0, 0, 0, 0.18, 0.22, 0.03, cloth[k % 2]!, Math.PI);
  }
  D.barrel(mul(g, T(0, y(1.9, 1.1), 0)), 1.95, 0.9);
}

/** The roof over a forge, and what leans against its posts */
export function workshop(g: Matrix4, roofed = false) {
  if (!roofed) shelter(g, 2.9, 2.1);
  if (now.lod) return;
  flags(g, 2.7, 2);
  // a cart wheel waiting for its iron band
  const w = mul(g, T(1.5, ground(g, 1.5, 1.1) + 0.42, 1.2), RY(Math.PI / 2), RX(0.22));
  wheel(w, 0.42);
  for (let k = 0; k < 9; k++)
    P(
      g,
      'bud',
      -1.55 - (k % 3) * 0.12,
      ground(g, -1.6, 1) + 0.06 + (k > 5 ? 0.12 : 0),
      0.7 + (k % 4) * 0.14,
      0.2,
      0.17,
      0.2,
      k % 2 ? '#3c3734' : '#4a423d',
    );
}
/** A cart wheel in the plane of its frame */
export function wheel(m: Matrix4, R: number) {
  for (let k = 0; k < 14; k++)
    P(mul(m, RZ((k / 14) * 6.283)), 'stone', 0, R, 0, R * 0.47, 0.08, 0.08, k % 7 ? WOOD : IRON);
  for (let k = 0; k < 4; k++) P(mul(m, RZ((k / 4) * 3.1416)), 'stone', 0, 0, 0, 0.05, R * 2, 0.05, DARK);
  P(m, 'cyl', 0, 0, 0, 0.17, 0.14, 0.17, DARK, Math.PI / 2);
}

export function flowerpot(g: Matrix4, x: number, y: number, z: number, s: number, r: () => number) {
  const c = any(PETALS, r);
  P(g, 'cyl', x, y + s * 0.4, z, s, s * 0.8, s, any(CLAY, r));
  P(g, 'bud', x, y + s * 1.15, z, s * 1.35, s * 1.1, s * 1.35, any(LEAVES, r));
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + r();
    P(
      g,
      'bud',
      x + Math.cos(a) * s * 0.42,
      y + s * (1.45 + r() * 0.4),
      z + Math.sin(a) * s * 0.42,
      s * 0.55,
      s * 0.5,
      s * 0.55,
      c,
    );
  }
}
export function florist(g: Matrix4, c: Matrix4, wall: Matrix4, p: Plan) {
  const r = spot(740),
    y = (x: number, z: number) => ground(g, x, z);
  for (let k = 0; k < 7; k++) flowerpot(c, -0.66 + k * 0.22, 0, k % 2 ? 0.14 : -0.12, 0.16, r);
  // steps full of pots, and buckets of cut flowers on the ground
  const h = y(1.45, 0.6);
  for (let i = 0; i < 3; i++) {
    P(g, 'stone', 1.42, h + 0.16 + i * 0.26, 0.86 - i * 0.26, 0.95, 0.06, 0.28, WOOD);
    for (let k = 0; k < 4; k++) flowerpot(g, 1.09 + k * 0.22, h + 0.19 + i * 0.26, 0.86 - i * 0.26, 0.14, r);
  }
  for (const [x, z] of [
    [-1.2, 1.2],
    [-1.45, 0.8],
    [-0.62, 1.62],
    [0.75, 1.6],
  ] as const) {
    const b = y(x, z);
    P(g, 'cyl', x, b + 0.17, z, 0.32, 0.36, 0.32, '#8f9c94');
    const color = any(PETALS, r);
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4,
        q = 0.05 + 0.13 * Math.sqrt(k / 9);
      P(
        g,
        'bud',
        x + Math.cos(a) * q,
        b + 0.5 + r() * 0.16,
        z + Math.sin(a) * q,
        0.13,
        0.13,
        0.13,
        k % 4 ? color : any(LEAVES, r),
      );
    }
  }
  // baskets under the awning
  for (const x of [-0.8, 0.8]) {
    P(g, 'bud', x, 1.12, 1.34, 0.3, 0.24, 0.3, any(LEAVES, r));
    for (let k = 0; k < 6; k++)
      P(
        g,
        'bud',
        x + Math.cos(k) * 0.13,
        1.1 - (k % 2) * 0.09,
        1.34 + Math.sin(k) * 0.13,
        0.11,
        0.11,
        0.11,
        any(PETALS, r),
      );
  }
  for (const e of [-1, 1]) D.ivy(wall, p.stall!.u + e * 1.15, 0, 0.8, 1.9, true);
}

export function weaver(g: Matrix4, c: Matrix4) {
  const r = spot(750),
    y = (x: number, z: number) => ground(g, x, z),
    dye = ['#d98474', '#8fb0c9', '#efc872', '#a3bf88', '#b79ac4', '#cf9fae'];
  for (let k = 0; k < 6; k++)
    P(
      c,
      'cyl',
      -0.62 + (k % 3) * 0.5,
      0.08 + (k > 2 ? 0.14 : 0),
      k > 2 ? 0 : 0.08,
      0.16,
      0.46,
      0.16,
      dye[k]!,
      0,
      0,
      Math.PI / 2,
    );
  P(c, 'box', 0.5, -0.12, 0.32, 0.4, 0.34, 0.02, dye[now.h.s % 6]!);
  // newly dyed cloth hangs to dry, and the dye stands in tubs beside it
  const n = mul(g, T(1.75, y(1.75, 0.9), 0.95), RY(0.9));
  for (const x of [-0.8, 0.8]) P(n, 'trunk', x, 0.8, 0, 0.09, 1.7, 0.09, WOOD);
  P(n, 'box', 0, 1.55, 0, 1.7, 0.03, 0.03, PALE);
  for (let k = 0; k < 3; k++) {
    const long = 0.8 + r() * 0.35;
    P(n, 'box', -0.5 + k * 0.5, 1.55 - long / 2, 0, 0.42, long, 0.03, dye[(k * 2 + now.h.s) % 6]!, 0.03 * (k - 1));
  }
  for (const [x, z, k] of [
    [-1.2, 1.15, 0],
    [-1.35, 0.6, 1],
  ] as const) {
    P(g, 'cyl', x, y(x, z) + 0.2, z, 0.52, 0.42, 0.52, '#8d5f38');
    P(g, 'cyl', x, y(x, z) + 0.36, z, 0.55, 0.05, 0.55, IRON);
    P(g, 'cyl', x, y(x, z) + 0.415, z, 0.44, 0.02, 0.44, dye[(now.h.s + k * 3) % 6]!);
  }
}

export function pot(g: Matrix4, x: number, y: number, z: number, s: number, r: () => number) {
  const c = any(CLAY, r);
  P(g, 'bud', x, y + s * 0.48, z, s, s * 1.05, s, c);
  P(g, 'cyl', x, y + s * 1.02, z, s * 0.52, s * 0.3, s * 0.52, c);
  P(g, 'cyl', x, y + s * 1.17, z, s * 0.68, s * 0.1, s * 0.68, c, 0, 0, 0, 0.9);
}
/** A kiln of bricks, glowing at its mouth */
export function kiln(g: Matrix4, x: number, z: number, y: number) {
  const m = mul(g, T(x, y, z)),
    r = spot(761);
  for (let i = 0; i < 5; i++) {
    const R = 0.5 * Math.cos(i * 0.27);
    for (let k = 0; k < 10; k++)
      if (i > 1 || k)
        P(
          mul(m, RY(((k + (i % 2) / 2) / 10) * 6.283)),
          'block',
          0,
          0.1 + i * 0.2,
          R - 0.06,
          R * 0.64,
          0.19,
          0.16,
          any(['#c98873', '#b5735d', '#d59a80'], r),
        );
  }
  P(m, 'bud', 0, 0.75, 0, 0.7, 0.72, 0.7, '#b5735d');
  P(m, 'cyl', 0, 1.2, 0, 0.24, 0.42, 0.24, '#b5735d');
  P(m, 'glass', 0, 0.22, 0.4, 0.28, 0.3, 0.1, 0, 0, 0, 0, 0.9);
}
export function potter(g: Matrix4, c: Matrix4) {
  const r = spot(760),
    y = (x: number, z: number) => ground(g, x, z);
  for (let k = 0; k < 7; k++) pot(c, -0.64 + k * 0.21, 0, k % 2 ? 0.14 : -0.1, 0.15 + r() * 0.07, r);
  if (!now.plan.beside) kiln(g, 1.45, 0.62, y(1.45, 0.62));
  for (const [x, z, s] of [
    [-1.15, 1.2, 0.34],
    [-1.4, 0.75, 0.42],
    [-1.12, 0.42, 0.3],
    [-0.62, 1.6, 0.25],
  ] as const)
    pot(g, x, y(x, z), z, s, r);
}

/** Bread on shelves beside the counter */
export function loaves(g: Matrix4) {
  const r = spot(770),
    h = ground(g, -1.3, 0.35);
  for (const x of [-1.72, -0.98]) P(g, 'stone', x, h + 0.62, 0.3, 0.06, 1.3, 0.36, DARK);
  for (let i = 0; i < 3; i++) {
    const s = mul(g, T(-1.35, h + 0.3 + i * 0.4, 0.32), RX(0.12));
    P(s, 'stone', 0, 0, 0, 0.72, 0.05, 0.38, WOOD);
    for (let k = 0; k < 4; k++)
      P(
        s,
        'bud',
        -0.26 + k * 0.17,
        0.09,
        0.02,
        0.15,
        0.13,
        i === 1 ? 0.3 : 0.2,
        any(['#d9a05a', '#e3b372', '#c98d4b'], r),
      );
  }
}

export function joiner(g: Matrix4, wide: boolean) {
  const { lod } = now,
    y = (x: number, z: number) => ground(g, x, z),
    r = spot(780),
    h = y(0, 1.1);
  if (wide) shelter(g, 2.9, 2.1);
  // the bench, with a board on it
  P(g, 'stone', 0, h + 0.52, 1.1, 1.5, 0.1, 0.5, WOOD);
  for (const x of [-0.6, 0.6]) for (const z of [0.92, 1.28]) P(g, 'box', x, h + 0.24, z, 0.1, 0.52, 0.1, DARK);
  P(g, 'stone', 0.1, h + 0.6, 1.1, 1.15, 0.05, 0.22, '#dcb983', 0, 0.12);
  P(g, 'box', -0.35, h + 0.67, 1.1, 0.26, 0.1, 0.1, DARK);
  if (lod) return;
  for (let k = 0; k < 7; k++)
    P(g, 'bud', (r() - 0.5) * 1.3, y(0, 1.5) + 0.03, 1.5 + r() * 0.3, 0.12, 0.05, 0.09, '#ecd5a4');
  // boards of all lengths lean on the wall, and more lie in a stack
  for (let k = 0; k < 5; k++)
    P(
      g,
      'stone',
      -1.25 + k * 0.17,
      y(-1, 0.2) + 0.68 + k * 0.03,
      0.24,
      0.15,
      1.35 + r() * 0.25,
      0.05,
      any(['#c79d6c', '#b98a5e', '#dcb983'], r),
      -0.16,
    );
  const s = mul(g, T(1.3, y(1.3, 0.8), 0.8), RY(Math.PI / 2 - 0.06));
  for (let i = 0; i < 4; i++)
    for (let k = 0; k < 3; k++)
      P(
        s,
        'stone',
        0,
        0.08 + i * 0.13,
        (k - 1) * 0.19,
        1.3 - r() * 0.2,
        0.07,
        0.17,
        any(['#c79d6c', '#b98a5e', '#dcb983'], r),
      );
  // a chair that is nearly done
  const c = mul(g, T(-1.15, y(-1.15, 1.5), 1.45), RY(0.5));
  P(c, 'stone', 0, 0.3, 0, 0.36, 0.05, 0.34, '#dcb983');
  for (const x of [-0.14, 0.14]) {
    P(c, 'box', x, 0.15, 0.12, 0.05, 0.3, 0.05, WOOD);
    P(c, 'box', x, 0.36, -0.14, 0.05, 0.74, 0.05, WOOD);
  }
  for (const h of [0.5, 0.66]) P(c, 'box', 0, h, -0.14, 0.32, 0.07, 0.03, WOOD);
}

/** Stone buttresses hold up the long walls of a chapel */
export function chapel(p: Plan, low: Face[]) {
  const { style, lod } = now,
    r = spot(790),
    wood = style.name === 'norse',
    high = p.n * 1.95 - 0.35;
  if (p.use !== CHAPEL || p.stilts) return;
  for (const f of low) {
    if (f.s % 2 === (p.ridge ? 0 : 1)) continue;
    // where the wall between two windows is
    const n = Math.max(1, Math.floor((f.len - 0.5) / 1.35));
    for (let i = 0; i <= n; i++) {
      const u = (i / n - 0.5) * (f.len - 0.3);
      if (p.doors.some((o) => o[0] === f.s && Math.abs(o[1] - u) < 0.95) || p.pass?.axis === f.s % 2) continue;
      if (!clear(f.m, u, 0.5, 0.4)) continue;
      if (wood) {
        P(f.m, 'stone', u, high * 0.5 - 0.1, 0.3, 0.16, high, 0.16, style.wood, -0.2);
        continue;
      }
      const foot = Math.min(0, ground(f.m, u, 0.4)) - 0.1;
      let y = foot;
      for (const [out, to] of [
        [0.62, high * 0.42],
        [0.42, high * 0.74],
        [0.24, high],
      ] as const) {
        if (lod) P(f.m, 'wall', u, (y + to) / 2, out / 2, 0.4, to - y, out, style.far);
        else
          for (let a = y, i = 0; a < to - 0.08; a += 0.24, i++)
            P(
              f.m,
              'block',
              u,
              a + 0.12,
              out / 2,
              0.38 + r() * 0.06,
              0.225,
              out + (r() - 0.5) * 0.05,
              any(style.stone, r),
              0,
              (r() - 0.5) * 0.05,
              0,
              0.92 + r() * 0.16,
            );
        y = to;
        // the ledges slope, so that the rain runs off
        P(f.m, 'block', u, to + 0.02, out / 2 + 0.05, 0.5, 0.12, out * 0.9, style.stone[2]!, 0.6);
      }
    }
  }
}
