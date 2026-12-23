import { groundAt } from '../core/grid';
import { clamp, pick } from '../core/math';
import { outside } from '../core/terrain';
import type { House, Pt } from '../core/types';
import { st } from '../core/village';
import { world as village } from '../generators/build';
import { world } from '../generators/plan';
import { FH } from '../generators/style';
import { fenced, housesBy, spot, wet, type Spot } from '../world/roads';
import { run, touch } from '../state';
import { being, give, type Being, type Kit, type Pose, type Task } from './being';
import { CLOTH, HEADS, SKIN } from './dress';
import { origin, way } from './visitors';

/**
 * Houses are done up from time to time: a scaffold goes up around one of them, people come to work on it for a while, and
 * then it is taken down again.
 */
const BAY = 1.25,
  /** from the wall to the middle of the planks: past where the upper floors stick out */
  OFF = 0.8,
  /** only this part of the houses at once */
  SHARE = 0.1,
  MOST = touch ? 2 : 3,
  /** seconds before a new house needs anything, and before it is its turn again */
  AGE = 240,
  REST = 900,
  r = Math.random;
interface Row {
  /** a place along the wall, this far out from it */
  at(u: number, out?: number): Pt;
  /** middle of each bay along the wall */
  bays: number[];
  /** where the ladder is */
  end: number;
  foot: Spot;
  /** turned away from the wall */
  a: number;
}
interface Worker {
  b: Being;
  row: Row;
  home: Spot;
  /** how high up they are, and where they are going */
  high: number;
  to: number;
  todo: Task[];
  off: boolean;
}
interface Site {
  h: House;
  sig: string;
  rows: Row[];
  /** height of the floors of the scaffold over that of the house */
  decks: number[];
  parts: Being[];
  crew: Worker[];
  /** seconds of work left, and how long it has been here at all */
  left: number;
  time: number;
  phase: 'up' | 'work' | 'down';
}
let sites: Site[] = [],
  due = 70,
  count = 0,
  /** when each house was last done */
  done = new Map<number, number>();
const sign = (h: House) => [h.x, h.z, h.w, h.d, h.a, h.n, h.k, h.f].join();

/** The sides with room for people and planks, the longest first */
function rowsOf(h: House): Row[] {
  const rows: Row[] = [];
  for (let k = 0; k < 4; k++) {
    const long = k % 2 ? h.d : h.w,
      deep = (k % 2 ? h.w : h.d) / 2,
      [s, c] = [Math.sin((k * Math.PI) / 2), Math.cos((k * Math.PI) / 2)],
      at = (u: number, out = OFF): Pt => world(h, c * u + s * (deep + out), -s * u + c * (deep + out)),
      n = Math.max(1, Math.floor((long + 0.3) / BAY)),
      bays = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * BAY),
      side = (n * BAY) / 2,
      free = (u: number, out = OFF) => {
        const [x, z] = at(u, out);
        return (
          !wet(x, z) &&
          !fenced(x, z) &&
          !village.things.some((t) => Math.hypot(t.x - x, t.z - z) < 0.7) &&
          Math.abs(groundAt(x, z) - h.y) < 0.8 &&
          !housesBy(x, z).some((o) => o !== h && outside(o, x, z) < 0.5)
        );
      };
    if (!bays.every((u) => free(u - 0.5) && free(u + 0.5) && free(u, 1.2))) continue;
    const end = [side + 0.2, -side - 0.2].find((u) => free(u) && free(u, 1.3));
    if (end === undefined) continue;
    rows.push({ at, bays, end, foot: spot(...at(end, 1.35)), a: h.a + (k * Math.PI) / 2 });
  }
  return rows.sort((p, q) => q.bays.length - p.bays.length).slice(0, 2);
}
function part(look: 'scaffold' | 'ladder', [x, z]: Pt, y: number, up: number, tall: number, a: number): Being {
  const b = being({
    id: 'y' + ++count,
    look,
    s: count,
    x,
    z,
    a,
    size: 1,
    tints: ['#fff', '#fff', '#fff'],
    next: () => ({ time: Infinity }),
  });
  const pose: Pose = () => ({ x, y, z, a });
  // `step` tells render/creatures how tall it is. It waits out of sight for its turn.
  return Object.assign(b, { pose, up, step: tall, time: Infinity, inside: true });
}
/** Put up a scaffold. False when there is no room for one, or nobody can get there. */
export function startSite(h: House): boolean {
  if (h.r || sites.some((s) => s.h.s === h.s)) return false;
  const rows = rowsOf(h);
  if (!rows.length) return false;
  const high = h.n * FH - 1.05,
    n = Math.max(1, Math.round(high / 1.3)),
    decks = Array.from({ length: n }, (_, i) => (high * (i + 1)) / n),
    s: Site = { h, sig: sign(h), rows, decks, parts: [], crew: [], left: 95 + r() * 50, time: 0, phase: 'up' };
  if (!hire(s)) return false;
  decks.forEach((d, i) => {
    for (const row of rows) {
      const from = i ? decks[i - 1]! : 0;
      for (const u of row.bays) {
        const at = row.at(u),
          // the lowest stand on the ground, wherever that is
          low = i
            ? h.y
            : Math.min(h.y, groundAt(...row.at(u - 0.6)), groundAt(...row.at(u + 0.6)), groundAt(...row.at(u, 1.15)));
        s.parts.push(part('scaffold', at, low, from, h.y + d - low - from, row.a));
      }
      s.parts.push(part('ladder', row.at(row.end), h.y, from, d - from, row.a));
    }
  });
  sites.push(s);
  fresh.push(...s.parts);
  return true;
}
let fresh: Being[] = [];

