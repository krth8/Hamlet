import { beforeEach, expect, it, vi } from 'vitest';
import { turnDay, unpackDay } from '../src/clock';
import { idOf } from '../src/core/catalog';
import { BASICS } from '../src/core/needs';
import { CHARCOAL, SAWMILL, SMELTER, THEATRE } from '../src/core/trades';
import { JOINER, SHOP } from '../src/core/uses';
import { add, lifeOf, open, openHomes, stepGoods, trips, unpackGoods } from '../src/life/goods';
import type { Store } from '../src/life/goods';
import { outing, venues } from '../src/life/leisure';
import { beings } from '../src/life/life';
import { shortages } from '../src/life/troubles';
import { run } from '../src/state';
import { spot } from '../src/world/roads';
import { raiseTown } from './town';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

let n = 0;
/** Without roads they walk straight over the grass, as long as it is not far */
const store = (use: number, x: number, more: Partial<Store> = {}): Store => ({
  ...{ h: { s: 100 + ++n, x, z: 0 }, use, way: { x, z: 0, node: -1 } },
  ...more,
});
beforeEach(() => {
  unpackGoods('cosy');
  n = 0;
  Object.assign(run, { light: 0, winter: false });
});

it('sells a bit of everything from one and the same shop', () => {
  turnDay('day');
  const shop = store(SHOP, 0),
    houses = Array.from({ length: 6 }, (_, i) => ({
      ...{ s: 1 + i, x: 8 + i, z: 0, adults: 2, kids: 2 },
      way: { x: 8 + i, z: 0, node: -1 },
    }));
  open([shop]);
  openHomes(houses, []);
  const first = new Set<string>();
  for (let i = 0; i < 1800 * 9; i++) {
    for (const g of BASICS.wares.of) add(shop, g, 99);
    const before = trips.length;
    stepGoods(1);
    for (const t of trips.slice(before))
      if (t.kind === 'shop' && i < 1800 && BASICS.wares.of.includes(t.g)) first.add(t.g);
  }
  expect(first.size).toBeGreaterThan(2);
  for (const h of houses)
    expect(
      Object.keys(lifeOf(h.s)!.had).filter((g) => (BASICS.wares.of as string[]).includes(g)).length,
    ).toBeGreaterThan(3);
});
it('sends more at a time to a large workshop, and one at a time where nothing is made of it', () => {
  turnDay('day');
  const most = (use: number, much: number) => {
    unpackGoods('cosy');
    const l = [store(idOf(SAWMILL), 0, { much: 4 }), store(use, 39, { much })];
    open(l);
    let at = 0;
    for (let i = 0; i < 600; i++) {
      add(l[0]!, 'planks', 99);
      stepGoods(1);
      at = Math.max(at, trips.filter((t) => t.to === l[1] && t.g === 'planks').length);
    }
    return at;
  };
  expect(most(JOINER, 1)).toBe(1);
  expect(most(JOINER, 4)).toBeGreaterThan(1);
});
it('says that wood is what is missing, also while there happens to be a little of it', () => {
  turnDay('day');
  const [kiln, melt] = [store(idOf(CHARCOAL), 0), store(idOf(SMELTER), 12)];
  open([kiln, melt]);
  for (let i = 0; i < 900; i++) {
    // now and then an armful comes, and it is soon gone
    trips.length = 0;
    add(kiln, 'wood', i % 150 ? 0 : 2);
    add(melt, 'charcoal', -99);
    add(melt, 'ore', 9);
    stepGoods(1);
  }
  add(kiln, 'wood', 2);
  stepGoods(1);
  expect(shortages().map((o) => o.good)).toEqual(['wood']);
});
it('has people come from all over to see a play, and only from nearby before that', () => {
  turnDay('auto');
  unpackDay();
  raiseTown(30);
  const v = venues.find((o) => o.k === THEATRE)!,
    b = beings.find((o) => o.id.startsWith('p'))!,
    from = spot(v.f.x > 0 ? v.f.x - 75 : v.f.x + 75, v.f.z),
    share = (hour: number) => {
      unpackDay([0, hour]);
      let seen = 0;
      for (let i = 0; i < 400; i++) seen += +v.seats.some((s) => s.way === outing(b, false, from)?.to);
      return seen / 400;
    };
  expect(share(14)).toBe(0);
  expect(share(19)).toBeGreaterThan(0.05);
});
