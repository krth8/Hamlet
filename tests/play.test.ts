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
import { packSky, sky, skyMode, stepWeather, turnSky, unpackSky } from '../src/weather';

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
    expect(thrown).toBeGreaterThan(5);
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
it('has weather that comes and goes, or stays as it was chosen', () => {
  turnSky('rain');
  expect([sky(), stepWeather(1e5)]).toEqual(['rain', false]);
  turnSky('snow');
  expect([sky(), run.rain, stepWeather(1e5)]).toEqual(['snow', false, false]);
  turnSky('fair');
  expect([sky(), stepWeather(1e5)]).toEqual(['fair', false]);
  turnSky('auto');
  const seen = new Set<string>();
  for (let i = 0; i < 3000; i++) if (stepWeather(1)) seen.add(sky());
  expect([...seen].sort()).toEqual(['fair', 'rain', 'snow']);
  // a village from before there was a choice
  unpackSky(true);
  expect([sky(), skyMode()]).toEqual(['snow', 'snow']);
  unpackSky(false);
  expect([sky(), skyMode()]).toEqual(['fair', 'auto']);
  turnSky('rain');
  unpackSky(false, packSky());
  expect(sky()).toBe('rain');
  unpackSky(true, 0);
  expect([sky(), skyMode()]).toEqual(['snow', 'auto']);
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
