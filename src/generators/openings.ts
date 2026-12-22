import { curve } from '../core/curves';
import { pick } from '../core/math';
import { outside } from '../core/terrain';
import { st } from '../core/village';
import type { House, Pt, Rand } from '../core/types';
import { put } from './parts';
import { STONE, WOOD } from './style';

export function windowAt(u: number, y: number, o: number, w: number, h: number, dl: number, r: Rand, lod = 0) {
  if (lod) {
    put('box', u, y, o + 0.03, w + 0.16, h + 0.16, 0.18, WOOD, dl);
    put('glass', u, y, o + 0.11, w, h, 0.06, 0, dl);
    if (lod === 1 && r() < 0.5) put('box', u, y - h / 2 + 0.12, o + 0.2, w, 0.18, 0.18, '#7d9a4a', dl);
    return;
  }
  put('glass', u, y, o + 0.01, w, h, 0.08, 0, dl);
  put('box', u, y + h / 2, o + 0.05, w + 0.16, 0.08, 0.12, WOOD, dl);
  put('box', u, y - h / 2, o + 0.08, w + 0.22, 0.08, 0.2, WOOD, dl);
  for (const s of [-1, 1]) put('box', u + (s * w) / 2, y, o + 0.05, 0.08, h, 0.12, WOOD, dl);
  put('box', u, y, o + 0.05, 0.045, h, 0.08, WOOD, dl);
  put('box', u, y + 0.06, o + 0.05, w, 0.045, 0.08, WOOD, dl);
  if (r() < 0.5) {
    const c = pick(['#e8788a', '#f3c14e', '#f0ece0', '#b983c9'], r);
    for (let k = -1; k < 2; k++) {
      put('bud', u + k * w * 0.33, y - h / 2 + 0.1, o + 0.18, 0.26, 0.22, 0.22, '#5f8f3a', dl + 0.2);
      put('bud', u + k * w * 0.33 + 0.03, y - h / 2 + 0.19, o + 0.22, 0.13, 0.12, 0.13, c, dl + 0.3);
    }
  }
}

export function doorAt(o: number, dl: number, lod = 0) {
  if (lod) return put('box', 0, 0.75, o + 0.05, 0.9, 1.5, 0.14, '#3f6a5c', dl);
  put('box', 0, 0.68, o, 0.8, 1.36, 0.12, '#3f6a5c', dl);
  for (const k of [-0.2, 0, 0.2]) put('box', k, 0.68, o + 0.065, 0.03, 1.3, 0.02, '#2c4d43', dl);
  put('box', 0.27, 0.66, o + 0.09, 0.07, 0.07, 0.07, '#e2b34c', dl);
  for (let k = 0; k < 7; k++) {
    const a = (Math.PI * (k + 0.5)) / 7;
    put(
      'stone',
      Math.cos(a) * 0.5,
      1.34 + Math.sin(a) * 0.3,
      o + 0.03,
      0.24,
      0.2,
      0.26,
      STONE[k % 5],
      dl + k * 0.03,
      0,
      0,
      a - Math.PI / 2 + Math.PI / 2,
      1.08,
    );
  }
  put('stone', 0, 0.02, o + 0.28, 1, 0.14, 0.5, STONE[1], dl);
}
/** The nearest path point, which the door should face. */
export function doorDir(h: House): Pt | null {
  let b = 1e9,
    x: Pt | null = null;
  for (const f of st.paths)
    for (const p of curve(f.p, 0.6)) {
      const d = outside(h, ...p);
      if (d < b) {
        b = d;
        x = p;
      }
    }
  return b < 9 ? x : null;
}
