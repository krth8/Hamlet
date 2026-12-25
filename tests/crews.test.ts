import { beforeEach, expect, it, vi } from 'vitest';
import { clock, turnDay, stepDay, unpackDay } from '../src/clock';
import { crewOf } from '../src/core/fun';
import { HOSPITAL, LOOKOUT } from '../src/core/trades';
import { st } from '../src/core/village';
import { buildParts } from '../src/generators/build';
import { census } from '../src/life/census';
import { clocked, hidden, leftAt } from '../src/life/crews';
import { homes, idle, posts, turnRealm, stores, unpackGoods } from '../src/life/goods';
import { beings, settle, stepLife } from '../src/life/life';
import { homeOf, residents } from '../src/life/people';
import { troubles, work } from '../src/life/troubles';
import { run } from '../src/state';
import { about } from '../src/ui/about';
import { turnSky, turnYear } from '../src/weather';
import { raiseTown } from './town';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

const live = async (seconds: number, look?: () => void) => {
    for (let i = 0; i < seconds * 10; i++) {
      if (i % 1000 === 999) await new Promise((done) => setTimeout(done, 0));
      run.time += 0.1;
      stepDay(0.1);
      stepLife(0.1);
      if (i % 10 === 0) look?.();
    }
  },
  /** those in working clothes who are seen */
  seen = () => beings.filter((b) => /^jt?\d/.test(b.id) && b.size > 0.9 && b.size < 1.1 && !b.inside && !b.pose),
  crew = () => st.fun.reduce((n, f) => n + crewOf(f), 0);
beforeEach(() => {
  turnDay('auto');
  unpackDay();
  turnYear('summer');
  turnSky('fair');
  unpackGoods('life');
});

it('takes those who work at the places from the ones without work, and nobody comes with a place', () => {
  raiseTown(40);
  const a = work();
  expect(a.staff).toBeGreaterThan(20);
  expect(homes.some((h) => h.hut)).toBe(false);
  expect(a.staff).toBeLessThanOrEqual(homes.reduce((n, h) => n + h.adults, 0) - idle);
  // the first at every place before the second at any, as far as they can walk
  for (const o of posts()) expect(o.staff!).toBeLessThanOrEqual(o.jobs!);
  expect(census(beings).beds).toBe(homes.reduce((n, h) => n + h.adults + h.kids, 0) + 1);
});
it('has open jobs and says so when there are too few people, and fills them as more move in', () => {
  raiseTown(4);
  const few = work();
  expect(idle).toBeLessThan(6);
  expect(few.staff).toBeLessThan(few.jobs);
  expect(troubles().some((t) => t.kind === 'hands')).toBe(true);
  raiseTown(60);
  expect(work().staff).toBeGreaterThan(few.staff + 15);
});
it('makes nothing where nobody works', () => {
  raiseTown(4);
  expect(stores.some((s) => s.jobs && !s.staff)).toBe(true);
  const f = st.fun.find((o) => o.k === HOSPITAL)!;
  st.houses = [];
  buildParts();
  settle();
  expect(work().staff).toBe(0);
  expect(leftAt(f.s, 0)).toBe(0);
  expect(about(f.s)).toMatchObject({ wrong: true });
  expect(about(f.s)!.now).toMatch(/Nobody works here/);
  raiseTown(60);
  expect(about(st.fun.find((o) => o.k === HOSPITAL)!.s)!.now).toMatch(/\d of \d+ at work|\d at work/);
});
it('lets them walk to work, be seen there as one, and go home again', async () => {
  raiseTown(40);
  await live(170);
  const on = residents().filter(clocked);
  expect(on.length).toBeGreaterThan(8);
  expect(on.every((b) => b.inside && hidden(b))).toBe(true);
  // as many in working clothes as there are at work, or fewer
  expect(seen().length).toBeGreaterThan(3);
  expect(seen().length).toBeLessThanOrEqual(on.length);
  unpackDay([0, 18.4]);
  await live(300);
  expect(clock.hour).toBeGreaterThan(21);
  const late = st.fun.filter((f) => f.k === LOOKOUT).map((f) => f.s),
    still = residents().filter(clocked);
  expect(still.length).toBeLessThanOrEqual(late.length * 3);
  expect(residents().some((b) => homeOf(b) && b.inside)).toBe(true);
});
it('brings those who live there back when it is made cosy again', async () => {
  raiseTown(20);
  await live(150);
  turnRealm('cosy');
  settle();
  expect(homes.some((h) => h.hut)).toBe(true);
  expect(work().staff).toBeGreaterThanOrEqual(crew());
  await live(60);
  expect(residents().some(clocked)).toBe(false);
  expect(seen().length).toBeGreaterThan(20);
});
