import { beforeEach, expect, it } from 'vitest';
import { along, beadsOf, drawnOut, flowing, nearestOn, rub, threaded, tidied, untangled } from '../src/core/bend';
import { curve } from '../src/core/curves';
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

it('leaves out loops that are filled by the width of the line, and keeps a way around something', () => {
  const ringed = (r: number): Pt[] => [
    ...Array.from({ length: 10 }, (_, i): Pt => [i - 10.2, 0]),
    ...Array.from({ length: 24 }, (_, i): Pt => [Math.sin((i / 23) * 6.6) * r, r - Math.cos((i / 23) * 6.6) * r]),
    ...Array.from({ length: 10 }, (_, i): Pt => [r + 1 + i, i * 0.3]),
  ];
  const tangle = untangled(ringed(0.8), 0.85);
  expect(tangle.length).toBeLessThan(25);
  expect(tangle[0]).toEqual([-10.2, 0]);
  expect(tangle.at(-1)).toEqual(ringed(0.8).at(-1));
  expect(untangled(ringed(6), 0.85)).toEqual(ringed(6));
  expect(untangled(line, 0.85)).toEqual(line);
});
it('smooths only the part that was pulled', () => {
  const p = Array.from({ length: 60 }, (_, i): Pt => [i * 0.7, i % 4 < 2 ? 0.4 : -0.4]),
    q = flowing(p, 1.5, (u) => (u < 0.5 ? 1 : 0)),
    off = (from: number, to: number) => Math.max(...q.filter(([x]) => x > from && x < to).map(([, z]) => Math.abs(z)));
  expect(off(5, 18)).toBeLessThan(0.15);
  expect(off(24, 40)).toBeGreaterThan(0.2);
});

const minus = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
/** the sharpest turn there is over a metre and a half of it, in radians */
const sharpest = (p: Pt[]) => {
  const c = curve(p, 0.5);
  let most = 0;
  for (let i = 3; i < c.length - 3; i++) {
    const a = Math.atan2(c[i]![1] - c[i - 3]![1], c[i]![0] - c[i - 3]![0]),
      b = Math.atan2(c[i + 3]![1] - c[i]![1], c[i + 3]![0] - c[i]![0]);
    most = Math.max(most, Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))));
  }
  return most;
};
it('goes on in the same sweep when it is drawn out by its end', () => {
  // a quarter of a circle, drawn on to half of one
  const ring = (n: number) =>
      Array.from({ length: n }, (_, i): Pt => [Math.sin(i * 0.07) * 10, Math.cos(i * 0.07) * 10]),
    p = ring(23),
    o = drawnOut(p, [0, 1], 0, -10);
  expect(o.slice(0, 22)).toEqual(p.slice(0, 22));
  for (const q of o) expect(Math.hypot(...q)).toBeCloseTo(10, 0);
  expect(o.at(-1)).toEqual([0, -10]);
  // what is before its beginning is added so that the rest is parted as before
  expect((o.length - p.length) % 12).toBe(0);
});
it('ends where the finger is without a crease, wherever that is', () => {
  const p = Array.from({ length: 40 }, (_, i): Pt => [i * 0.7 - 27.3, 0]);
  for (let a = 0; a < 6.28; a += 0.2)
    for (const r of [0.3, 1, 4, 12]) {
      const to: Pt = [Math.cos(a) * r, Math.sin(a) * r],
        o = drawnOut(p, [0, 1], ...to);
      expect(Math.hypot(o.at(-1)![0] - to[0], o.at(-1)![1] - to[1])).toBeLessThan(1e-6);
      expect(o[0]).toEqual(p[0]);
      expect(sharpest(o), `${a} ${r}`).toBeLessThan(0.65);
    }
  // pulled back along itself it gets shorter
  expect(long(drawnOut(p, [0, 1], -10, 0))).toBeCloseTo(17.3, 1);
  // and a short one may be turned around altogether
  expect(drawnOut([[0, 0], [2, 0]], [0, 1], -5, 0).at(-1)).toEqual([-5, 0]); // prettier-ignore
});
it('draws a path out by either end, and leaves the rest where it was', async () => {
  const { thingAt } = await import('../src/input/things');
  for (const end of [0, 1]) {
    clearVillage();
    const f = { p: line, s: 3, k: 2 };
    st.paths.push(f);
    const thing = thingAt({
        x: 0,
        z: 0,
        ok: true,
        far: 60 - samp(H, 0, 0),
        sight: { o: { x: 0, y: 60, z: 0.01 }, d: { x: 0, y: -1, z: 0 } },
      } as never)!,
      grips = thing.grips().filter((g) => g.kind === 'bend'),
      g = end ? grips.at(-1)! : grips[0]!,
      way = end ? 1 : -1;
    g.pull()(way * 6, 6, 0);
    g.settle!();
    const [a, b] = end ? [f.p[0]!, f.p.at(-1)!] : [f.p.at(-1)!, f.p[0]!];
    expect(a[0]).toBeCloseTo(-way * 10);
    expect(b[0]).toBeCloseTo(way * 16);
    expect(b[1]).toBeCloseTo(6);
    expect(nearestOn(f.p, way * 5, 0).far).toBeLessThan(0.1);
    expect(sharpest(f.p)).toBeLessThan(0.4);
  }
});

