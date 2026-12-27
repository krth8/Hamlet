import {
  B,
  C,
  CELLS,
  N,
  SIDE,
  WILD,
  at,
  blocksIn,
  edited,
  gx,
  openTile,
  samp,
  tileOf,
  tileOfBlock,
  tilesNear,
  touched,
} from './grid';
import { clamp, mix, noise, ss } from './math';
import { keep } from './village';

/** The first four are brushes, held to work. A hill and a slope are pulled out, and take their final shape when let go of. */
export type Brush = 'up' | 'down' | 'flat' | 'soft';
export type SculptMode = Brush | 'hill' | 'slope';
/** How high the land can be made, where a mountain is not higher already, and how deep the water */
export const TOP = 45,
  DEEP = -3;
const bounded = (v: number, k: number) => clamp(v, Math.min(DEEP, WILD[k]!), Math.max(TOP, WILD[k]! + 8));

/** The ground from i0, j0 to i1, j1 as it is when all shapes narrower than `reach` cells are smoothed out */
function smooth(i0: number, i1: number, j0: number, j1: number, reach: number): (i: number, j: number) => number {
  // twice the mean of a square, with room around it for both
  const pad = reach * 2,
    w = i1 - i0 + 1 + pad * 2,
    h = j1 - j0 + 1 + pad * 2,
    inside = (v: number) => clamp(v, 0, N - 1);
  let a = new Float32Array(w * h),
    b = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) a[j * w + i] = B[inside(j0 - pad + j) * N + inside(i0 - pad + i)]!;
  /** the mean of `reach` cells to both sides, for many lines of `n` cells that are `step` apart */
  const pass = (n: number, step: number, lines: number, next: number) => {
    for (let l = 0; l < lines; l++) {
      const from = l * next,
        cell = (i: number) => a[from + clamp(i, 0, n - 1) * step]!;
      let sum = 0;
      for (let i = -reach; i <= reach; i++) sum += cell(i);
      for (let i = 0; i < n; i++) {
        b[from + i * step] = sum / (reach * 2 + 1);
        sum += cell(i + reach + 1) - cell(i - reach);
      }
    }
    [a, b] = [b, a];
  };
  for (let k = 0; k < 2; k++) {
    pass(w, 1, h, w);
    pass(h, w, w, 1);
  }
  return (i, j) => a[(j - j0 + pad) * w + i - i0 + pad]!;
}

const pace = (radius: number) => 2.6 + Math.min(radius, 7);
/** How steep a hill is that is raised, for how wide it is, and how much of a knoll may be steeper */
const HEAP = 0.95,
  KNOLL = 1.5;
/**
 * What is raised grows wider when it gets too steep, like a heap of sand, so that it becomes a mountain and no needle.
 * Gives how wide the brush, which was made `radius` wide, is to be from now on.
 */
export function heap(x: number, z: number, radius: number, wide: number, dt: number): number {
  let foot = 0;
  for (let k = 0; k < 8; k++)
    foot += samp(B, x + Math.sin(k * 0.785) * wide * 0.95, z + Math.cos(k * 0.785) * wide * 0.95) / 8;
  const steep = samp(B, x, z) - foot > wide * HEAP + KNOLL;
  return clamp(wide + ((steep ? 1.6 : -1) * pace(wide) * dt) / HEAP, radius, 42);
}
/** Shape the ground under a round brush for `dt` seconds. A wide brush moves more, so that a hill takes as long as a knoll. */
export function sculpt(x: number, z: number, radius: number, mode: Brush, level: number, dt: number) {
  const reach = Math.max(2, Math.round((radius * 0.3) / C));
  if (mode === 'soft') tilesNear(x, z, radius + reach * 2 * C, openTile);
  tilesNear(x, z, radius + C, (t) => {
    openTile(t);
    keep(t);
    edited[t] = 1;
    touched(t);
  });
  const i0 = Math.max(1, Math.ceil(gx(x - radius))),
    i1 = Math.min(N - 2, Math.floor(gx(x + radius)));
  const j0 = Math.max(1, Math.ceil(gx(z - radius))),
    j1 = Math.min(N - 2, Math.floor(gx(z + radius)));
  const lift = pace(radius) * dt,
    rough = mode === 'up' ? 0.75 * ss(5, 14, radius) : 0,
    mean = mode === 'soft' ? smooth(i0, i1, j0, j1, reach) : null;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      let d = Math.hypot(at(i) - x, at(j) - z) / radius;
      // what is raised high gets ribs and hollows, and is not as if turned on a lathe
      if (rough) d *= 1 + (noise(at(i) * 0.13 + 7, at(j) * 0.13 + 70) - 0.35) * rough;
      if (d > 1) continue;
      const f = (1 - d * d) ** 2,
        k = j * N + i;
      let v = B[k]!;
      if (mode === 'up') v += lift * f;
      else if (mode === 'down') v -= lift * f;
      else v += ((mean ? mean(i, j) : level) - v) * (1 - Math.exp(-14 * dt * f));
      B[k] = bounded(v, k);
    }
  }
}

