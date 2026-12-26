import { beforeEach, describe, expect, it } from 'vitest';
import { startLand } from '../src/core/scenes';
import { outside, rebuildGround } from '../src/core/terrain';
import type { House, Pt } from '../src/core/types';
import { CHAPEL, HOME, INN, PUB } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks, world } from '../src/generators/build';
import { chapels, hasten } from '../src/life/church';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { weddings } from '../src/life/wedding';
import { sendSweep, sweeping } from '../src/life/sweep';
import { mail, ride } from '../src/life/post';
import { census } from '../src/life/census';
import { out } from '../src/life/being';
import { climbs } from '../src/generators/fittings';
import { PLAYGROUND } from '../src/core/fun';
import { groundAt } from '../src/core/grid';
import { run } from '../src/state';

const build = () => {
  rebuildGround();
  buildParts();
  settle();
};
const house = (x: number, z: number, o: Partial<House> = {}): House => ({
  ...{ x, z, w: 4, d: 3, a: 0, n: 2, s: Math.round(500 + x * 7 + z * 31), c: 0, k: 0, y: 0, u: HOME },
  ...o,
});
const ring: Pt[] = [
  [-7, -7],
  [7, -7],
  [7, 6],
  [-7, 6],
  [-7, -6],
];
const pass = (seconds: number, look?: () => void) => {
  for (let i = 0; i < seconds * 10; i++) {
    run.time += 0.1;
    stepLife(0.1);
    if (i % 5 === 0) look?.();
  }
};
const PEOPLE = new Set([
  'cap',
  'hat',
  'dress',
  'merchant',
  'smith',
  'child',
  'tot',
  'bride',
  'groom',
  'bard',
  'priest',
]);

const lane = (n: number, z = 8) => {
  st.paths.push({ p: [-30, -15, 0, 15, 30].map((x): Pt => [x, z]), s: 5 });
  st.paths.push({ p: [-24, -12, 0, 12, 24].map((k): Pt => [0, z + k]), s: 6 });
  // on both sides of the road, from the crossing and out
  for (let i = 0; i < n; i++)
    st.houses.push(house((i % 2 ? 1 : -1) * (4.6 + (i >> 2) * 5.4), z + (i & 2 ? 3.8 : -3.6), { s: 700 + i }));
};
const those = (k: string) => beings.filter((b) => b.look === k && !b.leaving);

beforeEach(() => {
  forgetChunks();
  forgetBeings();
  clearVillage();
  startLand(false);
  Object.assign(run, { light: 0, rain: false, winter: false });
  settle();
  // what is built next was always there, with everybody at home
  forgetBeings();
});

describe('those who live here', () => {
  it('are never more than there are beds for, whatever they are doing', () => {
    lane(8);
    st.houses.push(house(-3.8, 18, { u: CHAPEL, w: 5, d: 3.6, s: 88 }), house(14, 20, { u: INN, w: 6, d: 4, s: 89 }));
    st.fun.push({ x: 8, z: 22, a: 0, s: 21, k: PLAYGROUND });
    build();
    const start = census(beings);
    expect(start.adults).toBeGreaterThan(5);
    expect(start.rooms).toBeGreaterThan(1);
    hasten(88);
    pass(300, () => {
      const n = census(beings);
      expect(n.adults + n.children + n.crews).toBeLessThanOrEqual(n.beds);
      // all the others are on their way through
      for (const b of beings.filter((o) => PEOPLE.has(o.look) && !o.leaving)) expect(b.id).toMatch(/^[pcvjyzg]/);
    });
    st.houses.splice(0, 5);
    build();
    pass(5);
    expect(census(beings).adults).toBeLessThan(start.adults);
  });
  it('have no children of travellers among them who came alone', () => {
    st.paths.push({ p: [-30, 0, 30].map((x): Pt => [x, 8]), s: 5 });
    st.fun.push({ x: 0, z: 3, a: 0, s: 21, k: PLAYGROUND, born: run.time });
    build();
    let kids = 0;
    pass(60, () => {
      const l = beings.filter((b) => b.id[0] === 'v' && !b.leaving);
      if (!l.some((b) => b.size < 0.8)) return;
      kids++;
      expect(l.some((b) => b.size > 0.8)).toBe(true);
    });
    expect(kids).toBeGreaterThan(5);
  });
});

