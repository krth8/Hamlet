import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ARCHERY,
  CAMP,
  FISHERY,
  JETTY,
  LOGGING,
  PICNIC,
  PLAYGROUND,
  QUARRY,
  STAGE,
  ashore,
  crewOf,
  doorsOf,
  from,
  grows,
  hutOf,
  moor,
  placesIn,
  planks,
  plot,
  rim,
  solids,
} from '../src/core/fun';
import { MENU } from '../src/core/catalog';
import { H, W, samp } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { outside, rebuildGround } from '../src/core/terrain';
import { BALLOON, CAROUSEL, MAZE, SKITTLES, TRADES, WINDMILL } from '../src/core/trades';
import type { Fun, House, Pt } from '../src/core/types';
import { clearVillage, pack, st, unpack } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { seats } from '../src/generators/inside';
import { batches, partNames } from '../src/generators/parts';
import { hasRooms, roomsOf } from '../src/generators/rooms';
import { section, sidesBy } from '../src/generators/section';
import { fitAt, thingAt } from '../src/input/things';
import { indoors } from '../src/life/indoors';
import { venues } from '../src/life/leisure';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { stands } from '../src/life/trades';
import { run } from '../src/state';
import { floorAt, route, spot } from '../src/world/roads';
import { harbour } from '../src/world/waters';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

const ALL = Object.values(MENU).flat(),
  GROWING = ALL.filter((k) => grows({ k })),
  STEPS = GROWING.flatMap((k) => [1, 2].map((g) => [k, g] as const));
const build = () => {
  rebuildGround();
  buildParts();
  settle();
};
const pass = (seconds: number, look?: () => void) => {
  for (let i = 0; i < seconds * 10; i++) {
    run.time += 0.1;
    stepLife(0.1);
    look?.();
  }
};
const house = (x: number, z: number): House => ({
  ...{ x, z, w: 5, d: 4, a: 0, n: 2, s: Math.round(500 + x * 7 + z * 31), c: 0, k: 0, y: 0 },
});
const parts = () => partNames.reduce((n, p) => n + batches[p].count, 0);
const whole = (what: string) => {
  for (const p of partNames) {
    const b = batches[p];
    for (let i = 0; i < b.count * 16; i++) if (!Number.isFinite(b.matrix[i])) throw new Error(`${p} of ${what}`);
  }
};
/** One of them where it can stand */
function site(k: number, g = 0): Fun {
  const f: Fun = { x: 0, z: 0, a: 0, s: 40 + k, k, ...(g ? { g } : {}) };
  if (!ashore(f)) return f;
  for (let q = 0; q < 6000; q++) {
    const at: Pt = [Math.cos(q * 2.4) * (4 + q * 0.025), Math.sin(q * 2.4) * (4 + q * 0.025)],
      m = k === JETTY ? moor(...at) : harbour(...at, k);
    if (m) return { ...f, ...m };
  }
  throw new Error('no shore for ' + k);
}
beforeEach(() => {
  forgetChunks();
  clearVillage();
  forgetBeings();
  run.light = 0;
  run.rain = run.winter = false;
  startLand(false);
  build();
});

it('is most of them that grow', () => {
  expect(GROWING.length).toBeGreaterThan(ALL.length / 2);
  expect(grows({ k: MAZE })).toBe(false);
});

it.each(GROWING)('becomes more with every step, and is as large when it is loaded: %i', (k) => {
  let last = 0,
    room = 0,
    use = 0;
  for (const g of [0, 1, 2]) {
    st.fun = [];
    build();
    const before = parts(),
      f = site(k, g);
    st.fun = [f];
    build();
    whole(`kind ${k} step ${g}`);
    expect(parts() - before, `step ${g}`).toBeGreaterThan(last);
    last = parts() - before;
    const p = plot(f),
      size = p.r ? Math.PI * p.r ** 2 : p.w * p.d,
      people = placesIn(f).length + crewOf(f);
    if (k !== JETTY) expect(size).toBeGreaterThan(room);
    expect(people).toBeGreaterThan(use);
    [room, use] = [size, people];
    unpack(JSON.parse(JSON.stringify(pack(0))));
    expect(st.fun[0]!.g ?? 0).toBe(g);
  }
});

