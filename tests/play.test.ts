import { beforeEach, describe, expect, it } from 'vitest';
import { outside, rebuildGround } from '../src/core/terrain';
import { startLand } from '../src/core/scenes';
import type { Pt } from '../src/core/types';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { out } from '../src/life/being';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { run } from '../src/state';
import { startSite } from '../src/life/sites';
import { DAY, dayMode, packDay, stepDay, turnDay, unpackDay } from '../src/clock';
import { packSky, season, skyMode, skyNow, stepWeather, turnSky, turnYear, unpackSky, yearMode } from '../src/weather';

const pass = (seconds: number, look?: () => void) => {
  for (let i = 0; i < seconds * 10; i++) {
    run.time += 0.1;
    stepLife(0.1);
    look?.();
  }
};
const folk = () => beings.filter((b) => b.id[0] === 'p');
const abroad = () => folk().filter(out);
const toys = (look: string) => beings.filter((b) => b.look === look && !b.leaving);

beforeEach(() => {
  forgetChunks();
  clearVillage();
  forgetBeings();
  startLand(false);
  run.light = 0;
  run.winter = run.rain = false;
  for (const x of [-21, -14, -7, 0, 7, 14, 21])
    st.houses.push({ x, z: -4, w: 5.4, d: 4.4, a: 0, n: 3, s: Math.round(500 + x * 7), c: 0, k: 0, y: 0, u: 9 });
  st.paths.push({ p: [-26, -10, 0, 10, 26].map((x): Pt => [x, 0]), s: 5 });
  rebuildGround();
  buildParts();
  settle();
});

