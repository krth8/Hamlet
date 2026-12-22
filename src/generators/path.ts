import { curve } from '../core/curves';
import { H, W, samp } from '../core/grid';
import { clamp, pick, rng } from '../core/math';
import type { Stroke } from '../core/types';
import { frame, put, setBorn } from './parts';
import { STONE } from './style';

const STEP = 0.1,
  TREADS = ['#cdbfa6', '#bfb19a', '#d6cab2', '#b3a894', '#c4b9a6'],
  PLANKS = ['#a98a68', '#9c7e5e', '#b89a77', '#8f7458'];

/** What a path needs besides paint on the ground: stairs where it is steep, or planks all the way. */
export function path(f: Stroke) {
  setBorn(f.born);
  if (f.k === 3) boards(f);
  else stairs(f);
}

/** Stone steps wherever the path climbs too steeply to walk */
function stairs(f: Stroke) {
  const p = curve(f.p, STEP),
    r = rng(f.s + 3),
    h = p.map((q) => samp(H, ...q)),
    dry = p.map((q, i) => samp(W, ...q) < h[i]! - 0.02),
    grade = (i: number) => {
      const a = Math.max(0, i - 4),
        b = Math.min(p.length - 1, i + 4);
      return Math.abs(h[b]! - h[a]!) / Math.max(STEP, (b - a) * STEP);
    };
  for (let i = 0, n = 0; i < p.length - 2;) {
    const g = grade(i);
    if (g < 0.36 || !dry[i]) {
      i++;
      continue;
    }
    // steeper stairs have higher steps
    const riser = clamp(0.1 + 0.13 * g, 0.15, 0.34);
    let j = i + 1;
    while (j < p.length - 1 && Math.abs(h[j]! - h[i]!) < riser && j - i < 7) j++;
    const [x0, z0] = p[i]!,
      [x1, z1] = p[j]!,
      run = Math.hypot(x1 - x0, z1 - z0),
      top = Math.max(h[i]!, h[j]!) + 0.035,
      low = Math.min(h[i]!, h[j]!),
      turn = Math.atan2(x1 - x0, z1 - z0),
      wait = i * STEP * 0.05;
    i = j;
    if (!dry[j]) continue;
    frame((x0 + x1) / 2, 0, (z0 + z1) / 2, turn);
    // two or three stones make a step
    const wide = 1.36 + r() * 0.16,
      parts = r() < 0.55 ? 2 : 3;
    for (let k = 0, u = -wide / 2; k < parts; k++) {
      const w = k === parts - 1 ? wide / 2 - u : (wide / parts) * (0.75 + r() * 0.5),
        deep = run + 0.12 + r() * 0.07,
        tall = top - low + 0.22;
      put(
        'stone',
        u + w / 2,
        top - tall / 2 + (r() - 0.5) * 0.03,
        0,
        w - 0.02,
        tall,
        deep,
        pick(TREADS, r),
        wait,
        0,
        (r() - 0.5) * 0.06,
        (r() - 0.5) * 0.03,
        0.94 + r() * 0.14,
      );
      u += w;
    }
    // loose stones hold the sides
    for (const e of [-1, 1])
      if (r() < 0.5) {
        const s = 0.24 + r() * 0.22;
        put(
          'stone',
          e * (wide / 2 + s * 0.4),
          (top + low) / 2 + s * 0.12,
          (r() - 0.5) * 0.2,
          s,
          s * 0.9,
          s * 1.15,
          pick(STONE, r),
          wait + 0.1,
          0.1,
          r() * 6,
          0.1,
        );
      }
    n++;
  }
}

/** Where a boardwalk goes and how high: level over wet and uneven ground */
export function boardwalk(f: Stroke) {
  const p = curve(f.p, 0.27);
  let y = p.map((q) => Math.max(samp(H, ...q), samp(W, ...q), 0) + 0.12);
  for (let n = 0; n < 6; n++)
    y = y.map((v, i) => Math.max(v, (y[Math.max(0, i - 1)]! + v * 2 + y[Math.min(y.length - 1, i + 1)]!) / 4));
  return { p, y };
}
/** Planks on beams */
function boards(f: Stroke) {
  const { p, y } = boardwalk(f),
    r = rng(f.s + 5);
  for (let i = 0; i < p.length; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(p.length - 1, i + 1),
      turn = Math.atan2(p[b]![0] - p[a]![0], p[b]![1] - p[a]![1]),
      tilt = -Math.atan2(y[b]! - y[a]!, Math.max(0.1, (b - a) * 0.27)),
      wait = i * 0.02;
    frame(p[i]![0], y[i]!, p[i]![1], turn);
    put(
      'stone',
      (r() - 0.5) * 0.1,
      0.02,
      0,
      1.3 + r() * 0.16,
      0.08,
      0.25,
      pick(PLANKS, r),
      wait,
      tilt,
      (r() - 0.5) * 0.07,
      (r() - 0.5) * 0.03,
      0.92 + r() * 0.16,
    );
    for (const e of [-0.45, 0.45]) put('box', e, -0.06, 0, 0.1, 0.1, 0.3, '#6d5440', wait, tilt);
    if (i % 7 === 3)
      for (const e of [-1, 1]) {
        const g = samp(H, p[i]![0] + Math.cos(turn) * e * 0.62, p[i]![1] - Math.sin(turn) * e * 0.62) - y[i]! - 0.2;
        put('trunk', e * 0.62, (g + 0.14) / 2, 0, 0.14, 0.14 - g, 0.14, '#7d624a', wait);
      }
  }
}
