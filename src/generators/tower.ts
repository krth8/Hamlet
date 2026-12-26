import type { Matrix4 } from 'three/webgpu';
import { P, RX, RY, T, any, ground, mul, now, spot } from './kit';
import { UNIT, blocks } from './masonry';
import { LAP } from './roof';

export function drum(
  m: Matrix4,
  R: number,
  y0: number,
  y1: number,
  open: [a: number, y: number, w: number, h: number][],
) {
  const { style, lod } = now;
  if (lod) return P(m, 'drum', 0, (y0 + y1) / 2, 0, R * 2 + 0.14, y1 - y0, R * 2 + 0.14, style.far);
  P(m, 'cyl', 0, (y0 + y1) / 2, 0, R * 2 - 0.02, y1 - y0, R * 2 - 0.02, style.mortar);
  const around = R * 2 * Math.PI,
    loop = Math.max(1, Math.round(around / UNIT / 5)),
    unit = around / loop / 5,
    gaps = open.flatMap(([a, y, w, h]) =>
      // an opening may lie across the place where the pattern meets itself
      [-1, 0, 1].map((k) => ({ u: (a / (2 * Math.PI) + k) * around, y, w: w + 0.1, h: h + 0.1 })),
    );
  for (const { x, y, w, h, r } of blocks(0, around, y0, y1, now.h.s + 3, gaps, { unit, loop })) {
    const g = mul(m, RY(x / R));
    if (y + h / 2 < -0.25 && y + h / 2 < ground(g, 0, R) - 0.1) continue;
    P(
      g,
      'block',
      0,
      y,
      R - 0.03,
      w - 0.03,
      h - 0.035,
      0.14 + r() * 0.13,
      any(style.stone, r),
      (r() - 0.5) * 0.06,
      (r() - 0.5) * 0.06,
      (r() - 0.5) * 0.07,
      0.9 + r() * 0.2,
    );
  }
}
/** A pointed roof that bends out at the bottom, round or with `sides` flat ones */
export function spire(m: Matrix4, R: number, y0: number, rise: number, sides = 0) {
  const { style, lod } = now,
    f = style.flare,
    y = (t: number) => y0 + rise - (rise * (t * (1 + f) - f * t * t)) / 1;
  if (lod) {
    P(m, 'spire', 0, y0 + rise * 0.55, 0, R * (2 - f * 0.6), rise * 0.9, R * (2 - f * 0.6), now.roof[0]!);
    if (f > 0.3) P(m, 'spire', 0, y0 + rise * 0.17, 0, R * 2.06, rise * 0.36, R * 2.06, now.roof[1]!);
    return;
  }
  P(m, 'cone', 0, y0 + rise * 0.46, 0, R * (1.9 - f * 0.7), rise * 0.92, R * (1.9 - f * 0.7), '#5b4231');
  P(m, 'cyl', 0, y0 + 0.02, 0, R * 1.9, 0.08, R * 1.9, '#5b4231');
  const straw = style.thatch === now.plan.color,
    rows = Math.round(Math.hypot(rise, R) / (straw ? 0.45 : 0.3));
  for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows,
      q = R * t,
      a = Math.atan((rise / R) * (1 + f - 2 * f * t)),
      len = R / rows / Math.cos(a),
      // along one flat side, or all the way around
      long = sides ? 2 * q * Math.tan(Math.PI / sides) : q * 6.283,
      n = Math.max(sides ? 1 : 5, Math.round(long / (straw ? 0.6 : 0.3))),
      r = spot(520, i);
    for (let k = 0; k < n * (sides || 1); k++)
      P(
        sides
          ? mul(
              m,
              RY((Math.floor(k / n) / sides) * 6.283),
              T((((k % n) + 0.5) / n - 0.5) * long, y(t), q),
              RX(a - LAP + (r() - 0.5) * 0.07),
            )
          : mul(m, RY(((k + (i % 2) * 0.5) / n) * 6.283), T(0, y(t), q), RX(a - LAP + (r() - 0.5) * 0.07)),
        straw ? 'thatch' : 'tile',
        0,
        0.08 + r() * 0.02,
        (r() - 0.5) * 0.05,
        (long / n) * (straw ? 1.12 : 0.94 + r() * 0.1),
        straw ? 0.2 : 0.07 + r() * 0.03,
        len * (1.42 + r() * 0.14),
        any(now.roof, r),
        0,
        (r() - 0.5) * 0.12,
        0,
        0.92 + r() * 0.16,
      );
  }
}

export function flag(m: Matrix4, y: number) {
  P(m, 'trunk', 0, y + 0.6, 0, 0.08, 1.5, 0.08, now.style.wood);
  P(m, 'box', 0.32, y + 1.12, 0, 0.6, 0.32, 0.03, now.door);
}
