import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock, turnDay, stepDay, unpackDay } from '../src/clock';
import { BAKERY, PUB, SHOP, SMITHY } from '../src/core/uses';
import { st } from '../src/core/village';
import { buildParts } from '../src/generators/build';
import { unpackGoods } from '../src/life/goods';
import { settle, stepLife } from '../src/life/life';
import { homeOf, isChild, residents } from '../src/life/people';
import { idOf } from '../src/core/catalog';
import { LIBRARY, MARKET } from '../src/core/trades';
import { atBreak, before, busy, early, hourOf, seatsNow, shiftLeft } from '../src/life/routine';
import { lends } from '../src/life/trades';
import { run } from '../src/state';
import { turnSky, turnYear } from '../src/weather';
import { raiseTown } from './town';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

const at = (hour: number) => unpackDay([0, hour]),
  many = [...Array(60).keys()],
  live = async (seconds: number) => {
    for (let i = 0; i < seconds * 10; i++) {
      if (i % 1000 === 999) await new Promise((done) => setTimeout(done, 0));
      run.time += 0.1;
      stepDay(0.1);
      stepLife(0.1);
    }
  },
  /** those who have come to a place to lend a hand */
  helpers = () => residents().filter((b) => st.fun.some((f) => lends(f.s, b)));
beforeEach(() => {
  turnDay('auto');
  unpackDay();
  turnYear('summer');
  turnSky('fair');
  unpackGoods('cosy');
});
afterEach(() => {
  turnDay('auto');
  unpackDay();
});

describe('the hours of the day', () => {
  it('has a time for work, a break, and an evening', () => {
    at(10);
    expect(many.every((s) => shiftLeft(s, 'counter', SMITHY) > 0 && shiftLeft(s, 'school') > 0)).toBe(true);
    at(12.5);
    expect(many.every((s) => atBreak(s, 'counter', SMITHY) && !shiftLeft(s, 'counter', SMITHY))).toBe(true);
    at(15);
    expect(many.every((s) => shiftLeft(s, 'helper') > 0 && !shiftLeft(s, 'school'))).toBe(true);
    at(19);
    expect(many.some((s) => shiftLeft(s, 'land') || shiftLeft(s, 'helper'))).toBe(false);
    // but there is beer in the evening, and bread in the morning
    expect(many.every((s) => shiftLeft(s, 'counter', PUB) > 0)).toBe(true);
    at(5.5);
    expect(many.every((s) => shiftLeft(s, 'counter', BAKERY) > 0 && !shiftLeft(s, 'counter', SMITHY))).toBe(true);
    at(6);
    expect(many.every(early)).toBe(true);
  });
  it('does not let everybody go at once', () => {
    at(7.6);
    const n = many.filter((s) => shiftLeft(s, 'counter', SMITHY)).length;
    expect(n).toBeGreaterThan(10);
    expect(n).toBeLessThan(50);
  });
  it('gives everybody a day of their own when the light stands still', () => {
    turnDay('day');
    const n = many.filter((s) => shiftLeft(s, 'helper')).length;
    expect(n).toBeGreaterThan(25);
    expect(n).toBeLessThan(60);
    const was = hourOf(3);
    run.time += 75;
    expect(hourOf(3)).not.toBeCloseTo(was, 3);
  });
});

describe('how busy it is', () => {
  const share = (id: number, hour: number) => (at(hour), busy(id));
  it('is a few in the pub at noon, all of them after work, and none late at night', () => {
    expect(share(PUB, 10)).toBe(0);
    expect(share(PUB, 12.5)).toBeGreaterThan(0.2);
    expect(share(PUB, 12.5)).toBeLessThan(0.5);
    expect(share(PUB, 19.5)).toBe(1);
    expect(share(PUB, 22.5)).toBeLessThan(share(PUB, 21));
    expect(share(PUB, 3)).toBe(0);
    at(12.5);
    expect(seatsNow(PUB, 6)).toBe(3);
    at(3);
    expect(seatsNow(PUB, 6)).toBe(0);
  });
  it('has its own time at each place, and places without one are always the same', () => {
    expect(share(BAKERY, 8)).toBeGreaterThan(share(BAKERY, 14));
    expect(share(idOf(MARKET), 10.5)).toBeGreaterThan(share(idOf(MARKET), 18));
    expect(share(idOf(LIBRARY), 17)).toBeGreaterThan(share(idOf(LIBRARY), 10));
    expect(share(SMITHY, 3)).toBe(1);
    // midnight is the same from both sides
    expect(share(PUB, 23.999)).toBeCloseTo(share(PUB, 0), 2);
  });
});

describe('two behind a counter', () => {
  it('share the day, and are both there only as they change', () => {
    for (const use of [PUB, BAKERY, SMITHY])
      for (const s of many.slice(0, 20)) {
        let both = 0,
          none = 0,
          one = 0;
        // the same person for both, so that being early or late is the same too
        for (
          let h = use === BAKERY ? 5 : use === PUB ? 12 : 8;
          h < (use === BAKERY ? 13 : use === PUB ? 22 : 16);
          h += 0.1
        ) {
          at(h);
          const n = +!!shiftLeft(s, 'counter', use, 'first') + +!!shiftLeft(s, 'counter', use, 'second');
          if (n > 1) both++;
          else if (n) one++;
          else none++;
        }
        expect(none).toBe(0);
        expect(both).toBeGreaterThan(0);
        expect(one).toBeGreaterThan(both * 5);
      }
    at(9);
    expect(before(1, 'counter', SHOP, 'second')).toBe(true);
    expect(before(1, 'counter', SHOP, 'first')).toBe(false);
  });
});

describe('a day in the village', () => {
  it('is worked through together, and slept through at home', async () => {
    raiseTown(24);
    await live(150);
    expect(clock.hour).toBeGreaterThan(11);
    at(9.5);
    await live(120);
    const noon = helpers().length;
    expect(noon).toBeGreaterThan(4);
    expect(helpers().some(isChild)).toBe(false);
    at(18.6);
    // a long way that was begun before the clock was moved is walked to its end
    await live(260);
    expect(helpers()).toEqual([]);
    at(22);
    await live(260);
    const home = residents().filter((b) => {
      const h = homeOf(b);
      return b.inside && Math.hypot((h?.into?.[0] ?? 1e9) - b.x, (h?.into?.[1] ?? 1e9) - b.z) < 1;
    });
    expect(home.length / residents().length).toBeGreaterThan(0.75);
    expect(
      residents()
        .filter(isChild)
        .every((b) => home.includes(b)),
    ).toBe(true);
  });
  it('lets those go who worked at a place that is taken down', async () => {
    raiseTown(24);
    await live(150);
    const b = helpers()[0]!,
      f = st.fun.find((o) => lends(o.s, b))!;
    st.fun.splice(st.fun.indexOf(f), 1);
    buildParts();
    settle();
    await live(1);
    expect(lends(f.s, b)).toBe(false);
    await live(60);
    expect(residents()).toContain(b);
    expect(Number.isFinite(b.x) && Number.isFinite(b.z)).toBe(true);
  });
});
