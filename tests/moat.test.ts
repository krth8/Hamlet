import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SIDE, SPIRE, TEETH, addPart, roofAt, sprout } from '../src/core/castle';
import { H, W, samp } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { sculpt } from '../src/core/sculpt';
import { rebuildGround } from '../src/core/terrain';
import type { House, Pt } from '../src/core/types';
import { HOME, KEEP } from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { spans } from '../src/generators/bridge';
import { buildParts, forgetChunks } from '../src/generators/build';
import { climbs, seats } from '../src/generators/inside';
import { ups } from '../src/generators/leaf';
import { batches } from '../src/generators/parts';
import { section } from '../src/generators/section';
import { indoors } from '../src/life/indoors';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { atHome } from '../src/life/people';
import { ajar } from '../src/life/doors';
import { watching } from '../src/life/watch';
import { run } from '../src/state';
import { beside, footing, fort } from '../src/world/fort';
import { drawbridges } from '../src/world/moat';
import { floorAt, route, spot, wet } from '../src/world/roads';
import { decks } from '../src/world/upper';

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
  pass = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += 0.05) {
      run.time += 0.05;
      stepLife(0.05);
      each?.();
    }
  },
  keep = (x: number, z: number, more: Partial<House> = {}): House => {
    const h: House = {
      ...{ x, z, a: 0, y: 0, w: 5, d: 5, n: 4, s: 500 + st.houses.length * 11, c: 0, k: 1, u: KEEP, t: 0, top: TEETH },
      ...more,
    };
    st.houses.push(h);
    return h;
  },
  /** a square of wall, with a gate in the side towards +z */
  ring = (more = {}) => {
    const c: Pt[] = [
        [-10, -9],
        [10, -9],
        [10, 9],
        [-10, 9],
        [-10, -9],
      ],
      p: Pt[] = [];
    for (let i = 0; i < 4; i++)
      for (let t = 0; t < 1; t += 0.05)
        p.push([c[i]![0] + (c[i + 1]![0] - c[i]![0]) * t, c[i]![1] + (c[i + 1]![1] - c[i]![1]) * t]);
    st.walls.push({ s: 60, p: [...p, c[4]!], ...more });
  },
  road = (bend = 0) =>
    st.paths.push({ s: 3, p: [-4, 0, 4, 8, 12, 16, 20, 26].map((z): Pt => [z > 9 ? (z - 9) * bend : 0, z]) });
beforeEach(() => {
  section.h = null;
  forgetChunks();
  forgetBeings();
  clearVillage();
  startLand(false);
  st.trees.length = 0;
  run.light = 0;
});

describe('a bridge between two towers', () => {
  const two = () => {
    const a = keep(0, 0),
      b = keep(11, 0);
    build();
    const h = sprout({ on: a.s, at: SIDE, t: Math.PI / 2, u: 0, f: 1 }, a, 0, 900, {
      w: 2.2,
      d: 6.8,
      n: 1,
      top: TEETH,
    });
    addPart(h);
    build();
    return { a, b, h };
  };
  it('has a door at either end, where nobody steps out into the air', () => {
    const { a, b, h } = two(),
      l = decks.get(h.s)!;
    expect(l).toHaveLength(2);
    expect(l[0]!.by[0]).toBeGreaterThan(a.x + a.w / 2);
    expect(l[1]!.by[0]).toBeLessThan(b.x - b.w / 2);
    for (const d of l) expect(d.y).toBeCloseTo(roofAt(h) + 0.08, 5);
    // with a roof on it, or too low a tower at the other end, there is none
    h.top = SPIRE;
    build();
    expect(decks.size).toBe(0);
    h.top = TEETH;
    b.n = 2;
    build();
    expect(decks.get(h.s) ?? []).toHaveLength(1);
  });
  it('is crossed by those who live there, through doors that open', () => {
    const { a, h } = two();
    st.houses.push({ x: 2, z: 14, w: 5, d: 4, a: 0, n: 2, s: 40, c: 0, k: 1, y: 0, u: HOME });
    build();
    forgetBeings();
    settle();
    let across = false,
      opened = 0;
    const from = new Map<string, number>();
    for (let i = 0; i < 90 && !across; i++)
      pass(10, () => {
        for (const { b, h: on } of watching()) {
          if (on !== h) continue;
          const u = b.x - a.x;
          if (!from.has(b.id)) from.set(b.id, u);
          if (Math.abs(u - from.get(b.id)!) > 6) across = true;
          expect(b.level!(b.x, b.z)).toBeCloseTo(roofAt(h) + 0.08, 3);
          opened = Math.max(opened, ajar.filter((q) => q[1] > h.y + 1.5).length);
        }
      });
    expect(!!atHome(a.s) || across).toBe(true);
    expect(across).toBe(true);
    expect(opened).toBeGreaterThan(0);
  });
});

