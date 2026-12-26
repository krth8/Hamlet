import { beforeEach, describe, expect, it, vi } from 'vitest';
import { turnDay, stepDay, unpackDay } from '../src/clock';
import { BAKERY, HOME, PUB, SHOP } from '../src/core/uses';
import { st } from '../src/core/village';
import { ARCHERY, PLAYGROUND } from '../src/core/fun';
import { CAROUSEL, MARKET, SCHOOL, SKITTLES } from '../src/core/trades';
import { buildParts } from '../src/generators/build';
import { out } from '../src/life/being';
import {
  forgetGoods,
  has,
  homes,
  left,
  lifeOf,
  mood,
  packGoods,
  people,
  realm,
  stateOf,
  stepGoods,
  stores,
  trips,
  unpackGoods,
  wantsOf,
} from '../src/life/goods';
import { venues } from '../src/life/leisure';
import { beings, settle, stepLife } from '../src/life/life';
import { homeOf, isChild, residents } from '../src/life/people';
import { run } from '../src/state';
import { turnSky, turnYear } from '../src/weather';
import { raiseTown } from './town';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

/** Everybody walks about */
const live = async (seconds: number, look?: () => void) => {
    for (let i = 0; i < seconds * 10; i++) {
      // vitest wants to hear from it now and then, also on a slow machine
      if (i % 1000 === 999) await new Promise((done) => setTimeout(done, 0));
      run.time += 0.1;
      stepDay(0.1);
      stepLife(0.1);
      if (i % 10 === 0) look?.();
    }
  },
  /** only the books are kept, and nobody has to be seen */
  count = (seconds: number, look?: () => void) => {
    for (let i = 0; i < seconds; i++) {
      stepDay(1);
      stepGoods(1);
      look?.();
    }
  },
  DAY = 1800,
  met = (need: 'food' | 'heat' | 'drink' | 'wares') =>
    homes.reduce((n, h) => n + (lifeOf(h.s)!.met[need] ?? 0), 0) / homes.length;
beforeEach(() => {
  turnDay('auto');
  unpackDay();
  turnYear('summer');
  turnSky('fair');
  unpackGoods('cosy');
});

