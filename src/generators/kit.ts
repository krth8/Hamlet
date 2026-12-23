import { Matrix4 } from 'three/webgpu';
import { H, samp } from '../core/grid';
import { rng } from '../core/math';
import type { House, Rand } from '../core/types';
import { F, put, type PartName } from './parts';
import { coat } from './marks';
import { body, inside, world, type Plan, type Side } from './plan';
import { STYLES, painted, type Style } from './style';

/** Frames: a house is built from pieces, and each piece only knows its own frame. */
export const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z),
  RX = (a: number) => new Matrix4().makeRotationX(a),
  RY = (a: number) => new Matrix4().makeRotationY(a),
  RZ = (a: number) => new Matrix4().makeRotationZ(a);
export const mul = (a: Matrix4, ...rest: Matrix4[]) => {
  const m = a.clone();
  for (const b of rest) m.multiply(b);
  return m;
};

/** What the building in progress is made of. Set by `begin` and read by every module. */
export const now = {} as {
  style: Style;
  plan: Plan;
  lod: number;
  /** house frame */
  m: Matrix4;
  roof: string[];
  wall: string;
  door: string;
  /** small choices */
  r: Rand;
  h: House;
};
export function begin(whole: House, plan: Plan, lod: number) {
  // its own middle, and not that of all its ground
  const h = body(whole, plan);
  const style = STYLES[plan.style]!,
    r = rng(h.s * 31 + 5);
  Object.assign(now, {
    style,
    plan,
    lod,
    r,
    h,
    m: mul(T(h.x, h.y, h.z), RY(h.a)),
    roof: style.roofs[plan.color]!,
    wall: style.wall[Math.floor(r() * style.wall.length)],
    door: style.doors[Math.floor(r() * style.doors.length)],
  });
  Object.assign(now, plan.paint ? painted(style, h.s, plan.paint) : coat(plan, style));
}
/** Random numbers that belong to one spot, so the rest stays put when a wall grows */
export const spot = (a: number, b = 0) => rng(now.h.s + a * 977 + b * 31);
export const any = <V>(l: readonly V[], r: Rand = now.r): V => l[Math.floor(r() * l.length)]!;

/** Place a part in a frame. Small parts inside a neighbour the house has grown into are left out. */
export function P(
  m: Matrix4,
  t: PartName,
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  c: number,
  color: string | number,
  rx = 0,
  ry = 0,
  rz = 0,
  shade = 1,
) {
  if (now.plan.near.length && Math.max(a, b, c) < 1.3) {
    const e = m.elements,
      px = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!,
      py = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!,
      pz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
    if (now.plan.near.some((n) => inside(n, px, py, pz))) return;
  }
  F.copy(m);
  put(t, x, y, z, a, b, c, color, 0, rx, ry, rz, shade);
}
/** Is a point in a frame clear of the neighbours? */
export const clear = (m: Matrix4, x: number, y: number, z: number) => {
  const e = mul(m, T(x, y, z)).elements;
  return !now.plan.near.some((n) => inside(n, e[12]!, e[13]!, e[14]!));
};
/** Height of the ground above the floor of the house at a point in a frame */
export const ground = (m: Matrix4, x: number, z: number) => {
  const e = m.elements;
  return samp(H, e[0]! * x + e[8]! * z + e[12]!, e[2]! * x + e[10]! * z + e[14]!) - e[13]!;
};
export const groundAt = (u: number, v: number) => samp(H, ...world(now.h, u, v)) - now.h.y;

export interface Face {
  m: Matrix4;
  len: number;
  s: Side;
}
/** The four sides of a box, each seen from outside with z pointing out */
export const faces = (m: Matrix4, w: number, d: number): Face[] =>
  [0, 1, 2, 3].map((s) => ({
    m: mul(m, RY((s * Math.PI) / 2), T(0, 0, (s % 2 ? w : d) / 2)),
    len: s % 2 ? d : w,
    s,
  }));
