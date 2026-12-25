import { beforeEach, expect, it } from 'vitest';
import { FISHERY, LOGGING, QUARRY } from '../src/core/fun';
import { B, H, N, W, at, opened, samp, touched } from '../src/core/grid';
import { fitAt, tryAt } from '../src/input/things';
import { wraith } from '../src/input/wraith';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import { clearVillage, pack, st } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { has, stores } from '../src/life/goods';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { felled } from '../src/world/felled';
import { wet } from '../src/world/roads';
import { harbour } from '../src/world/waters';
import { run } from '../src/state';
import { turnSky, turnYear } from '../src/weather';

const build = () => {
  rebuildGround();
  buildParts();
  settle();
};
const pass = (seconds: number, look?: () => void) => {
  for (let i = 0; i < seconds * 10; i++) {
    run.time += 0.1;
    stepLife(0.1);
    look?.();
  }
};
const mine = () => beings.filter((b) => b.id[0] === 'j' && !b.leaving),
  PEOPLE = new Set(['cap', 'hat', 'dress', 'smith']),
  crew = () => mine().filter((b) => PEOPLE.has(b.look));
/** the first place a harbour can be */
const shore = () => {
  for (let q = 0; q < 3000; q++) {
    const m = harbour(Math.cos(q * 2.4) * (4 + q * 0.05), Math.sin(q * 2.4) * (4 + q * 0.05));
    if (m) return m;
  }
  throw new Error('no harbour');
};
beforeEach(() => {
  forgetChunks();
  clearVillage();
  forgetBeings();
  run.light = 0;
  run.winter = false;
  turnYear('summer');
  turnSky('fair');
  startLand(false);
  build();
  // what is built next was always there, with everybody at home
  forgetBeings();
});

it('rows out to fish, and home again with the catch', () => {
  st.fun.push({ ...shore(), s: 9, k: FISHERY });
  build();
  let out = 0,
    aground = 0,
    soaked = 0,
    most = 0;
  pass(420, () => {
    for (const b of mine())
      if (b.look === 'boat') {
        if (b.step > 0.5) out++;
        if (samp(W, b.x, b.z) - samp(H, b.x, b.z) < 0.1) aground++;
      }
    for (const b of crew()) if (!b.pose && wet(b.x, b.z)) soaked++;
    most = Math.max(most, has(stores[0]!, 'fish'));
  });
  expect(out).toBeGreaterThan(300);
  expect(aground).toBe(0);
  expect(soaked).toBe(0);
  expect(most).toBeGreaterThan(4);
  // everybody is in when it is dark, and nobody was left on the water
  run.light = 2;
  pass(120);
  expect(crew().every((b) => b.inside && b.here < 0.1)).toBe(true);
});

it('has no harbour on dry land or at a puddle', () => {
  expect(harbour(200, 200)).toBeNull();
});

it('fells trees that grow up again, and always leaves most of them', () => {
  st.trees = Array.from({ length: 12 }, (_, i) => [
    Math.sin(i * 0.52) * (7 + (i % 3) * 2),
    Math.cos(i * 0.52) * (7 + (i % 3) * 2),
    1,
    i % 2 ? 0.2 : 0.85,
  ]);
  st.fun.push({ x: 0, z: 0, a: 0, s: 9, k: LOGGING });
  build();
  const before = JSON.stringify(pack(0).s);
  let gone = 0,
    back = 0,
    wood = 0,
    was = new Set(felled);
  pass(800, () => {
    gone = Math.max(gone, felled.size);
    for (const k of was) if (!felled.has(k)) back++;
    was = new Set(felled);
    wood = Math.max(wood, has(stores[0]!, 'wood'));
  });
  expect(gone).toBeGreaterThan(1);
  expect(gone).toBeLessThan(9);
  expect(back).toBeGreaterThan(0);
  expect(wood).toBeGreaterThan(4);
  // the village is as the player made it
  expect(JSON.stringify(pack(0).s)).toBe(before);
});

it('cuts stone, and lifts it with the crane', () => {
  st.fun.push({ x: 0, z: 0, a: 0, s: 9, k: QUARRY });
  build();
  let lifted = 0,
    barrow = 0;
  pass(400, () => {
    const c = mine().find((b) => b.look === 'hoist')!;
    if (c.step < 5) lifted++;
    if (crew().some((b) => b.kit === 'barrow')) barrow++;
  });
  expect(lifted).toBeGreaterThan(50);
  expect(barrow).toBeGreaterThan(20);
  expect(has(stores[0]!, 'stone')).toBeGreaterThan(4);
  st.fun = [];
  build();
  pass(3);
  expect(mine()).toHaveLength(0);
});

it('says what is missing where something cannot stand, and shows where it can', () => {
  st.trees = [];
  const f = (k: number) => ({ x: 0, z: 0, a: 0, s: 77, k });
  // out on the lawn there is neither a hill, a lake nor a wood
  expect(fitAt(f(LOGGING), 0, 0)).toBe('trees');
  expect(fitAt(f(QUARRY), 0, 0)).toBe('cliff');
  for (let i = 0; i < 6; i++) st.trees.push([6 + i, 5, 1, 0.2]);
  expect(fitAt(f(LOGGING), 0, 0)).toBeNull();
  st.trees = [];
  expect(tryAt(f(QUARRY), 0, 0)).toBe(false);
  expect(wraith!.need).toBe('cliff');
  expect(wraith!.parts.length).toBeGreaterThan(50);
  // nothing of it is built
  expect(st.fun).toHaveLength(0);
  // a hillside in the middle of the lawn
  for (let j = 0, i = 0; i < B.length; i++, j = Math.floor(i / N)) {
    const [x, z] = [at(i % N), at(j)];
    if (Math.abs(x) < 9 && z < -4 && z > -12) B[i] = B[i]! + Math.min(4, (-4 - z) * 1.6);
  }
  for (let t = 0; t < opened.length; t++) if (opened[t]) touched(t);
  rebuildGround();
  const q = f(QUARRY);
  expect(tryAt(q, 0, -3.5)).toBe(true);
  expect(wraith).toBeNull();
  // with its back to the hill
  expect(Math.cos(q.a)).toBeGreaterThan(0.8);
});
