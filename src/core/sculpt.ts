import { B, C, N, WILD, at, edited, gx, openTile, tilesNear, touched } from './grid';
import { clamp } from './math';
import { keep } from './village';

export type SculptMode = 'up' | 'down' | 'flat' | 'soft';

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

/** Shape the ground under a round brush for `dt` seconds. A wide brush moves more, so that a hill takes as long as a knoll. */
export function sculpt(x: number, z: number, radius: number, mode: SculptMode, level: number, dt: number) {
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
  const lift = (2.6 + radius) * dt,
    mean = mode === 'soft' ? smooth(i0, i1, j0, j1, reach) : null;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(at(i) - x, at(j) - z) / radius;
      if (d > 1) continue;
      const f = (1 - d * d) ** 2,
        k = j * N + i;
      let v = B[k]!;
      if (mode === 'up') v += lift * f;
      else if (mode === 'down') v -= lift * f;
      else v += ((mean ? mean(i, j) : level) - v) * (1 - Math.exp(-14 * dt * f));
      // mountains may be taller than what can be raised from the lowland
      B[k] = clamp(v, Math.min(-3, WILD[k]!), Math.max(11, WILD[k]! + 8));
    }
  }
}
