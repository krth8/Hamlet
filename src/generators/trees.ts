import { plot } from '../core/fun';
import { H, W, pathAt, samp } from '../core/grid';
import { pick, rng } from '../core/math';
import { outside } from '../core/terrain';
import { st } from '../core/village';
import type { Tree } from '../core/types';
import { F, put, setBorn } from './parts';
import { TREE } from './style';

/** A tree under water, on a path or where a house is now is not to be seen */
export const stands = ([x, z, size]: Tree) =>
  samp(H, x, z) >= Math.max(0.35, samp(W, x, z) + 0.05) &&
  pathAt(x, z) <= 90 &&
  !st.houses.some((h) => outside(h, x, z) < 0.7 * size) &&
  !st.fun.some((f) => outside(plot(f), x, z) < -0.2);
export function trees(list: Tree[]) {
  F.identity();
  for (const t of list) {
    const [x, z, size, k, b] = t,
      s = size * TREE,
      y = samp(H, x, z);
    if (!stands(t)) continue;
    setBorn(b);
    const r = rng((x * 991 + z * 577) | 0);
    if (k < 0.4) {
      const g = pick(['#56753a', '#637f3e', '#4c6b3c'], r);
      put('trunk', x, y + 0.35 * s, z, 0.26 * s, 1 * s, 0.26 * s, '#6a4a33');
      for (let i = 0; i < 4; i++)
        put(
          'cone',
          x,
          y + (1.1 + i * 0.62) * s,
          z,
          (1.75 - i * 0.38) * s,
          1.15 * s,
          (1.75 - i * 0.38) * s,
          g,
          0.1 + i * 0.09,
          (r() - 0.5) * 0.08,
          r() * 6,
          (r() - 0.5) * 0.08,
          0.85 + i * 0.1,
        );
    } else if (k < 0.8 && r() < 0.24) {
      // a birch: slim, pale and airy
      const g = pick(['#a3b65a', '#b2c066', '#96ac52'], r),
        lean = (r() - 0.5) * 0.12;
      put('trunk', x, y + 1.1 * s, z, 0.17 * s, 2.5 * s, 0.17 * s, '#efe8d8', 0, lean);
      for (let i = 0; i < 4; i++)
        put('trunk', x, y + (0.35 + i * 0.42) * s, z, 0.185 * s, 0.07 * s, 0.185 * s, '#5b5048', 0.02, lean, r() * 6);
      for (let i = 0; i < 5; i++) {
        const a = i * 2.4 + r(),
          out = (i % 2 ? 0.42 : 0.2) * s;
        put(
          'leaf',
          x + Math.cos(a) * out,
          y + (1.5 + i * 0.37) * s,
          z + Math.sin(a) * out,
          (1.05 - i * 0.09) * s,
          0.8 * s,
          (1.05 - i * 0.09) * s,
          g,
          0.1 + i * 0.06,
          0,
          r() * 6,
          0,
          0.9 + r() * 0.2,
        );
      }
    } else if (k < 0.88 || k >= 1) {
      const g =
        k >= 1
          ? pick(['#f0b9c4', '#f6d3d6', '#e9a7b8'], r)
          : k > 0.8
            ? pick(['#e6b06c', '#df9b6c'], r)
            : pick(['#7c9a3f', '#8aa648', '#6b8c42'], r);
      put('trunk', x, y + 0.6 * s, z, 0.3 * s, 1.5 * s, 0.3 * s, '#6f5038', 0, (r() - 0.5) * 0.1);
      put('leaf', x, y + 1.9 * s, z, 1.9 * s, 1.6 * s, 1.9 * s, g, 0.12, 0, r() * 6);
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + r();
        put(
          'leaf',
          x + Math.cos(a) * 0.6 * s,
          y + (1.5 + r() * 0.7) * s,
          z + Math.sin(a) * 0.6 * s,
          1.15 * s,
          1 * s,
          1.15 * s,
          g,
          0.2 + i * 0.07,
          0,
          r() * 6,
          0,
          0.9 + r() * 0.2,
        );
      }
    } else
      for (let i = 0; i < 3; i++)
        put(
          'leaf',
          x + (r() - 0.5) * 0.8 * s,
          y + 0.22 * s,
          z + (r() - 0.5) * 0.8 * s,
          0.95 * s,
          0.75 * s,
          0.95 * s,
          '#6b8f3b',
          i * 0.06,
          0,
          r() * 6,
        );
  }
}
