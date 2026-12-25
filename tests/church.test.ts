import { beforeEach, describe, expect, it } from 'vitest';
import { startLand } from '../src/core/scenes';
import { outside, rebuildGround } from '../src/core/terrain';
import type { House, Pt } from '../src/core/types';
import { CHAPEL, HOME } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { GRAVES, MEADOW, within } from '../src/core/yards';
import { buildParts, forgetChunks, world } from '../src/generators/build';
import { gateOf } from '../src/generators/yard';
import { toll } from '../src/life/church';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { washing } from '../src/life/washing';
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
const graves = () => world.things.filter((t) => t.what === 'grave');
const parish = (yard = true) => {
  st.paths.push({ p: [-24, -12, 0, 12, 24].map((x): Pt => [x, 12]), s: 5 });
  st.houses.push(house(0, 9, { w: 5, d: 3.6, u: CHAPEL }), ...[-18, -10, 9, 16].map((x) => house(x, 9)));
  if (yard) st.yards.push({ p: ring, s: 5 });
  build();
};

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

describe('a chapel', () => {
  it('has a graveyard in the yard beside it, with room at the gate, unless it is made into something else', () => {
    parish();
    expect(graves().length).toBeGreaterThan(12);
    const p = world.place.areas[0]!.p,
      gate = gateOf(st.yards[0]!)!;
    for (const g of graves()) {
      expect(within(p, g.x, g.z)).toBe(true);
      for (const q of gate) expect(Math.hypot(q[0] - g.x, q[1] - g.z)).toBeGreaterThan(1.5);
      expect(st.houses.every((h) => outside(h, g.x, g.z) > 1)).toBe(true);
    }
    st.yards[0]!.f = MEADOW;
    build();
    // then there are a few by the wall
    expect(graves().every((g) => !within(p, g.x, g.z))).toBe(true);
    st.yards[0]!.f = GRAVES;
    st.houses.shift();
    build();
    expect(graves().length).toBeGreaterThan(12);
  });
  it('has some graves of its own when there is no yard', () => {
    parish(false);
    expect(graves().length).toBeGreaterThan(1);
    expect(graves().length).toBeLessThan(7);
  });
  it('calls people in with its bell, and they come out again', () => {
    parish();
    const at = st.houses[0]!,
      start = toll.n;
    let most = 0,
      trips = 0,
      was = 0;
    pass(900, () => {
      const n = beings.filter((b) => b.id[0] === 'p' && b.inside && !b.route.length && outside(at, b.x, b.z) < 0.1);
      most = Math.max(most, n.length);
      if (was > 1 && !n.length) trips++;
      was = n.length && Math.max(was, n.length);
    });
    expect(toll.n - start).toBeGreaterThan(40);
    expect(most).toBeGreaterThan(1);
    expect(trips).toBeGreaterThan(0);
  });
  it('has a priest who sees to the graves, and people who come with flowers', () => {
    parish();
    const did = new Set<string>();
    let flowers = 0;
    pass(1100, () => {
      const p = beings.filter((b) => b.look === 'priest');
      expect(p).toHaveLength(1);
      if (!p[0]!.route.length && !p[0]!.inside) did.add(p[0]!.act);
      expect(st.houses.slice(1).some((h) => outside(h, p[0]!.x, p[0]!.z) < -0.3)).toBe(false);
      flowers = Math.max(flowers, beings.filter((b) => b.look === 'posy').length);
      for (const b of beings)
        if (b.act === 'pray' && !b.route.length && b.settled > 0.9)
          expect(graves().some((g) => Math.hypot(g.x - b.x, g.z - b.z) < 1.6)).toBe(true);
    });
    expect(did.size).toBeGreaterThan(3);
    expect(flowers).toBeGreaterThan(0);
    // and all is gone with the chapel
    st.houses.shift();
    build();
    pass(2);
    expect(beings.some((b) => ['priest', 'bell'].includes(b.look))).toBe(false);
  });
  it('is quiet at night and in the rain', () => {
    parish();
    pass(150);
    run.light = 2;
    pass(90);
    const n = toll.n;
    pass(300);
    expect(toll.n).toBe(n);
  });
});

describe('washing', () => {
  const street = () => {
    for (let i = 0; i < 5; i++)
      st.houses.push(house(i * 5 - 10, -3.6, { s: 40 + i * 3 }), house(i * 5 - 10, 3.6, { s: 90 + i * 5 }));
    build();
  };
  it('hangs between windows that face each other, clear of the houses', () => {
    street();
    const l = washing();
    expect(l.length).toBeGreaterThan(1);
    for (const o of l) {
      expect(o.long).toBeGreaterThan(1.8);
      for (let t = 0.1; t < 1; t += 0.2) {
        const x = o.a.x + (o.b.x - o.a.x) * t,
          z = o.a.z + (o.b.z - o.a.z) * t;
        expect(st.houses.every((h) => outside(h, x, z) > 0)).toBe(true);
      }
    }
  });
  it('goes out piece by piece while someone pulls, and comes in again', () => {
    street();
    let out = 0,
      most = 0,
      home = 0;
    const was = new Map(washing().map((o) => [o, o.out]));
    pass(600, () => {
      for (const o of washing()) {
        const n = o.wash.filter((b) => !b.inside).length;
        most = Math.max(most, n);
        if (o.way && o.out > 0.1 && o.who[0]) out++;
        // it does not move by itself, and whoever pulls lives there
        if (o.out !== was.get(o)) expect(o.who[0]?.b.id).toMatch(new RegExp(`^p${o.hs[0]}_`));
        was.set(o, o.out);
        if (!o.out && !o.way) home++;
      }
    });
    expect(out).toBeGreaterThan(20);
    expect(home).toBeGreaterThan(5);
    expect(most).toBeGreaterThan(2);
  });
  it('is taken in when it rains, and goes with the house', () => {
    street();
    pass(100);
    run.rain = true;
    pass(60);
    expect(washing().every((o) => !o.out && o.wash.every((b) => b.inside))).toBe(true);
    pass(10);
    expect(washing().every((o) => o.who.every((w) => !w))).toBe(true);
    st.houses.length = 0;
    build();
    pass(2);
    expect(beings.some((b) => ['wash', 'string'].includes(b.look))).toBe(false);
  });
});
