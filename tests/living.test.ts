import { THEATRE } from '../src/core/trades';
import { beforeEach, describe, expect, it } from 'vitest';
import { ARCHERY, CAMP, MAYPOLE, PICNIC, PLAYGROUND, boards, plot } from '../src/core/fun';
import { rebuildGround, outside } from '../src/core/terrain';
import { startLand } from '../src/core/scenes';
import type { House, Pt } from '../src/core/types';
import { clearVillage, st } from '../src/core/village';
import { FIELD, GARDEN, ORCHARD, within } from '../src/core/yards';
import { buildParts, forgetChunks, world } from '../src/generators/build';
import { busyWith, kitOf, out, type Being } from '../src/life/being';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { venues } from '../src/life/leisure';
import { rentersIn, roomsIn } from '../src/life/census';
import { homeOf, isChild, residents } from '../src/life/people';
import { DAY } from '../src/clock';
import { lodgers } from '../src/life/visitors';
import { INN } from '../src/core/uses';
import { run } from '../src/state';

/** A theatre pulled in as far as it goes */
const STAGE = { k: THEATRE, w: 4.4, d: 5 };

const build = () => {
  rebuildGround();
  buildParts();
  settle();
};
const house = (x: number, z: number, o: Partial<House> = {}): House => ({
  ...{ x, z, w: 4.4, d: 3.4, a: 0, n: 2, s: Math.round(500 + x * 7 + z * 31), c: 0, k: 0, y: 0, u: 9 },
  ...o,
});
const pass = (seconds: number, look?: () => void) => {
  for (let i = 0; i < seconds * 10; i++) {
    run.time += 0.1;
    stepLife(0.1);
    if (i % 5 === 0) look?.();
  }
};
const visitors = () => beings.filter((b) => b.id[0] === 'v' && !b.leaving);
const square = (x: number, z: number, r: number): Pt[] => [
  [x - r, z - r],
  [x + r, z - r],
  [x + r, z + r],
  [x - r, z + r],
  [x - r, z - r + 0.3],
];
const village = () => {
  for (const x of [-14, -7, 0, 7, 14]) st.houses.push(house(x, -4));
  st.paths.push({ p: [-20, -10, 0, 10, 20].map((x): Pt => [x, 0]), s: 5 });
};

beforeEach(() => {
  forgetChunks();
  clearVillage();
  forgetBeings();
  startLand(false);
  run.light = 0;
  Object.assign(run, { winter: false, spring: false, year: 1.5 });
  build();
  // what is built next was always there, with everybody at home
  forgetBeings();
});

describe('those who come from elsewhere', () => {
  it('stay at an inn for a day or two, see the village by day, and walk on', () => {
    village();
    st.houses.push(house(0, 5, { u: INN, w: 6, d: 4.8, a: Math.PI }));
    build();
    run.light = 1;
    let most = 0;
    pass(90, () => (most = Math.max(most, lodgers().filter((b) => b.inside).length)));
    expect(most).toBeGreaterThan(0);
    // nobody goes on in the dark
    let asleep = lodgers().filter((b) => b.inside);
    pass(400, () => {
      const now = lodgers().filter((b) => b.inside);
      if (now.length >= asleep.length) asleep = now;
    });
    expect(asleep.length).toBeGreaterThan(0);
    // they are here for the village, so they are out in it
    run.light = 0;
    const been = new Set<string>();
    pass(400, () => {
      for (const b of asleep) if (out(b) && !b.route.length) been.add(b.id);
    });
    expect(been.size).toBeGreaterThan(0);
    expect(asleep.some((b) => beings.includes(b))).toBe(true);
    pass(DAY * 2);
    for (const b of asleep) expect(beings).not.toContain(b);
    // and one that is taken away leaves nobody behind in it
    run.light = 1;
    pass(90);
    st.houses.pop();
    build();
    pass(120);
    expect(lodgers()).toHaveLength(0);
  });
  it.each([CAMP, PLAYGROUND, PICNIC, ARCHERY, MAYPOLE])('come to a new place, and go home again: %i', (k) => {
    run.light = k === CAMP ? 1 : 0;
    st.fun.push({ x: 0, z: 0, a: 0.3, s: 21, k, born: run.time });
    build();
    pass(3);
    const first = visitors().map((b) => b.id);
    expect(first.length).toBeGreaterThan(0);
    let there = 0;
    pass(160, () => {
      if (
        visitors().some(
          (b) => (!b.route.length || k === MAYPOLE) && outside(plot(st.fun[0]!), b.x, b.z) < 0.6 && out(b),
        )
      )
        there++;
    });
    expect(there).toBeGreaterThan(20);
    pass(60);
    expect(visitors().some((b) => first.includes(b.id))).toBe(false);
  });
  it('play for an audience, one kind of show after another, and take a bow', () => {
    st.fun.push({ x: 0, z: 0, a: 0, s: 21, ...STAGE, born: run.time });
    build();
    const phases: string[] = [],
      acts = new Set<string>(),
      f = st.fun[0]!;
    let most = 0;
    pass(700, () => {
      const show = venues[0]!.show;
      if (show) {
        const name = show.what + show.phase;
        if (phases.at(-1) !== name) phases.push(name);
        if (show.phase === 'play') most = Math.max(most, visitors().filter((b) => b.act === 'sit').length);
      }
      for (const b of visitors()) if (!b.route.length) acts.add(busyWith(b));
    });
    // the whole of it, in order, with a new show each time
    const plays = phases.filter((p) => p.endsWith('play'));
    expect(new Set(plays).size).toBe(3);
    // the last one may still be on
    for (const p of plays) expect(phases[phases.indexOf(p) + 1] ?? p[0] + 'bow').toBe(p[0] + 'bow');
    expect([...acts]).toEqual(expect.arrayContaining(['strum', 'dance', 'juggle', 'bow', 'sit', 'clap']));
    expect(most).toBeGreaterThan(3);
    for (const b of visitors())
      if (b.pose && b.act === 'dance') expect(b.pose(b, run.time).y).toBeCloseTo(boards(f), 3);
  });
  it('leave when their place is moved or taken away in the middle of it', () => {
    st.fun.push({ x: 0, z: 0, a: 0, s: 22, ...STAGE, born: run.time });
    build();
    pass(50);
    expect(visitors().length).toBeGreaterThan(1);
    st.fun[0]!.x = 6;
    build();
    for (const b of visitors()) expect(b.pose).toBeUndefined();
    st.fun = [];
    build();
    pass(60);
    expect(visitors()).toHaveLength(0);
    expect(beings.some((b) => b.look === 'ball')).toBe(false);
  });
  it('are never many, however many places there are', () => {
    for (let i = 0; i < 16; i++)
      st.fun.push({
        x: (i % 4) * 12 - 18,
        z: Math.floor(i / 4) * 12 - 18,
        a: 0,
        s: 30 + i,
        ...[{ k: 0 }, { k: 2 }, { k: 5 }, STAGE][i % 4],
      });
    build();
    let most = 0;
    pass(120, () => (most = Math.max(most, visitors().length)));
    expect(most).toBeGreaterThan(8);
    expect(most).toBeLessThan(40);
  });
});

