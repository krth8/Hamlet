import { beforeEach, expect, it } from 'vitest';
import { cropOf, growthAt, stageOf } from '../src/core/crops';
import { rebuildGround } from '../src/core/terrain';
import type { Pt } from '../src/core/types';
import { clearVillage, st } from '../src/core/village';
import { FIELD, GARDEN, ORCHARD } from '../src/core/yards';
import { buildParts, detailParts, forgetChunks, hasGrown } from '../src/generators/build';
import { batches, partNames } from '../src/generators/parts';
import { run } from '../src/state';

const square = (x: number, z: number, r: number): Pt[] => [
  [x - r, z - r],
  [x + r, z - r],
  [x + r, z + r],
  [x - r, z + r],
  [x - r, z - r + 0.3],
];
beforeEach(() => {
  forgetChunks();
  clearVillage();
  run.year = 1.5;
});
const count = () => Object.fromEntries(partNames.map((k) => [k, batches[k].count]));
/** The tallest of a kind of part */
const top = (k: 'straw' | 'bud') => {
  let most = 0;
  for (let i = 0; i < batches[k].count; i++) most = Math.max(most, batches[k].matrix[i * 16 + 5]!);
  return most;
};

it('lets each thing happen before the next', () => {
  let was = growthAt(0);
  for (let t = 0; t <= 4; t += 0.01) {
    const g = growthAt(t);
    expect(g.sown).toBeLessThanOrEqual(g.tilled);
    expect(g.carried).toBeLessThanOrEqual(g.reaped);
    if (g.reaped) expect(g.ripe).toBe(1);
    if (g.grown > 0.35) expect(g.sown).toBe(1);
    for (const k of ['tilled', 'sown', 'grown', 'ripe', 'reaped', 'carried', 'picked'] as const)
      expect(g[k]).toBeGreaterThanOrEqual(was[k]);
    was = g;
  }
  // all is brought in before the snow, whichever field it is
  for (let s = 0; s < 50; s++) expect(growthAt(stageOf(s, 3)).reaped).toBe(1);
});
it('looks different through the year, in few enough steps', () => {
  st.yards.push({ p: square(0, 0, 6), s: 10, k: FIELD });
  expect(cropOf(10)).toBe('wheat');
  rebuildGround();
  const high = (year: number) => {
    run.year = year;
    buildParts();
    return top('straw');
  };
  const [spring, summer, autumn, winter] = [0.7, 1.7, 2.45, 3.5].map(high) as [number, number, number, number];
  expect(spring).toBeLessThan(summer * 0.5);
  expect(autumn).toBeGreaterThan(summer * 0.8);
  expect(winter).toBeLessThan(0.25);
  let steps = 0;
  hasGrown();
  for (let y = 0; y < 4; y += 0.002) {
    run.year = y;
    if (hasGrown()) steps++;
  }
  expect(steps).toBeGreaterThan(50);
  expect(steps).toBeLessThan(80);
});
it('is the same whether it was built that way or grew', () => {
  st.yards.push(
    { p: square(-12, 0, 5), s: 10, k: FIELD },
    { p: square(0, 0, 5), s: 13, k: FIELD },
    { p: square(12, 0, 5), s: 14, k: GARDEN },
    { p: square(0, 14, 5), s: 15, k: ORCHARD },
  );
  rebuildGround();
  run.year = 0;
  buildParts();
  for (let y = 0; y < 8; y += 0.05) {
    run.year = y % 4;
    detailParts();
  }
  run.year = 2.4;
  detailParts();
  const grew = count(),
    straw = batches.straw.matrix.slice(0, batches.straw.count * 16);
  forgetChunks();
  buildParts();
  expect(count()).toEqual(grew);
  expect(batches.straw.matrix.slice(0, batches.straw.count * 16)).toEqual(straw);
});
it('has an orchard in bloom in spring, with fruit in autumn and bare of both in winter', () => {
  st.yards.push({ p: square(0, 0, 7), s: 10, k: ORCHARD });
  rebuildGround();
  const buds = (year: number) => {
    run.year = year;
    buildParts();
    return batches.bud.count;
  };
  expect(buds(0.4)).toBeGreaterThan(20);
  expect(buds(2.05)).toBeGreaterThan(20);
  expect(buds(2.45)).toBeLessThan(buds(2.05));
  expect(buds(3.5)).toBe(0);
});
