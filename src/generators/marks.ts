import type { Matrix4 } from 'three/webgpu';
import {
  BAKERY,
  BARN,
  CHAPEL,
  FISHER,
  FLORIST,
  INN,
  JOINER,
  MILL,
  POTTER,
  PUB,
  SHOP,
  SMITHY,
  WEAVER,
} from '../core/uses';
import { P, RY, RZ, T, any, mul, now, spot, type Face } from './kit';
import { BURNS } from './parts';
import type { Plan } from './plan';
import { blend, type Style } from './style';
import { DARK, GOLD, IRON, PALE, WOOD } from './trade';

/**
 * What sets a place of work apart from the homes around it, seen from high up and far away: a colour for its walls and
 * something large on its roof. All of it stands on the ridge, so there is room for it in the most crowded street.
 */
const COATS: Partial<Record<number, { wall: string; door: string }>> = {
  [BAKERY]: { wall: '#eac27c', door: '#a8643e' },
  [SMITHY]: { wall: '#a89a8b', door: '#4d4a48' },
  [PUB]: { wall: '#c4694f', door: '#3f6b5a' },
  [FLORIST]: { wall: '#eebfb8', door: '#6f9a72' },
  [FISHER]: { wall: '#86a9bc', door: '#e6dcc2' },
  [SHOP]: { wall: '#ecd9a6', door: '#4f7d8c' },
  [WEAVER]: { wall: '#cdbad6', door: '#7a6596' },
  [POTTER]: { wall: '#dba888', door: '#5f7f78' },
  [JOINER]: { wall: '#c39a68', door: '#6f8a5a' },
  [INN]: { wall: '#8fb3a8', door: '#b5573d' },
  [MILL]: { wall: '#efe5cb', door: '#8a5a3c' },
  [BARN]: { wall: '#a4543f', door: '#e8dcc0' },
};
/** The colours of the trade. Once a house has been painted anew it keeps those. */
export function coat(p: Plan, style: Style): { wall?: string; door?: string; style?: Style } {
  const c = p.paint ? undefined : COATS[p.use];
  if (!c) return {};
  // walls of stone take some of it too, and those around a forge are black with soot
  const k = p.use === SMITHY ? 0.62 : style.name === 'stone' ? 0.45 : 0,
    to = p.use === SMITHY ? '#6b645e' : c.wall,
    dip = (s: string) => blend(s, to, k);
  return {
    ...c,
    style: k ? { ...style, stone: style.stone.map(dip), far: dip(style.far), mortar: dip(style.mortar) } : style,
  };
}