describe('work', () => {
  /** What everyone had in hand, and where */
  const watch = (seconds: number) => {
    const seen: { b: Being; at: Pt; act: string; kit?: string }[] = [];
    pass(seconds, () => {
      for (const b of beings)
        if (b.id[0] === 'p' && out(b) && !b.route.length)
          seen.push({ b, at: [b.x, b.z], act: busyWith(b), kit: kitOf(b) });
    });
    return seen;
  };
  it('is done where it belongs, and with what it takes', () => {
    village();
    st.yards.push(
      { p: square(-10, 8, 4), s: 10, k: FIELD },
      { p: square(1, 8, 4), s: 9, k: GARDEN },
      { p: square(12, 8, 4), s: 11, k: ORCHARD },
    );
    build();
    // some days of spring, summer and autumn
    const seen = [0.36, 1.5, 2.4].flatMap((year) => {
        Object.assign(run, { year, spring: year < 1 });
        return watch(700);
      }),
      on = (k: number) => {
        const p = world.place.areas.find((a) => a.yard.k === k)!.p;
        return new Set(seen.filter((o) => within(p, ...o.at)).map((o) => o.act));
      };
    // hoes are for the land and nothing else
    for (const o of seen.filter((o) => o.kit === 'hoe' && o.act === 'work'))
      // give or take the step aside one takes for a neighbour
      expect(
        [-0.3, 0, 0.3].some((e) =>
          [-0.3, 0, 0.3].some((q) => world.place.areas.some((a) => within(a.p, o.at[0] + e, o.at[1] + q))),
        ),
      ).toBe(true);
    expect(seen.filter((o) => o.act === 'work' && !o.kit)).toHaveLength(0);
    expect([...on(FIELD), ...on(GARDEN)]).toEqual(expect.arrayContaining(['sow', 'reap', 'water', 'weed']));
    expect(on(ORCHARD).has('pick')).toBe(true);
    const blocks = world.things.filter((t) => t.what === 'block');
    for (const o of seen.filter((o) => o.act === 'chop'))
      expect(Math.min(...blocks.map((t) => Math.hypot(t.x - o.at[0], t.z - o.at[1])))).toBeLessThan(1);
    expect(seen.some((o) => o.act === 'sweep' && o.kit === 'broom')).toBe(true);
  });
  it('follows the year on the land, and goes on from where it has come', () => {
    village();
    // the seeds of these are wheat
    st.yards.push({ p: square(-8, 9, 5), s: 10, k: FIELD }, { p: square(8, 9, 5), s: 12, k: FIELD });
    const during = (year: number) => {
      Object.assign(run, { year, spring: year < 1 });
      build();
      // what they were at already is finished first
      pass(150);
      const seen = watch(500).filter((o) => world.place.areas.some((a) => within(a.p, ...o.at)));
      return new Set(seen.map((o) => o.act));
    };
    const spring = during(0.36);
    expect(spring.has('sow')).toBe(true);
    expect(spring.has('reap')).toBe(false);
    const summer = during(1.4);
    expect(summer.has('sow') || summer.has('reap')).toBe(false);
    const autumn = during(2.45);
    expect(autumn.has('reap')).toBe(true);
    expect(autumn.has('sow')).toBe(false);
    // and nothing is left to do in late autumn
    expect(during(2.98).has('reap')).toBe(false);
  });
  it('is to beat the rugs in spring, each on a rack of its own', () => {
    village();
    Object.assign(run, { year: 0.36, spring: true });
    build();
    let most = 0,
      alone = 0;
    pass(900, () => {
      const rugs = beings.filter((b) => b.look === 'rug' && !b.leaving),
        folk = beings.filter((b) => b.act === 'beat' && !b.route.length && b.settled > 0.5);
      most = Math.max(most, rugs.length);
      for (const b of folk) if (!rugs.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < 1)) alone++;
      for (const q of rugs) expect(st.houses.every((h) => outside(h, q.x, q.z) > 0.2)).toBe(true);
    });
    expect(most).toBeGreaterThan(0);
    expect(alone).toBeLessThan(5);
    Object.assign(run, { year: 1.5, spring: false });
    pass(120);
    expect(beings.some((b) => b.look === 'rug' || b.look === 'rack')).toBe(false);
  });
  it('rests on the land in winter, when there is snow to clear', () => {
    village();
    st.yards.push({ p: square(0, 8, 5), s: 9, k: FIELD });
    run.winter = true;
    build();
    const seen = watch(400);
    expect(seen.some((o) => ['work', 'sow', 'reap'].includes(o.act))).toBe(false);
    expect(seen.some((o) => o.act === 'scoop' && o.kit === 'shovel')).toBe(true);
  });
  it('has someone go from lamp to lamp in the evening', () => {
    village();
    for (const x of [-12, -4, 4, 12]) st.lamps.push({ x, z: 1.6, s: x + 40 });
    run.light = 1;
    build();
    const lit = new Set<number>();
    pass(200, () => {
      for (const b of beings)
        if (b.act === 'light' && !b.route.length)
          for (const l of st.lamps) if (Math.hypot(l.x - b.x, l.z - b.z) < 1.3) lit.add(l.s);
    });
    expect(lit.size).toBe(4);
  });
  it('stops for a while when the neighbours get a new house', () => {
    village();
    build();
    pass(20);
    st.houses.push(house(0, 5, { a: Math.PI, born: run.time }));
    build();
    let cheers = 0;
    pass(40, () => {
      if (beings.some((b) => (b.act === 'cheer' || b.act === 'clap') && !b.route.length && out(b))) cheers++;
    });
    expect(cheers).toBeGreaterThan(2);
  });
});

