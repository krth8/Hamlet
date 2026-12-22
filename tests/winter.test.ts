import { beforeEach, expect, it } from 'vitest';
import { samp, H } from '../src/core/grid';
import { rebuildGround } from '../src/core/terrain';
import { clearVillage, pack, st } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { batches } from '../src/generators/parts';
import { CELL, NONE, ROOFS, chartRoofs, tops } from '../src/world/roofs';
import { sprouts } from '../src/world/nature';

const top = (x: number, z: number) =>
  tops[Math.floor(z / CELL + ROOFS / 2) * ROOFS + Math.floor(x / CELL + ROOFS / 2)]!;
const build = () => {
  rebuildGround();
  buildParts();
};
beforeEach(() => {
  forgetChunks();
  clearVillage();
});

it('knows what is under a roof', () => {
  st.houses.push({ x: 0, z: 0, w: 5, d: 4, a: 0.3, n: 2, k: 0, s: 5, c: 0, y: 0 });
  build();
  chartRoofs(0, 0);
  const ground = samp(H, 0, 0);
  for (const [x, z] of [
    [0, 0],
    [1.5, 1],
    [-1.5, -1],
  ] as const)
    expect(top(x, z)).toBeGreaterThan(ground + 3);
  expect(top(12, 12)).toBe(NONE);
  // the same from another place, and gone with the house
  chartRoofs(4, -6);
  expect(top(-4, 6)).toBeGreaterThan(ground + 3);
  st.houses = [];
  build();
  chartRoofs(0, 0);
  expect(top(0, 0)).toBe(NONE);
});
it('is quick to chart, even for a town', () => {
  for (let i = 0; i < 49; i++)
    st.houses.push({
      x: (i % 7) * 7 - 21,
      z: Math.floor(i / 7) * 7 - 21,
      w: 5,
      d: 4,
      a: 0,
      n: 2,
      k: i % 3,
      s: 50 + i,
      c: 0,
      y: 0,
    });
  build();
  chartRoofs(0, 0);
  const t = performance.now();
  chartRoofs(0, 0);
  const took = performance.now() - t;
  console.log(
    'chart',
    took.toFixed(1),
    'ms,',
    Object.values(batches).reduce((n, b) => n + b.count, 0),
    'parts',
  );
  expect(took).toBeLessThan(200);
});
it('is saved with the village', () => {
  expect(pack(0).n).toBeUndefined();
  expect(pack(0, true).n).toBe(true);
});
it('has few ferns', () => {
  build();
  const all = sprouts(0, 0, 100);
  expect(all.filter((s) => s.kind === 'fern').length).toBeLessThan(all.length / 12);
});