/** Two or three with tools come from somewhere */
function hire(s: Site): boolean {
  const from = origin(s.rows[0]!.foot);
  if (!from) return false;
  const n = 2 + +(s.rows.length > 1 && r() < 0.6);
  for (let i = 0; i < n; i++) {
    const row = s.rows[i % s.rows.length]!,
      there = way(from, row.foot);
    if (!there) continue;
    const kit = (['hammer', 'bucket', 'broom'] as const)[i]!,
      w: Worker = { b: null!, row, home: from, high: 0, to: 0, todo: [], off: false };
    w.b = being({
      id: 'y' + ++count,
      look: i % 2 ? 'cap' : 'hat',
      s: Math.floor(r() * 9999),
      x: from.x + (r() - 0.5),
      z: from.z + (r() - 0.5),
      a: 0,
      size: 0.94 + r() * 0.14,
      tints: [pick(CLOTH, r), pick(HEADS, r), pick(SKIN, r)],
      next: () => next(s, w),
    });
    w.todo = [{ route: there, pace: 1.15, kit }];
    give(w.b, { inside: true, time: 0.2 + i * 1.1 });
    s.crew.push(w);
    fresh.push(w.b);
  }
  return s.crew.length > 0;
}
const aloft: Pose = (b) => ({ x: b.x, y: 0, z: b.z });
function next(s: Site, w: Worker): Task {
  const { b, row } = w,
    { h, decks } = s,
    t = w.todo.shift();
  if (t) return t;
  // `up` holds the rest of the height, see stepSites
  const pose: Pose = (o, k) => ({ ...aloft(o, k), y: h.y }),
    ladder = row.at(row.end, OFF + 0.24),
    wall = row.at(row.end, 0),
    climb = (to: number, kit?: Kit): Task[] => [
      { route: [ladder], pose: w.high > 0.05 ? pose : undefined, pace: 0.8, face: wall, time: 0.15, kit },
      {
        act: 'draw',
        face: wall,
        time: 0.1,
        pose,
        kit,
        hold: () => {
          w.to = to;
          return Math.abs(w.high - to) > 0.02;
        },
      },
    ];
  if (w.high > 0.05 || w.to > 0.05) {
    // down again, after a while
    w.todo = climb(0);
    return w.todo.shift()!;
  }
  if (w.off) {
    b.leaving = true;
    return { time: 9 };
  }
  if (s.phase === 'down' || run.rain || run.light === 2) {
    const [x, z] = row.at(row.end, 1.5),
      back = way(spot(b.x, b.z), spot(w.home.x, w.home.z));
    w.off = true;
    if (s.phase === 'down' && r() < 0.8) {
      b.say = { what: 'heart', time: 2 };
      w.todo = [{ act: 'cheer', time: 2 + r(), face: [h.x, h.z] }];
    }
    w.todo.push({ route: back ?? [[x, z]], pace: run.rain ? 2 : 1.1 });
    return w.todo.shift()!;
  }
  if (r() < 0.25) {
    // something to stir on the ground first
    const at = row.at(row.end + Math.sign(row.end) * (0.3 + r() * 0.4), 1.3);
    return {
      route: housesBy(...at).some((o) => outside(o, ...at) < 0.3) ? [] : [at],
      act: 'scoop',
      kit: 'shovel',
      time: 4 + r() * 4,
    };
  }
  const deck = decks[Math.floor(r() * decks.length)]!,
    jobs = 2 + Math.floor(r() * 3);
  w.todo = climb(deck, 'bucket');
  for (let i = 0; i < jobs; i++) {
    const u = pick(row.bays, r) + (r() - 0.5) * 0.7,
      brush = r() < 0.3;
    w.todo.push({
      route: [row.at(u)],
      pace: 0.75,
      pose,
      act: brush ? 'sweep' : 'craft',
      kit: brush ? 'broom' : 'hammer',
      time: 5 + r() * 6,
      face: row.at(u, 0),
    });
  }
  return w.todo.shift()!;
}

