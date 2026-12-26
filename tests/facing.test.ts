import { THEATRE } from '../src/core/trades';
import { MENU } from '../src/core/catalog';
import { beforeEach, expect, it, vi } from 'vitest';
import { askew, facing, further, lampTurn, lineUp } from '../src/core/facing';
import { ARCHERY, CAMP, FISHERY, QUARRY, from } from '../src/core/fun';
import { B, H, N, W, at, opened, samp, touched } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { outside, rebuildGround } from '../src/core/terrain';
import type { House, Pt } from '../src/core/types';
import { HOSPITAL, MARKET } from '../src/core/trades';
import { clearVillage, st } from '../src/core/village';
import { forgetChunks } from '../src/generators/build';
import { flame } from '../src/generators/lamp';
import { begin, kinds, tool, type Feedback, type ToolName } from '../src/input/tools';
import { fitAt, placeBy } from '../src/input/things';
import { lay, wraith } from '../src/input/wraith';

vi.mock('../src/render/lamps', () => ({ MAX: 40 }));
vi.mock('../src/render/stage', () => ({
  U: { t: { value: 100 } },
  cv: { addEventListener() {}, setPointerCapture() {} },
}));
// the camera looks from somewhere that nothing here is turned to
vi.mock('../src/input/camera', () => ({ ct: { yaw: 0.8, pit: 0.5, d: 30 }, lim() {}, pan() {} }));

const ui: Feedback = { select() {}, peek() {}, choose() {}, pull: () => null, no() {} };
const hit = (x: number, z: number, h: House | null = null) => ({ x, z, ok: true, h, wall: null }) as never;
const tap = (name: ToolName, k: number, x: number, z: number) => {
  tool.name = name;
  kinds[name] = k;
  return begin(hit(x, z), ui)!;
};
const shape = (f: (x: number, z: number, y: number) => number) => {
  for (let i = 0; i < B.length; i++) B[i] = f(at(i % N), at(Math.floor(i / N)), B[i]!);
  for (let t = 0; t < opened.length; t++) if (opened[t]) touched(t);
  rebuildGround();
};
/** Which way something looks */
const ahead = (a: number): Pt => [Math.sin(a), Math.cos(a)];
beforeEach(() => {
  forgetChunks();
  clearVillage();
  startLand(false);
  lay();
  shape((x) => (x > 12 ? -3 : x < -14 ? 14 : 1.5));
});
/** A slanting path through the middle */
const slope = Math.atan2(1, 2),
  path = () => {
    st.paths.push({
      p: [-10, -5, 0, 5, 10].map((x): Pt => [x, x / 2]),
      s: 1,
    });
    rebuildGround();
  };

