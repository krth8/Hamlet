import { beforeEach, describe, expect, it } from 'vitest';
import { H, W, pathAt, samp } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { outside, rebuildGround } from '../src/core/terrain';
import type { House, Pt } from '../src/core/types';
import { clearVillage, pack, st, unpack } from '../src/core/village';
import { BARN, BAKERY, CHAPEL, FISHER, HOME, MILL, PUB, SHOP, SMITHY } from '../src/core/uses';
import { FIELD, within } from '../src/core/yards';
import { buildParts, forgetChunks, plans, world } from '../src/generators/build';
import { batches } from '../src/generators/parts';
import { out } from '../src/life/being';
import { beings, poke, settle, stepLife } from '../src/life/life';
import { chartWoods, sprouts } from '../src/world/nature';
import { fenced } from '../src/world/roads';
import { run } from '../src/state';

const build = () => {
  rebuildGround();
  buildParts();
  settle();
};
const house = (x: number, z: number, o: Partial<House> = {}): House => ({
  ...{ x, z, w: 4, d: 3, a: 0, n: 1, s: Math.round(500 + x * 7 + z * 31), c: 0, k: 0, y: 0 },
  ...o,
});
const barn = (x: number, z: number) => house(x, z, { w: 6.4, d: 4, u: 1 });
const ring: Pt[] = [
  [-6, -6],
  [6, -6],
  [6, 5],
  [-6, 5],
  [-6, -5],
];
const pass = (seconds: number, look?: () => void) => {
  for (let i = 0; i < seconds * 20; i++) {
    stepLife(0.05);
    if (i % 10 === 0) look?.();
  }
};
const kind = (k: string) => beings.filter((b) => b.look === k && !b.leaving);
const people = () => beings.filter((b) => b.id[0] === 'p' && !b.leaving);

beforeEach(() => {
  forgetChunks();
  clearVillage();
  startLand(false);
  run.light = 0;
  settle();
  pass(2);
});

describe('farms', () => {
  it('gives a fenced pasture sheep only when a barn is near', () => {
    st.yards.push({ p: ring, s: 5 });
    build();
    expect(kind('sheep')).toHaveLength(0);
    expect(world.things.some((t) => t.what === 'flowers')).toBe(true);
    st.houses.push(barn(11, 0));
    build();
    expect(kind('sheep').length).toBeGreaterThan(3);
    st.houses.length = 0;
    build();
    pass(2);
    expect(beings.filter((b) => b.look === 'sheep')).toHaveLength(0);
  });
  it('leaves a line that does not close as just a fence', () => {
    st.yards.push({ p: ring.slice(0, 3), s: 5 });
    st.houses.push(barn(11, 0));
    build();
    expect(world.place.areas).toHaveLength(0);
    expect(batches.box.count).toBeGreaterThan(50);
  });
  it('keeps the sheep inside for ten minutes, day and night', () => {
    st.yards.push({ p: ring, s: 5 });
    st.houses.push(barn(11, 0));
    build();
    const p = world.place.areas[0]!.p,
      inside = () => kind('sheep').forEach((b) => expect(within(p, b.x, b.z)).toBe(true));
    pass(400, inside);
    run.light = 2;
    pass(200, inside);
  });
  it('digs up a field, and only opens a fence where a path goes through', () => {
    st.yards.push(
      { p: ring, s: 5, k: FIELD },
      {
        p: [
          [-9, 9],
          [9, 9],
        ],
        s: 6,
        k: 1,
      },
    );
    st.paths.push({
      p: [
        [2, 13],
        [2, 7],
      ],
      s: 7,
    });
    build();
    expect(pathAt(0, 0)).toBeGreaterThan(150);
    expect(pathAt(-8, -8)).toBe(0);
    expect(fenced(-4, 9)).toBe(true);
    expect(fenced(2, 9)).toBe(false);
  });
  it('is saved with the village', () => {
    st.yards.push({ p: ring, s: 5, k: 3 });
    const o = JSON.parse(JSON.stringify(pack(0)));
    clearVillage();
    unpack(o);
    expect(st.yards[0]!.k).toBe(3);
    delete o.s.yards;
    unpack(o);
    expect(st.yards).toEqual([]);
  });
});

