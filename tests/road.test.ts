import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('../src/render/lamps', () => ({ MAX: 60 }));
vi.mock('../src/render/stage', () => ({ U: { t: { value: 0 } }, scene: { add() {} } }));
vi.mock('../src/input/camera', () => ({ ct: { yaw: 0 } }));
import { Vector3 } from 'three/webgpu';
import { groundAt } from '../src/core/grid';
import { flowing } from '../src/core/bend';
import { curve } from '../src/core/curves';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import type { House, Pt, Stroke } from '../src/core/types';
import { clearVillage, pack, st, unpack } from '../src/core/village';
import { guardThe, outOf } from '../src/core/walls';
import { buildParts } from '../src/generators/build';
import { thingAt } from '../src/input/things';
import type { Hit } from '../src/input/pick';
import { out } from '../src/life/being';
import { setOut } from '../src/life/carts';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { run } from '../src/state';
import { turnSky, turnYear } from '../src/weather';
import { fenced, roadEnds, route } from '../src/world/roads';
import { fort } from '../src/world/fort';

const build = () => {
    rebuildGround();
    buildParts();
    settle();
  },
  pass = (seconds: number, look?: () => void) => {
    for (let i = 0; i < seconds * 10; i++) {
      run.time += 0.1;
      stepLife(0.1);
      look?.();
    }
  },
  onRoad = () => beings.filter((b) => b.id.startsWith('vr') && !b.leaving),
  house = (x: number, z: number): House => ({ x, z, w: 4, d: 3, a: 0, n: 1, s: 50 + x, c: 0, k: 0, y: 0, u: 9 });

beforeEach(() => {
  clearVillage();
  forgetBeings();
  startLand(false);
  run.light = 0;
  run.rain = false;
  turnYear('summer');
  turnSky('fair');
});

it('brings nobody along the roads before anything is built', () => {
  st.paths.push({ p: [-26, -9, 9, 26].map((x): Pt => [x, 0]), s: 5 });
  st.paths.push({ p: [-26, -9, 9, 26].map((z): Pt => [0, z]), s: 6 });
  build();
  pass(150, () => expect(beings.filter((b) => /^(v|z)/.test(b.id))).toHaveLength(0));
  expect(setOut()).toBe(false);
  st.houses.push(house(8, -8));
  build();
  pass(40);
  expect(onRoad().length).toBeGreaterThan(0);
  expect(beings.some((b) => b.look === 'cart')).toBe(true);
});
it('brings travellers along a long road, from one end to the other, past a single house', () => {
  st.paths.push({ p: [-26, -9, 9, 26].map((x): Pt => [x, 0]), s: 5 });
  st.houses.push(house(0, -16));
  build();
  let most = 0,
    rests = 0;
  const ends = new Map<string, Set<number>>();
  pass(260, () => {
    const l = onRoad();
    most = Math.max(most, l.length);
    for (const b of l) {
      if (!ends.has(b.id)) ends.set(b.id, new Set());
      if (out(b) && Math.abs(b.x) > 23) ends.get(b.id)!.add(Math.sign(b.x));
      if (out(b) && !b.route.length && Math.abs(b.x) < 20) rests++;
      expect(Math.abs(b.z)).toBeLessThan(4);
      expect(b.v).toBeLessThan(2);
    }
  });
  expect(ends.size).toBeGreaterThan(5);
  expect(most).toBeLessThan(13);
  expect(rests).toBeGreaterThan(30);
  expect([...ends.values()].filter((e) => e.size === 2).length).toBeGreaterThan(3);
  // the road is taken away, and nobody else comes
  st.paths = [];
  build();
  // those who are out there already walk on to where they were going
  pass(140);
  expect(onRoad()).toHaveLength(0);
});
it.each([
  [1.2, 0],
  [2.5, 0],
  [3.5, 0],
  [-2, 1.2],
  [-2, 2],
])('takes a road for one that was drawn in pieces, %s apart and %s to the side', (gap, aside) => {
  const long = (52 - 3 * gap) / 4;
  for (let i = 0; i < 4; i++) {
    const a = -26 + i * (long + gap);
    st.paths.push({ p: [a, a + long / 2, a + long].map((x): Pt => [x, i % 2 ? aside : 0]), s: 5 + i });
  }
  st.houses.push(house(0, -16));
  build();
  expect(roadEnds().map((l) => l.map((e) => Math.sign(e.x) * Math.round(Math.abs(e.x) / 2)))).toEqual([[-13, 13]]);
  const ends = new Map<string, Set<number>>();
  pass(150, () => {
    for (const b of onRoad())
      if (Math.abs(b.x) > 22) ends.set(b.id, (ends.get(b.id) ?? new Set<number>()).add(Math.sign(b.x)));
  });
  expect([...ends.values()].filter((e) => e.size === 2).length).toBeGreaterThan(1);
  const [a, b] = roadEnds()[0]!;
  expect(route(a!, b!, true)?.length).toBeGreaterThan(20);
});
it('keeps roads apart that are far from each other or have a fence between them', () => {
  st.paths.push({ p: [-20, -10, -5].map((x): Pt => [x, 0]), s: 5 }, { p: [5, 10, 20].map((x): Pt => [x, 0]), s: 6 });
  build();
  expect(roadEnds()).toHaveLength(2);
  st.paths = [
    { p: [-20, -10, -1.5].map((x): Pt => [x, 0]), s: 5 },
    { p: [1.5, 10, 20].map((x): Pt => [x, 0]), s: 6 },
  ];
  build();
  expect(roadEnds()).toHaveLength(1);
  st.yards.push({ p: [-8, -3, 3, 8].map((z): Pt => [0, z]), s: 9 });
  build();
  expect(roadEnds()).toHaveLength(2);
});
it('has nobody on a short path, and few set out at night', () => {
  st.paths.push({ p: [-5, 0, 5].map((x): Pt => [x, 0]), s: 5 });
  st.houses.push(house(0, -16));
  build();
  pass(60, () => expect(onRoad()).toHaveLength(0));
  clearVillage();
  st.paths.push({ p: [-26, 0, 26].map((x): Pt => [x, 0]), s: 6 });
  st.houses.push(house(0, -16));
  build();
  run.light = 2;
  pass(60, () => expect(onRoad()).toHaveLength(0));
});
it('goes to the village and back where the road ends there', () => {
  st.paths.push({ p: [-26, -9, 9, 18].map((x): Pt => [x, 0]), s: 5 });
  st.houses.push(house(18, -3));
  build();
  const seen = new Set<string>();
  pass(200, () => onRoad().forEach((b) => out(b) && b.x > 12 && seen.add(b.id)));
  expect(seen.size).toBeGreaterThan(1);
});
it('goes around what is built across the road, or gives up', () => {
  st.paths.push({ p: [-26, -9, 9, 26].map((x): Pt => [x, 0]), s: 5 });
  st.houses.push(house(0, -16));
  build();
  pass(40);
  expect(onRoad().length).toBeGreaterThan(0);
  st.yards.push({ p: [-6, -2, 2, 6].map((z): Pt => [0, z]), s: 9 });
  st.houses.push(house(9, 0));
  build();
  let inside = 0;
  pass(60, () => (inside += onRoad().filter((b) => out(b) && Math.abs(b.x) < 0.1 && fenced(b.x, b.z)).length));
  expect(inside).toBeLessThan(5);
});

