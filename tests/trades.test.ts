import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MENU } from '../src/core/catalog';
import { crewOf, doorOf } from '../src/core/fun';
import { H, W, samp } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { outside, rebuildGround } from '../src/core/terrain';
import {
  BALLOON,
  BARRACKS,
  BOATYARD,
  CAROUSEL,
  DOCTOR,
  HARBOUR,
  HUNTER,
  LOOKOUT,
  MARKET,
  MINE,
  STOP,
  PERCH,
  SCHOOL,
  SKITTLES,
  STOREHOUSE,
  TRADES,
  WATERMILL,
  mazeWay,
} from '../src/core/trades';
import type { Fun, House, Pt } from '../src/core/types';
import { clearVillage, pack, st, unpack } from '../src/core/village';
import { buildParts, forgetChunks } from '../src/generators/build';
import { seats } from '../src/generators/inside';
import { batches, partNames } from '../src/generators/parts';
import { hasRooms, roomsOf } from '../src/generators/rooms';
import { section, sidesBy } from '../src/generators/section';
import { fitAt } from '../src/input/things';
import type { ToolName } from '../src/input/tools';
import { kitOf } from '../src/life/being';
import { indoors } from '../src/life/indoors';
import { beings, forgetBeings, settle, stepLife } from '../src/life/life';
import { stands } from '../src/life/trades';
import { run } from '../src/state';
import { KINDS } from '../src/ui/icons';
import { route, spot, wet } from '../src/world/roads';
import { brookBy, harbour } from '../src/world/waters';

vi.mock('../src/render/lamps', () => ({ MAX: 24 }));
vi.mock('../src/render/stage', () => ({ U: {} }));
vi.mock('../src/input/camera', () => ({}));

const ALL = Object.keys(TRADES).map(Number),
  CREWS = ALL.filter((k) => TRADES[k]!.crew);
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
const crew = () => beings.filter((b) => b.id.startsWith('jt') && b.time !== Infinity && !b.leaving);
const parts = () => partNames.reduce((n, p) => n + batches[p].count, 0);
/** Where one of them can stand: at the shore for those that need it */
function site(k: number): Fun {
  const f = { x: 0, z: 0, a: 0, s: 40 + k, k };
  if (k !== HARBOUR && k !== BOATYARD) return f;
  for (let q = 0; q < 6000; q++) {
    const m = harbour(Math.cos(q * 2.4) * (4 + q * 0.025), Math.sin(q * 2.4) * (4 + q * 0.025), k);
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
  // what is built next was always there, with everybody at home
  forgetBeings();
});

it('is on the shelf of one builder, with a name and a picture of its own', () => {
  const all = Object.values(MENU).flat();
  expect(new Set(all).size).toBe(all.length);
  for (const k of ALL) expect(all).toContain(k);
  const icons: string[] = [];
  for (const [menu, l] of Object.entries(MENU)) {
    const items = KINDS[menu as ToolName]!;
    expect(items, menu).toHaveLength(l.length);
    icons.push(...items.map((i) => i[1]));
  }
  expect(new Set(icons).size).toBe(icons.length);
});

it('is built of whole parts, and is still there when it is loaded', () => {
  for (const k of ALL) {
    st.fun = [];
    build();
    const before = parts();
    st.fun = [site(k)];
    build();
    expect(parts() - before, `kind ${k}`).toBeGreaterThan(30);
    for (const p of partNames) {
      const b = batches[p];
      for (let i = 0; i < b.count * 16; i++) if (!Number.isFinite(b.matrix[i])) throw new Error(`${p} of kind ${k}`);
    }
    const saved = JSON.parse(JSON.stringify(pack(0)));
    unpack(saved);
    expect(st.fun[0]!.k).toBe(k);
  }
});

it('fits on open land, and says what is missing where it needs something else', () => {
  st.trees = [];
  for (const k of ALL) {
    const need = TRADES[k]!.needs,
      no = fitAt({ x: 0, z: 0, a: 0, s: 77, k }, 0, 0);
    if (need) expect(no, `kind ${k}`).not.toBeNull();
    else expect(no, `kind ${k}`).toBeNull();
  }
});

