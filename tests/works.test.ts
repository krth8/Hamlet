import { beforeEach, expect, it } from 'vitest';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import type { House } from '../src/core/types';
import { CHAPEL } from '../src/core/uses';
import { clearVillage, st, undo, mark } from '../src/core/village';
import { buildParts, plans, wooden } from '../src/generators/build';
import { look, lookAway } from '../src/world/works';

const step = () => {
  rebuildGround();
  buildParts();
  return look(st, { plan: (h) => plans.get(h.s), wooden, winter: false });
};
const house = (more: Partial<House> = {}): House => ({
  ...{ x: 0, z: 0, w: 4, d: 3.4, a: 0, n: 1, s: 7, c: 0, k: 0, u: 9, y: 0, born: 5 },
  ...more,
});
beforeEach(() => {
  clearVillage();
  startLand(false);
  lookAway();
  step();
});

it('hears what a thing is made of as it is built, changed and taken away', () => {
  st.houses.push(house());
  expect(step()).toEqual([{ how: 'build', x: 0, z: 0, of: ['stone', 'wood', 'clay'] }]);
  expect(step()).toEqual([]);
  st.houses[0]!.w = 6;
  expect(step().map((w) => w.how)).toEqual(['add']);
  // to stone, and it goes up anew
  Object.assign(st.houses[0]!, { k: 1, born: 9 });
  expect(step()).toMatchObject([{ how: 'build', of: ['stone', 'stone', 'clay'] }]);
  mark();
  st.houses = [];
  expect(step()).toMatchObject([{ how: 'remove', of: ['stone', 'stone', 'clay'] }]);
  undo();
  expect(step().map((w) => w.how)).toEqual(['add']);
});
it('knows a chapel by its bell and paths by their kind', () => {
  st.houses.push(house({ u: CHAPEL }));
  expect(step()[0]!.of).toContain('bell');
  const p: [number, number][] = [
    [6, 0],
    [9, 0],
    [12, 1],
  ];
  st.paths.push({ p, s: 1, k: 3, born: 6 });
  expect(step()[0]!.of).toEqual(['wood']);
  st.paths[0]!.p.push([14, 1]);
  expect(step()).toMatchObject([{ how: 'add', x: 14, z: 1 }]);
  st.streams.push({ p: p.map(([x, z]) => [x, z + 9]), s: 2, born: 7 });
  expect(step()[0]!.of).toEqual(['water']);
  st.trees.push([-8, 0, 1, 0.5]);
  expect(step()[0]!.of).toContain('leaves');
});
it('keeps quiet when a whole village appears', () => {
  for (let i = 0; i < 12; i++) st.houses.push(house({ x: (i % 4) * 9 - 14, z: Math.floor(i / 4) * 9 - 9, s: 20 + i }));
  expect(step()).toEqual([]);
  lookAway();
  st.houses = [];
  expect(step()).toEqual([]);
});