describe('the walk of a ring wall', () => {
  it('goes on through its towers and its gatehouse, with steps down to the yard', () => {
    ring();
    road();
    build();
    const f = fort(st.walls[0]!);
    expect(f.walk.length).toBeGreaterThan(4);
    expect(f.walk.every((r) => r.on)).toBe(true);
    // a door at both ends of every run
    expect(f.doors).toHaveLength(f.walk.length * 2);
    expect(f.doors.filter((d) => d.corner === undefined)).toHaveLength(2);
    const s = f.stairs!,
      at = (t: number) => footing(f, ...beside(f.sides[s.side]!, s.at + s.way * t, -0.95))!;
    expect(at(0)).toBeCloseTo(s.y1, 5);
    expect(at(s.long - 0.02)).toBeCloseTo(s.y0, 1);
    for (let t = 0; t < s.long - 0.1; t += 0.1) expect(at(t)).toBeGreaterThanOrEqual(at(t + 0.1));
  });
  it('is walked all around, and down to the ground and up again', () => {
    ring();
    road();
    build();
    const f = fort(st.walls[0]!),
      up = beings.filter((b) => b.id.includes('_wall')),
      seen = up.map(() => new Set<number>());
    expect(up.length).toBeGreaterThan(0);
    let down = 0,
      jump = 0;
    const was = up.map((b) => b.level!(b.x, b.z));
    pass(900, () =>
      up.forEach((b, i) => {
        const y = b.level!(b.x, b.z);
        jump = Math.max(jump, Math.abs(y - was[i]!));
        was[i] = y;
        if (y < f.stairs!.y0 + 0.3) down++;
        f.sides.forEach((s, k) => {
          const t = ((b.x - s.a[0]) * (s.b[0] - s.a[0]) + (b.z - s.a[1]) * (s.b[1] - s.a[1])) / s.len;
          if (t > 2 && t < s.len - 2 && Math.hypot(...minus([b.x, b.z], beside(s, t, 0))) < 0.5) seen[i]!.add(k);
        });
      }),
    );
    expect(Math.max(...seen.map((s) => s.size))).toBeGreaterThan(3);
    expect(down).toBeGreaterThan(0);
    // nobody falls off it
    expect(jump).toBeLessThan(0.35);
  });
});
const minus = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];

