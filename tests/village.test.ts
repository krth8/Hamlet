import { beforeEach, describe, expect, it } from 'vitest';
import { curve } from '../src/core/curves';
import { B, H, HOME, N, W, at, edited, flow, gx, mask, opened, samp } from '../src/core/grid';
import { demo, startLand } from '../src/core/scenes';
import { sculpt } from '../src/core/sculpt';
import { rocksOf } from '../src/core/rocks';
import { ss } from '../src/core/math';
import { falls, outside, rebuildGround } from '../src/core/terrain';
import { clearVillage, ground, mark, pack, st, undo, unpack } from '../src/core/village';
import { wild } from '../src/core/wild';
import type { House, Pt } from '../src/core/types';
import { plan, onSide, offSide } from '../src/generators/plan';
import { STYLES } from '../src/generators/style';
import { buildParts, changedFrom, detailParts, forgetChunks, lods } from '../src/generators/build';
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
  it('falls over a cliff instead of wearing it down, and leaves the land beside it alone', () => {
    // level land above and below a steep edge
    for (let c = 0; c < B.length; c++) if (opened[HOME]) B[c] = 1.5 + 6 * ss(-0.8, 0.8, at(c % N));
    st.streams.push({
      p: [
        [10, 0],
        [4, 0],
        [-4, 0],
        [-10, 0],
      ],
      s: 3,
    });
    build();
    expect(samp(W, 3, 0)).toBeGreaterThan(6.8);
    expect(samp(W, -3, 0)).toBeLessThan(1.6);
    expect(samp(H, 6, 2.6)).toBeCloseTo(7.5, 1);
    expect(falls).toHaveLength(1);
    expect(falls[0]!.drop).toBeGreaterThan(4);
    // white where it falls and calm further up
    const speed = (x: number) => {
      const c = Math.round(gx(0)) * N + Math.round(gx(x));
      return Math.hypot(flow[c * 2]!, flow[c * 2 + 1]!);
    };
    expect(speed(0)).toBeGreaterThan(1.9);
    expect(speed(7)).toBeLessThan(1.1);
  });
  it('levels the ground under a house and leaves the sculpted ground alone', () => {
    sculpt(1, 0, 3, 'up', 0, 0.34);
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

describe('paths and rocks', () => {
  const cliff = () => {
    for (let i = 0; i < 4; i++) sculpt(0, 0, 5, 'up', 0, 0.6);
  };
  it('turns a path into stairs where it is steep, and cuts it in level across', () => {
    st.paths.push({
      p: [
        [-14, 0],
        [-7, 0],
        [0, 0],
      ],
      s: 1,
    });
    build();
    expect(batches.block.count).toBe(0);
    cliff();
    const before = samp(B, -3, 0.5) - samp(B, -3, -0.5);
    build();
    expect(batches.block.count).toBeGreaterThan(12);
    expect(Math.abs(samp(H, -3, 0.5) - samp(H, -3, -0.5))).toBeLessThanOrEqual(Math.abs(before) + 0.05);
    const once = H.slice();
    st.houses.push({ ...cottage(-14, 5), s: 9 });
    build();
    expect(samp(H, -3, 0)).toBeCloseTo(samp(once, -3, 0), 3);
  });
  it('paves a path near a house, and never lets that pass for a stream', () => {
    st.paths.push({
      p: [
        [-16, 0],
        [0, 0],
        [16, 0],
      ],
      s: 1,
    });
    st.houses.push(cottage(0, -4));
    build();
    const paved = (x: number) => 255 - mask[(Math.round(gx(0)) * N + Math.round(gx(x))) * 4 + 3]!;
    expect(paved(0)).toBeGreaterThan(80);
    expect(paved(14)).toBe(0);
    expect(paved(0)).toBeLessThan(128);
  });
  it('lays boulders on a cliff but not on a meadow, on a path or in a house', () => {
    build();
    const near = () => rocksOf(HOME).filter((k) => Math.hypot(k.x, k.z) < 9);
    expect(near()).toEqual([]);
    cliff();
    st.paths.push({
      p: [
        [-9, 0],
        [0, 0],
        [9, 0],
      ],
      s: 1,
    });
    st.houses.push(cottage(0, 6));
    build();
    expect(near().length).toBeGreaterThan(5);
    for (const k of near()) {
      expect(Math.abs(k.z)).toBeGreaterThan(0.5);
      expect(outside(st.houses[0]!, k.x, k.z)).toBeGreaterThan(0.9);
    }
  });
});

describe('generators', () => {
  it('builds every kind of path, bridge, stream, lantern and tree without broken parts', () => {
    for (const k of [0, 1, 2, 3])
      st.paths.push({
        p: [
          [-14, k * 3],
          [0, k * 3 + 1],
          [14, k * 3],
        ],
        s: k + 1,
        k,
      });
    for (const k of [0, 1, 2, 3]) {
      st.bridges.push({
        p: [
          [-12 + k * 8, -9],
          [-7 + k * 8, -9],
        ],
        s: k + 20,
        k,
      });
      if (k > 2) continue;
      st.streams.push({
        p: [
          [-10 + k * 8, -14],
          [-10 + k * 8, -4],
        ],
        s: k + 30,
        k,
      });
      st.lamps.push({ x: k * 2, z: -2, s: k + 40, k });
    }
    st.trees.push([-15, -15, 1, 0.2], [-15, -12, 1, 0.6], [-15, -9, 1, 1.3], [-15, -6, 1, 0.95]);
    build();
    for (const k of partNames)
      for (const v of batches[k].matrix.subarray(0, batches[k].count * 16)) expect(v).not.toBeNaN();
    expect(batches.glass.count).toBeGreaterThan(2);
    const first = snapshot();
    unpack(JSON.parse(JSON.stringify(pack(0))));
    build();
    expect(snapshot()).toEqual(first);
  });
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
  it('melts streams together where they meet, without a step or a ridge', () => {
    const line = (x0: number, z0: number, x1: number, z1: number): Pt[] =>
      Array.from({ length: 9 }, (_, i): Pt => [x0 + ((x1 - x0) * i) / 8, z0 + ((z1 - z0) * i) / 8]);
    // drawn towards the other: short of it, into it, a bit too far, and out from it
    for (const p of [line(-9, 1, -1.6, 0), line(-9, 1, 0, 0), line(-9, 1, 1.6, 0), line(0, 0, -9, 1)]) {
      clearVillage();
      startLand(false);
      st.streams.push({ p: line(0, -12, 0, 12), s: 3 }, { p, s: 8 });
      rebuildGround();
      let last = samp(W, -6, 0.6);
      expect(last).toBeGreaterThan(0.05);
      for (let x = -6; x <= 0; x += 0.15) {
        const z = -x * 0.11,
          w = samp(W, x, z);
        expect(samp(H, x, z)).toBeLessThan(w - 0.05);
        expect(Math.abs(w - last)).toBeLessThan(0.12);
        last = w;
      }
      // and the other runs on past the mouth
      for (let z = -5; z <= 5; z += 0.25) expect(samp(H, 0, z)).toBeLessThan(samp(W, 0, z) - 0.05);
    }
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
    expect(batches.block.count).toBe(0);
    st.streams.push({
      p: [
        [0, -8],
        [0, 0],
        [0, 8],
      ],
      s: 2,
    });
    build();
    expect(batches.block.count).toBeGreaterThan(100);
  });
});

describe('houses and what is around them', () => {
  const only = (h: House) => {
    st.houses.push(h);
    build();
    return plan(h);
  };
  const road = (...p: [number, number][]) => st.paths.push({ p, s: st.paths.length + 1 });
  // open, dry and fairly level ground
  const X = 140,
    Z = 28;
  it('names the sides the same way in both directions', () => {
    for (let s = 0; s < 4; s++) expect(onSide(s, ...offSide(s, 0.7, 2))).toEqual([0.7, 2]);
  });
  it('puts a door where a path ends at the house', () => {
    road([X + 8, Z + 0.6], [X + 5, Z + 0.6], [X + 2.1, Z + 0.6]);
    const p = only(cottage(X, Z));
    expect(p.pass).toBeNull();
    expect(p.doors).toHaveLength(1);
    expect(p.doors[0]![0]).toBe(1);
    expect(p.doors[0]![1]).toBeCloseTo(-0.6, 1);
  });
  it('gives a house one door for each path that comes to it', () => {
    road([X, Z + 8], [X, Z + 4], [X, Z + 1.6]);
    road([X - 8, Z], [X - 5, Z], [X - 2.1, Z]);
    expect(
      only(cottage(X, Z))
        .doors.map((d) => d[0])
        .sort(),
    ).toEqual([0, 3]);
  });
  it('opens a passage when a path goes through, but not when it only passes by', () => {
    road([X, Z + 8], [X, Z], [X, Z - 8]);
    expect(only(cottage(X, Z)).pass).toMatchObject({ axis: 0 });
    clearVillage();
    road([X - 8, Z + 3], [X, Z + 3], [X + 8, Z + 3]);
    const p = only(cottage(X, Z));
    expect(p.pass).toBeNull();
    expect(p.doors[0]![0]).toBe(0);
  });
  it('stands on stilts in the water and on a cellar where the land falls away', () => {
    let spot: [number, number] | undefined;
    for (let x = -200; x < 200 && !spot; x += 7)
      for (let z = -200; z < 200 && !spot; z += 7) if (wild(x, z) < -0.5 && wild(x + 3, z) < -0.3) spot = [x, z];
    const p = only(cottage(...spot!));
    expect(p.stilts).toBe(true);
    expect(p.decks.length).toBeGreaterThan(0);
    clearVillage();
    startLand(true);
    const dry = only({ ...cottage(-6, -7), w: 5, d: 5 });
    expect(dry.stilts).toBe(false);
    expect(dry.base).toBeGreaterThan(1);
  });
  it('lets overlapping houses grow together at the same level', () => {
    startLand(true);
    st.houses.push(cottage(-8, -3), { ...cottage(-5, -3), s: 8 });
    build();
    expect(st.houses[0]!.y).toBe(st.houses[1]!.y);
    expect(plan(st.houses[0]!).near).toHaveLength(1);
    const together = batches.stone.count + batches.box.count;
    st.houses[1]!.x = 12;
    build();
    expect(batches.stone.count + batches.box.count).toBeGreaterThan(together);
  });
  it('builds every style, size and luck without broken parts', () => {
    STYLES.forEach((_, k) => {
      for (let s = 0; s < 40; s++) {
        clearVillage();
        st.houses.push({
          ...cottage(X, Z),
          k,
          s: s * 71,
          w: 2 + (s % 9),
          d: 2 + ((s * 5) % 8),
          n: 1 + (s % 5),
          c: s % 4,
          r: s % 6 ? undefined : 1.1 + (s % 3),
        });
        lods.set(s * 71, s % 3);
        build();
        for (const part of partNames) {
          const b = batches[part];
          for (let i = 0; i < b.count * 16; i++)
            if (!Number.isFinite(b.matrix[i]!)) throw new Error(`${part} in style ${k}, seed ${s * 71}`);
        }
        expect(batches.stone.count + batches.box.count + batches.door.count).toBeGreaterThan(10);
      }
    });
    lods.clear();
  });
  it('makes the same parts when only the detail changes', () => {
    clearVillage();
    demo();
    build();
    const near = snapshot();
    const all = [...st.houses, ...st.walls, ...st.paths, ...st.yards, ...st.bridges];
    all.forEach((f, i) => lods.set(f.s, i % 3 ? 1 : 0));
    detailParts();
    const far = snapshot();
    expect(far).not.toEqual(near);
    forgetChunks();
    build();
    expect(snapshot()).toEqual(far);
    lods.clear();
    detailParts();
    expect(snapshot()).toEqual(near);
  });
  it('sends just what changed as buildings go back and forth in detail, a few at a time', () => {
    clearVillage();
    demo();
    lods.clear();
    build();
    const sent = Object.fromEntries(partNames.map((k) => [k, batches[k].matrix.slice()])) as Record<
        string,
        Float32Array
      >,
      all = [...st.houses, ...st.walls, ...st.paths, ...st.yards, ...st.bridges],
      seen: ReturnType<typeof snapshot>[] = [],
      set = (r: number) => all.forEach((f, i) => lods.set(f.s, (i * 7 + r * r) % 5 < 2 || (i + r) % 2 === 0 ? 0 : 1));
    for (let r = 0; r < 12; r++) {
      set(r % 4);
      // a budget of nothing still makes one, so it always comes to an end
      let left = true;
      for (let turns = 0; left; turns++) {
        expect(turns).toBeLessThan(500);
        left = detailParts(0);
        for (const k of partNames) {
          const to = batches[k].count * 16,
            at = changedFrom[k] * 16;
          if (at < to) sent[k]!.set(batches[k].matrix.subarray(at, to), at);
          expect(sent[k]!.subarray(0, to)).toEqual(batches[k].matrix.subarray(0, to));
        }
      }
      if (r < 4) seen.push(snapshot());
      else expect(snapshot()).toEqual(seen[r % 4]);
    }
    seen.forEach((was, r) => {
      set(r);
      forgetChunks();
      build();
      expect(snapshot()).toEqual(was);
    });
    lods.clear();
  });
  it('keeps the choices of a house while it is stretched', () => {
    const h = { ...cottage(X, Z), w: 6, d: 4, n: 2, k: 0 },
      a = only(h);
    h.w = 6.3;
    const b = plan(h);
    expect([b.hip, b.lean, b.wing?.s, b.rise]).toEqual([a.hip, a.lean, a.wing?.s, a.rise]);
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
  it('gives houses from older saves a style that stays', () => {
    const old = pack(0);
    old.s.houses = [cottage(100, 100)];
    unpack(old);
    const { k } = st.houses[0]!;
    expect(k).toBeTypeOf('number');
    st.houses[0]!.x = -100;
    unpack(JSON.parse(JSON.stringify(pack(0))));
    expect(st.houses[0]!.k).toBe(k);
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
