import { beforeEach, expect, it, vi } from 'vitest';
import { MENU, menuOf } from '../src/core/catalog';
import { B, H, N, W, at, opened, samp, touched } from '../src/core/grid';
import { PLAYHOUSE, openAir } from '../src/core/makers';
import { startLand } from '../src/core/scenes';
import { sizeIn } from '../src/core/size';
import { rebuildGround } from '../src/core/terrain';
import { THEATRE } from '../src/core/trades';
import type { House, Pt } from '../src/core/types';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { fitBridge, fitHouse, fitYard } from '../src/input/fits';
import { begin, kinds, tool, type Feedback } from '../src/input/tools';
import { lay, wraith } from '../src/input/wraith';

vi.mock('../src/render/lamps', () => ({ MAX: 40 }));
vi.mock('../src/render/stage', () => ({
  U: { t: { value: 100 } },
  cv: { addEventListener() {}, setPointerCapture() {} },
}));
vi.mock('../src/input/camera', () => ({ ct: { yaw: 0, pit: 0.5, d: 30 }, lim() {}, pan() {} }));

const house = (x: number, z: number, more: Partial<House> = {}): House => ({
  x,
  z,
  a: 0,
  w: 4,
  d: 3.6,
  n: 2,
  s: 5,
  c: 0,
  k: 0,
  y: 0,
  ...more,
});
const line = (...p: Pt[]) => ({ p, s: 3 });
let said = '';
const ui: Feedback = {
  select() {},
  peek() {},
  choose() {},
  pull: () => null,
  no: (s) => void (said = s),
};
/** Lifts or lowers the land, and makes the ground of it */
const shape = (f: (x: number, z: number, y: number) => number) => {
  for (let i = 0; i < B.length; i++) B[i] = f(at(i % N), at(Math.floor(i / N)), B[i]!);
  for (let t = 0; t < opened.length; t++) if (opened[t]) touched(t);
  rebuildGround();
};
beforeEach(() => {
  forgetChunks();
  clearVillage();
  startLand(false);
  lay();
  said = '';
  // level land, with a deep lake to the east and a precipice to the west
  shape((x) => (x > 6 ? -3 : x < -8 ? 14 : 1.5));
  buildParts();
});

it('puts a theatre down as a tiny stage, while one that says nothing of its size has a house', () => {
  const menu = menuOf({ k: THEATRE });
  tool.name = menu;
  kinds[menu] = MENU[menu].indexOf(THEATRE);
  begin({ x: 0, z: 0, ok: true, h: null } as never, ui)!.end();
  const f = st.fun[0]!;
  expect(sizeIn(PLAYHOUSE, f)).toEqual([PLAYHOUSE.w[1], PLAYHOUSE.d[1]]);
  expect(openAir(f)).toBe(true);
  expect(openAir({ k: THEATRE })).toBe(false);
});
it('lets houses stand on land, over the shore and against each other, but nowhere they cannot be', () => {
  expect(fitHouse(house(0, 0))).toBeNull();
  expect(fitHouse(house(7, 0))).toBeNull();
  expect(fitHouse(house(20, 0))).toBe('shore');
  expect(fitHouse(house(-8, 0))).toBe('level');
  st.houses.push(house(0, 0, { s: 8 }));
  rebuildGround();
  expect(fitHouse(house(3.5, 0))).toBeNull();
  expect(fitHouse(house(0.4, 0.3))).toBe('room');
  // built out over the water from one that stands there
  st.houses.push(house(10, 0, { s: 9 }));
  expect(fitHouse(house(13.5, 0))).toBeNull();
});
it('has bridges go from land to land over something', () => {
  // a channel through the land
  shape((x, _z, y) => (Math.abs(x) < 2 ? -1.5 : Math.abs(x) < 6 ? 1.5 : y));
  expect(samp(W, 0, 0)).toBeGreaterThanOrEqual(0);
  expect(samp(H, 0, 0)).toBeLessThan(0);
  expect(fitBridge(line([-4, 0], [0, 0], [4, 0]))).toBeNull();
  expect(fitBridge(line([-4, 0], [-2, 0], [0, 0]))).toBe('banks');
  expect(fitBridge(line([4, -6], [4, 0], [4, 6]))).toBe('banks');
});
it('keeps fences and fields out of the water', () => {
  expect(fitYard(line([-4, 0], [0, 0], [4, 0]))).toBeNull();
  expect(fitYard(line([12, 0], [16, 0], [20, 0]))).toBe('land');
});
it('builds nothing of what is let go of as a ghost, and leaves what is moved where it could last be', () => {
  tool.name = 'house';
  kinds.house = 1;
  const hit = (x: number, z: number, h: House | null = null) => ({ x, z, ok: true, h, wall: null }) as never;
  const a = begin(hit(20, 0), ui)!;
  expect(a.end()).toBe(false);
  expect(st.houses).toHaveLength(0);
  expect(wraith!.need).toBe('shore');
  expect(wraith!.parts.length).toBeGreaterThan(20);
  expect(wraith!.there).not.toBeNull();
  expect(said).not.toBe('');
  const h = house(0, 0);
  st.houses.push(h);
  rebuildGround();
  const g = begin(hit(0, 0, h), ui)!;
  g.move!(hit(1, 0), 20);
  g.move!(hit(20, 0), 200);
  expect(h.x).toBe(1);
  expect(wraith!.need).toBe('shore');
  g.move!(hit(2, 0), 200);
  expect(wraith).toBeNull();
  expect(h.x).toBe(2);
  expect(g.end()).toBe(true);
});
