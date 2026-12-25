import { expect, it } from 'vitest';
import { ss } from '../src/core/math';
import { over, rise, swell } from '../src/input/lift';

it('goes over a rock in one soft curve, and is never inside of it', () => {
  const R = 4,
    dome = (x: number) => (Math.abs(x) < R ? 4 * Math.sqrt(1 - (x / R) ** 2) : 0),
    wide = (x: number) => 4 * ss(2.6 * R, 0, Math.abs(x)),
    dt = 1 / 60,
    go = (speed: number) => {
      let lift = 0;
      const y: number[] = [],
        hard: number[] = [];
      for (let x = -20; x < 20; x += speed * dt) {
        lift = rise(lift, 1.5, wide(x) + 0.7, dt, 1.6);
        y.push(Math.max(1.5 + lift, dome(x) + 0.3));
        hard.push(Math.max(1.5, dome(x) + 0.7));
      }
      const jerk = (l: number[]) =>
        Math.max(...l.map((v, i) => Math.abs(v - 2 * (l[i - 1] ?? v) + (l[i - 2] ?? v))).slice(3));
      return { y, soft: jerk(y), before: jerk(hard) };
    };
  for (const speed of [4, 10]) {
    const { soft, before } = go(speed);
    expect(soft, `at ${speed}`).toBeLessThan(before / 6);
  }
});
it('feels a cliff before it is there, and takes no notice of a gentle slope', () => {
  const cliff = (x: number) => (x > 0 ? 6 : 0);
  expect(swell(cliff, -2, 0)).toBeGreaterThan(4);
  expect(swell(cliff, -4, 0)).toBe(0);
  expect(swell((x) => x * 0.4, 5, 0)).toBeCloseTo(2);
});
it('is the higher of two, and softer where they meet', () => {
  expect(over(5, 1, 1.6)).toBe(5);
  expect(over(1, 1, 1.6)).toBeCloseTo(1.4);
});
