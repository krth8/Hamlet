import * as T from 'three/webgpu';
import { S, groundAt } from '../core/grid';
import { clamp } from '../core/math';
import { st } from '../core/village';
import { fire, fires } from '../core/fun';
import { flame } from '../generators/lamp';
import { glow } from '../life/lights';
import { batches } from '../generators/parts';
import { type Shine, shining } from '../generators/shining';
import { fine } from '../quality';
import { calm } from '../state';
import { U } from './stage';
import {
  type Bit,
  Break,
  If,
  Loop,
  dot,
  float,
  func,
  int,
  ivec2,
  max,
  min,
  mix,
  sqrt,
  step,
  textureLoad,
  vec3,
} from './tsl';

/**
 * Many lights at little cost: the land is split into square cells seen from above, and each cell lists the lamps that
 * reach it. A pixel only looks at the lamps in its own cell, so the price does not grow with the number of lamps.
 */
export const /** street lamps in a village, at most */ MAX = 256,
  RADIUS = 8,
  CELL = 4,
  SIDE = S / CELL;
const /** all that shines, at most */ ROOM = 2048,
  /** lamps in the list of a cell, at most. How many are used follows from how finely the game is drawn. */
  EACH = 16;
/** Two rows: where each is and how bright, and which way it shines, what kind it is and how far it reaches, squared */
const at = new Float32Array(ROOM * 8),
  cells = new Float32Array(SIDE * SIDE * EACH);
const tAt = new T.DataTexture(at, ROOM, 2, T.RGBAFormat, T.FloatType),
  tCells = new T.DataTexture(cells, (SIDE * EACH) / 4, SIDE, T.RGBAFormat, T.FloatType);
tAt.needsUpdate = tCells.needsUpdate = true;

interface Lit extends Shine {
  /** how far it has come up */
  up: number;
}
let all: Lit[] = [],
  /** all of them are as bright as they are to be */
  still = false,
  was = false;
/** Lamps come up one after another when it gets dark, and fade away in the morning. */
export function lightLamps(dt: number) {
  const dark = U.night.value > 0.3;
  // by day nothing is known of windows and the like, so they are found as it gets dark
  if (dark !== was) {
    was = dark;
    still = false;
    if (dark) placeLamps();
  }
  if (still) return;
  still = true;
  all.forEach((l, k) => {
    // each takes its own time, between 1 and 2.4 seconds
    const speed = dark ? 3 / (3 + (l.s % 41) / 10) : 0.7;
    l.up = calm ? +dark : clamp(l.up + (dark ? dt : -dt) * speed, 0, 1);
    if (l.up !== +dark) still = false;
    at[k * 4 + 3] = l.up * l.up * (3 - 2 * l.up) * l.power;
  });
  tAt.needsUpdate = true;
}

/** Everything that gives light: lanterns, campfires, and what is lit for a while. Then all that glows in the buildings. */
function lights(): Shine[] {
  const lone = (s: number, [x, y, z]: [number, number, number]): Shine => ({
      ...{ s, x, y, z, nx: 0, nz: 0, kind: 0, power: 1, reach: RADIUS },
    }),
    known = [
      ...st.lamps.map((l) => lone(l.s, flame(l))),
      ...fires().map((f) => lone(f.s + 0.5, fire(f))),
      ...glow().map((l) => lone(l.s, l.at())),
    ];
  if (!fine.glow || !was) return known.slice(0, ROOM);
  return [
    ...known,
    ...shining(
      batches.glass,
      known.map((l) => [l.x, l.y, l.z]),
    ),
  ].slice(0, ROOM);
}