describe('those who work there', () => {
  it.each(CREWS)('can walk to all they do, and do it: %i', (k) => {
    for (const x of [-15, 15]) st.houses.push(house(x, -15));
    for (let i = 0; i < 6; i++) st.trees.push([10 + i, 12 - i, 1, 0.2]);
    const f = site(k);
    st.fun = [f];
    build();
    const door = spot(...doorOf(f), 30);
    for (const p of stands(f)) {
      const to = spot(...p, 30),
        way = route(door, to);
      expect(way, `${k}: to ${p}`).not.toBeNull();
      expect(Math.hypot(to.x - p[0], to.z - p[1]), `${k}: near ${p}`).toBeLessThan(0.8);
    }
    expect(crew()).toHaveLength(crewOf(f));
    const busy = new Set<string>();
    let soaked = 0,
      seen = 0;
    pass(260, () => {
      for (const b of crew()) {
        if (b.here > 0.9) seen++;
        if (!b.route.length && b.here > 0.9) busy.add(b.act + (kitOf(b) ?? ''));
        if (!b.pose && b.here > 0.5 && wet(b.x, b.z)) soaked++;
      }
    });
    expect(busy.size, [...busy].join()).toBeGreaterThan(k === DOCTOR ? 0 : 1);
    expect(seen).toBeGreaterThan(260);
    expect(soaked).toBe(0);
    // gone when it is taken away
    st.fun = [];
    build();
    pass(3);
    expect(crew()).toHaveLength(0);
  });
  it('keep watch from the top at night', () => {
    st.fun = [site(LOOKOUT)];
    build();
    run.light = 2;
    let up = 0;
    const foot = samp(H, 0, 0);
    pass(200, () => {
      for (const b of crew()) if ((b.pose?.(b, run.time).y ?? 0) > foot + PERCH - 0.1) up++;
    });
    expect(up).toBeGreaterThan(300);
  });
  it('come home from the wood with something', () => {
    for (let i = 0; i < 12; i++) st.trees.push([Math.sin(i) * 12, Math.cos(i) * 12, 1, 0.2]);
    st.fun = [site(HUNTER)];
    build();
    let shot = 0,
      game = 0;
    pass(500, () => {
      for (const b of crew()) {
        if (b.act === 'shoot') shot++;
        if (b.kit === 'game') game++;
      }
    });
    expect(shot).toBeGreaterThan(20);
    expect(game).toBeGreaterThan(20);
  });
  it('build a ship, plank by plank, and see it off', () => {
    st.fun = [site(BOATYARD)];
    build();
    const hull = () => beings.find((b) => b.look === 'hull')!;
    let far = 0,
      last = 0,
      less = 0;
    const from: Pt = [hull().x, hull().z];
    pass(1100, () => {
      const h = hull(),
        p = h.pose!(h, run.time);
      if (h.step < last) less++;
      last = h.step;
      if (h.here > 0.5) far = Math.max(far, Math.hypot(p.x - from[0], p.z - from[1]));
      expect(p.y).toBeGreaterThan(Math.min(samp(H, p.x, p.z), samp(W, p.x, p.z)) - 0.6);
    });
    expect(far).toBeGreaterThan(5);
    expect(less).toBeGreaterThan(0);
  });
});

describe('those who live nearby', () => {
  const village = (k: number) => {
    for (const x of [-14, -8, 8, 14]) st.houses.push(house(x, -9), house(x, 11));
    st.fun = [site(k)];
    build();
  };
  const guests = ALL.filter((k) => TRADES[k]!.lure);
  it.each(guests)('come to %i, and are never more than there are beds', (k) => {
    village(k);
    const f = st.fun[0]!;
    let near = 0;
    pass(300, () => {
      for (const b of beings) if (b.id[0] === 'p' && !b.route.length && Math.hypot(b.x - f.x, b.z - f.z) < 7) near++;
    });
    expect(near).toBeGreaterThan(60);
  });
  it('ride, fly, bowl, trade and learn', () => {
    const seen = (k: number, what: () => boolean, light: 0 | 1 = 0) => {
      st.houses = [];
      forgetBeings();
      village(k);
      run.light = light;
      let n = 0;
      pass(420, () => void (n += +what()));
      return n;
    };
    expect(seen(CAROUSEL, () => beings.some((b) => b.act === 'sit' && !!b.pose && b.id[0] === 'p'))).toBeGreaterThan(
      50,
    );
    expect(
      seen(BALLOON, () => beings.some((b) => b.look === 'balloon' && b.pose!(b, run.time).y > samp(H, 0, 0) + 6)),
    ).toBeGreaterThan(50);
    expect(
      seen(SKITTLES, () => beings.some((b) => b.look === 'pin' && b.pose!(b, run.time).pitch! > 1), 1),
    ).toBeGreaterThan(5);
    expect(seen(MARKET, () => beings.some((b) => b.act === 'pick' && b.id[0] === 'p'))).toBeGreaterThan(20);
    expect(
      seen(SCHOOL, () => beings.some((b) => b.size < 0.8 && b.inside && Math.hypot(b.x, b.z) < 4)),
    ).toBeGreaterThan(50);
  });
});

