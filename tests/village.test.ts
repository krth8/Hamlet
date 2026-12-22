import { beforeEach, describe, expect, it } from 'vitest';
import { curve } from '../src/core/curves';
import { B, H, HOME, W, edited, opened, samp } from '../src/core/grid';
import { demo, startLand } from '../src/core/scenes';
import { sculpt } from '../src/core/sculpt';
import { rebuildGround } from '../src/core/terrain';
import { clearVillage, ground, mark, pack, st, undo, unpack, wipe } from '../src/core/village';
import { wild } from '../src/core/wild';
import type { House } from '../src/core/types';
import { buildParts, forgetChunks, lods } from '../src/generators/build';
import { batches, partNames } from '../src/generators/parts';

const build = () => {
  rebuildGround();
  buildParts();
};
const snapshot = () => partNames.map((k) => Array.from(batches[k].matrix.slice(0, batches[k].count * 16)));
const cottage = (x = 0, z = 0): House => ({ x, z, w: 4, d: 3, a: 0, n: 1, s: 7, c: 0, y: 0 });

beforeEach(() => {
  forgetChunks();
  clearVillage();
  startLand(false);
});

describe('terrain rules', () => {
  it('lets streams run downhill whichever way they are drawn', () => {
    demo();
    st.streams[0]!.p.reverse();
    build();
    const levels = curve(st.streams[0]!.p, 0.5)
      .map((p) => samp(W, ...p))
      .filter((w) => w > 0.1)
      .reverse();
    expect(levels.length).toBeGreaterThan(10);
    levels.reduce((above, w) => (expect(w).toBeLessThanOrEqual(above + 0.05), w));
  });
  it('levels the ground under a house and leaves the sculpted ground alone', () => {
    sculpt(1, 0, 3, 'up', 0, 0.6);
    const sculpted = ground(HOME);
    st.houses.push(cottage());
    build();
    expect(samp(H, -1.5, 1)).toBeCloseTo(samp(H, 1.5, -1), 3);
    expect(ground(HOME)).toEqual(sculpted);
  });
});

describe('wild landscape', () => {
  it('joins open tiles to the wild around them without a step', () => {
    startLand(true);
    build();
    for (let t = -27; t <= 27; t += 3)
      for (const [x, z] of [
        [28, t],
        [-28, t],
        [t, 28],
        [t, -28],
      ] as const)
        expect(samp(H, x, z)).toBeCloseTo(wild(x, z), 1);
  });
  it('can be sculpted and built on far out and across tiles', () => {
    sculpt(28, 140, 4, 'up', 0, 1);
    st.houses.push(cottage(-140, 84));
    build();
    expect(samp(H, 28, 140)).toBeGreaterThan(wild(28, 140) + 2);
    expect(samp(H, 27.9, 140)).toBeCloseTo(samp(H, 28.1, 140), 1);
    expect(samp(H, -141, 85)).toBeCloseTo(samp(H, -139, 83), 3);
    expect(opened.reduce((a, b) => a + b)).toBeLessThan(10);
  });
  it('redoes only the tiles that changed, with the same result as redoing all', () => {
    demo();
    st.houses.push(cottage(100, 100));
    build();
    st.houses.push({ ...cottage(30, 0), s: 8 });
    const changed = rebuildGround(),
      partly = ground(HOME) && H.slice();
    expect(changed).toContain(HOME);
    expect(changed.length).toBeLessThan(4);
    expect(rebuildGround()).toEqual([]);
    unpack(JSON.parse(JSON.stringify(pack(0))));
    rebuildGround();
    for (const [x, z] of [
      [26, 1],
      [30, 0],
      [100, 100],
      [-4, -1],
      [-8, 7.6],
    ] as const)
      expect(samp(partly, x, z)).toBeCloseTo(samp(H, x, z), 1);
  });
  it('has water, lowland and mountains', () => {
    const h: number[] = [];
    for (let x = -700; x <= 700; x += 20) for (let z = -700; z <= 700; z += 20) h.push(wild(x, z));
    expect(Math.min(...h)).toBeLessThan(-0.5);
    expect(Math.max(...h)).toBeGreaterThan(40);
  });
});