describe('a town', () => {
  it('goes by itself: people work, shop, carry and play, and are in at night', async () => {
    raiseTown(40);
    const day = { kids: 0, grown: 0, kinds: new Map<number, Set<boolean>>() },
      night = { out: 0, kids: 0, all: 0 },
      shown = new Set<number>(),
      kits = new Set<string>();
    await live(1500, () => {
      for (const t of trips) if (t.shown) shown.add(t.id);
      const about = new Map(residents().map((b) => [b.id, b]));
      for (const b of beings) if (b.kit && b.route.length) kits.add(b.kit);
      for (const v of venues)
        for (const s of v.seats) {
          const b = s.on && about.get(s.on.id);
          if (b) day.kinds.set(v.k, (day.kinds.get(v.k) ?? new Set()).add(isChild(b)));
        }
      if (run.light !== 2) return;
      const late = [...about.values()];
      night.all += late.length;
      night.out += late.filter(out).length;
    });
    // children are in, once it has been dark for a while
    for (const b of residents()) if (isChild(b) && out(b)) night.kids++;
    expect(shown.size).toBeGreaterThan(60);
    expect([...kits]).toEqual(expect.arrayContaining(['basket', 'barrow', 'timber']));
    expect(night.out / night.all).toBeLessThan(0.3);
    expect(run.light).toBe(2);
    expect(night.kids).toBe(0);
    // toys are for children, and the rest is for everybody
    expect([...(day.kinds.get(PLAYGROUND) ?? [])]).toEqual([true]);
    expect(new Set([CAROUSEL, MARKET].flatMap((k) => [...(day.kinds.get(k) ?? [])])).size).toBe(2);
    expect(venues.filter((v) => [ARCHERY, SKITTLES].includes(v.k)).every((v) => v.seats.some((s) => !s.who))).toBe(
      true,
    );
    expect([...(day.kinds.get(SCHOOL) ?? [])]).toEqual([true]);
    // and there is enough of everything
    for (const n of ['food', 'heat', 'drink', 'wares'] as const) expect(met(n), n).toBeGreaterThan(0.6);
  });
  it('comes to the same every time, and goes on from where it was', () => {
    raiseTown(20);
    count(1300);
    const a = JSON.stringify(packGoods());
    raiseTown(20);
    unpackDay();
    count(1300);
    expect(JSON.stringify(packGoods())).toBe(a);
    const kept = JSON.parse(a),
      bread = stores.filter((s) => s.use === SHOP).map((s) => Math.round(has(s, 'bread') * 100) / 100);
    forgetGoods();
    unpackGoods('life', kept);
    settle();
    buildParts();
    raiseTownAgain();
    expect(stores.filter((s) => s.use === SHOP).map((s) => has(s, 'bread'))).toEqual(bread);
    expect(realm.mode).toBe('life');
  });
  /** The same village, with the books that were just opened */
  const raiseTownAgain = () => {
    st.houses[0]!.c = 1;
    settle();
  };
  it('gets through a winter, and through days that stand still', () => {
    raiseTown(30);
    turnYear('winter');
    count(DAY * 2);
    expect(met('food')).toBeGreaterThan(0.6);
    turnDay('night');
    count(DAY);
    expect(met('food')).toBeGreaterThan(0.6);
  });
  it('loses people when too much is asked of them, but never the last, and they come back', async () => {
    raiseTown(12);
    unpackGoods('life');
    st.houses[0]!.c = 1;
    settle();
    const n = people();
    realm.tax = 0.1;
    count(DAY);
    expect(mood()).toBeGreaterThan(0.6);
    expect(people()).toBe(n);
    realm.tax = 0.4;
    st.fun = [];
    st.yards = [];
    buildParts();
    settle();
    realm.purse = 0;
    count(DAY * 9);
    expect(people()).toBeLessThan(n);
    expect(homes.filter((h) => !left(h.s)).length).toBeGreaterThanOrEqual(3);
    // nobody is seen in a house that they have left
    settle();
    await live(3);
    for (const b of residents()) expect(left(homeOf(b)!.h!.s)).toBe(false);
    const few = people();
    raiseTown(12);
    realm.tax = 0.05;
    count(DAY * 3);
    expect(people()).toBeGreaterThan(few);
  });
  it('does not have the last few move in and out all the time', () => {
    raiseTown(12);
    unpackGoods('life');
    st.fun = [];
    st.yards = [];
    st.houses = st.houses.filter((h) => h.u === HOME);
    buildParts();
    settle();
    realm.purse = 0;
    realm.tax = 0.4;
    count(DAY * 9);
    const lives = () => homes.filter((h) => !left(h.s)).length,
      n = lives();
    expect(n).toBeLessThan(12);
    let turns = 0,
      was = n;
    count(DAY * 2, () => {
      if (lives() !== was) turns++;
      was = lives();
    });
    expect(turns).toBeLessThanOrEqual(Math.max(0, n - 3));
  });
  it('gets goods in by the door where the back of the house cannot be reached', () => {
    raiseTown(6);
    // three in a row with hardly a gap, so that the tables of the pub stand behind it, and houses at the back
    const [x, z] = [30, 40],
      house = (dx: number, dz: number, u: number, a = 0) =>
        ({ x: x + dx, z: z + dz, w: 5, d: 4.4, a, n: 2, s: 9000 + dx * 10 + dz, c: 0, k: 0, y: 0, u }) as const;
    st.houses.push(house(-7, 0, 9), house(0, 0, PUB), house(7, 0, 9));
    st.paths.push({ p: Array.from({ length: 21 }, (_, i) => [x - 20 + i * 2, z + 4.8]), s: 9999 });
    st.houses.push(house(-10, -9, 9), house(-3, -9, 9), house(3, -9, 9), house(10, -9, 9));
    buildParts();
    settle();
    const pub = stores.find((s) => s.h.s === 9000)!;
    expect(pub.way.node).toBeGreaterThanOrEqual(0);
    expect(stateOf(pub).road).toBe(false);
  });
  it('never minds in a cosy village', () => {
    raiseTown(6);
    st.fun = [];
    st.yards = [];
    buildParts();
    settle();
    realm.tax = 0.4;
    const n = people();
    count(DAY * 3);
    expect(people()).toBe(n);
    // a pedlar comes to the door, so nobody goes hungry
    expect(homes.every((h) => !wantsOf(h.s).includes('food'))).toBe(true);
  });
  it('has somebody behind every counter, also those who live next door', () => {
    raiseTown(26);
    const all = stores.filter((s) => s.jobs);
    expect(all.length).toBeGreaterThan(6);
    for (const s of all) expect(s.staff, String(s.use)).toBeGreaterThan(0);
    const bakery = st.houses.find((h) => h.u === BAKERY)!;
    unpackGoods('life', {
      purse: 100,
      tax: 0.1,
      stock: [],
      lives: [[bakery.s, { pantry: { food: 0, heat: 0, drink: 0, wares: 0 }, well: 0, low: 0, gone: true }]],
    });
    bakery.c = 2;
    settle();
    expect(left(bakery.s)).toBe(true);
    expect(stores.find((s) => s.use === BAKERY)!.staff).toBeGreaterThan(0);
  });
});