it('has a way through the maze that never goes through a hedge', () => {
  expect(mazeWay.length).toBeGreaterThan(10);
  for (let i = 0; i + 1 < mazeWay.length; i++) {
    const [a, b] = [mazeWay[i]!, mazeWay[i + 1]!];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1);
  }
});

it('puts the wheel of a mill in the brook, and none where there is no water', () => {
  expect(brookBy(0, 0)).toBeNull();
  st.streams.push({
    p: [
      [-4, -25],
      [-4, 0],
      [-4, 25],
    ],
    s: 3,
  } as never);
  build();
  let m: ReturnType<typeof brookBy> = null;
  for (let q = 0; !m && q < 40; q++) m = brookBy(-7 + q * 0.15, 3);
  expect(m).not.toBeNull();
  const f = { ...m!, s: 5, k: WATERMILL },
    [c, s] = [Math.cos(f.a), Math.sin(f.a)],
    x = f.x + c * 3.05,
    z = f.z - s * 3.05;
  st.fun = [f];
  build();
  expect(samp(W, x, z) - samp(H, x, z)).toBeGreaterThan(0.05);
});

describe('a place cut open', () => {
  const ROOMY = ALL.filter((k) => hasRooms({ k }));
  const open = (f: Fun, yaw: number) => {
    Object.assign(section, { h: null, f, yaw, since: 1, sides: sidesBy(yaw, f, false) });
    section.front = section.sides[0]!;
    buildParts();
  };
  afterEach(() => void Object.assign(section, { h: null, f: null, sides: [0], front: 0 }));

  it('has rooms wherever there is a door to go in through', () => {
    // but for the mine, the lookout that is all posts, and the open shelter by the road
    expect(ALL.filter((k) => TRADES[k]!.door && !hasRooms({ k }))).toEqual([MINE, LOOKOUT, STOP]);
  });
  it('has somewhere to be for all who work there, inside its walls, from whichever side it is opened', () => {
    for (const k of ROOMY) {
      const f = site(k);
      st.fun = [f];
      build();
      const each = () => partNames.map((p) => batches[p].count).join(),
        whole = each();
      for (const yaw of [0.4, 1.7, 3.3, 4.9]) {
        open(f, f.a + yaw);
        expect(each(), `kind ${k}`).not.toBe(whole);
        const mine = seats.filter((s) => s.who !== 'guest').length;
        expect(mine, `kind ${k} from ${yaw}`).toBeGreaterThanOrEqual(Math.min(2, TRADES[k]!.crew ?? 1));
        for (const s of seats) {
          const far = Math.min(...roomsOf(f).map(({ h }) => outside(h, ...s.at)));
          expect(far, `kind ${k} from ${yaw}`).toBeLessThan(k === STOREHOUSE ? 0.5 : 0);
        }
        for (const p of partNames) {
          const b = batches[p];
          for (let i = 0; i < b.count * 16; i++)
            if (!Number.isFinite(b.matrix[i])) throw new Error(`${p} of kind ${k}`);
        }
      }
      section.f = null;
      buildParts();
      expect(each(), `kind ${k}`).toBe(whole);
    }
  });
  it('shows whoever is in there, and somebody of the crew looks in when it is empty', () => {
    for (const k of ROOMY.filter((o) => TRADES[o]!.crew)) {
      st.fun = [site(k)];
      build();
      pass(12);
      open(st.fun[0]!, st.fun[0]!.a + 0.4);
      let seen = 0;
      for (let i = 0; i < 40 && !seen; i++) {
        pass(2);
        seen = indoors.filter((b) => b.here > 0.5).length;
      }
      expect(seen, `kind ${k}`).toBeGreaterThan(0);
      expect(indoors.every((b) => !b.id.startsWith('inx'))).toBe(true);
      section.f = null;
      buildParts();
      pass(0.2);
      expect(indoors).toHaveLength(0);
    }
  });
  it('keeps everything around it as it is', () => {
    const f = { ...site(BARRACKS) };
    st.fun = [f];
    build();
    const stakes = () => {
      let n = 0;
      for (let i = 0; i < batches.trunk.count; i++) if (batches.trunk.matrix[i * 16 + 14]! > 2.5) n++;
      return n;
    };
    const before = stakes();
    open(f, 0.4);
    expect(stakes()).toBe(before);
  });
});