describe('a drawbridge', () => {
  const stream = (z = 13.4, reach?: number) =>
    st.streams.push({ s: 9, p: [-30, -15, 0, 15, 30].map((x): Pt => [x, z]), ...(reach && { w: reach }) });
  it('comes by itself when a stream is drawn past the gate, and is gone with it', () => {
    ring();
    road();
    build();
    expect(drawbridges).toHaveLength(0);
    expect(batches.draw.count).toBe(0);
    stream();
    build();
    expect(drawbridges).toHaveLength(1);
    expect(batches.draw.count).toBeGreaterThan(20);
    const d = drawbridges[0]!;
    // out of the gate and over to dry land, in place of the bridge that would have been there
    expect(Math.cos(d.a)).toBeGreaterThan(0.95);
    if (!d.on) expect(spans(st.paths[0]!)).toHaveLength(0);
    for (let z = 6; z < 24; z += 0.25) expect(wet(0, z)).toBe(false);
    expect(floorAt(0, d.z + d.long / 2)).toBeGreaterThan(samp(W, 0, d.z + d.long / 2));
    const way = route(spot(0, 2), spot(0, 24));
    expect(way).not.toBeNull();
    expect(Math.max(...way!.map((q) => Math.abs(q[0])))).toBeLessThan(2);
    st.streams.length = 0;
    build();
    expect(drawbridges).toHaveLength(0);
  });
  it.each([
    ['stone', 0],
    ['a palisade', 1],
  ])('comes when the land outside %s is lowered into the water too, and a bridge goes on from it', (_, k) => {
    ring({ k });
    road();
    for (let i = 0; i < 60; i++) for (let x = -14; x <= 14; x += 4) sculpt(x, 15.5, 3.4, 'down', 0, 0.2);
    build();
    expect(samp(H, 0, 15.5)).toBeLessThan(0);
    expect(drawbridges).toHaveLength(1);
    const d = drawbridges[0]!;
    if (d.on) {
      const [s] = spans(st.paths[0]!);
      expect(s!.ends!.some((y) => Math.abs((y ?? 99) - d.tip) < 0.1)).toBe(true);
    }
    for (let z = 6; z < 25; z += 0.25) expect(wet(0, z)).toBe(false);
  });
  it('is there in front of a tower without a wall as well, but not for a house', () => {
    const h = keep(0, 0, { n: 2 });
    st.paths.push({ s: 3, p: [2.6, 5, 8, 12, 18].map((z): Pt => [0, z]) });
    stream(6);
    build();
    expect(drawbridges.map((d) => d.id)).toEqual([`h${h.s}_d0`]);
    h.u = HOME;
    delete h.top;
    build();
    expect(drawbridges).toHaveLength(0);
  });
  it('is drawn up for the night, and let down in time for whoever comes', () => {
    ring();
    road();
    stream();
    st.houses.push({ x: 4, z: 23, w: 5, d: 4, a: Math.PI, n: 2, s: 40, c: 0, k: 1, y: 0, u: HOME });
    keep(-3, -2, { n: 2 });
    build();
    pass(2);
    const id = drawbridges[0]!.id;
    expect(ups.get(id)).toBe(0);
    run.light = 2;
    let most = 0,
      wading = 0;
    pass(240, () => {
      most = Math.max(most, ups.get(id)!);
      const d = drawbridges[0]!;
      for (const b of beings)
        if (
          !b.level &&
          !b.up &&
          b.v > 0.1 &&
          ups.get(id)! > 0.3 &&
          b.route.length > 0 &&
          !b.inside &&
          /^p/.test(b.id) &&
          Math.abs(b.x - d.x) < 0.8 &&
          b.z > d.z + 0.8 &&
          b.z < d.z + d.long - 0.8
        )
          wading++;
    });
    expect(most).toBe(1);
    expect(wading).toBe(0);
    // somebody on the way out
    const b = beings.find((o) => /^p/.test(o.id) && !o.leaving)!;
    Object.assign(b, { x: 0, z: 1, inside: false, here: 1, route: [[0, 6], [0, 12], [0, 14], [0, 18]] as Pt[] }); // prettier-ignore
    pass(3.4);
    expect(ups.get(id)).toBeLessThan(0.1);
    run.light = 0;
    pass(8);
    expect(ups.get(id)).toBe(0);
  });
});

describe('the floors of a castle', () => {
  it('have stairs or a ladder between them, that those who are in there use', () => {
    for (const more of [
      { w: 8, d: 6, n: 3 },
      { w: 0, d: 0, r: 2.2, n: 3 },
    ] as Partial<House>[]) {
      forgetBeings();
      clearVillage();
      const h = keep(0, 0, more);
      Object.assign(section, { h, front: 0, sides: [0], since: 1 });
      build();
      expect(climbs).toHaveLength(2);
      expect(climbs.every((c) => c.ladder === !!h.r)).toBe(true);
      const floors = new Map<string, Set<number>>(),
        was = new Map<object, number>();
      let jump = 0;
      pass(400, () => {
        for (const b of indoors) {
          const y = b.level!(b.x, b.z),
            f = Math.round((y - h.y) / 1.95);
          if (Math.abs((y - h.y) / 1.95 - f) < 0.1) floors.set(b.id, (floors.get(b.id) ?? new Set()).add(f));
          if (was.has(b)) jump = Math.max(jump, Math.abs(y - was.get(b)!));
          was.set(b, y);
        }
      });
      expect(seats.length).toBeGreaterThan(0);
      expect(Math.max(...[...floors.values()].map((s) => s.size))).toBeGreaterThan(1);
      expect(jump).toBeLessThan(0.3);
    }
  });
});
