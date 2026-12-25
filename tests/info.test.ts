import { beforeEach, expect, it, vi } from 'vitest';
import { turnDay, unpackDay } from '../src/clock';
import { idOf } from '../src/core/catalog';
import { SCHOOL, STOREHOUSE } from '../src/core/trades';
import { BAKERY } from '../src/core/uses';
import { st } from '../src/core/village';
import {
  add,
  forgetGoods,
  has,
  homes,
  lifeOf,
  packGoods,
  realm,
  stepGoods,
  stores,
  turnRealm,
  unpackGoods,
  wants,
} from '../src/life/goods';
import { settle } from '../src/life/life';
import { fair, missing, troubles } from '../src/life/troubles';
import { about } from '../src/ui/about';
import { turnSky, turnYear } from '../src/weather';
import { raiseTown } from './town';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));
vi.mock('../src/input/pick', () => ({}));
vi.mock('../src/input/ring', () => ({}));

const pass = (seconds: number) => {
  for (let i = 0; i < seconds; i++) stepGoods(1);
};
beforeEach(() => {
  turnDay('day');
  unpackDay();
  turnYear('summer');
  turnSky('fair');
  unpackGoods('cosy');
});

it('tells about every building, place and field, in signs alone', () => {
  raiseTown(30);
  pass(300);
  for (const mode of ['cosy', 'life'] as const) {
    turnRealm(mode);
    for (const o of [...st.houses, ...st.fun, ...st.yards.filter((y) => (y.k ?? 0) >= 4)]) {
      const html = about(o.s);
      expect(html, String(o.s)).toContain('<svg');
      expect(html).not.toMatch(/undefined|NaN/);
      // nothing to read but numbers
      expect(html.replace(/<[^>]*>/g, '')).toMatch(/^[-\d\s]*$/);
    }
  }
  // what goes in, and what comes out
  const bakery = about(stores.find((s) => s.use === BAKERY)!.h.s);
  for (const word of ['Bakery', 'Flour', 'Bread', 'At work']) expect(bakery).toContain(word);
  const school = st.fun.find((f) => idOf(f.k ?? 0) === idOf(SCHOOL));
  if (school) expect(about(school.s)).toContain('A school');
  expect(about(-12345)).toBe('');
});
it('says what is wrong where it counts, and never in a cosy village', () => {
  raiseTown(30);
  pass(60);
  const s = stores.find((o) => o.use === BAKERY)!,
    empty = () => {
      for (const o of stores) for (const g of [...wants(o), 'flour', 'grain'] as const) add(o, g, -999);
    };
  for (let i = 0; i < 90; i++) {
    empty();
    pass(1);
  }
  expect(has(s, 'flour')).toBeLessThan(0.2);
  expect(troubles()).toEqual([]);
  expect(about(s.h.s)).toContain('missing');
  turnRealm('life');
  expect(troubles().some((t) => t.s === s.h.s)).toBe(true);
  // one at each, and the worst of them first
  const all = troubles();
  expect(new Set(all.map((t) => t.s)).size).toBe(all.length);
  expect(all.map((t) => t.weight)).toEqual(all.map((t) => t.weight).sort((a, b) => b - a));
  const h = homes.find((o) => !o.hut && o.adults)!;
  Object.assign(lifeOf(h.s)!, { going: 30 });
  expect(troubles()[0]).toMatchObject({ s: h.s, kind: 'leaving' });
  // back to a quiet life, where nobody is on their way out
  turnRealm('cosy');
  turnRealm('life');
  expect(troubles().some((t) => t.kind === 'leaving')).toBe(false);
});
it('knows what all of them miss, and what they can be asked to pay', () => {
  raiseTown(30);
  turnRealm('life');
  pass(60);
  const before = fair();
  expect(before).toBeGreaterThan(0.05);
  st.fun = st.fun.filter((f) => idOf(f.k ?? 0) === idOf(STOREHOUSE));
  settle();
  pass(60);
  expect(missing()).toEqual(expect.arrayContaining(['health', 'learning']));
  expect(fair()).toBeLessThan(before);
});
it('keeps nothing until it is known who lives there', () => {
  forgetGoods();
  expect(packGoods()).toBeNull();
  raiseTown(8);
  expect(packGoods()!.lives.length).toBeGreaterThan(0);
  expect(realm.mode).toBe('cosy');
});
