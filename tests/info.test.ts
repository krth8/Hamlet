import { beforeEach, expect, it, vi } from 'vitest';
import { turnDay, unpackDay } from '../src/clock';
import { CATALOG, idOf } from '../src/core/catalog';
import { SCHOOL, STOREHOUSE } from '../src/core/trades';
import { BAKERY, KEEP } from '../src/core/uses';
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
import { about, signOf } from '../src/ui/about';
import { HERDS, OUTLINES } from '../src/ui/builders';
import { closed, foldAll, folding, openNow, opened, type Panel } from '../src/ui/panels';
import { DOES, PASTURES, a, coins, crowd, listed, short } from '../src/ui/words';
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

it('tells about every building, place and field in a few words', () => {
  raiseTown(30);
  pass(300);
  for (const mode of ['cosy', 'life'] as const) {
    turnRealm(mode);
    for (const o of [...st.houses, ...st.fun, ...st.yards.filter((y) => (y.k ?? 0) >= 4)]) {
      const t = about(o.s)!,
        all = Object.values(t).join(' ');
      expect(t.icon, String(o.s)).toContain('<');
      expect(t.name).toMatch(/^[A-Z]/);
      expect(t.does, t.name).toMatch(/^[A-Z].{8,}/);
      expect(all).not.toMatch(/undefined|NaN/);
    }
  }
  // what goes in, and what comes out
  const bakery = about(stores.find((s) => s.use === BAKERY)!.h.s)!;
  expect(bakery.name).toBe('Bakery');
  expect(bakery.now).toMatch(/bread|flour|road/);
  for (const word of ['Needs', 'Flour', 'Makes', 'Bread']) expect(bakery.more).toContain(word);
  const school = st.fun.find((f) => idOf(f.k ?? 0) === idOf(SCHOOL));
  if (school) expect(about(school.s)!.more).toContain('Learning');
  expect(about(-12345)).toBeNull();
});
it('has a line about everything that can be built, and a short name for the shelf', () => {
  for (const o of CATALOG.filter((q) => q.id && !(q.hidden && q.id === KEEP))) {
    expect(DOES[o.id], signOf(o.id)[0]).toBeTruthy();
    expect(DOES[o.id]!.length).toBeLessThan(46);
    expect(short(signOf(o.id)[0]).length, signOf(o.id)[0]).toBeLessThan(13);
  }
  for (const [name] of [...HERDS, ...OUTLINES]) expect(short(name).length, name).toBeLessThan(13);
  expect(PASTURES).toHaveLength(HERDS.length);
});
it('puts words together as one says them', () => {
  expect(listed(['bread', 'milk', 'cheese'])).toBe('bread, milk and cheese');
  expect(crowd(2, 1)).toBe('2 grown-ups and a child');
  expect(crowd(1, 3)).toBe('1 grown-up and 3 children');
  expect(['Inn', 'Pub', 'Archery'].map(a)).toEqual(['an inn', 'a pub', 'archery']);
  expect(coins(1)).toBe('1 coin');
});
it('has only one panel out at a time', () => {
  const out = new Set<string>(),
    open = (p: Panel) => (out.add(p), opened(p));
  for (const p of ['sheet', 'shelf', 'village', 'dials', 'settings'] as const) {
    folding(p, () => {
      out.delete(p);
      closed(p);
    });
  }
  for (const p of ['sheet', 'village', 'village', 'shelf', 'settings', 'dials', 'sheet'] as const) {
    open(p);
    expect([...out]).toEqual([p]);
    expect(openNow()).toBe(p);
  }
  expect(foldAll('sheet')).toBe(false);
  expect(foldAll()).toBe(true);
  expect(out.size).toBe(0);
  expect(foldAll()).toBe(false);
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
  expect(about(s.h.s)).toMatchObject({ wrong: true, now: expect.stringContaining('flour') as string });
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
