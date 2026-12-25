import { beforeEach, expect, it, vi } from 'vitest';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import type { House, Pt } from '../src/core/types';
import { SHOP } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { dark } from '../src/generators/fittings';
import { out } from '../src/life/being';
import { bedsIn } from '../src/life/census';
import { dueIn, homes, lifeOf, left, packGoods, stores, turnRealm, unpackGoods } from '../src/life/goods';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { troubles } from '../src/life/troubles';
import { about } from '../src/ui/about';
import { run } from '../src/state';
import { turnSky, turnYear } from '../src/weather';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

const pass = (seconds: number, look?: () => void) => {
  for (let i = 0; i < seconds * 10; i++) {
    run.time += 0.1;
    stepLife(0.1);
    look?.();
  }
};
const build = () => {
  rebuildGround();
  buildParts();
  settle();
};
const house = (x: number, z: number, o: Partial<House> = {}): House => ({
  ...{ x, z, w: 6, d: 4.4, a: 0, n: 2, s: 700 + x * 7, c: 0, k: 0, y: 0, u: 9 },
  ...o,
});
const of = (h: House) => beings.filter((b) => b.id.startsWith(`p${h.s}_`) && !b.leaving);

beforeEach(() => {
  forgetChunks();
  clearVillage();
  forgetBeings();
  unpackGoods('cosy');
  startLand(false);
  run.light = 0;
  turnYear('summer');
  turnSky('fair');
  for (const x of [-16, -8, 0]) st.houses.push(house(x, -5));
  st.paths.push({ p: [-34, -12, 0, 12, 34].map((x): Pt => [x, 0]), s: 5 });
  build();
});

it('has everybody at home in a village that is opened, and new families come along the road', () => {
  expect(homes.every((h) => !dueIn(h.s))).toBe(true);
  const h = house(9, -5);
  st.houses.push(h);
  build();
  expect(dueIn(h.s)).toBeGreaterThan(30);
  expect(dark.has(h.s)).toBe(true);
  expect(about(h.s)!.now).toContain('on its way');
  // there is one for each bed, and none of them is there yet
  const all = of(h);
  expect(all.length).toBe(bedsIn(h));
  for (const b of all) expect(Math.hypot(b.x - h.x, b.z - h.z)).toBeGreaterThan(10);
  const seen = new Set<string>();
  let carts = 0;
  pass(dueIn(h.s) + 2, () => {
    for (const b of all) if (out(b) && b.route.length) seen.add(b.id);
    carts = Math.max(carts, beings.filter((b) => b.look === 'cart').length);
  });
  expect(seen.size).toBe(all.length);
  expect(carts).toBeGreaterThan(0);
  expect(dueIn(h.s)).toBe(0);
  pass(1);
  expect(dark.has(h.s)).toBe(false);
  expect(about(h.s)!.now).not.toContain('on its way');
  expect(homes.find((o) => o.s === h.s)!.adults).toBeGreaterThan(0);
  expect(lifeOf(h.s)!.pantry.food).toBeGreaterThan(1);
  // they are the same ones, and they have got there
  expect(of(h)).toEqual(expect.arrayContaining(all));
  for (const b of all) expect(Math.hypot(b.x - h.x, b.z - h.z)).toBeLessThan(16);
});
it('keeps a shop closed until those who run it are there, and does not call that trouble', () => {
  turnRealm('life');
  const h = house(9, -5, { u: SHOP });
  st.houses.push(h);
  build();
  const shop = () => stores.find((s) => s.h.s === h.s)!;
  expect(shop().staff).toBe(0);
  expect(troubles().some((t) => t.s === h.s)).toBe(false);
  expect(about(h.s)).toMatchObject({ wrong: false });
  pass(dueIn(h.s) + 1);
  expect(shop().staff).toBeGreaterThan(0);
});
it('lets others come to a house that was left, and remembers those who are on their way', () => {
  turnRealm('life');
  const h = st.houses[0]!;
  Object.assign(lifeOf(h.s)!, { gone: true });
  settle();
  pass(1);
  let due = 0;
  for (let i = 0; i < 40 && !due; i++) {
    pass(10);
    due = dueIn(h.s);
  }
  expect(due).toBeGreaterThan(0);
  expect(left(h.s)).toBe(false);
  const books = JSON.parse(JSON.stringify(packGoods()));
  forgetBeings();
  unpackGoods('life', books);
  build();
  expect(dueIn(h.s)).toBeGreaterThan(0);
  pass(80);
  expect(dueIn(h.s)).toBe(0);
  expect(of(h).length).toBe(bedsIn(h));
});
