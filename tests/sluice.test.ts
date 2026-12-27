import { beforeEach, describe, expect, it, vi } from 'vitest';
import { startLand } from '../src/core/scenes';
import { samp, W } from '../src/core/grid';
import { rebuildGround } from '../src/core/terrain';
import type { Pt } from '../src/core/types';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { batches } from '../src/generators/parts';
import { fort } from '../src/world/fort';
import { drawbridges } from '../src/world/moat';

vi.mock('../src/render/lamps', () => ({ MAX: 40 }));
vi.mock('../src/render/stage', () => ({
  U: { t: { value: 100 } },
  cv: { addEventListener() {}, setPointerCapture() {} },
}));
vi.mock('../src/input/camera', () => ({ ct: { yaw: 0.8, pit: 0.5, d: 30 }, lim() {}, pan() {} }));

const ring = (k = 0) => {
    const c: Pt[] = [
        [-14, -12],
        [14, -12],
        [14, 12],
        [-14, 12],
        [-14, -12],
      ],
      p: Pt[] = [];
    for (let i = 0; i < 4; i++)
      for (let t = 0; t < 1; t += 0.05)
        p.push([c[i]![0] + (c[i + 1]![0] - c[i]![0]) * t, c[i]![1] + (c[i + 1]![1] - c[i]![1]) * t]);
    st.walls.push({ s: 60, k, p: [...p, c[4]!] });
  },
  /** straight through the ring, in under one long side and out under the other */
  water = (k: 0 | 1 | 2 = 0, x = 7) =>
    st.streams.push({ s: 9, p: [-30, -20, -10, 0, 10, 20, 30].map((z): Pt => [x, z]), k }),
  build = () => {
    rebuildGround();
    buildParts();
  },
  found = () => fort(st.walls[0]!).sides.flatMap((s) => s.sluices);

beforeEach(() => {
  forgetChunks();
  clearVillage();
  startLand(false);
  st.trees.length = 0;
});

describe('water through a ring wall', () => {
  it('is let in and out by a drain with bars when it is a brook', () => {
    ring();
    build();
    expect(found()).toHaveLength(0);
    water(1);
    build();
    const all = found();
    expect(all).toHaveLength(2);
    for (const w of all) {
      expect(w.bars).toBe(true);
      expect(w.arches).toBe(1);
      expect(w.level).toBeGreaterThan(w.bed);
      expect(w.level).toBeCloseTo(samp(W, 7, -12), 0);
    }
    st.streams.length = 0;
    build();
    expect(found()).toHaveLength(0);
  });
  it('goes under arches without bars when it is a river', () => {
    ring();
    water(2);
    build();
    const all = found();
    expect(all).toHaveLength(2);
    for (const w of all) {
      expect(w.bars).toBe(false);
      expect(w.hi - w.lo).toBeGreaterThan(2.6);
      expect((w.hi - w.lo) / w.arches).toBeLessThan(6.1);
    }
  });
  it('is let through a palisade too', () => {
    ring(1);
    water(1);
    build();
    expect(found()).toHaveLength(2);
  });
  it('is drawn anew when the water comes', () => {
    ring();
    build();
    const count = () => Object.values(batches).reduce((n, b) => n + b.count, 0),
      dry = count();
    water();
    build();
    expect(count()).not.toBe(dry);
  });
  it('leaves a gate and the towers alone', () => {
    ring();
    st.paths.push({ s: 3, p: [-4, 0, 4, 8, 12, 16, 20, 26].map((z): Pt => [0, z]) });
    water();
    st.streams.push({ s: 10, p: [-30, -15, 0, 15, 30].map((x): Pt => [x, 16.4]) });
    build();
    expect(drawbridges).toHaveLength(1);
    for (const s of fort(st.walls[0]!).sides)
      for (const w of s.sluices)
        for (const g of s.gates)
          expect(Math.min(Math.abs(w.lo - g.at), Math.abs(w.hi - g.at)) > 1 && (w.lo > g.at || w.hi < g.at)).toBe(true);
  });
});
