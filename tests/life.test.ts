import { beforeEach, describe, expect, it } from 'vitest';
import { H, W, pathAt, samp, trodden } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { turnDay, unpackDay } from '../src/clock';
import { outside, rebuildGround } from '../src/core/terrain';
import type { House, Pt } from '../src/core/types';
import { clearVillage, pack, st, unpack } from '../src/core/village';
import {
  BARN,
  BAKERY,
  CHAPEL,
  FISHER,
  FLORIST,
  HOME,
  JOINER,
  KEEP,
  MILL,
  POTTER,
  PUB,
  SHOP,
  SMITHY,
  WEAVER,
} from '../src/core/uses';
import { sculpt } from '../src/core/sculpt';
import { FIELD, edge, within } from '../src/core/yards';
import { buildParts, forgetChunks, plans, world } from '../src/generators/build';
import { batches } from '../src/generators/parts';
import { out } from '../src/life/being';
import { beings, poke, settle, stepLife, forgetBeings } from '../src/life/life';
import { chartWoods, sprouts, sproutsOf } from '../src/world/nature';
import { STEPS, footing, beside, fort } from '../src/world/fort';
import { clear, doors, fenced, floorAt, route, toWall } from '../src/world/roads';
import { section, sidesBy } from '../src/generators/section';
import { seats } from '../src/generators/inside';
import { bedsIn } from '../src/life/census';
import { indoors } from '../src/life/indoors';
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
  unpackDay();
  forgetChunks();
  clearVillage();
  startLand(false);
  run.light = 0;
  settle();
  pass(2);
  // what is built next was always there, with everybody at home
  forgetBeings();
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
      here = () => kind('sheep').every((b) => within(p, b.x, b.z)),
      // unless there is somebody with them, see farms.test
      inside = () => expect(here() || beings.some((b) => b.kit === 'crook')).toBe(true);
    pass(400, inside);
    run.light = 2;
    // they may have been on their way out, so they get a while to come back
    pass(260);
    pass(200, () => expect(here()).toBe(true));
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
    pass(1000, () => {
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
    expect([...seen]).toContain('halt talk');
    // whichever of these there was to do in the field
    expect(['work', 'sow', 'reap'].some((k) => seen.has(k))).toBe(true);
    expect(far.size).toBeGreaterThan(0);
  });
  it('never walk through walls or wade through the stream', () => {
    village();
    let wrong = 0,
      steps = 0;
    pass(300, () => {
      // those who lean out of a window are half inside
      for (const b of people().filter((q) => out(q) && !q.pose)) {
        steps++;
        if (st.houses.some((h) => !plans.get(h.s)!.pass && toWall(h, b.x, b.z) < -0.6)) wrong++;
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
  it('have children who run after one another', () => {
    village();
    for (const h of st.houses) Object.assign(h, { n: 3 });
    build();
    const kids = () => people().filter((b) => b.look === 'child' || b.look === 'tot');
    expect(kids().length).toBeGreaterThan(2);
    let together = 0,
      hops = 0;
    pass(1500, () => {
      const about = kids().filter(out);
      if (
        about.some((a) => about.some((b) => a !== b && a.v > 1.2 && b.v > 1.2 && Math.hypot(a.x - b.x, a.z - b.z) < 5))
      )
        together++;
      if (about.some((b) => b.act === 'play')) hops++;
      for (const b of about)
        if (st.houses.some((h) => !plans.get(h.s)!.pass && toWall(h, b.x, b.z) < -0.6)) throw new Error('in a wall');
    });
    expect(together).toBeGreaterThan(10);
    expect(hops).toBeGreaterThan(10);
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
    for (const uses of [
      [FLORIST, WEAVER, POTTER, JOINER],
      [PUB, SHOP, BAKERY, SMITHY, MILL, FISHER],
    ]) {
      clearVillage();
      street(uses);
      st.houses.forEach((h, i) => {
        expect(of(i).use).toBe(h.u);
        expect(of(i).stall).not.toBeNull();
      });
    }
    expect(batches.sail.count).toBe(1);
    expect(batches.spar.count).toBe(1);
  });
  it('build in every style, size and use without broken parts', () => {
    for (let k = 0; k < 3; k++) {
      clearVillage();
      forgetChunks();
      [BARN, PUB, SHOP, BAKERY, SMITHY, MILL, FISHER, CHAPEL, HOME, FLORIST, WEAVER, POTTER, JOINER].forEach((u, i) =>
        st.houses.push(house(-32 + i * 8, 0, { k, u, w: 2.4 + i * 0.5, d: 5 - i * 0.3, n: 1 + (i % 3), a: i * 0.4 })),
      );
      build();
      for (const b of Object.values(batches))
        for (let i = 0; i < b.count * 16; i++) if (!Number.isFinite(b.matrix[i])) throw new Error('broken part');
    }
  });
  it('come by themselves in a fair mix, stay what they are, and give way to what the player wants', () => {
    for (let i = 0; i < 40; i++) {
      st.houses.push(house((i % 8) * 6 - 21, Math.floor(i / 8) * 6 - 12, { s: 1000 + i * 37 }));
      if (i === 19) build();
    }
    const early = st.houses.slice(0, 20).map((h) => h.t);
    build();
    expect(st.houses.slice(0, 20).map((h) => h.t)).toEqual(early);
    const uses = st.houses.map((h) => h.t!),
      count = (u: number) => uses.filter((v) => v === u).length;
    expect(count(0)).toBeGreaterThan(15);
    expect(count(0)).toBeLessThan(32);
    expect(new Set(uses).size).toBeGreaterThan(6);
    // no lake, no fishermen, and nobody needs four pubs
    expect(count(FISHER)).toBe(0);
    for (const u of [PUB, SHOP, BAKERY, CHAPEL, FLORIST]) expect(count(u)).toBeLessThan(5);
    const some = st.houses.find((h) => h.t)!;
    some.u = HOME;
    build();
    expect(plans.get(some.s)!.use).toBe(0);
    expect(plans.get(st.houses[39]!.s)!.use).toBe(uses[39]);
  });
  it('have someone at work and guests who sit down, each in their own seat', () => {
    street([PUB, undefined, undefined, SMITHY, SHOP, undefined]);
    // the light stands still, so that it is neither empty nor full
    turnDay('day');
    const seen = new Set<string>();
    let crowded = 0;
    pass(1500, () => {
      const seated = people().filter((b) => !b.route.length && b.act === 'sit');
      for (const b of people()) if (!b.route.length && !b.inside) seen.add(b.act);
      for (const a of seated) for (const b of seated) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 0.3) crowded++;
    });
    expect([...seen]).toEqual(expect.arrayContaining(['sit', 'craft', 'talk']));
    expect(crowded).toBe(0);
  });
});

describe('horses', () => {
  it('go round by the gentle road where the short one is a stair', () => {
    sculpt(0, 0, 7, 'up', 0, 3);
    st.houses.push(house(-16, -2), house(16, -2));
    st.paths.push(
      {
        p: [
          [-16, 1],
          [-8, 1],
          [0, 1],
          [8, 1],
          [16, 1],
        ],
        s: 5,
      },
      {
        p: [
          [-14, 1],
          [-13, 9],
          [-8, 17],
          [0, 19],
          [8, 17],
          [13, 9],
          [14, 1],
        ],
        s: 6,
      },
    );
    build();
    const [a, b] = [doors[0]!, doors[1]!],
      climb = (way: Pt[]) =>
        Math.max(
          ...way.slice(1).map((q, i) => {
            const p = way[i]!;
            return Math.abs(floorAt(...q) - floorAt(...p)) / Math.max(0.5, Math.hypot(q[0] - p[0], q[1] - p[1]));
          }),
        ),
      ride = route(a, b, true)!;
    expect(ride).not.toBeNull();
    expect(climb(ride)).toBeLessThan(0.42);
    // with only the stairs left, they stay at home
    st.paths.pop();
    build();
    expect(route(doors[0]!, doors[1]!)).not.toBeNull();
    expect(route(doors[0]!, doors[1]!, true)).toBeNull();
  });
});

describe('riders', () => {
  it('get down outside, and leave the horse there while they are in', () => {
    const line: Pt[] = [];
    for (let x = -26; x <= 26; x += 4) line.push([x, 1.2]);
    st.paths.push({ p: line, s: 5 });
    for (let i = 0; i < 8; i++) st.houses.push(house(-24 + i * 6.8, -2.4, { s: 700 + i * 13, n: 3 }));
    build();
    let rode = 0,
      waits = 0;
    const look = () => {
      for (const b of people()) {
        const horse = beings.find((q) => q.id === 'q' + b.id);
        if (b.look === 'rider') {
          rode++;
          expect(b.v).toBeLessThan(2);
          expect(b.inside).toBe(false);
          expect(Math.min(...st.houses.map((h) => outside(h, b.x, b.z)))).toBeGreaterThan(0.45);
          expect(horse!.here).toBe(0);
        } else if (horse && out(horse)) {
          waits++;
          expect(Math.min(...st.houses.map((h) => outside(h, horse.x, horse.z)))).toBeGreaterThan(0.45);
        }
      }
    };
    // nobody rides every day
    for (let i = 0; i < 6 && rode <= 20; i++) pass(1800, look);
    expect(rode).toBeGreaterThan(20);
    expect(waits).toBeGreaterThan(100);
  });
});

describe('a house cut open', () => {
  it('has rooms and people inside in every use, and nothing in front of the cut', () => {
    const all = [BARN, PUB, SHOP, BAKERY, SMITHY, MILL, FISHER, CHAPEL, HOME, KEEP, FLORIST, WEAVER, POTTER, JOINER];
    for (const [i, u] of all.entries())
      for (const yaw of [0.3, 2.2]) {
        clearVillage();
        forgetChunks();
        const h = house(0, 0, { u, k: i % 3, n: 1 + (i % 3), w: 4.6, d: 3.6 });
        st.houses.push(h, house(12, 0));
        section.h = h;
        section.sides = sidesBy(yaw, h);
        build();
        pass(20);
        expect(seats.length).toBeGreaterThan(0);
        // whoever lives there comes home soon. Nobody lives in a barn without land, and nobody is made up.
        if (bedsIn(h)) {
          let seen = 0;
          for (let i = 0; i < 12 && !seen; i++, pass(10)) seen = indoors.filter((b) => b.here > 0.9).length;
          expect(seen, `${u}`).toBeGreaterThan(0);
        } else expect(indoors.filter((b) => b.id.startsWith('inx'))).toHaveLength(0);
        for (const b of indoors) expect(outside(h, b.x, b.z)).toBeLessThan(0.1);
        for (const b of Object.values(batches))
          for (let k = 0; k < b.count * 16; k++) if (!Number.isFinite(b.matrix[k])) throw new Error('broken part');
      }
    section.h = null;
    build();
    pass(0.2);
    expect(indoors).toHaveLength(0);
  });
  it('keeps its rooms as they are when seen from another side', () => {
    const h = house(0, 0, { n: 3 });
    st.houses.push(h);
    Object.assign(section, { h, sides: [0], front: 0, since: 1 });
    build();
    const was = seats,
      whole = batches.block.count;
    section.sides = sidesBy(3.4, h);
    build();
    expect(section.front).toBe(0);
    expect(section.sides).not.toContain(0);
    expect(seats).toBe(was);
    expect(batches.block.count).not.toBe(whole);
    section.h = null;
  });
  it('is whole again afterwards', () => {
    st.houses.push(house(0, 0, { n: 2 }));
    build();
    const before = batches.block.matrix.slice(0, batches.block.count * 16);
    section.h = st.houses[0]!;
    buildParts();
    expect(batches.block.count * 16).not.toBe(before.length);
    section.h = null;
    buildParts();
    expect(batches.block.matrix.slice(0, batches.block.count * 16)).toEqual(before);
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
    expect(all.filter((s) => s.kind === 'fern').length).toBeGreaterThan(5);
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
    // and plot by plot, each spot once
    expect(near(sproutsOf(0, 0, 56, true))).toEqual(near(sprouts(0, 0, 56)));
    expect(near(sproutsOf(4, -8, 56, false))).toEqual(near(sprouts(0, 0, 56)));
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

describe('castles', () => {
  const castle = (k?: number) => {
    st.walls.push({ p: ring.map(([x, z]): Pt => [x * 1.7, z * 1.7]), s: 5, ...(k ? { k } : {}) });
    st.paths.push({
      p: [
        [0, 24],
        [0, 14],
        [0, 3],
      ],
      s: 7,
    });
    build();
    return world.place.forts[0]!;
  };
  it('stand straight between towers, with one gate where the path comes in', () => {
    for (const k of [0, 1]) {
      clearVillage();
      forgetChunks();
      const f = castle(k);
      expect(f.closed).toBe(true);
      expect(f.corners.filter((c) => c.tower).length).toBeGreaterThanOrEqual(4);
      expect(f.sides.flatMap((s) => s.gates)).toHaveLength(1);
      // outside is outside
      for (const s of f.sides) {
        expect(within(f.p, ...beside(s, s.len / 2, 0.5))).toBe(false);
        expect(within(f.p, ...beside(s, s.len / 2, -0.5))).toBe(true);
      }
      for (const b of Object.values(batches))
        for (let i = 0; i < b.count * 16; i++) if (!Number.isFinite(b.matrix[i])) throw new Error('broken part');
    }
  });
  it('always have the gate where the path is, whatever the shape', () => {
    for (let q = 0; q < 40; q++) {
      clearVillage();
      startLand(false);
      const R = 8 + (q % 5),
        a = q * 0.41;
      st.walls.push({
        s: q + 1,
        p: Array.from({ length: 41 }, (_, i): Pt => {
          const [c, s] = [Math.cos(i * 0.157), Math.sin(i * 0.157)],
            k = q % 3 ? R / Math.max(Math.abs(c), Math.abs(s)) : R;
          return [c * k, s * k * (q % 3 === 2 ? 0.7 : 1)];
        }),
      });
      st.paths.push({ s: 3, p: [2.3, 1.7, 1.2, 0.6, 0].map((k): Pt => [Math.cos(a) * R * k, Math.sin(a) * R * k]) });
      rebuildGround();
      const gates = fort(st.walls[0]!).sides.flatMap((s) => s.gates.map((g) => beside(s, g.at, 0)));
      expect(gates).toHaveLength(1);
      expect(trodden(...gates[0]!)).toBeGreaterThan(70);
    }
  });
  it('can only be entered through the gate', () => {
    castle();
    expect(clear([0, 14], [0, 4])).toBe(true);
    for (const [x, z] of [
      [5, 14],
      [-5, 14],
      [14, 0],
      [-14, 2],
    ] as Pt[])
      expect(clear([x, z], [x * 0.3, z * 0.3])).toBe(false);
  });
  it('keep their walk above the ground, on a hillside too', () => {
    for (let i = 0; i < 20; i++) sculpt(-6, -6, 6, 'up', 0, 0.2);
    const f = castle();
    for (const s of f.sides)
      for (let t = 0; t <= s.len; t += 0.5)
        expect(s.ya + ((s.yb - s.ya) * t) / s.len - samp(H, ...beside(s, t, 0))).toBeGreaterThan(1.9);
  });
  it('have guards at the gate and up on the wall, who only leave it by the steps', () => {
    const f = castle();
    const all = kind('guard'),
      up = all.filter((b) => b.level);
    expect(all.filter((b) => b.id.includes('gate'))).toHaveLength(2);
    expect(up.length).toBeGreaterThan(0);
    pass(120, () => {
      for (const b of up) {
        if (footing(f, b.x, b.z) !== null) continue;
        const foot = beside(f.sides[f.stairs!.side]!, f.stairs!.at + f.stairs!.way * f.stairs!.long, STEPS.out);
        expect(Math.hypot(b.x - foot[0], b.z - foot[1])).toBeLessThan(4);
      }
    });
  });
  it('are saved, can be undone, and old villages open without them', () => {
    castle();
    const saved = JSON.parse(JSON.stringify(pack(0)));
    clearVillage();
    unpack(saved);
    expect(st.walls).toHaveLength(1);
    delete saved.s.walls;
    unpack(saved);
    build();
    expect(st.walls).toHaveLength(0);
  });
  it('build a great tower of any size', () => {
    [3.6, 5, 9].forEach((w, i) =>
      st.houses.push(house(-20 + i * 14, 0, { w, d: 9 - w * 0.6, n: 1 + i * 2, u: KEEP, top: 0, k: i })),
    );
    build();
    for (const h of st.houses) expect(plans.get(h.s)!.use).toBe(KEEP);
    for (const b of Object.values(batches))
      for (let i = 0; i < b.count * 16; i++) if (!Number.isFinite(b.matrix[i])) throw new Error('broken part');
  });
});
