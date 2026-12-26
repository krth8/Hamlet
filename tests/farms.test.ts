import { beforeEach, describe, expect, it } from 'vitest';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import type { House, Pt } from '../src/core/types';
import { SHOP, WEAVER } from '../src/core/uses';
import { clearVillage, pack, st, unpack } from '../src/core/village';
import { COWS, FIELD, HORSES, MEADOW, PICKET, PIGS, POLES, SHEEP, STONES, within } from '../src/core/yards';
import { buildParts, forgetChunks, world } from '../src/generators/build';
import { setKnife } from '../src/generators/parts';
import { gateOf, yard } from '../src/generators/yard';
import type { Being } from '../src/life/being';
import { DAIRY, HENS } from '../src/core/catalog';
import { forgetGoods, has, stores } from '../src/life/goods';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { clear, joined, lengthOf, route, spot } from '../src/world/roads';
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
const ring: Pt[] = [
  [-7, -7],
  [7, -7],
  [7, 6],
  [-7, 6],
  [-7, -6],
];
/** A barn and a farmhouse on a road, with a pasture behind them */
const farm = (f?: number) => {
  st.paths.push({ p: [-24, -12, 0, 12, 24].map((x): Pt => [x, 12]), s: 5 });
  st.houses.push(house(0, 9, { w: 6.4, d: 4, u: 1 }), house(9, 9, { n: 2 }));
  st.yards.push({ p: ring, s: 5, ...(f === undefined ? {} : { f }) });
  build();
};
const pass = (seconds: number, look?: () => void) => {
  for (let i = 0; i < seconds * 10; i++) {
    run.time += 0.1;
    stepLife(0.1);
    if (i % 5 === 0) look?.();
  }
};
const kind = (k: string) => beings.filter((b) => b.look === k && !b.leaving && b.id[0] === 's');
const inside = (b: Being) => within(world.place.areas[0]!.p, b.x, b.z);

beforeEach(() => {
  forgetChunks();
  forgetBeings();
  forgetGoods();
  clearVillage();
  startLand(false);
  Object.assign(run, { light: 0, rain: false, winter: false, spring: false, year: 1.5 });
  settle();
  // what is built next was always there, with everybody at home
  forgetBeings();
});

describe('the way there', () => {
  it('is along a path that is close by, and over the grass when the path goes a long way around', () => {
    st.paths.push({ p: [-10, -5, 0, 5, 10].map((x): Pt => [x, 0]), s: 5 });
    build();
    const off = (way: Pt[]) => way.filter(([, z]) => Math.abs(z) < 0.6).length;
    // eight metres, with a path a step away
    expect(off(route(spot(-4, 1.4), spot(4, 1.4))!)).toBeGreaterThan(4);
    st.paths.length = 0;
    st.paths.push({
      p: [
        [-5, 0],
        [-6, 14],
        [0, 20],
        [6, 14],
        [5, 0],
      ],
      s: 6,
    });
    build();
    expect(route(spot(-5, 0), spot(5, 0))).toHaveLength(1);
  });
  it('leads over the grass from one path to another, but not for those who ride', () => {
    st.paths.push({ p: [-20, -15, -8].map((x): Pt => [x, 0]), s: 5 }, { p: [8, 15, 20].map((x): Pt => [x, 3]), s: 6 });
    // so that nobody can see from one to the other
    st.houses.push(house(-14, 5), house(16, -3));
    build();
    const [a, b] = [spot(-19, 0), spot(20, 3)];
    expect(joined(a, b)).toBe(true);
    expect(lengthOf(route(a, b)!)).toBeLessThan(45);
    expect(route(a, b, true)).toBeNull();
  });
  it('goes in through the gate of a pasture', () => {
    farm();
    const way = route(spot(9, 12), spot(0, 0, 30))!;
    expect(way).not.toBeNull();
    way.forEach((q, i) => i && expect(clear(way[i - 1]!, q)).toBe(true));
  });
});

