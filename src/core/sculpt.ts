import type { Pt } from './types';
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
/** What was drawn by hand, without the shaking of it. Both ends stay where they are. */
export function steady(line: readonly Pt[]): Pt[] {
  let out = line.map(([x, z]): Pt => [x, z]);
  for (let n = 0; n < 4; n++)
    out = out.map((p, i, l): Pt => {
      const [a, b] = [l[i - 1], l[i + 1]];
      return a && b ? [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4] : p;
    });
  return out;
}
/** How far beside a slope the land is filled up */
const POCKET = 10;
/**
 * An even way up or down along a line, from the height the land has where it begins to the one it has where it ends. In a
 * meadow the land leans gently to it. In a mountainside it is a ledge, and the wall above and below stays as it is.
 */
export function slope(c: Clay, line: readonly Pt[], width: number) {
  const first = line[0]!,
    last = line.at(-1)!,
    [from, to] = [c.was(...first), c.was(...last)],
    core = width * 0.6,
    steps = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i]![0], p[1] - line[i]![1])),
    all = steps.reduce((a, b) => a + b, 0) || 1,
    /** how steep the land is across a place, as it was */
    steep = ([x, z]: Pt) => {
      const e = Math.max(1.5, width);
      return Math.hypot(c.was(x + e, z) - c.was(x - e, z), c.was(x, z + e) - c.was(x, z - e)) / (2 * e);
    };
  let gone = 0;
  const parts = steps.map((long, i) => {
    const [a, b] = [line[i]!, line[i + 1]!],
      at = gone / all,
      wall = ss(0.5, 1.2, Math.max(steep(a), steep(b)));
    gone += long;
    return { a, u: b[0] - a[0], v: b[1] - a[1], long, at, share: long / all, wall, out: core + mix(16, 3.5, wall) };
  });
  const most = Math.max(core + POCKET, ...parts.map((p) => p.out)),
    [xs, zs] = [line.map((p) => p[0]), line.map((p) => p[1])];
  c.shape(
    [Math.min(...xs) - most, Math.min(...zs) - most, Math.max(...xs) + most, Math.max(...zs) + most],
    (x, z, was) => {
      let [sum, high, much] = [0, 0, 0],
        /** the nearest place on the line: how far off, how high it is there, and how far past an end of it this is */
        [near, past, nx, nz] = [Infinity, 0, 0, 0],
        /** how high the line is by here, evened out between the parts of it so that no steps come of it */
        [close, about] = [0, 0];
      for (const [i, p] of parts.entries()) {
        const [dx, dz] = [x - p.a[0], z - p.a[1]],
          along = (dx * p.u + dz * p.v) / (p.long * p.long || 1),
          k = clamp(along, 0, 1),
          off = Math.hypot(dx - p.u * k, dz - p.v * k);
        if (off > most) continue;
        const t = p.at + p.share * k,
          // gently on and off at both ends
          y = mix(from, to, mix(t, ss(0, 1, t), 0.5));
        if (off < near) {
          [near, nx, nz] = [off, (dx - p.u * k) / (off || 1), (dz - p.v * k) / (off || 1)];
          past = (i === 0 && along < 0) || (i === parts.length - 1 && along > 1) ? Math.abs(along - k) * p.long : 0;
        }
        const pull = 1 / (off * off + 0.05) ** 2;
        close += pull;
        about += pull * y;
        if (off > p.out) continue;
        const // as wide as `core` it is even, and beside it the land leans to it, further out the more there is to it
          bank = clamp(Math.abs(y - was) * mix(1.7, 0.3, p.wall), width * mix(0.5, 0.25, p.wall), p.out - core),
          here = 1 - ss(core, core + bank, off),
          // the nearest part of it decides, and where it comes by twice they part it between them
          w = here * pull;
        sum += w;
        high += w * y;
        much = Math.max(much, here);
      }
      const level = close ? about / close : -Infinity,
        y = sum ? mix(was, high / sum, much) : was;
      if (y >= level || near < core || near > core + POCKET) return y;
      // no ditch is left between a raised way and the mountainside that goes on up beside it, unless there is water in it:
      // the land leans gently from the way to the foot of that
      let top = -Infinity;
      for (let s = core; s <= core + POCKET + 4; s += 1.5)
        top = Math.max(top, c.was(x + nx * (s - near), z + nz * (s - near)));
      const lean = level - (near - core) * 0.25,
        fill =
          ss(-1, 0.5, top - level) *
          (1 - ss(POCKET * 0.6, POCKET, near - core)) *
          (1 - ss(0, 2, past)) *
          ss(0.3, 1, was);
      return mix(y, Math.max(y, lean), fill);
    },
  );
}