const tap = (x: number, z: number, up = 0) => {
  const at = new Vector3(x, groundAt(x, z) + up, z),
    o = at.clone().add(new Vector3(4, 14, 6)),
    d = at.clone().sub(o).normalize();
  // on to the ground behind it
  const far = (o.y - groundAt(x, z)) / -d.y,
    g = o.clone().addScaledVector(d, far);
  return thingAt({ x: g.x, z: g.z, h: null, wall: null, ok: true, sight: { o, d }, far } as Hit);
};
const guardsAt = (w: Stroke) => {
  const s = fort(w).sides[0]!;
  return outOf(w, (s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2);
};
it('turns a wall around with a tap, and its guards with it', () => {
  st.walls.push({ p: [-9, 0, 9].map((x): Pt => [x, 4]), s: 5 });
  st.paths.push({ p: [14, 4, -10].map((z): Pt => [0, z]), s: 6 });
  build();
  const side = () => {
      const g = beings.filter((b) => b.id.startsWith('g5_gate') && !b.leaving);
      expect(g).toHaveLength(2);
      return g.map((b) => Math.sign((b.route.at(-1)?.[1] ?? b.z) - 4));
    },
    w = st.walls[0]!;
  pass(20);
  const was = side(),
    flip = tap(5, 4, 1)!
      .grips()
      .find((g) => g.kind === 'flip')!;
  const [, , z] = flip.at();
  expect(Math.sign(z - 4)).toBe(was[0]);
  flip.tap!();
  build();
  pass(40);
  expect(side()).toEqual(was.map((v) => -v));
  expect(w.flip).toBe(true);
  const saved = JSON.parse(JSON.stringify(pack(0)));
  clearVillage();
  unpack(saved);
  expect(st.walls[0]!.flip).toBe(true);
});
it('faces a new wall away from the houses, and an open bend away from what it lies around', () => {
  for (const way of [1, -1]) {
    const w: Stroke = { p: [-9, 0, 9].map((x): Pt => [x * way, 4]), s: 5 };
    guardThe(w, [house(0, -4), house(4, -5)]);
    expect(guardsAt(w)[1]).toBeCloseTo(1);
    const u: Pt[] = [
      [-8, 8],
      [-8, 0],
      [-8, -8],
      [0, -8],
      [8, -8],
      [8, 0],
      [8, 8],
    ];
    if (way < 0) u.reverse();
    const o = outOf({ p: u, s: 6 }, 0, -8);
    expect(o[1]).toBeLessThan(-0.9);
  }
});
it('takes the shaking out of a path, but keeps its ends and where it goes', () => {
  const p = Array.from({ length: 40 }, (_, i): Pt => [i * 0.75, Math.sin(i / 7) * 5 + (i % 2 ? 0.25 : -0.25)]),
    q = flowing(p),
    bend = (l: Pt[]) =>
      l.reduce((s, b, i) => {
        const [a, c] = [l[i - 1], l[i + 1]];
        if (!a || !c) return s;
        const d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
        return s + Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
      }, 0);
  expect(q[0]).toEqual(p[0]);
  expect(q.at(-1)![0]).toBeCloseTo(p.at(-1)![0]);
  expect(bend(curve(q, 0.5))).toBeLessThan(bend(curve(p, 0.5)) * 0.7);
  for (const [x, z] of q) expect(Math.min(...p.map((o) => Math.hypot(o[0] - x, o[1] - z)))).toBeLessThan(1);
});
