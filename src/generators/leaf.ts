import type { Matrix4 } from 'three/webgpu';
import { drawbridges, type Drawbridge } from '../world/moat';
import { RX, RY, T, mul } from './kit';
import { F, batches, put, setBorn } from './parts';

/**
 * Drawbridges are the one thing built that is laid out anew while it moves, so they are kept out of the chunks and have a
 * batch to themselves. `ups` is how far up each is, from 0 to 1, and life/doors sees to that.
 */
export const ups = new Map<string, number>();
/** The angle it stands at when it is up */
const UP = 1.49,
  WOOD = ['#a98a68', '#9c7e5e', '#b89a77', '#8f7458'],
  IRON = '#4b545b';
let fresh = false;
/** Whether they have been laid out since the last time this was asked */
export function moved() {
  const was = fresh;
  fresh = false;
  return was;
}
const add = (
  m: Matrix4,
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  c: number,
  color: string,
  rx = 0,
  ry = 0,
  rz = 0,
  shade = 1,
) => {
  F.copy(m);
  put('draw', x, y, z, a, b, c, color, 0, rx, ry, rz, shade);
};
function lay(d: Drawbridge) {
  const up = ups.get(d.id) ?? 0,
    rest = Math.atan2(d.tip - d.y, d.long),
    turn = rest + (UP - rest) * up,
    m = mul(T(d.x, d.y, d.z), RY(d.a)),
    leaf = mul(m, RX(-turn)),
    half = d.wide / 2;
  setBorn(d.born, d.y);
  for (let i = 0, n = Math.round(d.long / 0.25); i < n; i++)
    add(
      leaf,
      ((i * 7) % 3) * 0.012 - 0.012,
      0,
      ((i + 0.5) * d.long) / n,
      d.wide,
      0.09,
      d.long / n - 0.012,
      WOOD[(i * 5) % 4]!,
      0,
      0,
      0,
      0.94 + ((i * 3) % 5) * 0.03,
    );
  for (const x of [-half + 0.14, 0, half - 0.14]) add(leaf, x, -0.11, d.long / 2, 0.15, 0.15, d.long - 0.1, '#6d5440');
  for (const x of [-half + 0.05, half - 0.05]) add(leaf, x, 0.07, d.long / 2, 0.1, 0.07, d.long, WOOD[3]!);
  for (const z of [0.35, d.long - 0.3]) add(leaf, 0, 0.05, z, d.wide + 0.03, 0.03, 0.13, IRON);
  add(m, 0, -0.02, -0.02, d.wide + 0.24, 0.17, 0.17, IRON);
  // the chains go up into the wall
  for (const e of [-1, 1]) {
    const x = e * (half - 0.05),
      far = d.long * 0.84,
      [y, z] = [Math.sin(turn) * far + Math.cos(turn) * 0.1, Math.cos(turn) * far - Math.sin(turn) * 0.1],
      [dy, dz] = [d.high - y, 0.02 - z],
      len = Math.hypot(dy, dz),
      n = Math.max(1, Math.ceil(len / 0.19)),
      at = mul(m, T(x, y, z), RX(Math.atan2(dz, dy)));
    for (let i = 0; i < n; i++) {
      const wide = i % 2;
      add(at, 0, ((i + 0.5) * len) / n, 0, wide ? 0.1 : 0.035, len / n + 0.05, wide ? 0.035 : 0.1, IRON);
    }
    add(leaf, x, 0.1, far, 0.13, 0.12, 0.13, IRON);
    add(m, x, d.high, -0.04, 0.24, 0.24, 0.14, IRON);
  }
}
/** Lays them out as they are now */
export function layLeaves() {
  batches.draw.count = 0;
  for (const d of drawbridges) lay(d);
  setBorn();
  fresh = true;
}
