import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { W, H, samp } from '../src/core/grid';
import { bonfire } from '../src/life/bonfire';
import { glow } from '../src/life/lights';
import { bazaar } from '../src/life/bazaar';
import { hayfields } from '../src/life/hay';
import { leafHeaps } from '../src/life/leaves';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { homeOf, isChild, residents } from '../src/life/people';
import { isOpen } from '../src/life/props';
import { out } from '../src/life/being';
import { run } from '../src/state';
import { clock } from '../src/clock';
import { raiseTown } from './town';

const pass = (seconds: number, look?: () => void, until?: () => boolean) => {
  for (let i = 0; i < seconds * 10 && !until?.(); i++) {
    run.time += 0.1;
    stepLife(0.1);
    if (i % 5 === 0) look?.();
  }
};
const at = (year: number, light = 0) =>
  Object.assign(run, {
    ...{ year, light, rain: false, spring: year < 1, autumn: year >= 2 && year < 3, winter: year >= 3 },
  });

beforeAll(() => raiseTown(40));
beforeEach(() => {
  forgetBeings();
  at(1.5);
  clock.hour = 13;
  settle();
});

describe('haymaking', () => {
  it('is done outside the pastures, on ground that is open', () => {
    expect(hayfields().length).toBeGreaterThan(0);
    for (const m of hayfields()) expect(isOpen(...m.at, 4.8)).toBe(true);
  });
  it('leaves rows that become stacks, and those are gone when winter is', () => {
    const count = (look: string) => beings.filter((b) => b.look === look && !b.leaving).length;
    at(1.05);
    pass(2);
    expect(count('swath') + count('stack')).toBe(0);
    at(1.35);
    pass(2);
    expect(count('swath')).toBeGreaterThan(3);
    at(1.9);
    pass(2);
    expect(count('swath')).toBe(0);
    expect(count('stack')).toBe(hayfields().length * 3);
    at(3.99);
    pass(2);
    expect(count('stack')).toBe(0);
  });
  it('takes a scythe, a rake and a fork', () => {
    const seen = new Set<string>();
    pass(500, () => {
      for (const b of beings) if (['mow', 'rake', 'pitch'].includes(b.act) && b.kit) seen.add(b.act + b.kit);
    });
    expect([...seen]).toEqual(expect.arrayContaining(['mowscythe', 'rakerake', 'pitchfork', 'pitchforkful']));
  });
});

describe('midsummer', () => {
  it('has a fire that people from the village dance around, and then go home from', () => {
    pass(30, undefined, () => !!bonfire());
    expect(bonfire()).toBeTruthy();
    expect(glow()).toHaveLength(0);
    at(1.5, 1);
    pass(200, undefined, () => bonfire()?.phase === 'burn');
    const f = bonfire()!;
    expect(f.phase).toBe('burn');
    expect(glow().length).toBeGreaterThan(0);
    const live = new Set(residents());
    expect(f.guests.every((b) => live.has(b))).toBe(true);
    expect(isChild(f.guests[0]!)).toBe(false);
    let dancing = 0,
      near = 9;
    pass(150, () => {
      dancing = Math.max(dancing, f.guests.filter((b) => b.act === 'dance' && out(b)).length);
      for (const b of f.guests) if (out(b)) near = Math.min(near, Math.hypot(b.x - f.at[0], b.z - f.at[1]));
    });
    expect(dancing).toBeGreaterThan(4);
    // nobody walks through it
    expect(near).toBeGreaterThan(1.1);
    at(1.5, 2);
    pass(300, undefined, () => !bonfire());
    expect(bonfire()).toBeNull();
    expect(glow()).toHaveLength(0);
    pass(120);
    const away = f.guests.filter((b) => {
      const h = homeOf(b);
      return h && Math.hypot(b.x - h.x, b.z - h.z) > 6 && Math.hypot(b.x - f.at[0], b.z - f.at[1]) < 5;
    });
    // but for one or two who sit down for a while on the way
    expect(away.length).toBeLessThan(3);
  });
  it('is put out by rain, and is not there at other times of the year', () => {
    at(1.5, 1);
    pass(200, undefined, () => bonfire()?.phase === 'burn');
    run.rain = true;
    pass(60);
    expect(bonfire()).toBeNull();
    forgetBeings();
    at(2.5, 1);
    settle();
    pass(40);
    expect(bonfire()).toBeNull();
  });
});

describe('autumn', () => {
  it('has leaves that are raked together, and children who jump in them', () => {
    at(2.4);
    let big = 0;
    const jumps = new Set<string>();
    pass(900, () => {
      for (const h of leafHeaps()) big = Math.max(big, h.big);
      for (const b of beings) if (b.look === 'litter') jumps.add(b.id);
    });
    expect(big).toBeGreaterThan(0.6);
    expect(jumps.size).toBeGreaterThan(3);
    at(3.2);
    pass(20);
    expect(leafHeaps()).toHaveLength(0);
  });
  it('has a market with people from the village behind the stalls and before them', () => {
    at(2.4);
    pass(240, undefined, () => !!bazaar()?.stalls.every((s) => s.b));
    const f = bazaar()!;
    expect(f.stalls.filter((s) => s.b).length).toBeGreaterThan(1);
    const seen = new Set<string>(),
      bought = new Set<string>();
    pass(200, () => {
      for (const b of beings) {
        if (!homeOf(b) || !out(b) || f.guests.includes(b)) continue;
        if (Math.hypot(b.x - f.at[0], b.z - f.at[1]) < 4.5) seen.add(b.id);
        if (b.kit === 'pumpkin') bought.add(b.id);
      }
    });
    expect(seen.size).toBeGreaterThan(5);
    expect(bought.size).toBeGreaterThan(0);
    at(2.4, 1);
    pass(20);
    expect(bazaar()).toBeNull();
    expect(beings.some((b) => b.look === 'stall' && !b.leaving)).toBe(false);
  });
});

describe('bathing', () => {
  it('goes from the shore out where it is deep, and back to a towel', () => {
    at(1.5);
    let deep = 0,
      towels = 0,
      dry = 0;
    pass(900, () => {
      for (const b of beings) {
        if (b.look === 'towel') towels++;
        if (b.look === 'towel' && samp(W, b.x, b.z) <= samp(H, b.x, b.z)) dry++;
        if (b.act === 'swim' && b.pose && homeOf(b) && samp(W, b.x, b.z) - samp(H, b.x, b.z) > 0.5) deep++;
      }
    });
    expect(towels).toBeGreaterThan(0);
    expect(dry).toBe(towels);
    expect(deep).toBeGreaterThan(0);
  });
});