describe('winter', () => {
  it('has snowballs that fly, and snowmen that are finished and melt in spring', () => {
    run.winter = true;
    settle();
    let thrown = 0,
      most = 0;
    const seen = new Set<string>();
    pass(700, () => {
      for (const b of toys('ball')) if (Math.abs(b.size - 1.15) < 0.01 && !seen.has(b.id)) thrown += +!!seen.add(b.id);
      // none are left lying about
      expect(toys('ball').length).toBeLessThan(14);
      for (const b of toys('snowman')) most = Math.max(most, b.step);
    });
    expect(thrown).toBeGreaterThan(2);
    expect(most).toBeCloseTo(4, 1);
    expect(toys('kite')).toHaveLength(0);
    run.winter = false;
    settle();
    pass(15);
    expect(toys('snowman')).toHaveLength(0);
  });
});
describe('summer', () => {
  it('has kites on lines that end in a hand, and brings them all in again', () => {
    let up = 0;
    pass(500, () => {
      const lines = toys('string');
      expect(toys('kite')).toHaveLength(lines.length);
      for (const k of toys('kite')) up = Math.max(up, k.up!);
      for (const l of lines) expect(abroad().some((b) => Math.hypot(b.x - l.x, b.z - l.z) < 0.6)).toBe(true);
    });
    expect(up).toBeGreaterThan(4);
    expect(toys('ball')).toHaveLength(0);
    run.light = 2;
    pass(200);
    expect(toys('kite')).toHaveLength(0);
  });
  it('has rain that sends most people indoors, and they come out again', () => {
    pass(90);
    const before = abroad().length;
    expect(before).toBeGreaterThan(5);
    run.rain = true;
    pass(40);
    expect(abroad().length).toBeLessThan(before * 0.65);
    let wet = 0,
      n = 0;
    pass(120, () => {
      wet += abroad().length;
      n++;
    });
    expect(wet / n).toBeLessThan(before * 0.6);
    run.rain = false;
    pass(60);
    expect(abroad().length).toBeGreaterThan(before * 0.5);
  });
});
it('has seasons and weather that come and go, or stay as they were chosen', () => {
  turnYear('summer');
  turnSky('rain');
  expect([skyNow(), run.rain, stepWeather(1e5)]).toEqual(['rain', true, false]);
  // what falls in the winter is snow, and nobody runs for shelter
  turnYear('winter');
  expect([season(), skyNow(), run.falls, run.rain]).toEqual(['winter', 'rain', true, false]);
  turnSky('fair');
  expect([skyNow(), run.falls, stepWeather(1e5)]).toEqual(['fair', false, false]);
  turnYear('auto');
  turnSky('auto');
  const seen = new Set<string>(),
    order: string[] = [];
  for (let i = 0; i < 60000; i++)
    if (stepWeather(1)) {
      seen.add(season() + skyNow());
      if (order.at(-1) !== season()) order.push(season());
    }
  expect(seen.size).toBe(8);
  expect(order.join()).toContain('winter,spring,summer,autumn,winter');
});
it('goes through the year at an even pace, and quickly but never backwards when the player turns it', () => {
  unpackSky([0, 4, 0, 0.5]);
  expect([season(), run.year]).toEqual(['spring', 0.5]);
  let was = run.year;
  for (let i = 0; i < 600; i++) {
    stepWeather(1);
    expect(run.year).toBeGreaterThan(was);
    expect(run.year - was).toBeLessThan(0.001);
    was = run.year;
  }
  // it is kept, about as it was
  const kept = packSky();
  unpackSky();
  unpackSky(kept);
  expect([season(), Math.abs(run.year - was) < 0.01]).toEqual(['spring', true]);
  // and goes on from there when it had been held still
  turnYear('autumn');
  let gone = 0,
    long = 0;
  for (; long < 20 && Math.abs(run.year - 2.45) > 0.001; long += 0.05) {
    was = run.year;
    stepWeather(0.05);
    gone += (run.year - was + 4) % 4;
  }
  expect(long).toBeLessThan(6);
  expect(gone).toBeLessThan(2);
  turnYear('auto');
  stepWeather(0.05);
  expect(run.year).toBeCloseTo(2.45, 2);
  // winter to spring is only a step
  turnYear('winter');
  for (let i = 0; i < 200; i++) stepWeather(0.05);
  turnYear('spring');
  for (let i = 0; i < 200; i++) stepWeather(0.05);
  expect(run.year).toBeCloseTo(0.36, 2);
  unpackSky();
});
it('remembers what was chosen, and opens villages from before there was as much to choose', () => {
  turnYear('autumn');
  turnSky('rain');
  const kept = packSky();
  unpackSky();
  expect([yearMode(), season(), skyMode()]).toEqual(['auto', 'summer', 'auto']);
  unpackSky(kept);
  expect([yearMode(), season(), skyMode(), skyNow()]).toEqual(['autumn', 'autumn', 'rain', 'rain']);
  unpackSky(undefined, true);
  expect([yearMode(), season(), skyMode()]).toEqual(['winter', 'winter', 'auto']);
  unpackSky(undefined, true, 0);
  expect([yearMode(), season()]).toEqual(['auto', 'winter']);
  unpackSky(undefined, false, 2);
  expect([yearMode(), skyMode()]).toEqual(['auto', 'rain']);
  turnDay('night');
  const day = packDay();
  unpackDay();
  expect([dayMode(), run.light]).toEqual(['auto', 0]);
  unpackDay(day);
  expect([dayMode(), run.light, stepDay(1e3)]).toEqual(['night', 2, false]);
  // it goes on from the light it was left in
  unpackDay(undefined, 1);
  expect([dayMode(), run.light]).toEqual(['auto', 1]);
});
it('goes through a whole day in ten minutes', () => {
  unpackDay();
  const seen = [0];
  for (let i = 0; i < DAY; i++) if (stepDay(1)) seen.push(run.light);
  expect(seen).toEqual([0, 1, 2, 0]);
});
it('does up a house now and then: a scaffold, people on it, and then it is gone', () => {
  const parts = () => [...toys('scaffold'), ...toys('ladder')];
  let sites = 0,
    high = 0,
    work = 0,
    was = 0;
  pass(1500, () => {
    const n = parts().length;
    if (n && !was) sites++;
    was = n;
    for (const b of beings)
      if (b.id[0] === 'y' && b.look !== 'scaffold' && b.look !== 'ladder') {
        high = Math.max(high, b.up ?? 0);
        if (b.act === 'craft' && b.pose && !b.route.length) {
          work++;
          // on the planks, and by the wall
          expect(b.up).toBeGreaterThan(0.8);
          expect(Math.min(...st.houses.map((h) => outside(h, b.x, b.z)))).toBeLessThan(1);
        }
      }
  });
  expect(sites).toBeGreaterThan(1);
  expect(high).toBeGreaterThan(2);
  expect(work).toBeGreaterThan(100);
  // in new colours afterwards
  expect(st.houses.some((h) => h.q)).toBe(true);
  // it goes when the house does
  let tries = 0;
  while (!st.houses.some((h) => startSite(h)) && tries++ < 5) pass(100);
  pass(20);
  expect(parts().length).toBeGreaterThan(0);
  st.houses = [];
  buildParts();
  settle();
  pass(2);
  expect(beings.some((b) => b.id[0] === 'y')).toBe(false);
});
