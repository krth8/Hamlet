import * as T from 'three/webgpu';
import { S } from '../core/grid';
import { clamp } from '../core/math';
import { st } from '../core/village';
import { fire, fires } from '../core/fun';
import { flame } from '../generators/lamp';
import { glow } from '../life/bonfire';
import { calm } from '../state';
import { U } from './stage';
import { type Bit, Break, If, Loop, dot, float, func, int, ivec2, max, min, sqrt, textureLoad, vec3 } from './tsl';

/**
 * Many lights at little cost: the land is split into square cells seen from above, and each cell lists the lamps that
 * reach it. A pixel only looks at the lamps in its own cell, so the price does not grow with the number of lamps.
 */
export const MAX = 256,
  RADIUS = 8,
  CELL = 4,
  SIDE = S / CELL,
  EACH = 8;
const at = new Float32Array(MAX * 4),
  cells = new Float32Array(SIDE * SIDE * EACH);
const tAt = new T.DataTexture(at, MAX, 1, T.RGBAFormat, T.FloatType),
  tCells = new T.DataTexture(cells, (SIDE * EACH) / 4, SIDE, T.RGBAFormat, T.FloatType);
tAt.needsUpdate = tCells.needsUpdate = true;

/** How far each lamp has come up, by seed. The fourth number in `at` */
let bright = new Map<number, number>();
/** Lamps come up one after another when it gets dark, and fade away in the morning. */
export function lightLamps(dt: number) {
  const dark = U.night.value > 0.3;
  let moved = false;
  lights()
    .slice(0, MAX)
    .forEach((l, k) => {
      const was = bright.get(l.s) ?? 0,
        // each takes its own time, between 3 and 7 seconds
        speed = dark ? 1 / (3 + (l.s % 41) / 10) : 0.7,
        b = calm ? +dark : clamp(was + (dark ? dt : -dt) * speed, 0, 1);
      bright.set(l.s, b);
      const shown = b * b * (3 - 2 * b);
      if (Math.abs(at[k * 4 + 3]! - shown) < 1e-6) return;
      at[k * 4 + 3] = shown;
      moved = true;
    });
  if (moved) tAt.needsUpdate = true;
}

/** Everything that gives light: lanterns, campfires and the bonfire at midsummer */
const lights = (): { s: number; at(): [number, number, number] }[] => [
  ...st.lamps.map((l) => ({ s: l.s, at: () => flame(l) })),
  ...fires().map((f) => ({ s: f.s + 0.5, at: () => fire(f) })),
  ...glow(),
];

let last = '';
export function placeLamps() {
  const all = lights().slice(0, MAX);
  if (bright.size > all.length) bright = new Map(all.map((l) => [l.s, bright.get(l.s) ?? 0]));
  const lit = all.map((l) => l.at()),
    now = lit.join();
  if (now === last) return;
  last = now;
  cells.fill(-1);
  const near = new Map<number, [distance: number, lamp: number][]>(),
    c = (v: number) => Math.min(SIDE - 1, Math.max(0, Math.floor(v / CELL + SIDE / 2)));
  lit.forEach(([x, y, z], k) => {
    at.set([x, y, z], k * 4);
    for (let j = c(z - RADIUS); j <= c(z + RADIUS); j++)
      for (let i = c(x - RADIUS); i <= c(x + RADIUS); i++) {
        const gap = (v: number, n: number) => Math.max(0, Math.abs(v - (n + 0.5 - SIDE / 2) * CELL) - CELL / 2),
          d = Math.hypot(gap(x, i), gap(z, j)),
          id = j * SIDE + i;
        if (d >= RADIUS) continue;
        if (!near.has(id)) near.set(id, []);
        near.get(id)!.push([d, k]);
      }
  });
  for (const [id, list] of near)
    list
      .sort((a, b) => a[0] - b[0])
      .slice(0, EACH)
      .forEach(([, k], n) => (cells[id * EACH + n] = k));
  tAt.needsUpdate = tCells.needsUpdate = true;
}

/** Light of the lamps near a place `w` with the normal `n` */
export const lamps: Bit = func('lamps', 'vec3', { w: 'vec3', n: 'vec3' }, (w, n) => {
  const c = w.xz
      .div(CELL)
      .add(SIDE / 2)
      .toVar(),
    s = float(0).toVar();
  If(min(c.x, c.y).greaterThanEqual(0).and(max(c.x, c.y).lessThan(SIDE)), () => {
    const i = ivec2(c).toVar();
    Loop(EACH, ({ i: k }: Bit) => {
      const id = textureLoad(tCells, ivec2(i.x.mul(EACH / 4).add(k.div(4)), i.y))
        .toVar()
        .element(k.mod(4))
        .toVar();
      If(id.lessThan(0), () => void Break());
      const l = textureLoad(tAt, ivec2(int(id), 0)).toVar(),
        d = l.xyz.sub(w).toVar(),
        q = dot(d, d).toVar(),
        a = max(0, q.div(RADIUS * RADIUS).oneMinus()).toVar();
      s.addAssign(
        l.w
          .mul(a)
          .mul(a)
          .div(q.mul(0.35).add(0.5))
          .mul(max(0, dot(n, d).div(sqrt(q)).mul(0.75).add(0.25))),
      );
    });
  });
  return vec3(1, 0.52, 0.19).mul(s);
});