it.each(STEPS)('keeps to its own land, with room to walk to all there is: %i in step %i', (k, g) => {
  const f = site(k, g);
  st.fun = [f];
  build();
  const p = plot(f),
    walls = solids(f);
  if (!ashore(f)) {
    for (const q of walls) expect(outside(p, ...q), `wall at ${q}`).toBeLessThan(0.1);
    for (const s of placesIn(f)) expect(outside(p, ...s.at), `${s.what} at ${s.at}`).toBeLessThan(0.6);
  }
  const gate = spot(...from(f, 0, ashore(f) ? -4 : (p.r ?? p.d / 2) + 2.5), 30),
    // the same way as people go there
    reach = (q: Pt, what: string) => {
      const to = spot(...q, 30);
      expect(route(gate, to), `${what} at ${q}`).not.toBeNull();
      expect(Math.hypot(to.x - q[0], to.z - q[1]), `${what} near ${q}`).toBeLessThan(0.8);
    };
  if (k !== FISHERY) for (const s of placesIn(f)) reach(s.by, s.what);
  if (TRADES[k]) for (const q of [...stands(f), ...(TRADES[k]!.door ? doorsOf(f) : [])]) reach(q, 'work');
});

describe('those who use them', () => {
  const village = (f: Fun) => {
    for (const x of [-19, -13, 13, 19]) st.houses.push(house(x, -10), house(x, 12));
    st.fun = [f];
    build();
  };
  const used = (f: Fun, seconds = 420) => {
    village(f);
    const on = new Set<number>(),
      acts = new Map<string, number>();
    pass(seconds, () => {
      const v = venues.find((o) => o.f.s === f.s)!;
      v.seats.forEach((s, i) => {
        if (!s.on) return;
        on.add(i);
        acts.set(s.what, (acts.get(s.what) ?? 0) + 1);
      });
      for (const b of beings) if (b.pose) expect(Number.isFinite(b.pose(b, run.time).y)).toBe(true);
    });
    return { on, acts };
  };
  it('slide, dig and climb into the tree at a large playground, and all come down again', () => {
    const f = site(PLAYGROUND, 2),
      { acts } = used(f, 700);
    for (const what of ['slide', 'climb', 'do', 'swing']) expect(acts.get(what) ?? 0, what).toBeGreaterThan(10);
    st.fun = [];
    build();
    pass(40);
    for (const b of beings)
      if (b.id[0] === 'p' && !b.inside && Math.hypot(b.x, b.z) < 7) expect(b.pose, b.id).toBeUndefined();
  });
  it('fill more than there was room for before', () => {
    for (const k of [CAMP, PICNIC, ARCHERY, STAGE, CAROUSEL]) {
      run.light = k === CAMP || k === STAGE ? 1 : 0;
      st.houses = [];
      forgetBeings();
      const small = placesIn(site(k)).length,
        { on } = used(site(k, 2));
      expect(Math.max(...on), `kind ${k}`).toBeGreaterThanOrEqual(small);
    }
  });
  it('bowl on every lane, and go up in every balloon', () => {
    run.light = 1;
    village(site(SKITTLES, 2));
    const lanes = new Set<string>();
    pass(700, () => {
      for (const b of beings) if (b.look === 'pin' && b.pose!(b, run.time).pitch! > 1) lanes.add(b.id.split('_')[0]!);
    });
    expect(lanes.size).toBeGreaterThan(1);
    run.light = 0;
    st.houses = [];
    forgetBeings();
    village(site(BALLOON, 2));
    const up = new Set<string>();
    pass(700, () => {
      for (const b of beings) if (b.look === 'balloon' && b.pose!(b, run.time).y > samp(H, 0, 0) + 6) up.add(b.id);
    });
    expect(up.size).toBeGreaterThan(1);
  });
  it('stand on the wide end of a jetty', () => {
    const f = site(JETTY, 2);
    st.fun = [f];
    build();
    for (const u of [-1, 0, 1.2]) expect(floorAt(...from(f, u, 3.8))).toBeCloseTo(planks(f), 1);
    const [x, z] = from(f, 0, 3.8);
    expect(samp(H, x, z)).toBeLessThan(samp(W, x, z) + 0.1);
    expect(rim(f).length).toBeGreaterThan(5);
  });
  it('have a mill each where there are several', () => {
    const f = site(WINDMILL, 2);
    st.fun = [f];
    build();
    const at = new Set<number>();
    pass(200, () => {
      for (const b of beings)
        if (b.id.startsWith('jt') && b.here > 0.5)
          doorsOf(f).forEach((d, i) => Math.hypot(b.x - d[0], b.z - d[1]) < 1.5 && at.add(i));
    });
    expect(at.size).toBe(3);
  });
});