it('builds houses in line with the path, and clear of it, with the long side to it', () => {
  path();
  expect(tap('house', 1, 0, 2.2).end()).toBe(true);
  const h = st.houses[0]!;
  expect(h.w).toBeGreaterThan(h.d);
  // straight across the path, towards it
  expect(askew(h.a, -slope)).toBeLessThan(0.03);
  const [x, z] = ahead(h.a);
  expect((x * -1 + z * 2) / Math.sqrt(5)).toBeLessThan(-0.99);
  expect(Math.min(...st.paths[0]!.p.map((p) => outside(h, ...p)))).toBeGreaterThan(0.4);
});
it('turns a house that is moved to a path, but not one that was turned by hand', () => {
  path();
  tool.name = 'house';
  const make = (a: number, s: number, x: number, z: number): House => ({
    x,
    z,
    a,
    w: 4,
    d: 3,
    n: 1,
    s,
    c: 0,
    k: 0,
    y: 0,
  });
  const h = make(1, 8, 0, 14);
  st.houses.push(h);
  let g = begin(hit(0, 14, h), ui)!;
  g.move!(hit(0, 4), 90);
  g.end();
  expect(askew(h.a, -slope)).toBeLessThan(0.03);
  h.a += 0.4;
  const was = h.a;
  g = begin(hit(0, 4, h), ui)!;
  g.move!(hit(3, 6), 90);
  g.end();
  expect(h.a).toBe(was);
});
it('has lamps reach over the path, and turns them again when the path comes later', () => {
  tap('lamp', 0, 0, 1.6).end();
  const l = st.lamps[0]!,
    off = () => {
      const [x, , z] = flame(l);
      return Math.abs(z * 2 - x) / Math.sqrt(5);
    };
  expect(lampTurn(l)).toBe(l.s % 7);
  path();
  expect(off()).toBeLessThan(1.6 * (2 / Math.sqrt(5)) - 0.44);
  // by hand goes before all
  l.a = 1;
  expect(lampTurn(l)).toBe(1);
});
it('turns lamps away from the wall they stand at', () => {
  st.houses.push({ x: 0, z: 0, a: 0, w: 4, d: 3, n: 1, s: 8, c: 0, k: 0, y: 0 });
  const [, , z] = flame({ x: 0, z: 1.8, s: 3 });
  expect(z).toBeGreaterThan(2.2);
});
it('has places look to the path, except those that shoot', () => {
  path();
  const look = (k: number) => {
    const [x, z] = ahead(facing({ k }, 0, 5, 0)!);
    return (x * -1 + z * 2) / Math.sqrt(5);
  };
  expect(look(THEATRE)).toBeLessThan(-0.99);
  expect(Math.abs(look(ARCHERY))).toBeLessThan(0.05);
  expect(facing({ k: CAMP }, 0, 30, 0)).toBeNull();
  expect(lineUp(0, 30)).toBeNull();
});
it('looks further around for a large place, and lines up with the places next to it', () => {
  path();
  // eleven from the path, which is beyond a small one but close to the front of a large one
  const [x, z] = [-5.5, 10];
  expect(facing({ k: MARKET }, x, z, 0)).toBeNull();
  expect(askew(facing({ k: MARKET, w: 20, d: 17 }, x, z, 0)!, -slope)).toBeLessThan(0.03);
  expect(lineUp(x, z)).toBeNull();
  expect(askew(lineUp(x, z, undefined, further({ k: MARKET, w: 20, d: 17 }))!, -slope)).toBeLessThan(0.03);
  // in the open it stands as its neighbour does, but it is not its own neighbour
  st.fun = [{ x: 0, z: 34, a: 0.3, s: 9, k: MARKET }];
  expect(lineUp(6, 34)).toBe(0.3);
  expect(lineUp(6, 34, 9)).toBeNull();
});
it('holds what needs water or a hill turned to it, before it is there', () => {
  // too far from the shore, and too small a lake to live off
  const a = tap('raw', MENU.raw.indexOf(FISHERY), -2, 0);
  expect(a.end()).toBe(false);
  expect(wraith!.need).toBe('lake');
  expect(facing({ k: FISHERY }, -2, 0, 0)).toBeCloseTo(Math.PI / 2, 1);
  // and held over the water it still points out from land
  expect(facing({ k: FISHERY }, 16, 0, 0)).toBeCloseTo(Math.PI / 2, 1);
  // the hill is to the west, and it looks away from it
  expect(ahead(facing({ k: QUARRY }, -6, 0, 0)!)[0]).toBeGreaterThan(0.9);
});
it('finds the shore for a fishery wherever along it that it is held', () => {
  let stood = 0;
  for (let z = -10; z <= 10; z += 2) {
    clearVillage();
    const a = tap('raw', MENU.raw.indexOf(FISHERY), 11, z);
    if (!a.end()) continue;
    stood++;
    const f = st.fun[0]!,
      [x, y] = from(f, 0, 4);
    expect(samp(W, x, y) - samp(H, x, y)).toBeGreaterThan(0.2);
    expect(ahead(f.a)[0]).toBeGreaterThan(0.7);
  }
  expect(stood).toBeGreaterThan(8);
});
it('draws a path all the way to the one it goes on from', () => {
  tool.name = 'path';
  st.paths = [{ p: [-20, -14, -8].map((x): Pt => [x, 10]), s: 1 }];
  const g = begin(hit(-6.5, 10.8), ui)!;
  for (let x = -5.5; x < 4; x++) g.move!(hit(x, 11), 0);
  g.end();
  const p = st.paths[1]!.p;
  expect(p[0]).toEqual([-8, 10]);
  // far from anything it ends where the hand let go
  expect(p[p.length - 1]![0]).toBeCloseTo(3.5, 1);
});
it('turns every place with a catch at the line of the path, and not into a house', () => {
  path();
  const f = { x: 0, z: 9, a: -slope + 0.5, s: 9, k: HOSPITAL },
    pull = (by: number) => {
      const g = placeBy(9)!
          .grips()
          .find((o) => o.kind === 'turn')!,
        [x, , z] = g.at(),
        [u, v] = [x - f.x, z - f.z],
        [c, s] = [Math.cos(by), Math.sin(by)];
      g.pull()(c * u + s * v - u, c * v - s * u - v, null as never);
    };
  st.fun = [f];
  rebuildGround();
  // nearly there is there
  pull(-0.46);
  expect(askew(f.a, wayLine())).toBeLessThan(1e-6);
  st.houses.push({ x: 0, z: 15.4, a: 0, w: 5, d: 3, n: 1, s: 8, c: 0, k: 0, y: 0 });
  Object.assign(f, { a: 0 });
  rebuildGround();
  expect(fitAt({ ...f }, f.x, f.z)).toBeNull();
  pull(Math.PI / 2);
  expect(f.a).toBe(0);
  lay();
});
const wayLine = () => lineUp(0, 9, 9, 5)!;