const BRICKS = ['#b9694c', '#c67a58', '#a85c43', '#d08c68', '#bd7352'];
/** How far the tall ones reach over an ordinary chimney */
export const TALLER: Partial<Record<number, number>> = { [BAKERY]: 0.75, [SMITHY]: 0.35 };
/** The chimney of an oven or a forge, in place of an ordinary one. False when the trade has none of its own. */
export function stack(m: Matrix4, p: Plan, x: number, z: number, y0: number, y1: number): boolean {
  const { lod, style } = now,
    h = y1 - y0,
    g = mul(m, T(x, y0, z)),
    r = spot(760);
  if (p.use === BAKERY) {
    // shaped like a bottle, of brick
    const wide = (t: number) => 0.7 - 0.4 * Math.min(1, Math.max(0, (t - 0.3) / 0.5)) ** 0.8;
    if (lod) {
      for (const [a, b] of [
        [0, 0.45],
        [0.45, 0.7],
        [0.7, 1],
      ] as const)
        P(g, 'cyl', 0, (h * (a + b)) / 2, 0, wide(a) * 2, h * (b - a), wide(a) * 2, BRICKS[1]!);
    } else
      for (let y = 0, i = 0; y < h; y += 0.17, i++) {
        const R = wide(y / h),
          n = Math.max(7, Math.round((6.283 * R) / 0.34));
        P(g, 'cyl', 0, y + 0.085, 0, R * 1.86, 0.18, R * 1.86, '#8d5a45');
        for (let k = 0; k < n; k++)
          P(
            mul(g, RY(((k + (i % 2) / 2) / n) * 6.283)),
            'block',
            0,
            y + 0.085,
            R - 0.05,
            (6.283 * R) / n - 0.02,
            0.155,
            0.2,
            any(BRICKS, r),
            0,
            0,
            0,
            0.9 + r() * 0.2,
          );
      }
    P(g, 'cyl', 0, h + 0.04, 0, 0.86, 0.12, 0.86, style.stone[2]!);
    P(g, 'cyl', 0, h * 0.52, 0, wide(0.45) * 2.12, 0.1, wide(0.45) * 2.12, style.stone[2]!);
    P(g, 'cyl', 0, h + 0.2, 0, 0.44, 0.28, 0.44, '#8d5a45');
    return true;
  }
  if (p.use !== SMITHY) return false;
  // square and heavy, open at the top where the fire shows, under a hat of iron
  const k = 1.12,
    body = h - 0.1;
  if (lod) P(g, 'wall', 0, body / 2, 0, k, body, k, style.far);
  else {
    P(g, 'box', 0, body / 2, 0, k - 0.12, body, k - 0.12, style.mortar);
    for (let y = 0, i = 0; y < body - 0.1; y += 0.26, i++)
      for (let s = 0; s < 4; s++)
        for (let j = 0; j < 3; j++)
          P(
            mul(g, RY((s * Math.PI) / 2)),
            'block',
            ((j + (i % 2) * 0.3) / 3 - 0.43 + 0.1) * k,
            y + 0.13,
            k / 2 - 0.1,
            k / 3 + 0.02,
            0.25,
            0.22,
            any(style.stone, r),
            0,
            0,
            0,
            0.88 + r() * 0.2,
          );
  }
  P(g, 'block', 0, body + 0.05, 0, k + 0.18, 0.14, k + 0.18, style.stone[2]!);
  P(g, 'glass', 0, body + 0.27, 0, k * 0.6, 0.3, k * 0.6, 0, 0, 0, 0, BURNS);
  for (const a of [-1, 1])
    for (const b of [-1, 1]) P(g, 'stone', a * k * 0.38, body + 0.33, b * k * 0.38, 0.17, 0.46, 0.17, '#3d3a39');
  P(g, 'cone', 0, body + 0.8, 0, k * 1.5, 0.5, k * 1.5, IRON, 0, Math.PI / 4);
  return true;
}

