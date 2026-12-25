import { expect, it, vi } from 'vitest';
import { CATALOG, idOf, kindOf, type Good } from '../src/core/catalog';
import { NEED, type Need } from '../src/core/needs';
import { STOP } from '../src/core/trades';
import { makerOf, needsNow, remedies, work } from '../src/life/troubles';
import { raiseTown } from './town';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

it('knows something that can be built for every need and every good', () => {
  for (const need of Object.keys(NEED) as Need[]) {
    const l = remedies(need);
    expect(l.length, need).toBeGreaterThan(0);
    for (const id of l) expect(kindOf(id)?.hidden, `${need} ${id}`).toBeFalsy();
  }
  expect(remedies('travel')).toEqual([idOf(STOP)]);
  const goods = new Set(CATALOG.flatMap((o) => [...(o.uses ?? []), ...(o.of ?? [])])) as Set<Good>;
  for (const g of goods) expect(kindOf(makerOf(g)), g).toBeDefined();
});
it('puts the need that is worst met first, and counts all who work', () => {
  raiseTown(20);
  const l = needsNow().map((o) => (1 - o.met) * o.much);
  expect(l.length).toBeGreaterThan(5);
  expect(l[0]).toBeGreaterThanOrEqual(l[l.length - 1]!);
  const { jobs, staff } = work();
  expect(jobs).toBeGreaterThan(40);
  expect(staff).toBeLessThanOrEqual(jobs);
});
