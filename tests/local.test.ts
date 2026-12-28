import { beforeAll, describe, expect, it } from 'vitest';
import { along, beadAt, beadsOf, threaded } from '../src/core/bend';
import { curve } from '../src/core/curves';
import { B, H, N, TILES, W, at, edited, openTile, opened, tilesNear, touched } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { banks, rebuildGround } from '../src/core/terrain';
import type { Pt, Stroke } from '../src/core/types';
import { clearVillage, st } from '../src/core/village';

const line = (z: number): Pt[] => Array.from({ length: 90 }, (_, i): Pt => [-45 + i, z + 3 * Math.sin(i / 9)]);
/** The line pulled a little aside at a part of its length */
const pulled = (p: Pt[], u: number, dz: number) => {
  const { at, i } = beadAt(p, beadsOf(p, false), u),
    [x, z] = along(p, at[i]!);
  return threaded(p, at, i, x, z + dz);
};
beforeAll(() => {
  startLand(false);
  tilesNear(0, 0, 60, (t) => {
    openTile(t);
    edited[t] = 1;
  });
  // a gentle slope with bumps on it
  for (let c = 0; c < N * N; c++)
    B[c] = 3 - at(c % N) * 0.02 + 0.3 * Math.sin(at(c % N) * 0.7) * Math.cos(at(Math.floor(c / N)) * 0.5);
  tilesNear(0, 0, 60, touched);
  clearVillage();
  st.trees.length = 0;
});
/** What the ground is when all of it is done over */
const afresh = () => {
  for (let t = 0; t < TILES; t++) if (opened[t]) touched(t);
  rebuildGround();
  return [H.slice(), W.slice()] as const;
};

describe('a change is only made where it is', () => {
  it('leaves the points of a line where they were, away from where it is bent', () => {
    const p = line(0),
      a = curve(p, 0.25),
      b = curve(pulled(p, 0.5, 3), 0.25),
      same = (q: Pt) => b.some((o) => o[0] === q[0] && o[1] === q[1]);
    expect(a.filter((q) => Math.abs(q[0]) > 28).every(same)).toBe(true);
    expect(a.filter((q) => Math.abs(q[0]) < 2).some(same)).toBe(false);
    // and they are still evenly spaced
    for (let i = 1; i < b.length; i++)
      expect(Math.hypot(b[i]![0] - b[i - 1]![0], b[i]![1] - b[i - 1]![1])).toBeCloseTo(0.25, 1);
  });
  it.each(['streams', 'paths'] as const)('%s: the ground far along the line is not touched', (key) => {
    clearVillage();
    st.trees.length = 0;
    const f: Stroke = { p: line(4), s: 77, k: key === 'paths' ? 1 : 0 },
      house = { x: 25, z: 12, a: 0.3, y: 0, w: 5, d: 4, n: 2, s: 5, k: 0, c: 1 };
    st[key].push(f);
    st.houses.push(house);
    rebuildGround();
    const [h0, stones] = [H.slice(), banks.slice()];
    f.p = pulled(f.p, 0.3, 2);
    rebuildGround();
    let far = 0,
      near = 0;
    for (let c = 0; c < N * N; c++) if (H[c] !== h0[c]) at(c % N) > 12 || at(c % N) < -42 ? far++ : near++;
    expect(near).toBeGreaterThan(200);
    // the water may stand a little lower from there on, but nobody digs for it
    expect(far).toBeLessThan(near * 0.2);
    if (key === 'streams') {
      const still = stones.filter((b) => b[0] > 5);
      expect(still.length).toBeGreaterThan(10);
      expect(still.every((b) => banks.some((o) => o[0] === b[0] && o[1] === b[1]))).toBe(true);
    }
    const [h1, w1] = [H.slice(), W.slice()],
      [h2, w2] = afresh();
    let worst = 0;
    for (let c = 0; c < N * N; c++) worst = Math.max(worst, Math.abs(h1[c]! - h2[c]!), Math.abs(w1[c]! - w2[c]!));
    expect(worst).toBeLessThan(0.03);
  });
  it('comes back to what it was when a stream is taken away', () => {
    clearVillage();
    st.trees.length = 0;
    rebuildGround();
    const h0 = H.slice();
    st.streams.push({ p: line(-9), s: 3, k: 2 });
    rebuildGround();
    expect(H.some((v, c) => v !== h0[c])).toBe(true);
    st.streams.pop();
    rebuildGround();
    expect(H.every((v, c) => v === h0[c])).toBe(true);
    expect(W.every((v) => v === 0)).toBe(true);
  });
});