/** Seen from the ridge: x along it, y up from it */
export function crown(p: Plan, rf: Matrix4, along: number, top: number) {
  const { lod, style } = now,
    r = spot(761),
    // away from the chimney
    e = p.chimney && (p.ridge ? -p.chimney[1] : p.chimney[0]) > 0 ? -1 : 1,
    sag = lod ? 0 : style.sag * Math.min(1.4, along / 3.5),
    ridge = (x: number) => top + p.rise + 0.06 - sag * (1 - ((2 * x) / along) ** 2),
    on = (x: number) => mul(rf, T(x, ridge(x), 0));
  if (p.grade && p.use !== CHAPEL && p.use !== MILL && p.kind !== 'barn' && p.shape !== 'forge') {
    // a house that does well: a golden vane, and over a great one a turret with a light in it
    const g = on(p.wing?.tall ? -e * along * 0.25 : 0);
    let y = 0;
    if (p.grade > 1) {
      P(g, 'box', 0, 0.12, 0, 0.86, 0.6, 0.86, style.wood);
      P(g, 'glass', 0, 0.7, 0, 0.6, 0.62, 0.6, 0, 0, 0, 0, BURNS);
      for (const a of [-1, 1]) for (const b of [-1, 1]) P(g, 'stone', a * 0.33, 0.72, b * 0.33, 0.11, 0.68, 0.11, PALE);
      P(g, 'box', 0, 1.06, 0, 0.94, 0.08, 0.94, PALE);
      P(g, 'cone', 0, 1.42, 0, 1.3, 0.7, 1.3, now.roof[1] ?? now.roof[0]!, 0, Math.PI / 4);
      y = 1.7;
    }
    P(g, 'cyl', 0, y + 0.35, 0, 0.05, 0.8, 0.05, IRON);
    P(g, 'bud', 0, y + 0.4, 0, 0.15, 0.15, 0.15, GOLD);
    P(g, 'box', 0.05, y + 0.62, 0, 0.62, 0.05, 0.04, GOLD);
    P(g, 'cone', 0.42, y + 0.62, 0, 0.2, 0.2, 0.04, GOLD, 0, 0, -Math.PI / 2);
    P(g, 'box', -0.26, y + 0.66, 0, 0.16, 0.2, 0.03, GOLD);
  }
  // those with a shape of their own need no more
  if (p.beside || p.wing?.tall) return;
  if (p.use === PUB) {
    // a great barrel astride the ridge, with a tap and a mug under it
    const x = e * Math.min(along * 0.2, along / 2 - 0.9),
      g = mul(on(x), T(0, 0.52, 0), RZ(Math.PI / 2)),
      R = 0.56;
    for (const q of [-0.42, 0.42]) P(on(x), 'stone', q, -0.02, 0, 0.16, 0.3, 1.25, style.wood);
    if (lod) P(g, 'cyl', 0, 0, 0, R * 2, 1.45, R * 2, '#a8703f');
    else {
      const n = 14;
      for (let k = 0; k < n; k++)
        for (const s of [-1, 0, 1])
          P(
            mul(g, RY((k / n) * 6.283)),
            'stone',
            0,
            s * 0.48,
            R - (s ? 0.07 : 0.03),
            (6.283 * R) / n + 0.01,
            0.5,
            0.08,
            k % 2 ? '#a8703f' : '#b9804b',
            s * 0.16,
          );
      for (const s of [-1, 1]) P(g, 'cyl', 0, s * 0.66, 0, R * 1.75, 0.06, R * 1.75, '#8d5c34');
    }
    for (const y of [-0.58, -0.24, 0.24, 0.58])
      P(
        g,
        'cyl',
        0,
        y,
        0,
        (R + (Math.abs(y) > 0.5 ? 0 : 0.04)) * 2,
        0.075,
        (R + (Math.abs(y) > 0.5 ? 0 : 0.04)) * 2,
        IRON,
      );
    // the tap points out over the end of the house
    P(g, 'cyl', -0.25, -e * 0.85, 0, 0.11, 0.3, 0.11, GOLD);
    P(on(x), 'stone', e * 0.95, 0.36, 0, 0.07, 0.24, 0.07, GOLD);
    return;
  }
  if (p.use === FLORIST) {
    // a little glass house on the ridge
    const x = e * along * 0.16,
      g = mul(on(x), T(0, -0.35, 0)),
      [w, d, h] = [1.55, 1.05, 0.72],
      white = '#f4f0e4';
    P(g, 'box', 0, 0.15, 0, w + 0.12, 0.5, d + 0.12, white);
    for (const s of [-1, 1]) {
      // green inside up to the middle of the panes, with something in bloom against them
      for (const [y, high, c] of [
        [0.4 + h * 0.26, h * 0.52, '#7fa65a'],
        [0.4 + h * 0.76, h * 0.48, '#b4d6c6'],
      ] as const) {
        P(g, 'box', 0, y, (s * d) / 2, w, high, 0.03, c);
        P(g, 'box', (s * w) / 2, y, 0, 0.03, high, d, c);
      }
      if (!lod)
        for (let i = 0; i < 5; i++)
          P(
            g,
            'bud',
            (i / 4 - 0.5) * w * 0.82,
            0.4 + h * (0.42 + (i % 2) * 0.16),
            s * (d / 2 + 0.01),
            0.2,
            0.2,
            0.08,
            i % 2 ? any(BLOOMS, r) : any(GREENS, r),
          );
      P(g, 'box', 0, 0.4 + h + 0.27, s * d * 0.27, w + 0.1, 0.03, d * 0.78, '#a5cdc4', s * 0.72);
      for (const q of [-1, -0.33, 0.33, 1]) {
        P(g, 'box', (q * w) / 2, 0.4 + h / 2, (s * d) / 2, 0.07, h, 0.07, white);
        P(g, 'box', (q * w) / 2, 0.4 + h + 0.28, s * d * 0.27, 0.06, 0.06, d * 0.82, white, s * 0.72);
      }
      P(g, 'box', 0, 0.4 + h, (s * d) / 2, w + 0.16, 0.09, 0.09, white);
      P(g, 'box', (s * w) / 2, 0.4 + h, 0, 0.09, 0.09, d + 0.1, white);
    }
    P(g, 'box', 0, 0.4 + h + 0.6, 0, w + 0.2, 0.1, 0.1, white);
    // flowers all along the rest of the ridge, and hanging down from it
    const n = Math.round(along * (lod ? 2 : 9));
    for (let i = 0; i < n; i++) {
      const u = (r() - 0.5) * along * 0.96,
        s = (0.2 + r() * 0.16) * (lod ? 1.9 : 1),
        side = (r() - 0.5) * 1.1;
      if (Math.abs(u - x) < w / 2) continue;
      P(on(u), 'bud', 0, 0.06 - Math.abs(side) * 0.85, side, s, s * 0.8, s, any(GREENS, r));
      if (r() < 0.75)
        P(on(u), 'bud', 0, 0.17 - Math.abs(side) * 0.85, side * 1.12, s * 0.7, s * 0.6, s * 0.7, any(BLOOMS, r));
    }
    return;
  }
  if (p.use === FISHER) {
    // a boat put up there upside down for the winter, and never taken down again
    const x = e * along * 0.14,
      g = mul(on(x), T(0, 0.02, 0)),
      L = Math.min(2.7, along * 0.62),
      n = lod ? 5 : 11,
      rows = lod ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * 2 - 1,
        wide = 0.62 * Math.sqrt(1 - Math.abs(t) ** 2.6),
        up = 0.62 - Math.abs(t) ** 3 * 0.12;
      for (const s of [-1, 1])
        for (let k = 0; k < rows; k++) {
          const a = ((k + 0.5) / rows) * 1.45;
          P(
            g,
            'stone',
            (t * L) / 2,
            Math.cos(a) * up - 0.02,
            s * Math.sin(a) * wide,
            L / n + 0.03,
            0.07,
            (1.62 / rows) * wide + 0.1,
            k === rows - 1 ? PALE : k % 2 ? '#b9523f' : '#c65f49',
            s * a,
          );
        }
    }
    P(g, 'stone', 0, 0.66, 0, L * 0.98, 0.1, 0.08, DARK);
    for (const s of [-1, 1]) P(g, 'stone', (s * L) / 2 - s * 0.03, 0.34, 0, 0.09, 0.6, 0.1, DARK, 0, 0, s * 0.3);
    // a fish that turns with the wind, on a pole at the end
    const v = mul(on((e * along) / 2 - e * 0.12), T(0, 0, 0));
    P(v, 'trunk', 0, 0.75, 0, 0.1, 1.6, 0.1, WOOD);
    const f = mul(v, T(0, 1.62, 0), RY(0.35));
    P(f, 'bud', 0.05, 0, 0, 1, 0.42, 0.16, '#e2b95c');
    P(f, 'cone', -0.55, 0, 0, 0.5, 0.34, 0.09, '#d39f43', 0, 0, -Math.PI / 2);
    P(f, 'cone', 0.02, 0.24, 0, 0.34, 0.2, 0.06, '#d39f43');
  }
}
const GREENS = ['#6a9440', '#7fa64c', '#5b8438'],
  BLOOMS = ['#e8788a', '#f3c14e', '#f6efe2', '#d65a4a', '#e79ab0', '#b983c9'];

