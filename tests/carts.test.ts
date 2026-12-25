import { beforeEach, expect, it } from 'vitest';
import { startLand } from '../src/core/scenes';
import { outside, rebuildGround } from '../src/core/terrain';
import type { Pt } from '../src/core/types';
import { BAKERY, HOME, MILL, PUB, SHOP, SMITHY } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks, plans } from '../src/generators/build';
import { out } from '../src/life/being';
import { setOut } from '../src/life/carts';
import { idOf } from '../src/core/catalog';
import {
  APIARY,
  BREWERY,
  COOPER,
  HOPS,
  MALTHOUSE,
  SAWMILL,
  SMELTER,
  VINEYARD,
  WINDMILL,
  WINERY,
} from '../src/core/trades';
import { buy, has, market, stores } from '../src/life/goods';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { run } from '../src/state';
import { turnSky, turnYear } from '../src/weather';

const pass = (seconds: number, look?: () => void) => {
  for (let i = 0; i < seconds * 10; i++) {
    run.time += 0.1;
    stepLife(0.1);
    look?.();
  }
};
const on = (look: string) => beings.filter((b) => b.look === look && b.id[0] === 'z' && !b.leaving);
const at = (use: number) => stores.find((s) => s.use === use)!;

beforeEach(() => {
  forgetChunks();
  clearVillage();
  forgetBeings();
  startLand(false);
  run.light = 0;
  turnYear('summer');
  turnSky('fair');
  [MILL, HOME, BAKERY, HOME, SHOP].forEach((u, i) =>
    st.houses.push({ x: i * 9 - 18, z: -5, w: 4.6, d: 4, a: 0, n: 2, s: 300 + i * 7, c: 0, k: 0, y: 0, u }),
  );
  st.paths.push({ p: [-34, -12, 0, 12, 34].map((x): Pt => [x, 0]), s: 5 });
  rebuildGround();
  buildParts();
  settle();
});

it('brings corn to the mill, flour to the baker and bread to the shop', () => {
  let bread = 0,
    walls = 0,
    folded = 0,
    trips = 0,
    was = 0;
  const seen = new Set<string>();
  pass(1400, () => {
    bread = Math.max(bread, has(at(SHOP), 'bread'));
    const now = on('cart').length;
    if (now > was) trips++;
    was = now;
    for (const b of on('sacks').concat(on('crates'))) if (b.here > 0.5) seen.add(b.tints[0]);
    for (const h of on('horse')) {
      if (st.houses.some((o) => !plans.get(o.s)?.pass && outside(o, h.x, h.z) < -0.1)) walls++;
      const c = beings.find((b) => b.id === h.id.slice(0, -1) + 'c')!;
      if (Math.abs(Math.hypot(c.x - h.x, c.z - h.z) - 1.62) > 0.3 || Math.cos(c.a - h.a) < 0.5) folded++;
    }
  });
  expect(trips).toBeGreaterThan(2);
  expect(bread).toBeGreaterThan(1);
  // corn, flour and bread at least
  expect(seen.size).toBeGreaterThan(2);
  expect([walls, folded]).toEqual([0, 0]);
});
it('has people come to the cart when it is open, and it leaves again', () => {
  let most = 0,
    baskets = 0;
  pass(1600, () => {
    if (market.until > run.time)
      most = Math.max(
        most,
        beings.filter((b) => b.id[0] === 'p' && out(b) && Math.hypot(b.x - market.at[0], b.z - market.at[1]) < 2)
          .length,
      );
    baskets += +beings.some((b) => b.id[0] === 'p' && b.kit === 'basket' && b.route.length > 0);
  });
  expect(most).toBeGreaterThan(1);
  expect(baskets).toBeGreaterThan(20);
  run.light = 2;
  pass(300);
  expect(beings.some((b) => b.id[0] === 'z')).toBe(false);
});
it('is gone with the place it was going to, and shelves can be empty', () => {
  if (!on('cart').length) expect(setOut()).toBe(true);
  pass(2);
  expect(on('cart').length).toBeGreaterThan(0);
  for (let i = 0; i < 20; i++) buy(at(BAKERY).h.s);
  expect(buy(at(BAKERY).h.s)).toBe(false);
  expect(buy(-1)).toBe(false);
  st.houses = [];
  st.paths = [];
  buildParts();
  settle();
  pass(2);
  expect(on('cart')).toHaveLength(0);
});

it('takes what the mill, the brewery and the smelter make to those who want it', () => {
  st.houses = [];
  [BAKERY, PUB, SMITHY].forEach((u, i) =>
    st.houses.push({ x: i * 12 - 12, z: -5, w: 4.6, d: 4, a: 0, n: 2, s: 400 + i * 7, c: 0, k: 0, y: 0, u }),
  );
  st.fun = [WINDMILL, BREWERY, SMELTER].map((k, i) => ({ x: i * 15 - 15, z: 9, a: Math.PI, s: 60 + i, k }));
  rebuildGround();
  buildParts();
  settle();
  for (const k of [WINDMILL, BREWERY, SMELTER]) expect(at(idOf(k)).way.node, `kind ${k}`).toBeGreaterThanOrEqual(0);
  const most: Record<string, number> = {};
  pass(2600, () => {
    for (const [u, g] of [
      [idOf(WINDMILL), 'flour'],
      [BAKERY, 'bread'],
      [idOf(BREWERY), 'beer'],
      [PUB, 'beer'],
      [idOf(SMELTER), 'iron'],
      [SMITHY, 'tools'],
    ] as const)
      most[u + g] = Math.max(most[u + g] ?? 0, has(at(u), g));
  });
  expect(
    Object.values(most).filter((n) => n > 1),
    JSON.stringify(most),
  ).toHaveLength(6);
});

it('brings hops and malt to the brewery, planks to the cooper, and grapes, barrels and honey to where they are used', () => {
  st.houses = [];
  [PUB, SHOP].forEach((u, i) =>
    st.houses.push({ x: i * 9 + 19, z: -6, w: 4.6, d: 4, a: 0, n: 2, s: 400 + i * 7, c: 0, k: 0, y: 0, u }),
  );
  st.fun = [
    ...[HOPS, MALTHOUSE, BREWERY, APIARY].map((k, i) => ({ x: i * 16 - 24, z: 7, a: Math.PI, s: 60 + i, k })),
    ...[SAWMILL, COOPER, WINERY, VINEYARD].map((k, i) => ({ x: i * 13 - 32, z: -9, a: 0, s: 70 + i, k })),
  ];
  rebuildGround();
  buildParts();
  settle();
  const wanted = [
      [idOf(BREWERY), 'hops'],
      [idOf(BREWERY), 'malt'],
      [idOf(BREWERY), 'beer'],
      [idOf(COOPER), 'planks'],
      [idOf(WINERY), 'grapes'],
      [idOf(WINERY), 'wine'],
      [SHOP, 'honey'],
    ] as const,
    most: Record<string, number> = {};
  pass(3000, () => {
    for (const [u, g] of wanted) most[u + g] = Math.max(most[u + g] ?? 0, has(at(u), g));
  });
  expect(
    Object.values(most).filter((n) => n >= 1),
    JSON.stringify(most),
  ).toHaveLength(wanted.length);
});
