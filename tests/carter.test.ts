import { beforeEach, expect, it, vi } from 'vitest';
import { turnDay, stepDay, unpackDay } from '../src/clock';
import { idOf } from '../src/core/catalog';
import { wellBeing } from '../src/core/needs';
import { cartsIn } from '../src/core/holdings';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import { CARTER } from '../src/core/trades';
import type { Pt } from '../src/core/types';
import { BAKERY, HOME, MILL } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import type { Being } from '../src/life/being';
import {
  AFAR,
  add,
  cartsAt,
  cartsOut,
  has,
  late,
  deliveries,
  stepGoods,
  stores,
  trips,
  unpackGoods,
} from '../src/life/goods';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { rolling } from '../src/life/porters';
import { missing, remedies, shortages, troubles } from '../src/life/troubles';
import { run } from '../src/state';
import { about } from '../src/ui/about';
import { turnSky, turnYear } from '../src/weather';
import { raiseTown } from './town';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

const at = (use: number) => stores.find((s) => s.use === use)!,
  far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** A mill at one end of a road, a baker at the other, and a carter between them */
function hamlet() {
  [MILL, HOME, BAKERY].forEach((u, i) =>
    st.houses.push({ x: i * 33 - 33, z: -5, w: 4.6, d: 4, a: 0, n: 2, s: 300 + i * 7, c: 0, k: 0, y: 0, u }),
  );
  st.fun = [{ x: 12, z: 6.5, a: Math.PI, s: 60, k: CARTER }];
  st.paths.push({ p: Array.from({ length: 13 }, (_, i): Pt => [i * 8 - 48, 0]), s: 5 });
  rebuildGround();
  buildParts();
  settle();
}
beforeEach(() => {
  forgetChunks();
  clearVillage();
  forgetBeings();
  startLand(false);
  run.light = 0;
  turnDay('day');
  turnYear('summer');
  turnSky('fair');
  unpackGoods('cosy');
});