/** The sign of these is large, and hangs from the floor above the door where it is seen down the whole street */
export const BIG = new Set<number>([BAKERY, SMITHY, PUB, FLORIST, FISHER, INN, SHOP, WEAVER, POTTER]);
/** A loop of baked dough as wide as a door */
export function pretzel(g: Matrix4) {
  const n = now.lod ? 12 : 26;
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * 2 - 1,
      a = t * 3.75,
      R = 0.42 - 0.1 * Math.abs(t),
      z = Math.sin(a) * R * 1.15,
      y = Math.cos(a) * -R * 0.95 + (Math.abs(t) > 0.8 ? (Math.abs(t) - 0.8) * -0.6 : 0),
      s = 0.23 - Math.abs(t) * 0.07;
    P(g, 'bud', t * 0.05, y, z, s, s, s * 1.25, i % 2 ? '#b8743a' : '#c4803f');
  }
}
/** What it hangs from. Gives back the frame of its tip. */
export const bracket = (f: Face, u: number, y: number) => {
  P(f.m, 'stone', u, y, 0.55, 0.1, 0.1, 1.15, now.style.wood);
  P(f.m, 'stone', u, y - 0.26, 0.28, 0.08, 0.08, 0.68, now.style.wood, -0.75);
  return mul(f.m, T(u, y, 0.72));
};