describe('people', () => {
  /** Two hamlets far apart with a path between, a stream across it and a field */
  const village = () => {
    st.paths.push(
      {
        p: [
          [-14, 4],
          [0, 4.5],
          [14, 4],
          [28, 4],
          [36, 4.5],
          [43, 4],
        ],
        s: 5,
      },
      {
        p: [
          [0, 4],
          [0, -10],
        ],
        s: 6,
      },
    );
    st.streams.push({
      p: [
        [30, -12],
        [29, 4],
        [31, 18],
      ],
      s: 8,
    });
    st.houses.push(
      house(-6, 0.4, { n: 2 }),
      house(5, 0.5),
      house(-5, 8),
      house(4, -7),
      house(37, 0.8, { n: 2 }),
      house(41, 8.5),
    );
    st.yards.push({ p: ring.map(([x, z]): Pt => [x - 13, z - 9]), s: 9, k: FIELD });
    build();
  };
  it('live in houses, go out, work, call on each other and come home', () => {
    village();
    expect(people().length).toBeGreaterThan(5);
    const seen = new Set<string>(),
      far = new Set<string>();
    let most = 0;
    pass(500, () => {
      const about = people().filter(out);
      most = Math.max(most, about.length);
      for (const b of about) {
        if (!b.route.length) seen.add(b.act);
        if (b.halt) seen.add('halt ' + b.halt.act);
        if (b.look === 'rider') seen.add('rider');
        const home = st.houses.find((h) => b.id.startsWith('p' + h.s + '_'))!;
        if (Math.abs(b.x - home.x) > 25) far.add(b.id);
      }
    });
    expect(most).toBeGreaterThan(2);
    expect([...seen]).toEqual(expect.arrayContaining(['work', 'halt talk']));
    expect(far.size).toBeGreaterThan(0);
  });
  it('never walk through walls or wade through the stream', () => {
    village();
    let wrong = 0,
      steps = 0;
    pass(300, () => {
      for (const b of people().filter(out)) {
        steps++;
        if (st.houses.some((h) => !plans.get(h.s)!.pass && outside(h, b.x, b.z) < -0.6)) wrong++;
        if (samp(W, b.x, b.z) - samp(H, b.x, b.z) > 0.12 && Math.abs(b.z - 4.5) > 2.5) wrong++;
      }
    });
    expect(steps).toBeGreaterThan(200);
    expect(wrong).toBe(0);
  });
  it('carry on when the village is rebuilt around them, and move out with their house', () => {
    village();
    pass(60);
    const before = new Map(
      people()
        .filter(out)
        .map((b) => [b.id, [b.x, b.z]]),
    );
    build();
    for (const b of people().filter(out)) expect(before.get(b.id)).toEqual([b.x, b.z]);
    const n = people().length,
      gone = st.houses.shift()!;
    build();
    expect(people().length).toBeLessThan(n);
    expect(people().some((b) => b.id.startsWith('p' + gone.s + '_'))).toBe(false);
    st.paths.length = 0;
    build();
    expect(() => pass(60)).not.toThrow();
  });
  it('mostly stay in at night', () => {
    village();
    run.light = 2;
    pass(60);
    let about = 0,
      all = 0;
    pass(300, () => {
      about += people().filter(out).length;
      all += people().length;
    });
    expect(about / all).toBeLessThan(0.3);
  });
});

