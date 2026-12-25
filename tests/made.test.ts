import { beforeEach, expect, it, vi } from 'vitest';
import { MENU } from '../src/core/catalog';
import { ashore } from '../src/core/fun';
import { rebuildGround } from '../src/core/terrain';
import { startLand } from '../src/core/scenes';
import { WALLED } from '../src/core/made';
import { CAROUSEL, CHARCOAL, SMELTER } from '../src/core/trades';
import type { Fun } from '../src/core/types';
import { clearVillage, pack, st, unpack } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { batches, partNames } from '../src/generators/parts';
import { hasRooms } from '../src/generators/rooms';
import { thingAt } from '../src/input/things';
import { bench, kinds, tool } from '../src/input/tools';
import { shelf } from '../src/ui/builders';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: { t: { value: 0 } } }));
vi.mock('../src/input/camera', () => ({ ct: {}, cs: {} }));

const ALL = Object.values(MENU).flat();
const look = (f: Fun) => {
  st.fun = [f];
  forgetChunks();
  buildParts();
  let sum = 0;
  for (const p of partNames) {
    const b = batches[p];
    for (let i = 0; i < b.count * 16; i++) sum += b.matrix[i]! * ((i % 97) + 1);
  }
  expect(Number.isFinite(sum)).toBe(true);
  return partNames.map((p) => batches[p].count).join() + sum.toFixed(3);
};
beforeEach(() => {
  clearVillage();
  startLand(false);
  rebuildGround();
  delete kinds.house;
});

it('can be chosen for every place that has walls, but for what has to stand a fire', () => {
  expect(ALL.filter((k) => WALLED.has(k)).sort()).toEqual(
    ALL.filter((k) => hasRooms({ k }) && k !== CHARCOAL && k !== SMELTER).sort(),
  );
});
it.each([...WALLED])('looks different in each of them: %i', (k) => {
  const f: Fun = { x: 0, z: 0, a: 0, s: 40 + k, k };
  expect(new Set([0, 1, 2, 3].map((m) => look({ ...f, ...(m ? { m } : {}) }))).size).toBe(4);
});
it('is kept in what is saved, and gone when it becomes something without walls', () => {
  st.fun = [{ x: 0, z: 0, a: 0, s: 5, k: MENU.serve[0]!, m: 2 }];
  const k = MENU.serve.find((o) => WALLED.has(o) && !ashore({ k: o }))!;
  st.fun = [{ x: 0, z: 0, a: 0, s: 5, k, m: 2 }];
  unpack(JSON.parse(JSON.stringify(pack(0))));
  expect(st.fun[0]!.m).toBe(2);
  const f = st.fun[0]!,
    t = thingAt({ x: 0, z: 0, far: 20, sight: { o: { x: 0, y: 40, z: 0.01 }, d: { x: 0, y: -1, z: 0 } } } as never)!;
  expect(t.made!.now()).toBe(2);
  t.made!.set(0);
  expect(f.m).toBeUndefined();
  f.k = CAROUSEL;
  expect(t.made).toBeUndefined();
});
it('is one choice for houses and places on the shelves', () => {
  tool.name = 'craft';
  bench.tab = 'craft';
  kinds.craft = 0;
  expect(shelf('build').made).toHaveLength(4);
  shelf('build').made[3]!.pick();
  expect(kinds.house).toBe(3);
  tool.name = 'house';
  expect(shelf('build').made.findIndex((c) => c.on)).toBe(3);
});
