import { curve } from '../core/curves';
import { H, W, pathAt, samp } from '../core/grid';
import { clamp, pick, rng } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt, Stroke } from '../core/types';
import { st } from '../core/village';
import { frame, put, setBorn, setLeast } from './parts';
import { STONE } from './style';

/** A path that climbs more than this becomes stairs */
export const STEEP = 0.36;
const STEP = 0.1,
  TREADS = ['#cdbfa6', '#bfb19a', '#d6cab2', '#b3a894', '#c4b9a6'],
  PLANKS = ['#a98a68', '#9c7e5e', '#b89a77', '#8f7458'];

/** What a path needs besides paint on the ground: stairs where it is steep, or planks all the way. */
export function path(f: Stroke, far = false) {
  setBorn(f.born);
  if (f.k === 3) return far ? strips(f) : boards(f);
  setLeast(far ? 0.3 : 0);
  stairs(f);
  strew(f);
  setLeast(0);
}

/** Stones kicked to the side lie half buried where the grass begins, some alone and some together */
function strew(f: Stroke) {
  const p = curve(f.p, 0.2),
    most = 1.6 * Math.max(1, f.wide ?? 1),
    r = rng(f.s + 9);
  for (let i = 4; i < p.length - 4; i += 2 + Math.floor(r() * r() * 22)) {
    const [x, z] = p[i]!,
      [u, v] = p[i + 1]!,
      turn = Math.atan2(u - x, v - z),
      e = r() < 0.5 ? -1 : 1,
      size = 0.09 + r() * r() * 0.2;
    // out from the middle until the wear ends
    let d = 0.3;
    const at = (): Pt => [x + Math.cos(turn) * e * d, z - Math.sin(turn) * e * d];
    while (d < most && pathAt(...at()) > 105) d += 0.1;
    const [a, b] = at(),
      y = samp(H, a, b);
    if (d >= most || y < Math.max(0.25, samp(W, a, b) + 0.1) || Math.abs(y - samp(H, x, z)) > 0.35) continue;
    if (st.houses.some((h) => outside(h, a, b) < 0.3)) continue;
    frame(a, y, b, r() * 6);
    put('stone', 0, size * 0.12, 0, size * 1.3, size * 0.8, size, pick(STONE, r), i * 0.01, 0.1, 0, 0.12);
  }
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
    if (g < STEEP || !dry[i]) {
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
    // a few stones of all sizes make a step, none quite level with the next
    const wide = (1.3 + r() * 0.24) * (f.wide ?? 1),
      tall = top - low + 0.22,
      odd = Array.from({ length: Math.round((2 + Math.floor(r() * 3)) * Math.max(1, f.wide ?? 1)) }, () => 0.45 + r()),
      all = odd.reduce((n, v) => n + v, 0);
    let u = -wide / 2;
    for (const v of odd) {
      const w = (v / all) * wide,
        deep = run + 0.1 + r() * 0.16;
      put(
        'block',
        u + w / 2,
        top - tall / 2 + (r() - 0.6) * 0.055,
        (r() - 0.5) * 0.09,
        w - 0.03,
        tall,
        deep,
        pick(TREADS, r),
        wait,
        (r() - 0.5) * 0.05,
        (r() - 0.5) * 0.14,
        (r() - 0.5) * 0.06,
        0.9 + r() * 0.2,
      );
      u += w;
    }
    // loose stones hold the sides
    for (const e of [-1, 1])
      if (r() < 0.5) {
        const s = 0.24 + r() * 0.22;
        put(
          'block',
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
/** The same from afar: single planks would only flicker, so there is one long strip in changing shades */
function strips(f: Stroke) {
  const { p, y } = boardwalk(f),
    k = f.wide ?? 1,
    r = rng(f.s + 5),
    STEP = 3;
  for (let i = 0; i < p.length - 1; i += STEP) {
    const j = Math.min(p.length - 1, i + STEP),
      [x0, z0] = p[i]!,
      [x1, z1] = p[j]!,
      x = (x0 + x1) / 2,
      z = (z0 + z1) / 2,
      long = Math.hypot(x1 - x0, z1 - z0),
      h = (y[i]! + y[j]!) / 2,
      low = samp(H, x, z) - h;
    frame(x, h, z, Math.atan2(x1 - x0, z1 - z0));
    // the gaps between planks make it a little darker
    const tilt = -Math.atan2(y[j]! - y[i]!, long);
    put('box', 0, 0, 0, 1.38 * k, 0.13, long + 0.16, pick(PLANKS, r), 0, tilt, 0, 0, 0.86 + r() * 0.08);
    // its edges are still there when snow lies on it
    for (const e of [-0.68 * k, 0.68 * k]) put('box', e, 0.02, 0, 0.1, 0.2, long + 0.1, '#7d624a', 0, tilt);
    if (low < -0.3 && i % (STEP * 2) === 0)
      for (const e of [-0.62 * k, 0.62 * k]) put('trunk', e, low / 2, 0, 0.14, 0.2 - low, 0.14, '#7d624a');
  }
}
/** Planks on beams */
function boards(f: Stroke) {
  const { p, y } = boardwalk(f),
    k = f.wide ?? 1,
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
      1.3 * k + r() * 0.16,
      0.08,
      0.25,
      pick(PLANKS, r),
      wait,
      tilt,
      (r() - 0.5) * 0.07,
      (r() - 0.5) * 0.03,
      0.92 + r() * 0.16,
    );
    for (const e of [-0.45 * k, 0.45 * k]) put('box', e, -0.06, 0, 0.1, 0.1, 0.3, '#6d5440', wait, tilt);
    if (i % 7 === 3)
      for (const e of [-1, 1]) {
        const g =
          samp(H, p[i]![0] + Math.cos(turn) * e * 0.62 * k, p[i]![1] - Math.sin(turn) * e * 0.62 * k) - y[i]! - 0.2;
        put('trunk', e * 0.62 * k, (g + 0.14) / 2, 0, 0.14, 0.14 - g, 0.14, '#7d624a', wait);
      }
  }
}