describe('places of trade', () => {
  const street = (uses: (number | undefined)[]) => {
    uses.forEach((u, i) => st.houses.push(house(-14 + i * 7, -2.6, { w: 4.2, d: 3.4, ...(u ? { u } : {}) })));
    st.paths.push({ p: [-20, -10, 0, 10, 20, 30].map((x): Pt => [x, 0.6]), s: 5 });
    build();
  };
  const of = (i: number) => plans.get(st.houses[i]!.s)!;

  it('are what the player says, with their things outside', () => {
    street([PUB, SHOP, BAKERY, SMITHY, MILL, FISHER]);
    st.houses.forEach((h, i) => {
      expect(of(i).use).toBe(h.u);
      expect(of(i).stall).not.toBeNull();
    });
    expect(batches.sail.count).toBe(1);
    expect(batches.spar.count).toBe(1);
  });
  it('build in every style, size and use without broken parts', () => {
    for (let k = 0; k < 3; k++) {
      clearVillage();
      forgetChunks();
      [BARN, PUB, SHOP, BAKERY, SMITHY, MILL, FISHER, CHAPEL, HOME].forEach((u, i) =>
        st.houses.push(house(-32 + i * 8, 0, { k, u, w: 2.4 + i * 0.5, d: 5 - i * 0.3, n: 1 + (i % 3), a: i * 0.4 })),
      );
      build();
      for (const b of Object.values(batches))
        for (let i = 0; i < b.count * 16; i++) if (!Number.isFinite(b.matrix[i])) throw new Error('broken part');
    }
  });
  it('come by themselves around a crossing with houses, and give way to what the player wants', () => {
    street(Array(5).fill(undefined));
    st.houses.push(...[-6, 0, 6].map((x) => house(x, 4.2)));
    st.paths.push({
      p: [
        [-3, -12],
        [-3, 0.6],
        [-3, 12],
      ],
      s: 6,
    });
    build();
    const uses = () => [...plans.values()].map((p) => p.use);
    expect(uses().filter((u) => u === PUB)).toHaveLength(1);
    expect(uses().filter((u) => u === SHOP)).toHaveLength(1);
    const pub = st.houses.find((h) => plans.get(h.s)!.use === PUB)!;
    pub.u = HOME;
    build();
    expect(plans.get(pub.s)!.use).toBe(0);
  });
  it('have someone at work and guests who sit down, each in their own seat', () => {
    street([PUB, undefined, undefined, SMITHY, SHOP, undefined]);
    const seen = new Set<string>();
    let crowded = 0;
    pass(600, () => {
      const seated = people().filter((b) => !b.route.length && b.act === 'sit');
      for (const b of people()) if (!b.route.length && !b.inside) seen.add(b.act);
      for (const a of seated) for (const b of seated) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 0.3) crowded++;
    });
    expect([...seen]).toEqual(expect.arrayContaining(['sit', 'craft', 'talk']));
    expect(crowded).toBe(0);
  });
});

describe('nature', () => {
  const forest = () => {
    for (let i = 0; i < 100; i++) st.trees.push([-9 + (i % 10) * 1.7, -12 + Math.floor(i / 10) * 1.7, 1, (i % 8) / 10]);
    st.houses.push(house(12, 6), house(18, 6));
    st.paths.push({
      p: [
        [-20, 9],
        [0, 9.5],
        [24, 9],
      ],
      s: 5,
    });
    build();
    chartWoods();
  };
  it('grows ferns and mushrooms under trees, and nothing in houses or on paths', () => {
    startLand(false);
    build();
    chartWoods();
    const before = sprouts(0, 0, 56).filter((s) => s.kind === 'fern' && Math.abs(s.x + 1) < 7 && Math.abs(s.z + 4) < 7);
    expect(before).toHaveLength(0);
    forest();
    const all = sprouts(0, 0, 56);
    expect(all.filter((s) => s.kind === 'fern').length).toBeGreaterThan(15);
    expect(all.some((s) => s.kind === 'shroom')).toBe(true);
    for (const s of all) {
      expect(Number.isFinite(s.y)).toBe(true);
      expect(st.houses.some((h) => outside(h, s.x, s.z) < 0.05)).toBe(false);
      if (s.kind !== 'reed' && s.kind !== 'lily') expect(samp(H, s.x, s.z)).toBeGreaterThan(samp(W, s.x, s.z));
    }
  });
  it('is the same from wherever it is looked at', () => {
    forest();
    const key = (s: { kind: string; x: number; z: number }) => s.kind + s.x.toFixed(3) + ',' + s.z.toFixed(3),
      near = (l: ReturnType<typeof sprouts>) =>
        l
          .filter((s) => Math.abs(s.x) < 12 && Math.abs(s.z) < 12)
          .map(key)
          .sort();
    expect(near(sprouts(4, -8, 56))).toEqual(near(sprouts(0, 0, 56)));
  });
  it('has wild animals that stay out of houses and run from people', () => {
    forest();
    const wild = () => beings.filter((b) => ['stag', 'doe', 'rabbit'].includes(b.look) && !b.leaving);
    expect(wild().length).toBeGreaterThan(4);
    expect(kind('bird').length).toBeGreaterThan(2);
    pass(120, () => {
      for (const b of wild()) expect(st.houses.some((h) => outside(h, b.x, b.z) < 0)).toBe(false);
      for (const b of kind('bird')) expect(b.up ?? 0).toBeLessThan(25);
    });
    const one = wild()[0]!;
    poke(one.x + 0.5, one.z);
    const from = [one.x, one.z];
    pass(2);
    expect(Math.hypot(one.x - from[0]!, one.z - from[1]!)).toBeGreaterThan(1.5);
  });
});
