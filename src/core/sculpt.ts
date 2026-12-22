import { B, C, N, S, gx } from './grid';
import { clamp, mix, ss } from './math';

export type SculptMode = 'up' | 'down' | 'flat' | 'soft';

/** Shape the ground under a round brush for `dt` seconds. The shore is always pulled back below the sea. */
export function sculpt(x: number, z: number, radius: number, mode: SculptMode, level: number, dt: number) {
  const i0 = Math.max(1, Math.ceil(gx(x - radius))),
    i1 = Math.min(N - 2, Math.floor(gx(x + radius)));
  const j0 = Math.max(1, Math.ceil(gx(z - radius))),
    j1 = Math.min(N - 2, Math.floor(gx(z + radius)));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const cx = i * C - S / 2,
        cz = j * C - S / 2;
      const d = Math.hypot(cx - x, cz - z) / radius;
      if (d > 1) continue;
      const f = (1 - d * d) ** 2,
        k = j * N + i;
      let v = B[k]!;
      if (mode === 'up') v += 3.2 * dt * f;
      else if (mode === 'down') v -= 3.2 * dt * f;
      else if (mode === 'flat') v += (level - v) * Math.min(1, 8.4 * dt * f);
      else v += ((B[k - 1]! + B[k + 1]! + B[k - N]! + B[k + N]!) / 4 - v) * Math.min(1, 30 * dt) * f;
      B[k] = mix(clamp(v, -3, 11), -2.6, ss(25, 27.5, Math.hypot(cx, cz)));
    }
  }
}
