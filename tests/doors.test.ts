import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as T from 'three/webgpu';
import { bezier } from '../src/core/math';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import type { Hang, House } from '../src/core/types';
import {
  DOME,
  EIGHT,
  GABLE,
  ONION,
  ROOF,
  SIDE,
  SPIRE,
  TEETH,
  built,
  outlineOf,
  raze,
  roofAt,
  sprout,
} from '../src/core/castle';
import { KEEP } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { buildParts, forgetChunks, plans } from '../src/generators/build';
import { batches } from '../src/generators/parts';
import { begin, castle, kinds, tool, type Feedback } from '../src/input/tools';
import type { Hit } from '../src/input/pick';
import { atHome } from '../src/life/people';
import { ajar, gates } from '../src/life/doors';
import { beings, settle, stepLife, forgetBeings } from '../src/life/life';
import { keepWatch, watching } from '../src/life/watch';
import { FIGURES } from '../src/render/figures';
import { run } from '../src/state';

vi.mock('../src/render/lamps', () => ({ MAX: 40 }));
vi.mock('../src/render/stage', () => ({
  U: { t: { value: 100 } },
  cv: { addEventListener() {}, setPointerCapture() {} },
}));
vi.mock('../src/input/camera', () => ({ ct: { yaw: 0.8, pit: 0.5, d: 30 }, lim() {}, pan() {} }));

const build = () => {
    rebuildGround();
    buildParts();
    settle();
  },
  ui: Feedback = { select() {}, peek() {}, choose() {}, pull: () => null, no() {} },
  at = (x: number, z: number, h: House | null = null): Hit => ({ x, z, h, wall: h ? [x, z] : null, ok: true, far: 9 }),
  put = (kind: number, x: number, z: number, h: House | null = null) => {
    tool.name = 'tower';
    kinds.tower = kind;
    const ok = begin(at(x, z, h), ui)?.end();
    build();
    return ok ? st.houses.at(-1)! : null;
  };
