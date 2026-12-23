import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearVillage, st } from '../src/core/village';
import type { House } from '../src/core/types';
import { FISHERY, LOGGING, QUARRY, crewOf, doorOf, plot, solids } from '../src/core/fun';
import { outside } from '../src/core/terrain';
import { HOME, INN, JOINER, SHOP, SMITHY, TRADES } from '../src/core/uses';
import { buildParts, forgetChunks } from '../src/generators/build';
import { batches, partNames } from '../src/generators/parts';
import { body, offSide, plan, world } from '../src/generators/plan';
import { SHAPES } from '../src/generators/shape';
import { posts } from '../src/generators/trade';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

const house = (o: Partial<House> = {}): House => ({
  x: 0,
  z: 0,
  w: 5,
  d: 3.8,
  a: 0.4,
  n: 2,
  s: 5,
  c: 1,
  k: 0,
  y: 0,
  ...o,
});
beforeEach(() => {
  clearVillage();
  forgetChunks();
});

describe('the shapes of houses', () => {
  it('are kept within their own ground, with doors that lead into the house itself', () => {
    for (const f of SHAPES.keys())
      for (const k of [0, 1, 2])
        for (const [w, d] of [
          [2.2, 2.2],
          [3.6, 2.8],
          [5, 3.8],
          [4, 7],
          [9, 6],
        ] as const)
          for (const n of [1, 3]) {
            const h = house({ f, k, w, d, n, u: HOME, s: 11 + f * 7 + n });
            st.houses = [h];
            const p = plan(h),
              b = body(h, p);
            expect(p.w).toBeGreaterThan(1.9);
            expect(p.d).toBeGreaterThan(1.9);
            for (const e of [-1, 1])
              for (const q of [-1, 1]) expect(outside(h, ...world(b, (e * p.w) / 2, (q * p.d) / 2))).toBeLessThan(0.01);
            for (const [s, u] of p.doors) {
              expect(Math.abs(u)).toBeLessThanOrEqual((s % 2 ? p.d : p.w) / 2 - 0.5);
              // it is not behind what stands beside the house, unless one walks in under it
              if (p.beside?.s === s) expect(['arcade', 'gallery']).toContain(p.shape);
            }
          }
  });
  it('are what they were chosen to be where there is room, and can all be built', () => {
    for (const [f, shape] of SHAPES.entries()) {
      const h = house({ f, u: HOME, w: 6, d: 5 });
      st.houses = [h];
      expect(plan(h).shape).toBe(shape);
      forgetChunks();
      buildParts();
      for (const t of partNames) {
        const { count, m } = batches[t] as unknown as { count: number; m?: ArrayLike<number> };
        if (m) for (let i = 0; i < count * 16; i++) if (!Number.isFinite(m[i]!)) throw new Error(shape + t);
      }
    }
  });
  it('let the player make a home into another, and keep it', () => {
    const h = house({ u: HOME, w: 6, d: 5 }),
      own = plan(h).shape;
    expect(plan(JSON.parse(JSON.stringify(h)) as House).shape).toBe(own);
    h.f = (SHAPES.indexOf(own as never) + 1) % SHAPES.length;
    expect(plan(h).shape).not.toBe(own);
  });
  it('give each trade a room to work in, and more hands when it is large', () => {
    for (const use of TRADES) {
      const small = house({ u: use }),
        large = house({ u: use, w: 8, d: 6, n: 3 });
      const [a, b] = [small, large].map((h) => {
        st.houses = [h];
        return posts(h, plan(h));
      });
      expect(b, String(use)).toBeTruthy();
      expect(b!.hands.length).toBeGreaterThan(a?.hands.length ?? 0);
      // whoever comes to it stands on open ground
      expect(outside(large, ...b!.front)).toBeGreaterThan(0.4);
    }
    st.houses = [];
    for (const use of [SHOP, SMITHY, JOINER, INN]) expect(plan(house({ u: use })).beside).toBeTruthy();
  });
  it('have their doors where the paths look for them', () => {
    const h = house({ u: SHOP, a: 0 }),
      p = plan(h),
      [s, u] = p.doors[0]!,
      [x, z] = world(body(h, p), ...offSide(s, u, (s % 2 ? p.w : p.d) / 2 + (p.beside?.s === s ? p.beside.within : 0)));
    expect(Math.abs(outside(h, x, z))).toBeLessThan(0.02);
  });
});

it('gives larger places of work more room and more people', () => {
  for (const k of [FISHERY, LOGGING, QUARRY])
    for (const g of [1, 2]) {
      const f = { x: 0, z: 0, a: 0, s: 3, k },
        more = { ...f, g };
      expect(crewOf(more)).toBeGreaterThan(crewOf({ ...f, g: g - 1 }));
      expect(plot(more).w).toBeGreaterThan(plot({ ...f, g: g - 1 }).w);
      // one can get to the door
      const [x, z] = doorOf(more);
      expect(Math.min(...solids(more).map((q) => Math.hypot(q[0] - x, q[1] - z)))).toBeGreaterThan(0.25);
      for (const q of solids(more)) expect(outside(plot(more), ...q)).toBeLessThan(0.1);
    }
});