type Box = [x0: number, z0: number, x1: number, z1: number];
/** The ground as it was when this began, to try one shape after another on until it is let go of */
export interface Clay {
  /** how high it was before */
  was(x: number, z: number): number;
  /** Everything inside the box gets the height `to` says, and what was there from the last time is put back */
  shape(box: Box, to: (x: number, z: number, was: number) => number): void;
}
let before: Float32Array | null = null;
export function clay(): Clay {
  const old = (before ??= new Float32Array(N * N)),
    kept = new Set<number>();
  let last: number[] | null = null;
  const take = (t: number) => {
    if (kept.has(t)) return;
    kept.add(t);
    openTile(t);
    keep(t);
    edited[t] = 1;
    const from = Math.floor(t / SIDE) * CELLS * N + (t % SIDE) * CELLS;
    for (let j = 0; j < CELLS; j++) old.set(B.subarray(from + j * N, from + j * N + CELLS), from + j * N);
  };
  return {
    was(x, z) {
      const i = clamp(Math.round(gx(x)), 0, N - 2),
        j = clamp(Math.round(gx(z)), 0, N - 2),
        c = j * N + i;
      return kept.has(tileOf(c)) ? old[c]! : samp(B, x, z);
    },
    shape([x0, z0, x1, z1], to) {
      const low = (v: number) => clamp(Math.ceil(gx(v)), 1, N - 2),
        high = (v: number) => clamp(Math.floor(gx(v)), 1, N - 2),
        now = [low(x0), low(z0), high(x1), high(z1)],
        tiles = new Set<number>();
      blocksIn(x0, z0, x1, z1, (b) => tiles.add(tileOfBlock(b)));
      tiles.forEach(take);
      if (last) {
        const [i0, j0, i1, j1] = last as [number, number, number, number];
        for (let j = j0; j <= j1; j++) B.set(old.subarray(j * N + i0, j * N + i1 + 1), j * N + i0);
      }
      const [i0, j0, i1, j1] = (last = now) as [number, number, number, number];
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const k = j * N + i;
          B[k] = bounded(to(at(i), at(j), old[k]!), k);
        }
      // also those it reached before and no longer does
      kept.forEach(touched);
    },
  };
}
/** How high a hill is for how wide it is: as steep as grass still grows on, and one can walk up */
const RISE = 0.45;
/** A rounded hill on top of what is there, not quite round. Another on top of it makes it higher. */
export function hill(c: Clay, x: number, z: number, radius: number) {
  const r = radius * 1.12;
  c.shape([x - r, z - r, x + r, z + r], (px, pz, was) => {
    const wob = 1 + (noise(px * 0.11 + 40, pz * 0.11) - 0.5) * 0.22,
      d = Math.hypot(px - x, pz - z) / (radius * wob);
    return d < 1 ? was + radius * RISE * (1 - d * d) ** 2 : was;
  });
}
/** An even way up or down from one place to another, which keep the heights they have */
export function slope(
  c: Clay,
  [ax, az]: readonly [number, number],
  [bx, bz]: readonly [number, number],
  width: number,
) {
  const [u, v] = [bx - ax, bz - az],
    long = u * u + v * v || 1,
    [from, to] = [c.was(ax, az), c.was(bx, bz)],
    /** as wide as this it is even, and beside it the land leans down or up to it, further out the more there is to it */
    core = width * 0.6,
    bank = 16,
    out = core + bank;
  c.shape(
    [Math.min(ax, bx) - out, Math.min(az, bz) - out, Math.max(ax, bx) + out, Math.max(az, bz) + out],
    (x, z, was) => {
      const t = clamp(((x - ax) * u + (z - az) * v) / long, 0, 1),
        off = Math.hypot(x - ax - u * t, z - az - v * t);
      if (off > out) return was;
      // gently on and off at both ends
      const y = mix(from, to, mix(t, ss(0, 1, t), 0.5));
      return mix(y, was, ss(core, core + clamp(Math.abs(y - was) * 1.7, width * 0.5, bank), off));
    },
  );
}
