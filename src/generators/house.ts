import { pick, rng } from '../core/math';
import { local } from '../core/terrain';
import type { House } from '../core/types';
import { doorAt, doorDir, windowAt } from './openings';
import { A4, F, frame, put, setBorn } from './parts';
import { FH, PLA, ROOF, STONE, STONE_FAR, STRAW, WOOD } from './style';

/** `lod` 0 lays every stone and tile, 1 paints them on flat walls and roofs, 2 keeps only the shape and colours. */
export function house(h: House, lod = 0) {
  const r = rng(h.s),
    roof = ROOF[h.c % 4],
    pl = PLA[h.s % 4],
    w = h.w,
    d = h.d,
    top = h.n * FH;
  setBorn(h.born);
  let ds = 0;
  const to = doorDir(h);
  if (to) {
    const [u, v] = local(h, ...to);
    const a = Math.abs(u) - w / 2,
      b = Math.abs(v) - d / 2;
    ds = b > a ? (v > 0 ? 0 : 2) : u > 0 ? 1 : 3;
  }
  frame(h.x, h.y, h.z, h.a);
  const base = F.clone();
  if (lod) put('wall', 0, FH / 2 - 0.33, 0, w + 0.14, FH + 0.6, d + 0.14, STONE_FAR);
  else put('box', 0, FH / 2 - 0.5, 0, w - 0.1, FH + 1, d - 0.1, '#8d806c');
  if (h.n > 1) put('box', 0, FH + (top - FH) / 2, 0, w + 0.1, top - FH, d + 0.1, pl, 0.3);
  const J = 0.05;
  for (let s = 0; s < 4; s++) {
    const len = s % 2 ? d : w,
      o = (s % 2 ? w : d) / 2;
    F.copy(base).multiply(A4.makeRotationY(([0, 1, 2, -1][s] * Math.PI) / 2));
    const n = Math.max(1, Math.floor(len / 1.55)),
      us = [...Array(n)].map((_, i) => ((i + 0.5) / n) * len - len / 2),
      door = s == ds;
    const g = us.filter((u) => !door || Math.abs(u) > 0.95);
    for (let y = -0.6, row = 0; !lod && y < FH - 0.05; y += 0.245, row++) {
      let u = -len / 2 + (row % 2 ? -0.02 : 0.02);
      while (u < len / 2 - 0.02) {
        let k = 0.32 + r() * 0.3;
        if (len / 2 - u - k < 0.2) k = len / 2 - u + 0.02;
        const c = u + k / 2;
        const hole =
          (door && Math.abs(c) < 0.42 + k / 2 && y < 1.5 && y > -0.1) ||
          g.some((q) => Math.abs(c - q) < 0.3 + k / 2 && Math.abs(y + 0.12 - 1.12) < 0.5);
        if (!hole)
          put(
            'stone',
            c,
            y + 0.12,
            o - 0.02,
            k - 0.03,
            0.225,
            0.16 + r() * 0.07,
            pick(STONE, r),
            0.02 + Math.max(0, y) * 0.22 + r() * 0.1,
            0,
            0,
            (r() - 0.5) * 0.03,
            0.92 + r() * 0.18,
          );
        u += k;
      }
    }
    if (door) doorAt(o + 0.02, 0.35, lod);
    for (const u of g) windowAt(u, 1.12, o + 0.03, 0.56, 0.72, 0.45, r, lod);
    for (let f = 1; f < h.n; f++) {
      const y = f * FH,
        O = o + J,
        dl = 0.35 + f * 0.25;
      put('box', 0, y + 0.07, O + 0.02, len + 0.24, 0.16, 0.14, WOOD, dl);
      if (lod < 2) put('box', 0, y + FH - 0.06, O + 0.02, len + 0.22, 0.13, 0.12, WOOD, dl);
      for (const e of [-1, 1]) put('box', e * (len / 2 + 0.01), y + FH / 2, O + 0.01, 0.15, FH, 0.13, WOOD, dl);
      for (let i = 1; lod < 2 && i < n; i++)
        put('box', (i / n) * len - len / 2, y + FH / 2, O + 0.01, 0.1, FH, 0.1, WOOD, dl);
      if (!lod && len > 2.2)
        for (const e of [-1, 1])
          put('box', e * (len / 2 - 0.3), y + 0.42, O, 0.08, 0.85, 0.08, WOOD, dl, 0, 0, e * 0.75);
      for (const u of us) windowAt(u, y + 1.08, O + 0.01, 0.52, 0.74, dl + 0.15, r, lod);
    }
  }
  F.copy(base);
  const rise = d * 0.56,
    T0 = 0.35 + h.n * 0.25,
    wl = h.n > 1 ? J : 0;
  put('gable', 0, top - 0.02, 0, w + wl * 2 - 0.06, rise * 0.97, d + wl * 2 - 0.06, pl, T0);
  for (const e of lod < 2 ? [-1, 1] : []) {
    const x = e * (w / 2 + wl);
    put('box', x, top + rise * 0.45, 0, 0.1, rise * 0.9, 0.1, WOOD, T0 + 0.1);
    put('box', x, top + rise * 0.36, 0, 0.09, 0.09, d * 0.62, WOOD, T0 + 0.1);
    put('box', x, top + 0.03, 0, 0.12, 0.13, d + 0.1, WOOD, T0 + 0.1);
  }
  const ov = 0.32,
    ang = Math.atan(rise / (d / 2)),
    sl = (d / 2 + ov) / Math.cos(ang),
    L = w + 0.6,
    straw = h.c % 4 === STRAW;
  for (const s of [0, 1]) {
    F.copy(base)
      .multiply(A4.makeTranslation(0, top + rise + 0.03, 0))
      .multiply(A4.makeRotationY(s * Math.PI))
      .multiply(A4.makeRotationX(ang));
    put('box', 0, straw ? 0.06 : 0, sl / 2, L, straw ? 0.2 : 0.07, sl, straw ? '#b58c3a' : '#6a4431', T0 + 0.1);
    for (const e of [-1, 1]) put('box', e * (L / 2), 0.02, sl / 2, 0.09, 0.17, sl + 0.06, WOOD, T0 + 0.15);
    if (lod) {
      put('slab', 0, straw ? 0.14 : 0.06, sl / 2, L, 0.13, sl + 0.08, roof[0]!, T0 + 0.2);
      continue;
    }
    const rows = Math.max(3, Math.round(sl / (straw ? 0.7 : 0.33))),
      cn = Math.max(3, Math.round(L / (straw ? 0.14 : 0.31))),
      q = L / cn;
    for (let i = 0; i < rows; i++)
      for (let k = 0; k < cn; k++)
        put(
          straw ? 'box' : 'tile',
          -L / 2 + (k + 0.5) * q + (straw ? 0 : i % 2 ? 0.04 : -0.04),
          (straw ? 0.17 : 0.085) + r() * 0.02,
          ((i + 0.5) * sl) / rows,
          straw ? q + 0.03 : q - 0.02,
          0.065,
          (sl / rows) * (straw ? 1.12 + r() * 0.22 : 1.3),
          pick(roof, r),
          T0 + 0.2 + (rows - i) * 0.05 + k * 0.008,
          0.13,
          (r() - 0.5) * 0.07,
          0,
          0.88 + r() * 0.24,
        );
  }
  F.copy(base);
  for (let k = 0, n = lod ? 1 : Math.round(L / 0.36); k < n; k++)
    put(
      'tile',
      -L / 2 + ((k + 0.5) * L) / n,
      top + rise + (straw ? 0.2 : 0.11),
      0,
      L / n + 0.02,
      0.13,
      0.27,
      roof[1],
      T0 + 0.6 + k * 0.02,
      0,
      0,
      0,
      0.95,
    );
  const cx = w * 0.28,
    cz = d * 0.18,
    ct = top + rise + 0.75;
  if (lod) put('wall', cx, (top + rise * 0.45 + ct) / 2, cz, 0.61, ct - top - rise * 0.45, 0.61, STONE_FAR);
  for (let y = top + rise * 0.45, i = 0; !lod && y < ct; y += 0.2, i++)
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      put(
        'stone',
        cx + a * 0.15,
        y,
        cz + b * 0.15,
        0.31,
        0.19,
        0.31,
        pick(STONE, r),
        T0 + 0.5 + i * 0.05,
        0,
        (r() - 0.5) * 0.1,
        0,
        0.95,
      );
  put('stone', cx, ct, cz, 0.76, 0.12, 0.76, STONE[2], T0 + 1);
  put('cyl', cx, ct + 0.15, cz, 0.26, 0.26, 0.26, '#b5573d', T0 + 1.1);
}
