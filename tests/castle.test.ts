import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rng } from '../src/core/math';
import { startLand } from '../src/core/scenes';
import { outside, rebuildGround } from '../src/core/terrain';
import type { House, Pt } from '../src/core/types';
import {
  DOME,
  GABLE,
  ONION,
  ROOF,
  SIDE,
  SPIRE,
  TALLEST,
  TEETH,
  addPart,
  built,
  growOn,
  inFront,
  isAloft,
  onTop,
  reachOf,
  roofAt,
  sprout,
  strike,
  whole,
} from '../src/core/castle';
import { KEEP } from '../src/core/uses';
import { clearVillage, mark, pack, st, undo, unpack } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { seats } from '../src/generators/inside';
import { batches } from '../src/generators/parts';
import { section } from '../src/generators/section';
import { beside, fort, runs } from '../src/world/fort';

vi.mock('../src/render/lamps', () => ({ MAX: 40 }));
vi.mock('../src/render/stage', () => ({
  U: { t: { value: 100 } },
  cv: { addEventListener() {}, setPointerCapture() {} },
}));
vi.mock('../src/input/camera', () => ({ ct: { yaw: 0.8, pit: 0.5, d: 30 }, lim() {}, pan() {} }));

let n = 0;
const keep = (x: number, z: number, more: Partial<House> = {}): House => {
    const h: House = {
      ...{ x, z, a: 0, y: 0, w: 6, d: 6, n: 3, s: 100 + n++ * 7, c: 0, k: 1, u: KEEP, t: 0, top: TEETH },
      ...more,
    };
    st.houses.push(h);
    return h;
  },
  build = () => {
    rebuildGround();
    buildParts();
  },
  sound = () => {
    for (const b of Object.values(batches))
      for (let i = 0; i < b.count * 16; i++) if (!Number.isFinite(b.matrix[i])) throw new Error('broken part');
  };
beforeEach(() => {
  n = 0;
  section.h = null;
  forgetChunks();
  clearVillage();
  startLand(false);
  st.trees.length = 0;
});

describe('a castle', () => {
  it('is pointed at where the finger is: a floor of a wall, a corner, or the roof', () => {
    const h = keep(0, 0);
    build();
    const from = { x: 0, y: h.y + 3, z: 20 },
      d = { x: 0, y: 0, z: -1 };
    expect(strike(h, from, d)).toMatchObject({ t: 17, spot: { at: SIDE, t: 0, u: 0, f: 1 } });
    expect(strike(h, { ...from, x: 2.7, y: h.y + 5 }, d)!.spot).toMatchObject({ at: SIDE, u: 3, f: 2 });
    expect(strike(h, { ...from, x: 4 }, d)).toBeNull();
    expect(strike(h, { x: 0.2, y: 40, z: 0 }, { x: 0, y: -1, z: 1e-6 })!.spot).toMatchObject({ at: ROOF, u: 0, v: 0 });
  });
  it('grows by itself within its limits, and is the same when it is loaded and after undo', () => {
    const h = keep(0, 0),
      r = rng(5);
    build();
    for (let i = 0; i < 25; i++) {
      const o = growOn(h, r, () => 5000 + i);
      if (o) addPart(o);
    }
    build();
    sound();
    expect(built().length).toBeGreaterThan(12);
    expect(whole(h)).toHaveLength(built().length);
    for (const o of built()) expect(reachOf(o)).toBeLessThanOrEqual(TALLEST);
    for (const o of st.houses) expect(isAloft(o)).toBe(false);
    const where = () => built().map((o) => [o.s, o.x.toFixed(3), o.y.toFixed(3), o.z.toFixed(3), o.top]),
      was = where();
    mark();
    h.x += 4;
    h.n = 5;
    build();
    expect(where()).not.toEqual(was);
    undo();
    build();
    expect(where()).toEqual(was);
    const saved = JSON.parse(JSON.stringify(pack(0)));
    clearVillage();
    expect(st.aloft).toEqual([]);
    unpack(saved);
    build();
    expect(where()).toEqual(was);
  });
  it('has rooms in every part of it, with somewhere to be on the floors', () => {
    const h = keep(0, 0, { n: 5 }),
      hang = (form: number, spot: object, more: Partial<House>) => {
        const o = sprout({ on: h.s, at: SIDE, t: 0, u: 0, f: 1, ...spot }, h, form, 900 + n++, more);
        addPart(o);
        return o;
      };
    hang(0, { f: 2 }, { w: 3, d: 1.6 });
    hang(2, { t: Math.PI, u: 3 }, { r: 0.85 });
    hang(0, { t: Math.PI / 2 }, { d: 5, top: GABLE });
    hang(1, { at: ROOF }, { r: 2.6, top: DOME });
    hang(1, { t: -Math.PI / 2, f: 0 }, { r: 1.6, n: 3, top: ONION });
    build();
    for (const o of built())
      for (const side of [0, 1, 2, 3]) {
        Object.assign(section, { h: o, front: side, sides: [side], since: side });
        build();
        sound();
        expect(seats.length).toBeGreaterThan(0);
        for (const s of seats) {
          expect(outside(o, ...s.at)).toBeLessThan(0.05);
          expect(s.y).toBeGreaterThan(o.y);
          expect(s.y).toBeLessThan(roofAt(o));
        }
      }
    // there is somebody to hold a service under the dome
    const dome = onTop(h)[0]!;
    Object.assign(section, { h: dome, front: 0, sides: [0] });
    build();
    expect(seats.some((s) => s.act === 'wave')).toBe(true);
  });
  it('lets one look past what hangs in front, and what stands on that', () => {
    const h = keep(0, 0),
      bay = sprout({ on: h.s, at: SIDE, t: 0, u: 0, f: 1 }, h, 0, 800);
    addPart(bay);
    const top = sprout({ on: bay.s, at: ROOF, t: 0, u: 0, v: 0, f: 0 }, bay, 2, 801);
    addPart(top);
    const back = sprout({ on: h.s, at: SIDE, t: Math.PI, u: 0, f: 1 }, h, 2, 802);
    addPart(back);
    build();
    expect(inFront(h, [0]).map((o) => o.s)).toEqual([800, 801]);
    expect(inFront(h, [2]).map((o) => o.s)).toEqual([802]);
  });
});