/** Those at work and what they stand on. A house that was changed or taken away is left alone. */
export function keepSites(): Being[] {
  fresh = [];
  sites = sites.filter((s) => {
    const h = st.houses.find((o) => o.s === s.h.s);
    if (h && sign(h) === s.sig) return !!(s.h = h);
    return false;
  });
  return sites.flatMap((s) => [...s.parts, ...s.crew.map((w) => w.b)]).filter((b) => !b.leaving);
}
export function forgetSites() {
  sites = [];
  fresh = [];
  done = new Map();
  due = 70;
}
export function stepSites(all: Being[], dt: number) {
  for (const s of sites) {
    s.time += dt;
    for (const w of s.crew) {
      w.high += clamp(w.to - w.high, -dt * 0.95, dt * 0.75);
      w.b.up = w.high;
    }
    s.crew = s.crew.filter((w) => !w.b.leaving);
    if (s.phase === 'up') {
      // one piece after the other, once someone is there to do it
      if (s.crew.some((w) => Math.hypot(w.b.x - w.row.foot.x, w.b.z - w.row.foot.z) < 3) || s.time > 40) {
        const b = s.parts.find((o) => o.inside);
        s.left -= dt;
        if (!b) s.phase = 'work';
        else if (Math.floor(s.left * 5) !== Math.floor((s.left + dt) * 5)) b.inside = false;
      }
    } else if (s.phase === 'work') {
      const free = !run.rain && run.light !== 2;
      if (s.crew.length) s.left -= dt;
      else if (free && Math.floor(s.time / 5) !== Math.floor((s.time - dt) / 5)) hire(s);
      // it does not stand there for ever, even when nobody can come
      if (s.left < 0 || s.time > 420) {
        s.phase = 'down';
        // behind the planks it has a new colour
        if (s.time < 420) {
          s.h.q = (s.h.q ?? 0) + 1;
          run.dirty = true;
        }
      }
    } else if (s.crew.every((w) => w.high < 0.05 && !w.to)) {
      const b = s.parts[s.parts.length - 1];
      s.left -= dt;
      if (b && Math.floor(s.left * 7) !== Math.floor((s.left + dt) * 7)) s.parts.pop()!.leaving = true;
    }
  }
  sites = sites.filter((s) => {
    const over = s.phase === 'down' && !s.parts.length && !s.crew.length;
    if (over) done.set(s.h.s, run.time);
    return !over;
  });
  if ((due -= dt) <= 0) {
    const n = st.houses.length;
    due = (35 + r() * 50) * (1 + 8 / Math.max(1, n));
    if (sites.length < Math.min(MOST, Math.ceil(n * SHARE)) && !run.rain && run.light !== 2) {
      const old = st.houses.filter(
        (h) => !h.r && run.time - (h.born ?? -1e4) > AGE && run.time - (done.get(h.s) ?? -1e4) > REST,
      );
      for (let i = 0; i < 3 && old.length; i++) if (startSite(old.splice(Math.floor(r() * old.length), 1)[0]!)) break;
    }
  }
  if (fresh.length) all.push(...fresh);
  fresh = [];
}