describe('a pasture', () => {
  it('has the animals that were chosen, and keeps them when it is saved', () => {
    const looks: [number | undefined, string[]][] = [
      [undefined, ['sheep']],
      [SHEEP, ['sheep']],
      [COWS, ['cow']],
      [PIGS, ['pig', 'goat', 'hen']],
      [HORSES, ['cob']],
    ];
    farm();
    for (const [f, l] of looks) {
      if (f === undefined) delete st.yards[0]!.f;
      else st.yards[0]!.f = f;
      build();
      pass(2);
      for (const k of ['sheep', 'cow', 'pig', 'goat', 'hen', 'cob'])
        expect(kind(k).length > 0, k + ' in ' + f).toBe(l.includes(k));
    }
    unpack(JSON.parse(JSON.stringify(pack(0))));
    expect(st.yards[0]!.f).toBe(HORSES);
    st.yards[0]!.f = MEADOW;
    build();
    pass(2);
    expect(beings.some((b) => b.id[0] === 's' && !b.leaving)).toBe(false);
    expect(world.things.some((t) => t.what === 'flowers')).toBe(true);
  });
  it('is tended: cows are milked where they stand, and pigs come when they are fed', () => {
    farm(COWS);
    let milked = 0,
      alone = 0;
    pass(1200, () => {
      expect(kind('cow').every(inside)).toBe(true);
      for (const b of beings)
        if (b.act === 'milk' && !b.route.length) {
          milked++;
          if (!kind('cow').some((c) => Math.hypot(c.x - b.x, c.z - b.z) < 1.3)) alone++;
        }
    });
    expect(milked).toBeGreaterThan(10);
    expect(alone / milked).toBeLessThan(0.1);
    st.yards[0]!.f = PIGS;
    build();
    let fed = 0;
    pass(400, () => {
      expect(kind('pig').every(inside)).toBe(true);
      if (beings.some((b) => b.act === 'sow' && kind('pig').some((c) => Math.hypot(c.x - b.x, c.z - b.z) < 3))) fed++;
    });
    expect(fed).toBeGreaterThan(3);
  });
  it('sends milk and eggs to the shop', () => {
    st.houses.push(house(-12, 9, { u: SHOP }), house(-18, 9, { u: WEAVER }));
    farm(COWS);
    const shop = () => stores.find((s) => s.use === SHOP)!;
    expect(stores.some((s) => s.use === DAIRY)).toBe(true);
    let most = 0,
      carts = 0;
    pass(900, () => {
      most = Math.max(most, has(shop(), 'milk'));
      // on a cart, or by hand when it is not far
      if (beings.some((b) => b.look === 'kegs' || (['barrow', 'basket'].includes(b.kit!) && b.route.length > 0)))
        carts++;
    });
    expect(most).toBeGreaterThan(1);
    expect(carts).toBeGreaterThan(0);
    st.yards[0]!.f = PIGS;
    build();
    expect(stores.some((s) => s.use === HENS)).toBe(true);
  });
});

describe('the shepherd', () => {
  it('takes the flock out through the gate by day, and has them all home again', () => {
    farm();
    let out = 0,
      trips = 0,
      was = 0,
      far = 0;
    const look = () => {
      const n = kind('sheep').filter((b) => !inside(b)).length;
      if (n) {
        out++;
        expect(beings.some((b) => b.id[0] === 'p' && !b.inside && !b.leaving)).toBe(true);
      }
      if (was && !n) trips++;
      was = n;
      for (const b of kind('sheep')) {
        far = Math.max(far, Math.hypot(b.x, b.z));
        expect(st.houses.some((h) => Math.abs(b.x - h.x) < h.w / 2 - 0.3 && Math.abs(b.z - h.z) < h.d / 2 - 0.3)).toBe(
          false,
        );
      }
    };
    pass(1800, look);
    expect(out).toBeGreaterThan(40);
    expect(trips).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(12);
    // at dusk they turn back, whatever they were doing
    run.light = 2;
    pass(200);
    for (let i = 0; i < 200; i++) {
      pass(0.5);
      expect(kind('sheep').every(inside)).toBe(true);
    }
  });
  it('comes to no harm when the village is changed in the middle of it', () => {
    farm();
    for (let i = 0; i < 6; i++) {
      for (let k = 0; k < 600 && kind('sheep').every(inside); k++) pass(1);
      pass(i * 6);
      if (i === 1) st.houses.push(house(-9, 9));
      if (i === 2) st.paths.length = 0;
      if (i === 3) st.yards.push({ p: ring.map(([x, z]): Pt => [x + 18, z - 4]), s: 6, k: 1 });
      if (i === 4) st.houses.splice(1, 2);
      if (i === 5) st.yards.shift();
      build();
      pass(20);
      if (i > 4) break;
    }
    expect(kind('sheep').filter((b) => b.id.startsWith('s5_'))).toHaveLength(0);
  });
});