describe('generators', () => {
  it('builds the same house from the same seed', () => {
    st.houses.push(cottage());
    build();
    const first = snapshot();
    forgetChunks();
    build();
    expect(snapshot()).toEqual(first);
  });
  it('uses far fewer parts for buildings seen from afar', () => {
    st.houses.push({ ...cottage(-6, 0), n: 2, s: 1 }, { ...cottage(6, 0), w: 0, d: 0, r: 1.4, s: 2 });
    const total = [0, 1, 2].map((lod) => {
      st.houses.forEach((h) => lods.set(h.s, lod));
      build();
      return partNames.reduce((n, k) => n + batches[k].count, 0);
    });
    lods.clear();
    expect(total[1]).toBeLessThan(total[0]! / 5);
    expect(total[2]).toBeLessThan(total[1]!);
  });
  it('gives the same result from cached chunks as from scratch', () => {
    st.houses.push(cottage(-6, 0), cottage(0, 6), { ...cottage(6, 0), s: 9 });
    st.houses.forEach((h, i) => (h.s = i + 1));
    build();
    st.houses.splice(0, 1);
    st.houses[1]!.n = 3;
    build();
    const cached = snapshot();
    forgetChunks();
    build();
    expect(cached).toEqual(snapshot());
  });
  it('puts a bridge where a path crosses a stream', () => {
    st.paths.push({
      p: [
        [-6, 0],
        [0, 0],
        [6, 0],
      ],
      s: 1,
    });
    build();
    expect(batches.stone.count).toBe(0);
    st.streams.push({
      p: [
        [0, -8],
        [0, 0],
        [0, 8],
      ],
      s: 2,
    });
    build();
    expect(batches.stone.count).toBeGreaterThan(100);
  });
});

describe('village data', () => {
  it('undoes building and sculpting', () => {
    const before = ground(HOME);
    mark();
    sculpt(0, 0, 3, 'up', 0, 0.5);
    st.houses.push(cottage());
    expect(undo()).toBe(true);
    expect(st.houses).toHaveLength(0);
    expect(ground(HOME)).toEqual(before);
  });
  it('undoes starting over, also far out', () => {
    sculpt(120, -90, 4, 'up', 0, 1);
    const height = samp(B, 120, -90);
    mark();
    wipe();
    expect(samp(B, 120, -90)).toBeCloseTo(wild(120, -90), 3);
    undo();
    expect(samp(B, 120, -90)).toBe(height);
  });
  it('saves sculpted tiles small and exact', () => {
    for (let i = 0; i < 30; i++) sculpt(100 + (i % 6) * 5, -60 + i, 5, i % 3 ? 'up' : 'down', 0, 0.6);
    const text = JSON.stringify(pack(0)),
      points = Array.from({ length: 40 }, (_, i) => [98 + i * 0.7, -62 + i * 0.8] as const),
      was = points.map((p) => samp(B, ...p));
    expect(text.length).toBeLessThan(60000 * edited.reduce((a, b) => a + b));
    startLand(false);
    unpack(JSON.parse(text));
    points.forEach((p, i) => expect(samp(B, ...p)).toBeCloseTo(was[i]!, 1));
  });
  it('opens saves from when there was one tile', () => {
    const b = Array(192 * 192).fill(250);
    unpack({ b, s: pack(0).s, v: 2 });
    expect(samp(B, 3, -20)).toBeCloseTo(2.5, 3);
  });
  it('opens saves from before there were lamps', () => {
    const old = pack(0);
    delete (old.s as Partial<typeof old.s>).lamps;
    unpack(old);
    expect(st.lamps).toEqual([]);
  });
  it('survives saving and loading', () => {
    demo();
    const text = JSON.stringify(pack(1)),
      houses = st.houses.length,
      height = samp(B, -9, -11);
    clearVillage();
    startLand(false);
    unpack(JSON.parse(text));
    expect(st.houses).toHaveLength(houses);
    expect(samp(B, -9, -11)).toBeCloseTo(height, 1);
  });
});
