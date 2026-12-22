import { B, C, N, WILD, at, edited, gx, openTile, tilesNear, touched } from './grid';
import { clamp } from './math';
import { keep } from './village';

export type SculptMode = 'up' | 'down' | 'flat' | 'soft';

/** Shape the ground under a round brush for `dt` seconds. */
export function sculpt(x: number, z: number, radius: number, mode: SculptMode, level: number, dt: number) {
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
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(at(i) - x, at(j) - z) / radius;
      if (d > 1) continue;
      const f = (1 - d * d) ** 2,
        k = j * N + i;
      let v = B[k]!;
      if (mode === 'up') v += 3.2 * dt * f;
      else if (mode === 'down') v -= 3.2 * dt * f;
      else if (mode === 'flat') v += (level - v) * Math.min(1, 8.4 * dt * f);
      else v += ((B[k - 1]! + B[k + 1]! + B[k - N]! + B[k + N]!) / 4 - v) * Math.min(1, 30 * dt) * f;
      // mountains may be taller than what can be raised from the lowland
      B[k] = clamp(v, Math.min(-3, WILD[k]!), Math.max(11, WILD[k]! + 8));
    }
  }
}
