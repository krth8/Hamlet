import { beforeEach, expect, it, vi } from 'vitest';
import type { House } from '../src/core/types';
import { BAKERY, HOME, POTTER, SHOP, WEAVER } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { batches, partNames } from '../src/generators/parts';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

beforeEach(() => {
  clearVillage();
  forgetChunks();
});
const show = (h: Partial<House>) => {
  st.houses = [{ x: 0, z: 0, a: 0.3, w: 5, d: 4, n: 2, s: 5, c: 1, k: 0, y: 0, ...h }];
  forgetChunks();
  buildParts();
  return partNames.map((p) => {
    const b = batches[p];
    for (let i = 0; i < b.count * 16; i++) if (!Number.isFinite(b.matrix[i])) throw new Error(p);
    return b.count;
  });
};
it('gives a shop, a weaver and a potter a look of their own, in every style and size', () => {
  for (const k of [0, 1, 2])
    for (const [w, d, n] of [
      [2.6, 2.4, 1],
      [5, 4, 2],
      [4, 7, 1],
      [9, 6, 3],
    ] as const) {
      const all = [SHOP, WEAVER, POTTER, BAKERY, HOME].map((u) => show({ u, w, d, n, k }).join());
      expect(new Set(all).size).toBe(all.length);
    }
});
