import { expect, it } from 'vitest';
import { eyeOf } from '../src/film/rig';
import { hover, settle, type Pivot } from '../src/input/pivot';

const from = (more: Partial<Pivot> = {}): Pivot => ({ x: 0, y: 0, z: 0, yaw: 0.6, pit: 0.7, d: 60, ...more }),
  /** a table mountain to the east */
  cliff = (x: number) => (x > 0 ? 30 : 0),
  eye = (r: Pivot) => eyeOf(r, r.y);

it('leaves the camera alone over level land', () => {
  const r = from({ y: 5 });
  settle(r, 60, () => 5);
  expect(r.x).toBeCloseTo(0, 1);
  expect(r.d).toBeCloseTo(60, 1);
});
it('is put onto what is seen, and the camera stays where it is', () => {
  // it hovers out from the edge of a cliff
  const r = from({ x: -5, y: 9, d: 40 }),
    was = eye(r);
  expect(settle(r, 40, () => 0)).toBe(true);
  expect(r.y).toBeCloseTo(0, 0);
  eye(r).forEach((v, i) => expect(v).toBeCloseTo(was[i]!, 5));
});
it('never goes for what is far behind when it looks out from a mountain', () => {
  const r = from({ x: -5, y: 30, pit: 0.05, d: 12 }),
    was = { ...r };
  expect(settle(r, 12, cliff)).toBe(false);
  expect(r).toEqual(was);
});
it('keeps to the ground on the way to the foot of a mountain, and rises before it is pulled back into one', () => {
  const to = (yaw: number) => {
    const r = from({ x: -40, yaw, pit: 0.05, d: 12 });
    while (r.x < -14) {
      r.x += 0.2;
      hover(r, 0.2, 0, cliff);
    }
    return r.y;
  };
  expect(to(-Math.PI / 2)).toBe(0);
  expect(to(Math.PI / 2)).toBeGreaterThan(20);
});
it('goes as far as the hand out over an edge and back, and up and down little by little', () => {
  for (const pit of [0.02, 0.4, 0.9])
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const r = from({ x: 20, y: 30, yaw, pit, d: 15 });
      let last = eye(r);
      for (let i = 0; i < 300; i++) {
        r.x += i < 150 ? -0.4 : 0.4;
        hover(r, i < 150 ? -0.4 : 0.4, 0, cliff);
        const e = eye(r);
        expect(Math.abs(e[1] - last[1])).toBeLessThan(1.01);
        expect(Math.hypot(e[0] - last[0], e[2] - last[2])).toBeCloseTo(0.4, 5);
        last = e;
      }
      expect(r.x).toBeCloseTo(20, 5);
      expect(r.y).toBeCloseTo(30, 5);
    }
});
it('keeps its height from far away, whatever it passes over', () => {
  const r = from({ x: -60, d: 150 });
  for (let i = 0; i < 400; i++) {
    r.x += 0.3;
    hover(r, 0.3, 0, cliff);
    expect(r.y).toBe(0);
  }
});
it('is lifted over a mountain that the camera itself would go into, also from far away', () => {
  // the camera is 12 metres up, and comes from the west
  const r = from({ x: -100, yaw: -Math.PI / 2, pit: 0.08, d: 150 });
  for (let i = 0; i < 1200; i++) {
    r.x += 0.3;
    hover(r, 0.3, 0, cliff);
    const [x, y] = eye(r);
    expect(y).toBeGreaterThan(cliff(x));
  }
});
it('is put onto what is seen from far away, however much further off that is', () => {
  const r = from({ y: 45, pit: 0.4, d: 150 }),
    was = eye(r);
  expect(settle(r, 150, () => 0, 420)).toBe(true);
  expect(r.d).toBeGreaterThan(150 * 1.5);
  eye(r).forEach((v, i) => expect(v).toBeCloseTo(was[i]!, 5));
});
