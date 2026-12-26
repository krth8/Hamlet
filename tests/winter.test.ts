import { beforeEach, expect, it } from 'vitest';
import { from, moor } from '../src/core/fun';
import { samp, H, W } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { sculpt } from '../src/core/sculpt';
import { rebuildGround } from '../src/core/terrain';
import { clearVillage, pack, st } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { batches } from '../src/generators/parts';
import { beings, settle, stepLife } from '../src/life/life';
import { isBathing } from '../src/life/bathing';
import { rinks } from '../src/life/leisure';
import { run } from '../src/state';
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
  run.winter = false;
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
it('has open sky all around the map, so that no roof is drawn out over the land beyond it', () => {
  const edge = (ROOFS * CELL) / 2;
  st.houses.push({ x: 0, z: 0, w: 5, d: 4, a: 0.3, n: 2, k: 0, s: 5, c: 0, y: 0 });
  build();
  for (const [x, z] of [
    [edge, 0],
    [-edge, 0],
    [0, edge],
    [0, -edge],
  ] as const) {
    chartRoofs(x, z);
    for (let i = 0; i < ROOFS; i++)
      for (const at of [i, (ROOFS - 1) * ROOFS + i, i * ROOFS, i * ROOFS + ROOFS - 1]) expect(tops[at]).toBe(NONE);
  }
});
it('lets snow through the grass on a roof', () => {
  // the third style has turf as its first colour
  for (let i = 0; i < 6; i++)
    st.houses.push({ x: i * 8 - 20, z: 0, w: 5, d: 4, a: 0.3, n: 2, k: 2, s: 5 + i, c: 0, y: 0 });
  build();
  expect(batches.sward.count).toBeGreaterThan(0);
  chartRoofs(0, 0);
  const all = tops.slice();
  batches.sward.count = 0;
  chartRoofs(0, 0);
  expect(all).toEqual(tops);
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
it('freezes still water for skating near people, and nobody is left on it in spring', () => {
  startLand(false);
  rebuildGround();
  let found = null;
  for (let q = 0; q < 2000 && !found; q++)
    found = moor(Math.cos(q * 2.4) * (4 + q * 0.06), Math.sin(q * 2.4) * (4 + q * 0.06));
  const f = { ...found!, s: 4 };
  const at = (u: number, v: number) => from(f, u, v);
  // room for a rink, whatever the lake is like
  for (let i = 0; i < 40; i++) sculpt(...at(0, 9), 9, 'down', 0, 0.1);
  for (const u of [-6, 0, 6]) {
    const [x, z] = at(u, -8);
    st.houses.push({ ...{ x, z, w: 5, d: 4, a: 0, n: 2, k: 0, c: 0, y: 0 }, s: 900 + u });
  }
  st.paths.push({ p: [at(-9, -4), at(0, -4), at(9, -4)], s: 5 });
  build();
  settle();
  expect(rinks).toHaveLength(0);
  run.winter = true;
  settle();
  expect(rinks.length).toBeGreaterThan(0);
  for (const q of rinks)
    for (let a = 0; a < 6.28; a += 0.4)
      expect(samp(H, q.x + Math.sin(a) * q.r * 0.9, q.z + Math.cos(a) * q.r * 0.9)).toBeLessThan(-0.05);
  let skated = 0,
    lost = 0;
  for (let i = 0; i < 4000; i++) {
    run.time += 0.05;
    stepLife(0.05);
    if (i === 2000) settle();
    for (const b of beings)
      if (b.act === 'skate' && b.v > 1) {
        skated++;
        if (!rinks.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < q.r + 9)) lost++;
      }
  }
  console.log('skated', skated / 20);
  expect(skated / 20).toBeGreaterThan(20);
  expect(lost).toBe(0);
  expect(beings.some((b) => b.look === 'duck' && !b.leaving)).toBe(false);
  run.winter = false;
  settle();
  expect(rinks).toHaveLength(0);
  for (const b of beings)
    if (b.id[0] === 'p' && !b.inside && !isBathing(b))
      expect(samp(H, b.x, b.z)).toBeGreaterThan(samp(W, b.x, b.z) - 0.2);
});