beforeEach(() => {
  forgetChunks();
  clearVillage();
  startLand(false);
  st.trees.length = 0;
  castle.wood = false;
  run.light = 0;
  build();
  // what is built next was always there, with everybody at home
  forgetBeings();
});
describe('doors', () => {
  it('ease like a curve in CSS', () => {
    const line = bezier(0.3, 0.3, 0.7, 0.7);
    for (const t of [0, 0.25, 0.5, 0.9, 1]) expect(line(t)).toBeCloseTo(t, 3);
    const ease = bezier(0.25, 0.1, 0.25, 1);
    expect(ease(0.5)).toBeCloseTo(0.8024, 3);
    expect(Math.max(...[0.4, 0.5, 0.6, 0.7].map(bezier(0.3, 1.32, 0.55, 1)))).toBeGreaterThan(1);
  });
  it('open for whoever goes through, and are shut again behind them', () => {
    st.houses.push({ x: 0, z: 0, w: 5, d: 4, a: 0.4, n: 2, s: 11, c: 0, k: 1, y: 0, u: 9 });
    st.paths.push({
      p: [
        [-12, 8],
        [0, 6],
        [12, 8],
      ],
      s: 3,
    } as (typeof st.paths)[0]);
    build();
    let opened = 0,
      shut = 0,
      far = 0;
    for (let i = 0; i < 20 * 400 && shut < 2; i++) {
      stepLife(0.05);
      const now = ajar.length;
      if (now) far = Math.max(far, ...ajar.map((q) => Math.abs(q[3])));
      if (now && !opened) opened = 1;
      if (!now && opened) [opened, shut] = [0, shut + 1];
    }
    expect(shut).toBe(2);
    expect(far).toBeGreaterThan(1.7);
    expect(far).toBeLessThan(2.2);
  });
});
describe('a castle put together by hand', () => {
  const on = (h: House, more: Partial<Hang> = {}): Hang => ({ on: h.s, at: SIDE, t: 0, u: 0, f: 0, ...more }),
    grow = (kind: number, h: House, spot: Partial<Hang>) => {
      tool.name = 'tower';
      kinds.tower = kind;
      const was = [...built()];
      begin({ ...at(h.x, h.z, h), spot: on(h, spot) }, ui)?.end();
      build();
      return built().find((o) => !was.some((q) => q.s === o.s))!;
    };
  it('grows out of any face, on the ground and further up', () => {
    const box = put(3, 0, 0)!;
    expect([box.u, box.top]).toEqual([KEEP, TEETH]);
    const low = grow(1, box, { u: box.w / 2 }),
      high = grow(4, box, { t: Math.PI, f: 1 }),
      top = grow(1, box, { at: ROOF });
    expect([low.r! > 0, high.top, outlineOf(top)]).toEqual([true, GABLE, 2]);
    expect(st.houses).toEqual([box, low]);
    expect(st.aloft).toEqual([high, top]);
    expect(high.y).toBeCloseTo(box.y + 1.95, 5);
    expect(top.y).toBeCloseTo(roofAt(box), 5);
    // it reaches out from the wall, on the other side
    const c = Math.cos(box.a),
      s = Math.sin(box.a),
      out = s * (high.x - box.x) + c * (high.z - box.z);
    expect(out).toBeLessThan(-box.d / 2);
    // all follow the one that carries them, and one that sinks to the ground stands on it
    box.x += 5;
    box.n = 1;
    build();
    expect(st.houses).toEqual([box, low, high]);
    expect(top.x).toBeCloseTo(box.x, 5);
    expect(high.y).toBeCloseTo(box.y, 5);
    raze(box);
    build();
    expect(built()).toEqual([]);
  });
  it('is sound in stone and wood, in every shape and size', () => {
    for (const k of [0, 1, 2]) {
      clearVillage();
      for (const form of [0, EIGHT, 2])
        for (const top of [TEETH, SPIRE, DOME, ONION, GABLE])
          [2.2, 7].forEach((w, i) => {
            const h: House = {
              ...{
                x: -40 + top * 18 + i * 8,
                z: form * 26 - 26,
                a: i,
                y: 0,
                n: 1 + i * 2,
                s: 90 + form * 100 + top * 10 + i,
              },
              ...(form ? { w: 0, d: 0, r: w / 2 } : { w, d: 9 - w * 0.5 }),
              ...(form === EIGHT ? { e: 1 as const } : {}),
              ...{ c: top % 4, k, u: KEEP, top, open: (top + i) % 3 },
            };
            st.houses.push(h);
            if (i)
              for (const [q, f] of [0, 1, 2].entries())
                st.aloft.push(sprout(on(h, { t: q * 1.6, f: 1 + (q % 2) }), h, f, h.s * 10 + q, f ? {} : { d: 4 }));
          });
      build();
      for (const h of built()) expect(plans.get(h.s)!.part!.top, `${h.s}`).toBe(h.r && h.top === GABLE ? SPIRE : h.top);
      for (const b of Object.values(batches))
        for (let i = 0; i < b.count * 16; i++) if (!Number.isFinite(b.matrix[i])) throw new Error('broken part');
    }
  });
  it('has a gate where a path goes through, with a grille that is let down for the night', () => {
    st.paths.push({
      p: [
        [0, -12],
        [0, 0],
        [0, 12],
      ],
      s: 3,
    } as (typeof st.paths)[0]);
    st.houses.push({ x: 0, z: 0, w: 5.4, d: 4.4, a: 0, n: 2, s: 8, c: 0, k: 1, y: 0, u: KEEP, top: TEETH });
    build();
    expect(plans.get(8)!.pass).toBeTruthy();
    expect(batches.grille.count).toBe(1);
    for (let i = 0; i < 100; i++) stepLife(0.05);
    expect(gates.up).toBe(1);
    run.light = 2;
    for (let i = 0; i < 100; i++) stepLife(0.05);
    expect(gates.up).toBe(0);
  });
  it('is watched over from the roof by one who lives there', () => {
    const box = put(3, 0, 0)!,
      ids = new Set(beings.map((b) => b.id));
    let sent = false,
      top = 0;
    for (let i = 0; i < 20 * 300 && !sent; i++) {
      stepLife(0.05);
      if (watching().length || (atHome(box.s) && keepWatch(box))) sent = true;
    }
    expect(sent).toBe(true);
    const { b, was } = watching()[0]!;
    expect(ids.has(b.id) || b.id[0] === 'p').toBe(true);
    for (let i = 0; i < 20 * 160 && watching().some((w) => w.b === b); i++) {
      stepLife(0.05);
      if (b.level) top = Math.max(top, b.level(b.x, b.z));
    }
    expect(top).toBeGreaterThan(box.y + 3);
    expect(b.level).toBeUndefined();
    expect(b.look).toBe(was);
  });
});
it('a boat is seen from outside', () => {
  const g = FIGURES.boat(),
    q = g.getAttribute('position'),
    n = g.index?.count ?? q.count,
    v = (i: number) => new T.Vector3().fromBufferAttribute(q as T.BufferAttribute, g.index ? g.index.getX(i) : i);
  // looking in from either side and from behind, the first thing one meets has its face towards the eye
  const seen = (from: T.Vector3, way: T.Vector3) => {
    let near = Infinity,
      face = 0;
    const ray = new T.Ray(from, way),
      hit = new T.Vector3();
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [v(i), v(i + 1), v(i + 2)];
      if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
      const d = hit.distanceTo(from);
      if (d < near) [near, face] = [d, b.clone().sub(a).cross(c.clone().sub(a)).dot(way)];
    }
    return near < Infinity ? face : null;
  };
  for (const [x, z, u, w] of [
    [5, 0.11, -1, 0],
    [-5, 0.11, 1, 0],
    [0.03, -5, 0, 1],
  ] as const) {
    const f = seen(new T.Vector3(x, 0.1, z), new T.Vector3(u, 0, w));
    expect(f).not.toBeNull();
    expect(f!).toBeLessThan(0);
  }
  expect(seen(new T.Vector3(0.05, 5, 0.31), new T.Vector3(0, -1, 0))!).toBeLessThan(0);
});
