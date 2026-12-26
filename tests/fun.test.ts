import { THEATRE } from '../src/core/trades';
import type { Being } from '../src/life/being';
import { isBathing } from '../src/life/bathing';
import { leaners } from '../src/life/sill';
import { beforeEach, expect, it } from 'vitest';
import { ARCHERY, CAMP, JETTY, MAYPOLE, PICNIC, PLAYGROUND, from, moor, planks } from '../src/core/fun';
import { H, W, samp } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import type { House } from '../src/core/types';
import { clearVillage, pack, st, undo, mark, unpack } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { batches, partNames } from '../src/generators/parts';
import { beings, settle, stepLife, forgetBeings } from '../src/life/life';
import { floorAt } from '../src/world/roads';
import { run } from '../src/state';

/** A theatre pulled in as far as it goes is only a stage */
const SMALL = { w: 4.4, d: 5 };

const build = () => {
  rebuildGround();
  buildParts();
  settle();
};
const house = (x: number, z: number): House => ({
  ...{ x, z, w: 5, d: 4, a: 0, n: 2, s: Math.round(500 + x * 7 + z * 31), c: 0, k: 0, y: 0 },
});
const village = () => {
  for (const x of [-12, -6, 0, 6, 12]) st.houses.push(house(x, -9));
  st.paths.push({
    p: [
      [-18, -5],
      [0, -5],
      [18, -5],
    ],
    s: 5,
  });
};
/** What was done while time went by */
const pass = (seconds: number) => {
  const seen = new Map<string, number>();
  for (let i = 0; i < seconds * 10; i++) {
    run.time += 0.1;
    stepLife(0.1);
    for (const b of beings) if (b.id[0] === 'p' && !b.route.length) seen.set(b.act, (seen.get(b.act) ?? 0) + 0.1);
    for (const b of beings) if (b.id[0] === 'p' && b.act === 'dance') seen.set('dance', (seen.get('dance') ?? 0) + 0.1);
  }
  return seen;
};

beforeEach(() => {
  run.light = 0;
  forgetChunks();
  clearVillage();
  startLand(false);
  build();
  // what is built next was always there, with everybody at home
  forgetBeings();
});

it('builds every kind, and keeps them', () => {
  for (const k of [CAMP, PLAYGROUND, PICNIC, ARCHERY, MAYPOLE, THEATRE]) {
    st.fun = [{ x: 0, z: 0, a: 0.4, s: 3 + k, k, ...(k === THEATRE && SMALL) }];
    const before = partNames.reduce((n, p) => n + batches[p].count, 0);
    build();
    expect(
      partNames.reduce((n, p) => n + batches[p].count, 0),
      String(k),
    ).toBeGreaterThan(before === 0 ? 20 : 0);
  }
  const saved = JSON.parse(JSON.stringify(pack(0)));
  mark();
  st.fun = [];
  undo();
  expect(st.fun).toHaveLength(1);
  clearVillage();
  unpack(saved);
  expect(st.fun[0]!.k).toBe(THEATRE);
  // from before there was any of it
  delete saved.s.fun;
  unpack(saved);
  expect(st.fun).toEqual([]);
});

it('puts jetties out from the shore', () => {
  let found = null;
  for (let q = 0; q < 2000 && !found; q++)
    found = moor(Math.cos(q * 2.4) * (4 + q * 0.06), Math.sin(q * 2.4) * (4 + q * 0.06));
  const f = { ...found!, s: 4, k: JETTY };
  expect(Math.abs(samp(H, f.x, f.z) - Math.max(0, samp(W, f.x, f.z)))).toBeLessThan(0.4);
  st.fun.push(f);
  build();
  const [x, z] = from(f, 0, 3.5);
  expect(samp(H, x, z)).toBeLessThan(0);
  expect(floorAt(x, z)).toBeCloseTo(planks(f), 1);
});

const atWindow = (b: Being) => b.look === 'cat' || leaners().some((l) => l.b === b);
it.each([
  [PLAYGROUND, ['swing', 'sit']],
  [PICNIC, ['lounge']],
  [MAYPOLE, ['dance']],
  [THEATRE, ['sit']],
  [ARCHERY, ['shoot']],
  [CAMP, ['sit']],
])('is used by people for what it is made for: %i', (k, acts) => {
  village();
  st.fun.push({ x: 0, z: 1, a: 0, s: 21, k, ...(k === THEATRE && SMALL) });
  build();
  run.light = k === CAMP ? 1 : 0;
  const seen = pass(900);
  for (const act of acts) expect(seen.get(act) ?? 0, act).toBeGreaterThan(8);
  // moved, and taken away, while they are at it
  st.fun[0]!.x = 2;
  build();
  for (const b of beings) if (b.id[0] === 'p' && !atWindow(b) && !isBathing(b)) expect(b.pose, b.id).toBeUndefined();
  pass(60);
  st.fun = [];
  build();
  // whoever is up on a roof or at a window over by the houses has nothing to do with it
  const by = (b: Being) => Math.hypot(b.x - 2, b.z - 1) < 6;
  expect(beings.some((b) => !/^[cjtyz]/.test(b.id) && !b.leaving && b.pose && by(b))).toBe(false);
});

it('goes for a swim', () => {
  let found = null;
  for (let q = 0; q < 2000 && !found; q++)
    found = moor(Math.cos(q * 2.4) * (4 + q * 0.06), Math.sin(q * 2.4) * (4 + q * 0.06));
  const f = { ...found!, s: 4, k: JETTY };
  st.fun.push(f);
  for (const u of [-6, 0, 6]) st.houses.push(house(...from(f, u, -8)));
  st.paths.push({ p: [from(f, -9, -4), from(f, 0, -4), from(f, 9, -4)], s: 5 });
  build();
  expect(pass(300).get('swim') ?? 0).toBeGreaterThan(8);
  // nobody is left in the water
  st.fun = [];
  build();
  for (const b of beings)
    if (b.id[0] === 'p' && !b.inside && !isBathing(b))
      expect(samp(H, b.x, b.z)).toBeGreaterThan(samp(W, b.x, b.z) - 0.2);
});

it('keeps its swings and flames where they belong, however long it stands', () => {
  st.fun.push({ x: -4, z: 0, a: 0, s: 11, k: CAMP }, { x: 4, z: 0, a: 0, s: 12, k: PLAYGROUND });
  build();
  const things = () => beings.filter((b) => ['swing', 'seesaw', 'blaze'].includes(b.look));
  for (let i = 0; i < 1500; i++) {
    run.time += 0.1;
    stepLife(0.1);
    expect(things().map((b) => !!b.pose)).toEqual([true, true, true, true]);
  }
  for (const b of things()) expect(b.pose!(b, run.time)!.y).toBeGreaterThan(samp(H, b.x, b.z));
});
