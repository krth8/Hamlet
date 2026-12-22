import { pick, rng } from '../core/math';
import type { House } from '../core/types';
import { doorAt, doorDir, windowAt } from './openings';
import { A4, F, frame, put, setBorn } from './parts';
import { FH, ROOF, STONE, STONE_FAR, WOOD } from './style';

export function tower(h: House, lod = 0) {
  const r = rng(h.s),
    roof = ROOF[h.c % 4],
    R = h.r!,
    top = h.n * FH + 1;
  setBorn(h.born);
  let da = h.a;
  const to = doorDir(h);
  if (to) da = Math.atan2(to[0] - h.x, to[1] - h.z);
  frame(h.x, h.y, h.z, da);
  const base = F.clone();
  if (lod) put('drum', 0, top / 2 - 0.3, 0, R * 2 + 0.14, top + 0.6, R * 2 + 0.14, STONE_FAR);
  else put('cyl', 0, top / 2 - 0.4, 0, R * 2 - 0.1, top + 0.8, R * 2 - 0.1, '#8d806c');
  const wins: [number, number][] = [];
  for (let f = 0; f < h.n; f++) for (let k = 0; k < 3; k++) if (f || k) wins.push([k * 2.094 + f * 0.7, f * FH + 1.3]);
  for (let y = -0.6, row = 0; !lod && y < top; y += 0.25, row++) {
    const n = Math.round((R * 6.283) / 0.46);
    for (let k = 0; k < n; k++) {
      const a = ((k + (row % 2) * 0.5 + r() * 0.12) / n) * 6.283,
        da2 = Math.atan2(Math.sin(a), Math.cos(a));
      if (
        (Math.abs(da2) * R < 0.62 && y < 1.4 && y > -0.1) ||
        wins.some(
          ([b, q]) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * R < 0.5 && Math.abs(y + 0.12 - q) < 0.52,
        )
      )
        continue;
      const o = R - 0.02;
      put(
        'stone',
        Math.sin(a) * o,
        y + 0.12,
        Math.cos(a) * o,
        (6.283 * R) / n - 0.03,
        0.23,
        0.18 + r() * 0.08,
        pick(STONE, r),
        0.02 + Math.max(0, y) * 0.14 + r() * 0.1,
        0,
        a,
        0,
        0.9 + r() * 0.2,
      );
    }
  }
  doorAt(R + 0.02, 0.4, lod);
  for (const [a, y] of wins) {
    F.copy(base).multiply(A4.makeRotationY(a));
    windowAt(0, y, R + 0.0, 0.5, 0.72, 0.3 + y * 0.15, r, lod);
  }
  F.copy(base);
  const T0 = 0.2 + top * 0.14,
    n = Math.round((R * 6.283) / 0.4);
  if (lod) put('drum', 0, top + 0.05, 0, R * 2 + 0.5, 0.24, R * 2 + 0.5, STONE_FAR);
  for (let k = 0; !lod && k < n; k++) {
    const a = (k / n) * 6.283;
    put(
      'stone',
      Math.sin(a) * (R + 0.1),
      top + 0.05,
      Math.cos(a) * (R + 0.1),
      0.3,
      0.24,
      0.34,
      STONE[k % 5],
      T0 + k * 0.01,
      0,
      a,
    );
  }
  const rh = R * 2.3,
    rr = R + 0.45;
  if (lod) put('spire', 0, top + 0.2 + rh / 2, 0, rr * 2 + 0.1, rh + 0.1, rr * 2 + 0.1, roof[0]!);
  else put('cone', 0, top + 0.15 + rh / 2, 0, rr * 2 - 0.1, rh, rr * 2 - 0.1, '#6a4431', T0 + 0.1);
  const ang = Math.atan(rh / rr),
    rows = Math.round(Math.hypot(rh, rr) / 0.33);
  for (let i = 0; !lod && i < rows; i++) {
    const t = (i + 0.5) / rows,
      q = rr * (1 - t),
      m = Math.max(4, Math.round((q * 6.283) / 0.33));
    for (let k = 0; k < m; k++) {
      const a = ((k + (i % 2) * 0.5) / m) * 6.283;
      F.copy(base)
        .multiply(A4.makeRotationY(a))
        .multiply(A4.makeTranslation(0, top + 0.15 + rh * t, q))
        .multiply(A4.makeRotationX(ang));
      put(
        'tile',
        0,
        0.05,
        0,
        (6.283 * q) / m - 0.01,
        0.065,
        0.44,
        pick(roof, r),
        T0 + 0.2 + i * 0.05,
        0.1,
        0,
        0,
        0.88 + r() * 0.24,
      );
    }
  }
  F.copy(base);
  put('trunk', 0, top + 0.15 + rh + 0.35, 0, 0.07, 1, 0.07, WOOD, T0 + 0.9);
  put('box', 0.28, top + rh + 0.8, 0, 0.5, 0.28, 0.03, '#f0714f', T0 + 1);
}
