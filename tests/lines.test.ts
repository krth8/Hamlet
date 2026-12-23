import { beforeEach, expect, it } from 'vitest';
import { nearestOn, rub } from '../src/core/bend';
import { startLand } from '../src/core/scenes';
import { H, samp } from '../src/core/grid';
import { rebuildGround } from '../src/core/terrain';
import type { Pt } from '../src/core/types';
import { clearVillage, st } from '../src/core/village';

const line: Pt[] = [
  [-10, 0],
  [-4, 0],
  [4, 0],
  [10, 0],
];
const long = (p: Pt[]) => p.reduce((n, q, i) => n + (i ? Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1]) : 0), 0);
beforeEach(() => {
  clearVillage();
  startLand(false);
  rebuildGround();
});

it('rubs a hole in a line and leaves the rest', () => {
  const two = rub(line, 0, 0.3, 1.2)!;
  expect(two).toHaveLength(2);
  expect(two[0]!.at(-1)![0]).toBeCloseTo(-Math.hypot(1.2, 0) * Math.cos(Math.asin(0.25)), 1);
  expect(two[0]![0]).toEqual([-10, 0]);
  expect(two[1]!.at(-1)).toEqual([10, 0]);
  expect(long(two[0]!) + long(two[1]!)).toBeCloseTo(20 - 2.32, 1);
  // at the end it only gets shorter, and what is too short goes too
  expect(rub(line, 10, 0, 1.2)).toHaveLength(1);
  expect(rub(line, 8, 0, 1.2)).toHaveLength(1);
  expect(rub(line, 0, 5, 1.2)).toBeNull();
});
it('does not wear a line down when it is rubbed again and again', () => {
  let p = rub(line, 9.5, 0, 1.2)![0]!;
  for (let i = 0; i < 20; i++) p = (rub(p, p.at(-1)![0] + 1, 0, 1.2) ?? [p])[0]!;
  expect(p[0]).toEqual([-10, 0]);
  expect(p.every((q) => Math.abs(q[1]) < 1e-6)).toBe(true);
});
it('opens a ring into one line', () => {
  const ring = Array.from({ length: 40 }, (_, i): Pt => [Math.cos(i * 0.16) * 6, Math.sin(i * 0.16) * 6]),
    left = rub(ring, -6, 0, 1.2, 1.5, true)!;
  expect(left).toHaveLength(1);
  expect(long(left[0]!)).toBeGreaterThan(30);
});
it('takes hold of a line anywhere and bends it there', async () => {
  const { thingAt } = await import('../src/input/things');
  const f = { p: line, s: 3, k: 2 },
    high = samp(H, 0, 0);
  st.paths.push(f);
  expect(nearestOn(line, 5, 1)).toMatchObject({ u: 0.75, far: 1 });
  const thing = thingAt({
    x: 0,
    z: 0,
    ok: true,
    far: 60 - high,
    sight: { o: { x: 0, y: 60, z: 0.01 }, d: { x: 0, y: -1, z: 0 } },
  } as never);
  expect(thing?.tool).toBe('path');
  expect(thing!.holdAt!(0, 9, 1)).toBeNull();
  thing!.holdAt!(3, 0.2, 1)!.pull()(0, 4, 0);
  const near = nearestOn(f.p, 3, 4);
  expect(near.far).toBeLessThan(0.3);
  // the ends stay where they were
  expect(f.p[0]).toEqual([-10, 0]);
  expect(f.p.at(-1)).toEqual([10, 0]);
});