describe('the plough', () => {
  it('is only out in the spring', () => {
    farm(HORSES);
    st.yards.push({ p: ring.map(([x, z]): Pt => [x * 0.8 + 16, z * 0.8]), s: 7, k: FIELD });
    build();
    pass(300);
    expect(beings.some((b) => b.look === 'plough')).toBe(false);
  });
  it('is drawn over the field by a horse, and the horse is home again afterwards', () => {
    farm(HORSES);
    st.yards.push({ p: ring.map(([x, z]): Pt => [x * 0.8 + 16, z * 0.8]), s: 7, k: FIELD });
    Object.assign(run, { spring: true, year: 0.2 });
    build();
    let at = 0,
      steers = 0;
    pass(700, () => {
      const p = beings.find((b) => b.look === 'plough' && !b.leaving),
        m = beings.find((b) => b.act === 'steer' && b.pose);
      if (p && p.v > 0.3) at++;
      if (m && p) {
        steers++;
        expect(Math.hypot(m.x - p.x, m.z - p.z)).toBeLessThan(1.4);
        expect(within(world.place.areas[1]!.p, p.x, p.z) || Math.abs(p.x - 16) < 8).toBe(true);
      }
    });
    expect(at).toBeGreaterThan(20);
    expect(steers).toBeGreaterThan(20);
    run.light = 2;
    pass(150);
    expect(beings.some((b) => b.look === 'plough')).toBe(false);
    expect(kind('cob').every(inside)).toBe(true);
  });
});

describe('the young', () => {
  it('are born in the spring and grow until winter', () => {
    Object.assign(run, { spring: true, year: 0.01 });
    farm(COWS);
    st.yards[0]!.p = ring.map(([x, z]): Pt => [x * 1.4, z * 1.4 - 4]);
    build();
    const all = () => kind('cow').filter((b) => b.size < 0.75);
    expect(kind('cow').length).toBeGreaterThan(1);
    expect(all()).toHaveLength(0);
    run.year = 0.35;
    pass(3);
    const lambs = all().length,
      small = Math.max(...all().map((b) => b.size));
    expect(lambs).toBeGreaterThan(0);
    Object.assign(run, { spring: false, year: 2.6 });
    pass(1);
    expect(all()).toHaveLength(lambs);
    expect(Math.min(...all().map((b) => b.size))).toBeGreaterThan(small);
  });
});

describe('a fence', () => {
  it.each([PICKET, STONES, POLES])('of kind %i has its gate where they go through', (k) => {
    let most = 0;
    for (const [dx, long] of [0, 0.37, 0.8, 1.3].entries()) {
      const y = { p: ring.map(([x, z]): Pt => [x + dx * 0.1 + (x > 0 ? long : 0), z]), s: 5, k, f: SHEEP },
        [a, b] = gateOf(y)!,
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let there = 0,
        by = 0;
      setKnife((t, m) => {
        const [x, z] = [m.elements[12]! - a[0], m.elements[14]! - a[1]],
          u = (x * (b[0] - a[0]) + z * (b[1] - a[1])) / l,
          v = (x * (b[1] - a[1]) - z * (b[0] - a[0])) / l;
        // the leaves swing in from posts on both sides, and nothing lies across
        if (Math.abs(v) < 0.1 && u > 0.3 && u < l - 0.3) there++;
        if (Math.abs(v) < 0.1 && Math.abs(u) < 0.1) by++;
        return [[t, m]];
      });
      yard(y, 0, false);
      setKnife(null);
      expect(there, `across, ${long}`).toBe(0);
      expect(by).toBeGreaterThan(0);
      most += by;
    }
    expect(most).toBeGreaterThan(3);
  });
});