it('has more carts and people the wider it is, each with a way out', () => {
  let last = 0;
  for (const w of [7.6, 10, 13, 20]) {
    const { bays, crew, right, stable } = cartsIn(w, 7.6);
    expect(bays.length).toBeGreaterThan(last);
    expect(crew).toBe(bays.length + 1);
    expect(bays[0]! - 1.1).toBeGreaterThan(stable.u + 2);
    expect(bays[bays.length - 1]! + 1.1).toBeLessThan(right);
    last = bays.length;
  }
});
it('sends one of those who work there out with a cart, and has both of them back again', () => {
  hamlet();
  const mill = at(MILL),
    baker = at(BAKERY),
    yard = at(idOf(CARTER));
  expect(cartsAt(yard)).toBe(3);
  const crew = () =>
      beings.filter((b) => b.id.startsWith('jt') && b.look !== 'cart' && b.look !== 'horse' && !b.leaving),
    many = crew().length,
    drivers = new Set<Being>();
  let sat = 0,
    folded = 0,
    seen = 0,
    nearMill = 99,
    nearBaker = 99,
    doubled = 0;
  for (let i = 0; i < 9000; i++) {
    if (i % 200 === 0) {
      add(mill, 'flour', 20);
      add(baker, 'flour', -30);
    }
    run.time += 0.1;
    stepLife(0.1);
    const horses = beings.filter((b) => b.id[0] === 'z' && b.look === 'horse' && !b.leaving);
    for (const b of crew()) {
      if (!b.pose || b.act !== 'sit') continue;
      sat++;
      drivers.add(b);
      const horse = horses.sort((p, q) => far(p, b) - far(q, b))[0];
      if (!horse || far(horse, b) > 2.4) folded++;
      nearMill = Math.min(nearMill, far(b, mill.h));
      nearBaker = Math.min(nearBaker, far(b, baker.h));
    }
    seen = Math.max(seen, trips.filter((t) => t.by).length);
    // where one is out, it does not stand at home as well
    const parked = beings.filter((b) => b.look === 'cart' && b.id.startsWith('jt') && !b.inside).length;
    if (parked + rolling.size !== 3 && i % 10 === 5) doubled++;
    expect(cartsOut(yard)).toBeLessThanOrEqual(3);
  }
  expect(seen).toBeGreaterThan(0);
  expect(sat).toBeGreaterThan(300);
  expect(folded).toBe(0);
  expect(nearMill).toBeLessThan(12);
  expect(nearBaker).toBeLessThan(12);
  // a moment now and then, as it sets out or comes in
  expect(doubled).toBeLessThan(12);
  expect(crew()).toHaveLength(many);
  // and it is gone with the place, driver and all
  st.fun = [];
  buildParts();
  settle();
  for (let i = 0; i < 20; i++) stepLife(0.1);
  expect(crew()).toHaveLength(0);
  expect(rolling.size).toBe(0);
  expect(
    beings.some((b) => b.id[0] === 'z' && b.pose && b.look === 'cart' && !beings.some((o) => o.look === 'horse')),
  ).toBe(false);
});
it('is what far away takes in life, or it goes slowly by hand', () => {
  const run1 = (carter: boolean) => {
    unpackGoods('life');
    raiseTown(40);
    if (!carter) {
      st.fun = st.fun.filter((f) => f.k !== CARTER);
      buildParts();
      settle();
    }
    const seen = new Map<number, { n: number; slow: boolean; by: boolean }>();
    let hand = 0,
      told = 0;
    for (let i = 0; i < 1500; i++) {
      stepGoods(1);
      hand += +missing().includes('deliveries');
      told = Math.max(told, troubles().filter((t) => t.kind === 'cart').length);
      for (const t of trips)
        if (t.kind === 'haul' && far(t.from!.way, t.to!.way) > AFAR)
          seen.set(t.id, { n: t.n, slow: !!t.slow, by: !!t.by });
        else expect(t.slow || t.by).toBeFalsy();
    }
    const l = [...seen.values()];
    expect(l.every((o) => o.slow !== o.by)).toBe(true);
    return {
      l,
      hand,
      told,
      need: deliveries(),
      well: wellBeing({ deliveries: deliveries().met }, 9, { deliveries: 1 }),
      all: l.reduce((n, o) => n + o.n, 0),
    };
  };
  const without = run1(false),
    withOne = run1(true);
  expect(without.l.every((o) => o.slow && o.n <= 3)).toBe(true);
  expect(without.hand).toBeGreaterThan(1);
  expect(without.told).toBeGreaterThan(0);
  expect(withOne.l.some((o) => o.by && o.n > 6)).toBe(true);
  expect(withOne.all).toBeGreaterThan(without.all);
  // it is a need of its own, that grows with how much there is to bring, and carts are what it takes
  expect(without.need.met).toBe(0);
  expect(without.need.much).toBeGreaterThan(0.25);
  expect(withOne.need.met).toBeGreaterThan(0.1);
  expect(without.well).toBeLessThan(withOne.well);
  expect(remedies('deliveries')).toEqual([idOf(CARTER)]);
  stores.length = 0;
  unpackGoods('life');
  expect(deliveries()).toEqual({ met: 1, much: 0 });
});
it('is nothing anybody misses in a cosy village', () => {
  raiseTown(40);
  st.fun = st.fun.filter((f) => f.k !== CARTER);
  buildParts();
  settle();
  for (let i = 0; i < 600; i++) {
    stepGoods(1);
    expect(trips.some((t) => t.slow)).toBe(false);
  }
  expect(deliveries()).toEqual({ met: 1, much: 0 });
});
it('says that a cart would help, and not that what is on its way is missing', () => {
  unpackGoods('life');
  raiseTown(40);
  const o = stores.find((s) => s.use === BAKERY)!;
  for (let i = 0; i < 90; i++) {
    for (const s of stores) add(s, 'flour', -99);
    stepGoods(1);
  }
  trips.push({ id: 9e6, kind: 'haul', g: 'flour', n: 3, from: o, to: o, left: 99, long: 99, slow: true });
  expect(late(o, 'flour')).toBe('flour');
  expect(shortages().map((q) => q.good)).not.toContain('flour');
  expect(about(o.h.s)!.now).toMatch(/flour<\/b>, carried a long way by hand/);
  expect(has(o, 'flour')).toBe(0);
});
it('lets those who live in the village drive them by day in life, and go home at night', async () => {
  turnDay('auto');
  unpackDay();
  unpackGoods('life');
  raiseTown(40);
  let sat = 0;
  for (let i = 0; i < 9000; i++) {
    if (i % 1000 === 999) await new Promise((done) => setTimeout(done, 0));
    run.time += 0.1;
    stepDay(0.1);
    stepLife(0.1);
    if (beings.some((b) => b.id.startsWith('jt') && b.act === 'sit' && b.pose && b.here > 0.9)) sat++;
  }
  expect(sat).toBeGreaterThan(200);
  expect(run.light).toBe(2);
  for (let i = 0; i < 1500; i++) {
    run.time += 0.1;
    stepDay(0.1);
    stepLife(0.1);
  }
  expect(rolling.size).toBe(0);
});