let last = '';
export function placeLamps() {
  const now = lights(),
    key = fine.lamps + now.map((l) => `${l.x},${l.y},${l.z},${l.power}`).join(';');
  if (key === last) return;
  last = key;
  const before = new Map(all.map((l) => [l.s, l])),
    close = new Map<string, Lit[]>(),
    spot = (v: number) => Math.floor(v);
  for (const l of all) {
    const k = spot(l.x) + ',' + spot(l.z);
    if (!close.has(k)) close.set(k, []);
    close.get(k)!.push(l);
  }
  // a window is a little further out on a house seen from afar, and is still the same one
  const like = (l: Shine) => {
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const o of close.get(spot(l.x) + i + ',' + (spot(l.z) + j)) ?? [])
          if (o.kind === l.kind && Math.hypot(o.x - l.x, o.y - l.y, o.z - l.z) < 0.5) return o;
    return null;
  };
  all = now.map((l) => ({ ...l, up: (before.get(l.s) ?? like(l))?.up ?? 0 }));
  still = false;
  cells.fill(-1);
  const near = new Map<number, [light: number, lamp: number][]>(),
    c = (v: number) => Math.min(SIDE - 1, Math.max(0, Math.floor(v / CELL + SIDE / 2)));
  all.forEach(({ x, y, z, nx, nz, kind, power, reach }, k) => {
    at.set([x, y, z], k * 4);
    at.set([nx, nz, kind, reach * reach], (ROOM + k) * 4);
    const high = Math.max(0, y - groundAt(x, z));
    for (let j = c(z - reach); j <= c(z + reach); j++)
      for (let i = c(x - reach); i <= c(x + reach); i++) {
        const mid = (n: number) => (n + 0.5 - SIDE / 2) * CELL,
          gap = (v: number, n: number) => Math.max(0, Math.abs(v - mid(n)) - CELL / 2),
          d = Math.hypot(gap(x, i), gap(z, j)),
          id = j * SIDE + i;
        if (d >= reach) continue;
        // all of the cell is behind the window
        if ((mid(i) - x) * nx + (mid(j) - z) * nz + (Math.abs(nx) + Math.abs(nz)) * (CELL / 2) < 0) continue;
        if (!near.has(id)) near.set(id, []);
        near.get(id)!.push([(power * (1 - (d / reach) ** 2) ** 2) / ((d * d + high * high) * 0.35 + 0.5), k]);
      }
  });
  for (const [id, list] of near)
    list
      .sort((a, b) => b[0] - a[0])
      .slice(0, fine.lamps)
      .forEach(([, k], n) => (cells[id * EACH + n] = k));
  tAt.needsUpdate = tCells.needsUpdate = true;
}

/** Light of the lamps near a place `w` with the normal `n` */
export const lamps: Bit = func('lamps', 'vec3', { w: 'vec3', n: 'vec3' }, (w, n) => {
  const c = w.xz
      .div(CELL)
      .add(SIDE / 2)
      .toVar(),
    s = vec3(0).toVar();
  If(min(c.x, c.y).greaterThanEqual(0).and(max(c.x, c.y).lessThan(SIDE)), () => {
    const i = ivec2(c).toVar();
    Loop(EACH, ({ i: k }: Bit) => {
      const id = textureLoad(tCells, ivec2(i.x.mul(EACH / 4).add(k.div(4)), i.y))
        .toVar()
        .element(k.mod(4))
        .toVar();
      If(id.lessThan(0), () => void Break());
      const l = textureLoad(tAt, ivec2(int(id), 0)).toVar(),
        o = textureLoad(tAt, ivec2(int(id), 1)).toVar(),
        d = l.xyz.sub(w).toVar(),
        q = dot(d, d).toVar(),
        long = sqrt(q).toVar(),
        a = max(0, q.div(o.w).oneMinus()).toVar(),
        window = step(0.5, o.z).mul(step(o.z, 1.5)).toVar(),
        // a window only shines out from its wall
        out = max(0, dot(o.xy, d.xz).negate().div(long)).mul(1.6);
      s.addAssign(
        mix(mix(vec3(1, 0.52, 0.19), vec3(1, 0.56, 0.23), window), vec3(1, 0.4, 0.1), step(1.5, o.z)).mul(
          l.w
            .mul(a)
            .mul(a)
            .div(q.mul(0.35).add(0.5))
            .mul(max(0, dot(n, d).div(long).mul(0.75).add(0.25)))
            .mul(mix(float(1), out, window)),
        ),
      );
    });
  });
  return s;
});