it('has dogs that go with those they belong to', () => {
  for (let i = 0; i < 14; i++) st.houses.push(house(i * 6 - 39, -4, { s: 900 + i * 7 }));
  st.paths.push({ p: Array.from({ length: 21 }, (_, i): Pt => [i * 4 - 40, 0]), s: 5 });
  build();
  const dogs = beings.filter((b) => b.look === 'dog');
  expect(dogs.length).toBeGreaterThan(0);
  expect(beings.filter((b) => b.look === 'cat').length).toBeGreaterThan(0);
  let near = 0;
  pass(300, () => {
    for (const d of dogs)
      if (
        beings.some(
          (b) => b.id.startsWith('p' + d.id.slice(1) + '_') && b.v > 0.5 && Math.hypot(b.x - d.x, b.z - d.z) < 2.2,
        )
      )
        near++;
  });
  expect(near).toBeGreaterThan(10);
});

it('has rooms at an inn for those who live there and work in the village, and the more the larger it is', () => {
  village();
  const small = house(0, 5, { u: INN, w: 4, d: 3.4, n: 1, a: Math.PI }),
    large = house(0, 5, { u: INN, w: 8, d: 6, n: 3, a: Math.PI }),
    count = (h: typeof small) => {
      st.houses.push(h);
      build();
      const n = [rentersIn(h), roomsIn(h), residents().filter((b) => homeOf(b)?.h === h && !isChild(b)).length];
      st.houses.pop();
      return n;
    },
    [a, b] = [count(small), count(large)];
  expect(a[1]).toBeGreaterThan(0);
  expect(b[0]).toBeGreaterThan(a[0]!);
  expect(b[1]).toBeGreaterThan(a[1]!);
  expect(b[2]).toBeGreaterThanOrEqual(b[0]!);
});