it('has weddings: petals at the door, a walk through the village, a dance, and home in fine clothes', () => {
  lane(10);
  st.houses.push(house(-3.8, 18, { u: CHAPEL, w: 5, d: 3.6, s: 88 }));
  build();
  const phases = new Set<string>(),
    acts = new Set<string>();
  let petals = 0,
    apart = 0,
    most = 0;
  for (let i = 0; i < 9 && !(phases.has('dance') && most > 2); i++) {
    pass(60);
    hasten(88);
    expect(chapels().has(88)).toBe(true);
    pass(170, () => {
      petals = Math.max(petals, those('petals').length);
      for (const f of weddings()) {
        phases.add(f.phase);
        most = Math.max(most, f.guests.length);
        const [a, b] = f.couple;
        if (f.phase === 'walk' && a.v > 0.3 && b.v > 0.3 && out(a) && out(b))
          apart = Math.max(apart, Math.hypot(a.x - b.x, a.z - b.z));
        if (f.phase === 'dance') for (const g of [...f.couple, ...f.guests]) if (!g.route.length) acts.add(g.act);
      }
    });
  }
  expect([...phases]).toEqual(expect.arrayContaining(['gather', 'mass', 'out', 'walk', 'dance']));
  expect(petals).toBeGreaterThan(2);
  expect(most).toBeGreaterThan(2);
  expect(apart).toBeLessThan(2);
  expect([...acts]).toEqual(expect.arrayContaining(['dance', 'clap']));
  pass(150);
  if (!weddings().length) expect(those('bride').length + those('groom').length).toBe(0);
});

it('has a sweep who climbs up to a chimney, and down again', () => {
  lane(10);
  build();
  const s = st.houses.map((h) => h.s).find((n) => sendSweep(n));
  expect(s).toBeDefined();
  let high = 0,
    soot = 0,
    last = 0,
    jump = 0;
  pass(120, () => {
    const j = sweeping();
    if (!j) return;
    const y = j.who.pose?.(j.who, 0).y;
    if (y === undefined) return;
    if (last) jump = Math.max(jump, Math.abs(y - last));
    last = y;
    high = Math.max(high, y - groundAt(j.who.x, j.who.z));
    soot = Math.max(soot, those('soot').length);
  });
  expect(high).toBeGreaterThan(3);
  expect(soot).toBeGreaterThan(1);
  expect(jump).toBeLessThan(0.5);
  expect(sweeping()).toBeNull();
  expect(those('ladder').filter((b) => b.id.startsWith('vs'))).toHaveLength(0);
  expect(climbs.size).toBeGreaterThan(3);
});

it('has storks that stay until the winter, and go to the meadow and back', () => {
  for (let i = 0; i < 24; i++)
    st.houses.push(house((i % 6) * 8 - 20, Math.floor(i / 6) * 9 - 14, { s: 900 + i, n: 2 }));
  build();
  expect(those('nest').length).toBeGreaterThan(0);
  expect(those('stork').length).toBeGreaterThan(2);
  let down = 0,
    eats = 0;
  pass(400, () => {
    for (const b of those('stork')) if (b.size === 1 && !b.route.length && !b.up) (down++, b.act === 'eat' && eats++);
  });
  expect(down).toBeGreaterThan(5);
  expect(eats).toBeGreaterThan(2);
  run.winter = true;
  build();
  pass(3);
  expect(those('stork')).toHaveLength(0);
  expect(those('nest').length).toBeGreaterThan(0);
});

it('has post on the board, and people who come to read it', () => {
  lane(8);
  build();
  const board = world.things.find((t) => t.what === 'board')!;
  expect(board).toBeDefined();
  expect(st.houses.every((h) => outside(h, board.x, board.z) > 0.6)).toBe(true);
  expect(ride()).toBe(true);
  let readers = 0,
    called = 0;
  pass(170, () => {
    if (mail()?.phase === 'calls') called++;
    readers = Math.max(
      readers,
      beings.filter(
        (b) => b.id[0] === 'p' && out(b) && !b.route.length && Math.hypot(b.x - board.x, b.z - board.z) < 1.9,
      ).length,
    );
  });
  expect(called).toBeGreaterThan(2);
  expect(those('sheet')).toHaveLength(1);
  expect(readers).toBeGreaterThan(0);
  expect(mail()).toBeNull();
});

it('has people who water the flowers, cats in the windows, clothes washed in the lake and children with hoops', () => {
  lane(10);
  st.houses.push(house(-6, 19, { u: PUB, s: 60 }));
  // a pond close by
  st.streams.push({ p: [-30, -15, 0, 15, 30].map((x): Pt => [x, -6]), s: 9 });
  build();
  const tub = world.things.find((t) => t.what === 'laundry');
  expect(tub).toBeDefined();
  const seen = new Set<string>();
  pass(900, () => {
    for (const b of beings) {
      if (b.look === 'cat' && b.pose && !b.leaving) seen.add('cat');
      if (b.act === 'water' && b.pose && b.here > 0.9) seen.add('water');
      if (b.act === 'scrub' && !b.route.length) seen.add('scrub');
      if (b.look === 'hoop' && b.here > 0.9) seen.add('hoop');
    }
  });
  expect([...seen].sort()).toEqual(['cat', 'hoop', 'scrub', 'water']);
});
