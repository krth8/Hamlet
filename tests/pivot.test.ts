import { expect, it } from 'vitest';
import { eyeOf } from '../src/film/rig';
import { settle, type Pivot } from '../src/input/pivot';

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
it('stays where it is when what it looks at falls off a cliff, and comes back to the same', () => {
  // looking west from high up, right past the edge
  const r = from({ x: -1, y: 9, yaw: Math.PI / 2, d: 40 }),
    was = eye(r);
  settle(r, 40, (x) => cliff(x) * 0.3);
  expect(r.y).toBeCloseTo(0, 0);
  eye(r).forEach((v, i) => expect(v).toBeCloseTo(was[i]!, 0));
});
it('climbs over a mountain and never gets close to it by itself', () => {
  const r = from({ x: -60, yaw: -Math.PI / 2, d: 40 });
  let last = eye(r)[1];
  for (let i = 0; i < 300; i++) {
    r.x += 0.4;
    settle(r, 40, cliff);
    const y = eye(r)[1];
    expect(Math.abs(y - last)).toBeLessThan(3);
    last = y;
    expect(r.d).toBeGreaterThanOrEqual(24);
    expect(r.d).toBeLessThanOrEqual(60);
  }
  expect(r.y).toBeCloseTo(30, 0);
  expect(last).toBeGreaterThan(40);
});
it('looks at what is in the middle of the picture also when it looks far out', () => {
  const r = from({ pit: 0.05, d: 12, y: 1 });
  settle(r, 12, (x) => 1 + 0.02 * x);
  expect(Math.hypot(r.x, r.z)).toBeLessThan(2);
  expect(r.d).toBeGreaterThan(9);
});
