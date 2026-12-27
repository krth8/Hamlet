import { beforeEach, expect, it, vi } from 'vitest';

const on = vi.hoisted(() => {
  const heard: Record<string, (e: unknown) => void> = {};
  const g = globalThis as Record<string, unknown>;
  g.addEventListener = () => {};
  return heard;
});
vi.mock('../src/view', () => ({ view: { w: 800, h: 600 } }));
vi.mock('../src/render/lamps', () => ({ MAX: 40 }));
vi.mock('../src/render/stage', () => ({
  U: { t: { value: 100 } },
  cv: { addEventListener: (k: string, f: (e: unknown) => void) => (on[k] = f), setPointerCapture() {} },
}));
vi.mock('../src/input/camera', () => ({ ct: { yaw: 0, pit: 0.5, d: 30 }, lim() {}, pan() {} }));
vi.mock('../src/input/ring', () => ({ ring: {}, showRing() {} }));
vi.mock('../src/input/pick', () => ({
  aim: (e: { clientX: number; clientY: number }) => ({ ok: true, x: e.clientX / 50, z: e.clientY / 50, h: null }),
}));
vi.mock('../src/life/life', () => ({ poke: () => false }));

import { B, samp } from '../src/core/grid';
import { rebuildGround } from '../src/core/terrain';
import { startLand } from '../src/core/scenes';
import { clearVillage, st } from '../src/core/village';
import { building } from '../src/input/hand';
import { listen, tick } from '../src/input/pointer';
import { tool, type Feedback } from '../src/input/tools';

const ui = { select() {}, peek() {}, choose() {}, pull: () => null, no() {} } as Feedback;
listen(ui, () => {});
const touch = (type: string, id: number, x: number, y: number, pointerType = 'touch') =>
  on['pointer' + type]!({ type: 'pointer' + type, pointerId: id, clientX: x, clientY: y, button: 0, pointerType });

beforeEach(() => {
  clearVillage();
  startLand(false);
  rebuildGround();
  tool.name = 'house';
});

it('builds nothing when two fingers move the view', () => {
  for (const name of ['house', 'lamp', 'tree', 'fun', 'tower'] as const) {
    tool.name = name;
    touch('down', 1, 10, 10);
    tick(0.05);
    expect(building()).toBe(false);
    touch('down', 2, 90, 90);
    touch('move', 1, 40, 40);
    touch('move', 2, 120, 120);
    tick(0.3);
    touch('up', 1, 40, 40);
    touch('up', 2, 120, 120);
    expect([st.houses, st.lamps, st.trees, st.fun].flat()).toHaveLength(0);
  }
});
it('builds with a tap and with a pull, and both go up from the ground', () => {
  touch('down', 1, 10, 10);
  touch('up', 1, 10, 10);
  expect(st.houses).toHaveLength(1);
  expect(st.houses[0]!.born).toBe(100);
  touch('down', 1, 400, 10);
  touch('move', 1, 500, 200);
  touch('move', 1, 650, 210);
  // may still be taken back, so nothing is heard yet
  expect(building()).toBe(true);
  expect(st.houses[1]!.born).toBeUndefined();
  touch('up', 1, 650, 210);
  expect(building()).toBe(false);
  expect(st.houses[1]!.born).toBe(100);
});
it('takes back what the first finger began when a second comes late', () => {
  touch('down', 1, 10, 10);
  tick(0.2);
  touch('move', 1, 200, 200);
  expect(st.houses).toHaveLength(1);
  touch('down', 2, 90, 90);
  expect(st.houses).toHaveLength(0);
  expect(building()).toBe(false);
  touch('up', 1, 0, 0);
  touch('up', 2, 0, 0);
});
it('shapes the land with a quick tap as well', () => {
  tool.name = 'land';
  const before = Float32Array.from(B);
  touch('down', 1, 10, 10);
  touch('up', 1, 10, 10);
  expect(B.some((v, i) => v !== before[i])).toBe(true);
});
it('pulls out a hill with a finger, and puts the land back when a second one comes', () => {
  Object.assign(tool, { name: 'land', mode: 'hill', size: 3 });
  const at = () => samp(B, 0, 0),
    was = at();
  touch('down', 1, 0, 0);
  tick(0.2);
  touch('move', 1, 500, 0);
  tick(0.016);
  expect(at()).toBeGreaterThan(was + 3);
  touch('down', 2, 100, 100);
  expect(at()).toBeCloseTo(was, 5);
  touch('up', 1, 500, 0);
  touch('up', 2, 100, 100);
  tool.mode = 'slope';
  touch('down', 3, 0, 0);
  tick(0.2);
  touch('up', 3, 0, 0);
  // a tap is no slope
  expect(at()).toBeCloseTo(was, 5);
});
