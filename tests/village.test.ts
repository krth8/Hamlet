import { beforeEach, describe, expect, it } from 'vitest';
import { curve } from '../src/core/curves';
import { B, H, W, samp } from '../src/core/grid';
import { demo, startLand } from '../src/core/scenes';
import { sculpt } from '../src/core/sculpt';
import { rebuildGround } from '../src/core/terrain';
import { clearVillage, mark, pack, st, undo, unpack } from '../src/core/village';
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
    const sculpted = B.slice();
    st.houses.push(cottage());
    build();
    expect(samp(H, -1.5, 1)).toBeCloseTo(samp(H, 1.5, -1), 3);
    expect(B).toEqual(sculpted);
  });
});

describe('wild landscape', () => {
  it('meets the start area without a step, also after sculpting at the rim', () => {
    startLand(true);
    sculpt(26, 5, 7, 'up', 0, 2);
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
    const before = B.slice();
    mark();
    sculpt(0, 0, 3, 'up', 0, 0.5);
    st.houses.push(cottage());
    expect(undo()).toBe(true);
    expect(st.houses).toHaveLength(0);
    expect(B).toEqual(before);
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
