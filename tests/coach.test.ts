import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stepDay, turnDay, unpackDay } from '../src/clock';
import { strides, wellBeing } from '../src/core/needs';
import { STOP } from '../src/core/trades';
import { st } from '../src/core/village';
import { buildParts } from '../src/generators/build';
import { homes, lifeOf, unpackGoods } from '../src/life/goods';
import { beings, settle, stepLife } from '../src/life/life';
import { residents } from '../src/life/people';
import { away, lines, onFoot, via } from '../src/life/ways';
import { run } from '../src/state';
import { turnSky, turnYear } from '../src/weather';
import { raiseTown } from './town';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

const live = async (seconds: number, look?: () => void) => {
    for (let i = 0; i < seconds * 10; i++) {
      // vitest wants to hear from it now and then, also on a slow machine
      if (i % 1000 === 999) await new Promise((done) => setTimeout(done, 0));
      run.time += 0.1;
      stepDay(0.1);
      stepLife(0.1);
      if (i % 5 === 0) look?.();
    }
  },
  coaches = () => beings.filter((b) => b.look === 'coach' && !b.leaving),
  riders = () => {
    const c = coaches();
    return residents().filter(
      (b) => b.act === 'sit' && b.pose && c.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < 1.6),
    );
  };
beforeEach(() => {
  unpackDay();
  turnDay('day');
  turnYear('summer');
  turnSky('fair');
  unpackGoods('cosy');
});

describe('having far to go', () => {
  it('is nothing to think of up to a hundred metres, and matters more and more beyond', () => {
    const go = (walk: number, w = walk) => strides([{ walk, with: w }]);
    expect(go(90).much).toBe(0);
    expect(go(130).much).toBeGreaterThan(0);
    expect(go(190).much).toBeGreaterThan(go(130).much);
    expect(go(190).met).toBeLessThan(1);
    expect(go(190, 60).met).toBeGreaterThan(go(190).met);
    const fed = { food: 1, heat: 1, drink: 1, wares: 1, fun: 1, health: 1, learning: 1, faith: 1 };
    expect(wellBeing({ ...fed, travel: 0 }, 300, { travel: 0 })).toBe(
      wellBeing({ ...fed, travel: 1 }, 300, { travel: 0 }),
    );
    expect(wellBeing({ ...fed, travel: 0 }, 300, { travel: 1 })).toBeLessThan(
      wellBeing({ ...fed, travel: 1 }, 300, { travel: 1 }),
    );
  });
  it('is shorter with stops along the way, and only for those with far to go', () => {
    raiseTown(28, 5);
    expect(lines).toHaveLength(1);
    const [line] = lines;
    expect(line).toHaveLength(6);
    const far = line!.reduce((m, s) => (onFoot(s, line![0]!) > onFoot(m, line![0]!) ? s : m)),
      by = via(line![0]!, far)!;
    expect([by.get, by.off]).toEqual([line![0], far]);
    expect(away(line![0]!, far)).toBeLessThan(onFoot(line![0]!, far));
    expect(via({ x: 0, z: 0 }, { x: 20, z: 0 })).toBeNull();

    const met = () => homes.reduce((n, h) => n + lifeOf(h.s)!.met.travel!, 0) / homes.length,
      with6 = met();
    st.fun = st.fun.filter((f) => f.k !== STOP);
    buildParts();
    settle();
    expect(lines).toHaveLength(0);
    expect(met()).toBeLessThan(with6);
  });
});
describe('the coach', () => {
  it('takes people along from stop to stop, and lets everybody off again', async () => {
    raiseTown(40, 7);
    const rode = new Map<string, number>(),
      left = new Set<string>();
    let most = 0;
    await live(900, () => {
      const now = new Set(riders().map((b) => b.id));
      most = Math.max(most, now.size);
      for (const id of now) rode.set(id, (rode.get(id) ?? 0) + 0.5);
      for (const id of rode.keys()) if (!now.has(id)) left.add(id);
    });
    expect(coaches().length).toBeGreaterThan(1);
    expect(rode.size).toBeGreaterThan(3);
    expect(left.size).toBeGreaterThan(2);
  });
  it('is not out at night, and leaves nobody at a stop', async () => {
    raiseTown(28, 5);
    await live(300);
    expect(coaches().length).toBeGreaterThan(0);
    turnDay('night');
    await live(500);
    expect(coaches()).toHaveLength(0);
    expect(riders()).toHaveLength(0);
  });
  it('is gone with the stops, and those who sat in it walk on', async () => {
    raiseTown(40, 7);
    let n = 0;
    for (let i = 0; i < 900 && !n; i++) await live(1, () => (n = riders().length));
    expect(n).toBeGreaterThan(0);
    st.fun = st.fun.filter((f) => f.k !== STOP);
    buildParts();
    settle();
    await live(20);
    expect(coaches()).toHaveLength(0);
    expect(riders()).toHaveLength(0);
    for (const b of beings) expect(Number.isFinite(b.x + b.z), b.id).toBe(true);
  });
});