describe('the wall around it', () => {
  const line = (...p: Pt[]) => ({ s: 60, p });
  it('ends in a part of the castle that is close, and the guards walk between them', () => {
    keep(-9, 0, { w: 4, d: 4 });
    keep(9, 0.5, { w: 0, d: 0, r: 2, top: SPIRE });
    st.walls.push(line([-6, 0], [-2, 0], [2, 0], [6, 0]));
    build();
    sound();
    const f = fort(st.walls[0]!),
      s = f.sides[0]!;
    expect(f.corners.map((c) => [c.tower, !!c.into])).toEqual([
      [false, true],
      [false, true],
    ]);
    const [[a, b]] = runs(f, s) as [[number, number]];
    for (const [t, sign] of [
      [a, 1],
      [b, -1],
    ] as const)
      for (const h of st.houses) expect(outside(h, ...beside(s, t + sign * 0.3, 0))).toBeGreaterThan(0);
    // one that is taken away leaves a tower behind
    st.houses.pop();
    build();
    expect(fort(st.walls[0]!).corners.filter((c) => c.tower)).toHaveLength(1);
  });
  it('can be higher, with towers like those of the castle and a roof over the walk', () => {
    const w = { ...line([-10, 0], [0, 0], [10, 0], [10, 8], [10, 16]) };
    st.walls.push(w);
    build();
    const low = fort(w).corners[0]!.top,
      parts = (k: 'dome' | 'onion' | 'tile') => batches[k].count;
    Object.assign(w, { high: 2 });
    expect(fort(w).corners[0]!.top).toBeCloseTo(low + 2, 5);
    for (const form of [0, 1, 2])
      for (const top of [TEETH, SPIRE, DOME, ONION])
        for (const k of [0, 1]) {
          const plain = parts('tile');
          Object.assign(w, { form, top, k, roof: form ? 1 : undefined });
          build();
          sound();
          if (k) continue;
          if (top === DOME) expect(parts('dome')).toBeGreaterThan(0);
          if (top === ONION) expect(parts('onion')).toBeGreaterThan(0);
          if (form && !top) expect(parts('tile')).not.toBe(plain);
        }
  });
});
