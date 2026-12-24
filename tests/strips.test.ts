import { expect, it } from 'vitest';
import { type Rect, cut, strips, wrap } from '../src/core/strips';

const inside = (r: Rect, x: number, z: number) => x >= r[0] && x < r[2] && z >= r[1] && z < r[3];

it('cuts one rectangle out of another', () => {
  const a: Rect = [0, 0, 10, 10],
    parts = cut(a, [3, 4, 6, 20]);
  let sum = 0;
  for (const p of parts) sum += (p[2] - p[0]) * (p[3] - p[1]);
  expect(sum).toBe(100 - 3 * 6);
  expect(cut(a, [20, 20, 30, 30])).toEqual([a]);
  expect(cut(a, [-1, -1, 11, 11])).toEqual([]);
});

it('finds where a piece of the world lies in a picture that wraps', () => {
  expect(wrap([2, 3, 5, 7], 8)).toEqual([[2, 3, 3, 4]]);
  expect(wrap([-2, 6, 3, 10], 8)).toEqual([
    [6, 6, 2, 2],
    [0, 6, 3, 2],
    [6, 0, 2, 2],
    [0, 0, 3, 2],
  ]);
});

it('keeps every pixel that is looked up right, however the camera goes and the village changes', () => {
  const n = 32,
    s = strips(n, 200),
    // what each pixel of the picture shows: which place, and as it was when
    shows: { x: number; z: number; v: number }[] = Array.from({ length: n * n }, () => ({ x: NaN, z: 0, v: 0 })),
    // the world is made of tiles of 16, and each knows when it last changed
    when = new Map<string, number>(),
    tile = (x: number, z: number) => `${Math.floor(x / 16)},${Math.floor(z / 16)}`;
  let seed = 7,
    x = 0,
    z = 0,
    painted = 0;
  const wrong: string[] = [];
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let frame = 0; frame < 3000; frame++) {
    if (rnd() < 0.1) {
      x += Math.round((rnd() - 0.5) * 10);
      z += Math.round((rnd() - 0.5) * 10);
    }
    if (rnd() < 0.003) x += 200;
    s.move(x, z);
    if (rnd() < 0.05) {
      const tx = Math.floor((x + rnd() * n) / 16),
        tz = Math.floor((z + rnd() * n) / 16);
      when.set(`${tx},${tz}`, frame);
      s.changed([tx * 16, tz * 16, tx * 16 + 16, tz * 16 + 16], frame, 5, tx * 1000 + tz);
    }
    if (rnd() < 0.01) s.refresh();
    for (const r of s.take(frame))
      for (let j = r[1]; j < r[3]; j++)
        for (let i = r[0]; i < r[2]; i++) {
          shows[(((j % n) + n) % n) * n + (((i % n) + n) % n)] = { x: i, z: j, v: frame };
          painted++;
        }
    const stale = s.stale(4);
    for (let j = z; j < z + n; j++)
      for (let i = x; i < x + n; i++) {
        if (stale.some((r) => inside(r, i, j))) continue;
        const p = shows[(((j % n) + n) % n) * n + (((i % n) + n) % n)]!;
        if (p.x !== i || p.z !== j) wrong.push(`frame ${frame}: ${i},${j} shows ${p.x},${p.z}`);
        else if (p.v < (when.get(tile(i, j)) ?? -1)) wrong.push(`frame ${frame}: ${i},${j} is old`);
      }
  }
  expect(wrong.slice(0, 5)).toEqual([]);
  // the work is shared out: never more than the budget a frame, and far less than painting all of it each time
  expect(painted).toBeLessThan(3000 * 200);
  expect(painted).toBeGreaterThan(0);
});

it('paints no more than its share each frame, and all of it in the end', () => {
  const s = strips(64, 1000);
  s.move(0, 0);
  let frames = 0,
    sum = 0;
  while (s.busy) {
    const got = s.take(frames++);
    const a = got.reduce((t, r) => t + (r[2] - r[0]) * (r[3] - r[1]), 0);
    expect(a).toBeLessThanOrEqual(1000);
    sum += a;
  }
  expect(sum).toBe(64 * 64);
  expect(frames).toBe(5);
});