it('goes softly through the beads, whatever the line did between them before', () => {
  // with a fold in it, as deep as it is long
  const p = Array.from({ length: 60 }, (_, i): Pt => [i * 0.7, 0]);
  p.splice(30, 0, [21, 1], [20, 2], [19, 1], [20, 0.5]);
  const at = beadsOf(p, false),
    n = nearestOn(p, 20, 1).u,
    i = at.findIndex((u) => u > n),
    o = threaded(p, at, i, ...along(p, at[i]!));
  expect(sharpest(p)).toBeGreaterThan(1);
  expect(sharpest(o)).toBeLessThan(0.5);
  expect((o.length - p.length) % 12).toBe(0);
  // far from there nothing has moved, and the beads are where they were
  expect(o.slice(0, 10)).toEqual(p.slice(0, 10));
  expect(o.at(-5)).toEqual(p.at(-5));
  beadsOf(o, false).forEach((u, k) => expect(Math.hypot(...minus(along(o, u), along(p, at[k]!)))).toBeLessThan(0.36));
});
it('does not fold however a bead is pulled', () => {
  const p = Array.from({ length: 60 }, (_, i): Pt => [i * 0.7, Math.sin(i * 0.1) * 2]),
    at = beadsOf(p, false);
  for (let a = 0; a < 6.28; a += 0.4)
    for (const r of [0.5, 2, 4, 7]) {
      const [x, z] = along(p, at[4]!),
        o = threaded(p, at, 4, x + Math.cos(a) * r, z + Math.sin(a) * r);
      expect(nearestOn(o, x + Math.cos(a) * r, z + Math.sin(a) * r).far).toBeLessThan(0.1);
      expect(sharpest(o), `${a} ${r}`).toBeLessThan(1.1);
      expect(untangled(o, 100)).toBe(o);
    }
});
it('keeps a ring closed when it is pulled where it begins', () => {
  const p = Array.from({ length: 50 }, (_, i): Pt => [Math.cos(i * 0.126) * 6, Math.sin(i * 0.126) * 6]),
    gap = Math.hypot(...minus(p[0]!, p.at(-1)!)),
    o = threaded(p, beadsOf(p, true), 0, 8, 1, true);
  expect(o[0]).toEqual([8, 1]);
  // the other side of it stays
  expect(nearestOn(o, -6, 0).far).toBeLessThan(0.1);
  expect(Math.hypot(...minus(o[0]!, o.at(-1)!))).toBeCloseTo(gap, 5);
  expect(sharpest(o)).toBeLessThan(0.8);
});
it('stays soft and in one piece through many pulls of any line, one after the other', () => {
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 60; n++) {
    let [x, z, a] = [0, 0, r() * 6];
    // drawn by a hand that shakes
    let p = Array.from({ length: 30 + Math.floor(r() * 60) }, (): Pt => {
      a += (r() - 0.5) * 0.5;
      return [(x += Math.cos(a) * 0.7), (z += Math.sin(a) * 0.7)];
    });
    for (let k = 0; k < 8; k++) {
      const at = beadsOf(p, false),
        i = Math.floor(r() * at.length),
        [u, v] = along(p, at[i]!),
        to: Pt = [u + (r() - 0.5) * 5, v + (r() - 0.5) * 5],
        end = i === at.length - 1,
        was = p;
      p = end ? drawnOut(threaded(p, at, i, u, v), at, ...to) : threaded(p, at, i, ...to);
      expect(p.flat().every(Number.isFinite)).toBe(true);
      expect(nearestOn(p, ...to).far).toBeLessThan(0.15);
      // no holes in it, and it does not grow without end
      p.forEach((q, j) => j && expect(Math.hypot(...minus(q, p[j - 1]!))).toBeLessThan(1.4));
      expect(p.length).toBeLessThan(was.length + 40);
      tidied(p, false);
      const now = beadsOf(p, false);
      expect([now[0], now.at(-1)]).toEqual([0, 1]);
      expect(now.every((q, j) => !j || q > now[j - 1]!)).toBe(true);
    }
  }
});