describe('the handle that makes them larger', () => {
  const grip = (f: Fun) => {
    const t = thingAt({
      x: f.x,
      z: f.z,
      far: 20,
      sight: { o: { x: f.x, y: samp(H, f.x, f.z) + 20, z: f.z + 0.01 }, d: { x: 0, y: -1, z: 0 } },
    } as never)!;
    return t.grips().find((o) => o.kind === 'side')!;
  };
  it('goes one step at a time, and back again', () => {
    const f = site(PICNIC);
    st.fun = [f];
    build();
    grip(f).pull()(1.2, 0, null as never);
    expect(f.g).toBe(1);
    grip(f).pull()(5, 0, null as never);
    expect(f.g).toBe(2);
    grip(f).pull()(-9, 0, null as never);
    expect(f.g).toBeUndefined();
  });
  it('does not go into the house next door', () => {
    const f = site(ARCHERY);
    st.fun = [f];
    st.houses = [house(5.6, 0)];
    build();
    grip(f).pull()(5, 0, null as never);
    expect(f.g).toBeUndefined();
    st.houses = [];
    build();
    grip(f).pull()(5, 0, null as never);
    expect(f.g).toBe(2);
    expect(fitAt(f, 1, 0)).toBeNull();
  });
});

describe('cut open', () => {
  const open = (f: Fun, yaw: number) => {
    Object.assign(section, { h: null, f, yaw, since: 1, sides: sidesBy(yaw, f, false) });
    section.front = section.sides[0]!;
    buildParts();
  };
  afterEach(() => void Object.assign(section, { h: null, f: null, sides: [0], front: 0 }));
  const huts = [FISHERY, LOGGING, QUARRY].flatMap((k) => [0, 1, 2].map((g) => [k, g] as const)),
    all = [...huts, ...STEPS.filter(([k]) => TRADES[k] && hasRooms({ k }))];

  it.each(all)('there is something to do inside: %i in step %i', (k, g) => {
    const f = site(k, g);
    st.fun = [f];
    build();
    const each = () => partNames.map((p) => batches[p].count).join(),
      shut = each();
    for (const yaw of [0.4, 1.9, 3.5, 5.1]) {
      open(f, f.a + yaw);
      expect(each()).not.toBe(shut);
      whole(`kind ${k} step ${g}`);
      expect(seats.filter((s) => s.who !== 'guest').length, `from ${yaw}`).toBeGreaterThanOrEqual(
        Math.min(TRADES[k] ? 2 : 1 + g, crewOf(f)),
      );
      for (const s of seats) expect(Math.min(...roomsOf(f).map(({ h }) => outside(h, ...s.at)))).toBeLessThan(0.5);
    }
    section.f = null;
    buildParts();
    expect(each()).toBe(shut);
  });
  it('shows those who work in the huts, and one of them looks in when it is empty', () => {
    for (const [k, g] of huts) {
      forgetBeings();
      const f = site(k, g);
      st.fun = [f];
      build();
      pass(12);
      const { u, v } = hutOf(f);
      expect(outside(roomsOf(f)[0]!.h, ...from(f, u, v))).toBeLessThan(-0.5);
      open(f, f.a + 0.4);
      let seen = 0;
      for (let i = 0; i < 60 && !seen; i++) {
        pass(2);
        seen = indoors.filter((b) => b.here > 0.5).length;
      }
      expect(seen, `kind ${k} step ${g}`).toBeGreaterThan(0);
      section.f = null;
      buildParts();
    }
  });
});
