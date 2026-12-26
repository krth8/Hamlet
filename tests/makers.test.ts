import { beforeEach, describe, expect, it } from 'vitest';
import { idOf, type Good } from '../src/core/catalog';
import {
  APIARY,
  CHANDLER,
  GLASSWORKS,
  HUNTER,
  SHOEMAKER,
  STOREHOUSE,
  TAILOR,
  TANNERY,
  THEATRE,
} from '../src/core/trades';
import { SHOP } from '../src/core/uses';
import { add, forgetGoods, gives, has, open, room, stepGoods, trips, unpackGoods, wants } from '../src/life/goods';
import type { Store } from '../src/life/goods';
import { busy, shiftLeft } from '../src/life/routine';
import { clock, unpackDay } from '../src/clock';
import { run } from '../src/state';

let n = 0;
const store = (use: number): Store => {
  const [x, z] = [(n % 4) * 7, Math.floor(n / 4) * 7];
  return { h: { s: 100 + ++n, x, z }, use, way: { x, z, node: -1 } };
};
/** Those in a small cosy village by day, and where the first of them is */
const village = (...uses: number[]): Store[] => {
  const l = uses.map(store);
  open(l);
  return l;
};
const pass = (seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds; i++) {
    stepGoods(1);
    each?.();
  }
};

beforeEach(() => {
  forgetGoods();
  unpackGoods('cosy');
  n = 0;
  Object.assign(run, { light: 0, winter: false });
});

describe('what comes with something else', () => {
  it('is made by itself, also when there is no more room for the rest', () => {
    const [hut] = village(idOf(HUNTER)) as [Store];
    expect(gives(hut)).toEqual(['meat', 'hides']);
    add(hut, 'meat', 99);
    const was = has(hut, 'hides');
    pass(100);
    expect(has(hut, 'hides')).toBeGreaterThan(was + 1);
    expect(has(hut, 'hides')).toBeLessThanOrEqual(room(hut));
  });
  it('is laid by in a storehouse as well', () => {
    const [store] = village(idOf(STOREHOUSE), idOf(APIARY)) as [Store];
    expect(wants(store).sort()).toEqual(['honey', 'wax']);
  });
});

it.each<[Good, number, number[]]>([
  ['shoes', SHOEMAKER, [HUNTER, TANNERY]],
  ['candles', CHANDLER, [APIARY]],
])('%s come of what is made here, all the way to the shop', (g, last, before) => {
  const shop = village(SHOP, idOf(last), ...before.map(idOf))[0]!,
    far = new Set<Good>();
  expect(wants(shop)).toContain(g);
  let got = 0;
  pass(1500, () => {
    for (const t of trips) if (t.kind === 'import') far.add(t.g);
    got = Math.max(got, has(shop, g));
  });
  expect(got).toBeGreaterThan(3);
  for (const o of ['hides', 'leather', 'wax', g] as Good[]) expect(far, o).not.toContain(o);
});
it('is nothing a shop or a theatre asks for as long as nobody makes it', () => {
  const [shop, stage] = village(SHOP, idOf(THEATRE)) as [Store, Store],
    more: Good[] = ['shoes', 'clothes', 'candles', 'glass'];
  for (const g of more) expect(wants(shop)).not.toContain(g);
  expect(wants(stage)).toEqual([]);
  open([shop, stage, ...[TAILOR, SHOEMAKER, CHANDLER, GLASSWORKS].map((k) => store(idOf(k)))]);
  for (const g of more) expect(wants(shop)).toContain(g);
  // the candles burn down on the stage
  expect(wants(stage)).toEqual(['candles']);
  add(stage, 'candles', 10);
  const was = has(stage, 'candles');
  pass(2);
  expect(has(stage, 'candles')).toBeLessThan(was);
});
it('plays in the evening, when most come and those who work by day have gone home', () => {
  unpackDay([0, 19]);
  expect(clock.hour).toBe(19);
  expect(busy(idOf(THEATRE))).toBeGreaterThan(0.9);
  expect(shiftLeft(5, 'helper', idOf(THEATRE))).toBeGreaterThan(0);
  expect(shiftLeft(5, 'helper', idOf(TANNERY))).toBe(0);
  unpackDay([0, 9]);
});
