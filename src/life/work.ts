import { openAir } from '../core/makers';
import {
  BENCH,
  BENCH2,
  BUCK,
  BUCK2,
  CRANE,
  FACE,
  FISHERY,
  LOGGING,
  PIER_LONG,
  QUARRY,
  RACK,
  crewOf,
  faceOf,
  gradeOf,
  landOf,
  pilesOf,
  racksOf,
  doorOf,
  from,
  isWork,
  planks,
} from '../core/fun';
import { HAULAGE, cartsIn } from '../core/holdings';
import { formOf, sizeIn } from '../core/size';
import { colorOf } from '../core/forest';
import { H, W, groundAt, samp, tilesNear } from '../core/grid';
import { clamp, mix, pick } from '../core/math';
import { outside } from '../core/terrain';
import type { Fun, Pt } from '../core/types';
import { st } from '../core/village';
import { groundUnder } from '../generators/fun';
import { TREE } from '../generators/style';
import { sortOf, stands } from '../generators/trees';
import { felled, keyOf } from '../world/felled';
import { standing } from '../world/nature';
import { clear, floorAt, housesBy, spot, wet } from '../world/roads';
import { ROOMY, lakeAt, rowTo, type Lake } from '../world/waters';
import { run } from '../state';
import { being, give, type Being, type Kit, type Look, type Pose, type Task } from './being';
import { CLOTH, HEADS, SKIN } from './dress';
import { idOf, kindOf } from '../core/catalog';
import { MARKET, tradeOf, CARTER } from '../core/trades';
import { has, makes, room, stores, type Store } from './goods';
import { leftAt, ownCrews, staffed } from './crews';
import { onIce } from './leisure';
import { way } from './visitors';

/**
 * Work that is done out of doors: boats are rowed out from a fishery and come home with fish, trees are felled and sawn
 * at a logging camp and grow up again, and stone is cut in a quarry. Those who do it live in the hut there.
 */
const r = Math.random,
  /** how far woodcutters go */
  REACH = 26,
  /** seconds until a tree is as tall as it was */
  GROWING = 260,
  STONE = '#cfc4ad';
interface Hand {
  b: Being;
  todo: Task[];
  job: number;
  boat?: Boat;
}
interface Boat {
  b: Being;
  side: 1 | -1;
  berth: Pt;
  /** where it turns around outside the pier */
  out: Pt;
  x: number;
  z: number;
  a: number;
  v: number;
  /** 0 to 1, how much the oars are used */
  oars: number;
  /** points on the way, the first of them backwards */
  path: Pt[];
  astern: boolean;
  phase: 'moored' | 'out' | 'fishing' | 'home';
  time: number;
  aim: Pt | null;
  crew: Hand[];
  aboard: Set<Hand>;
  /** what lies in it */
  catch: Being;
}
interface Site {
  f: Fun;
  sig: string;
  hands: Hand[];
  /** things that stand there for good, and what is stacked up */
  props: Being[];
  piles: Being[];
  boats: Boat[];
  lake: Lake | null;
  /** trunks to be sawn, or stone to be dressed */
  raw: number;
  /** the crane: where it points, how much rope is out, and what it is up to */
  crane: { a: number; rope: number; full: boolean; turned: boolean; hand: Hand | null };
  /** trees of its own, where there are too few around */
  grove: Growth[];
}
/** A tree that was felled, or one that never stood there before */
interface Growth {
  key: number | string | null;
  x: number;
  z: number;
  size: number;
  pine: boolean;
  color: string;
  /** seconds it has grown, and the tree and the stump that are seen meanwhile */
  age: number;
  tree: Being;
  stump: Being | null;
  /** somebody is at it */
  taken: number;
}
let sites: Site[] = [],
  growing: Growth[] = [],
  /** trunks on the ground */
  lying: { b: Being; until: number }[] = [],
  fresh: Being[] = [],
  count = 0,
  clock = 0;

const never = (): Task => ({ time: Infinity }),
  working = () => !run.rain && run.light !== 2,
  frozen = () => run.winter;
function thing(look: Look, x: number, z: number, a: number, pose: Pose, tint = '#fff', size = 1): Being {
  const b = being({ id: 'j' + ++count, look, s: count, x, z, a, size, tints: [tint, tint, tint], next: never });
  return Object.assign(b, { pose, time: Infinity });
}
/** Only the first three: the places of core/trades are in life/trades */
const ours = (f: Fun) => isWork(f) && [FISHERY, LOGGING, QUARRY].includes(f.k!);
const storeOf = (f: Fun): Store | undefined => stores.find((s) => s.h.s === f.s && s.use === idOf(f.k!));
/** All places where something is made or used up, for the carts to go between. One comes to a market from the front. */
export const workStores = (): Store[] =>
  st.fun.flatMap((f): Store[] => {
    const use = idOf(f.k ?? 0),
      { good, uses, more } = kindOf(use) ?? {},
      [w, d = 0, ahead = 0, side = 0] = landOf(f);
    // where nobody lives, nobody buys candles
    if ((!good && !uses && !more) || openAir(f)) return [];
    const much = tradeOf(f)?.much ?? 1 + gradeOf(f) / 2;
    const by = f.k === MARKET ? from(f, 0, ahead + d / 2 + 0.4) : doorOf(f);
    let way = spot(...by, 30);
    // a cart stops outside a yard that is full of vats or vines, on the side where the road is
    if (way.node < 0 && d)
      for (const [u, v] of [
        [side, ahead + d / 2 + 0.6],
        [side + w / 2 + 0.6, ahead],
        [side - w / 2 - 0.6, ahead],
        [side, ahead - d / 2 - 0.6],
      ] as const) {
        const to = spot(...from(f, u, v), 30);
        if (to.node < 0) continue;
        way = to;
        break;
      }
    return [{ h: f, use, much, way, ...(f.k === CARTER && { carts: cartsIn(...sizeIn(HAULAGE, f)).bays.length }) }];
  });
/** From 0 to 1, how full it is of what is made there */
const stocked = (s: Site) => {
  const o = storeOf(s.f);
  return o ? has(o, makes(o)!) / room(o) : 0;
};
/** Nothing to do but this: a task that is over at once */
const then = (fn: () => void): Task => ({ hold: () => (fn(), false) });
const walk = (from: Pt, to: Pt): Pt[] => way(spot(...from, 30), spot(...to, 30)) ?? [to];

/** The same within a place. Between the land and a pier there is only one way, over its foot. */
function along(s: Site, from: Pt, to: Pt): Pt[] {
  if (s.f.k !== FISHERY) return walk(from, to);
  const out = (p: Pt) => (p[0] - s.f.x) * Math.sin(s.f.a) + (p[1] - s.f.z) * Math.cos(s.f.a) > 0.35,
    [a, b] = [yard(s, 0, -0.35), yard(s, 0, 0.7)];
  if (out(from) === out(to)) return out(to) ? [to] : walk(from, to);
  return out(to) ? [...walk(from, a), b, to] : [b, a, ...walk(a, to)];
}

/* ---- trees ---- */
function growth(o: Pick<Growth, 'key' | 'x' | 'z' | 'size' | 'pine' | 'color'>, age: number): Growth {
  const y = () => groundAt(o.x, o.z) - 0.02,
    g: Growth = {
      ...o,
      age,
      taken: 0,
      stump: null,
      tree: thing(o.pine ? 'fir' : 'oak', o.x, o.z, o.x * 2.4, () => ({ x: o.x, y: y(), z: o.z }), o.color, o.size),
    };
  g.tree.size = sizeOf(g);
  return g;
}
/** Quick at first, and slower the taller it gets */
const sizeOf = (g: Growth) => {
  const k = clamp(g.age / GROWING, 0, 1);
  return g.size * (0.1 + 0.9 * (1 - (1 - k) ** 1.6));
};
interface Tall {
  x: number;
  z: number;
  size: number;
  pine: boolean;
  color: string;
  key: number | string | null;
  own?: Growth;
}
/** The trees that could be felled from there: those of the player, wild ones and its own */
export function around(f: Pick<Fun, 'x' | 'z'>): Tall[] {
  const near = (x: number, z: number) => {
      const d = Math.hypot(x - f.x, z - f.z);
      return d < REACH && d > 3.5;
    },
    out: Tall[] = [];
  for (const t of st.trees) {
    const kind = near(t[0], t[1]) && t[2] >= 0.55 && !felled.has(keyOf(t)) && stands(t) && sortOf(t);
    if (kind) out.push({ x: t[0], z: t[1], size: t[2] * TREE, ...kind, key: keyOf(t) });
  }
  tilesNear(f.x, f.z, REACH, (t) => {
    for (const [id, w] of standing(t))
      if (near(w.x, w.z)) out.push({ x: w.x, z: w.z, size: w.size, pine: w.pine, color: colorOf(w), key: id });
  });
  return out;
}
/** Which way a tree can fall without hitting anything, and where to stand meanwhile */
function falls(t: Tall): { a: number; by: Pt } | null {
  const long = t.size * 3.3,
    start = r() * 6.283;
  for (let k = 0; k < 10; k++) {
    const a = start + k * 0.628,
      [c, s] = [Math.cos(a), Math.sin(a)],
      by: Pt = [t.x - s * 0.75, t.z - c * 0.75];
    if (wet(...by) || !free(...by, 0.4)) continue;
    let ok = true;
    for (let d = 0.8; ok && d < long; d += 0.8) ok = free(t.x + s * d, t.z + c * d, 0.7);
    if (ok) return { a, by };
  }
  return null;
}
const free = (x: number, z: number, room: number) =>
  !housesBy(x, z).some((h) => outside(h, x, z) < room) && !st.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < room);
function woodsman(s: Site, h: Hand): Task[] | null {
  const here: Pt = [h.b.x, h.b.z],
    down = growing.filter((g) => Math.hypot(g.x - s.f.x, g.z - s.f.z) < REACH && g.key !== null).length,
    wild = around(s.f),
    // a wood stays a wood: never more than a part of it is gone at once
    list: Tall[] =
      down < Math.max(2, (wild.length + down) * 0.35)
        ? wild.sort(
            (a, b) => Math.hypot(a.x - s.f.x, a.z - s.f.z) - Math.hypot(b.x - s.f.x, b.z - s.f.z) + (r() - 0.5) * 7,
          )
        : [];
  const own = s.grove
    .filter((g) => g.age >= GROWING && g.taken < clock)
    .map((g): Tall => ({ ...g, own: g }))
    .sort(() => r() - 0.5);
  for (const t of [...list.slice(0, 7), ...own]) {
    const fall = falls(t);
    if (!fall) continue;
    const there = way(spot(...here, 30), spot(...fall.by, 30));
    if (!there) continue;
    const back = walk(fall.by, yard(s, BUCK.u - 0.9, BUCK.v + 0.35)),
      trunk: Pt = [t.x + Math.sin(fall.a) * t.size * 1.2, t.z + Math.cos(fall.a) * t.size * 1.2],
      side: Pt = [trunk[0] + Math.cos(fall.a) * 0.5, trunk[1] - Math.sin(fall.a) * 0.5];
    let g = t.own ?? null,
      log: Being | null = null;
    if (g) g.taken = clock + 90;
    const alive = () => !!g && (g.key === null ? s.grove : growing).includes(g);
    return [
      { route: there, pace: 1.15, kit: 'axe', act: 'fell', face: [t.x, t.z], time: 8 + t.size * 4 },
      then(() => {
        // somebody else was here first, or it is not there any more
        if (g ? !alive() : felled.has(t.key!) || !around(s.f).some((o) => o.key === t.key)) return void (h.todo = []);
        g = fell(s, t, fall.a);
      }),
      { act: 'stand', kit: 'axe', time: 2.6, face: [t.x, t.z] },
      {
        route: [free(...side, 0.3) && !wet(...side) ? side : fall.by],
        pace: 0.9,
        act: 'chop',
        kit: 'axe',
        time: 6 + r() * 3,
        face: trunk,
      },
      then(() => {
        if (!g || !alive()) return void (h.todo = []);
        log = limb(g, fall.a);
      }),
      { act: 'scoop', time: 1.6, face: trunk },
      then(() => {
        if (!log) return;
        log.leaving = true;
      }),
      { route: [fall.by, ...back], pace: 0.85, kit: 'timber', time: 0.3, face: yard(s, BUCK.u, BUCK.v) },
      then(() => void s.raw++),
      { act: 'pick', time: 1, face: yard(s, BUCK.u, BUCK.v) },
    ];
  }
  return null;
}
/** Down it goes: slowly, then all at once. From here on the stump is there, and a new one comes up beside it. */
function fell(s: Site, t: Tall, a: number): Growth {
  const y = groundAt(t.x, t.z),
    since = clock,
    g = t.own ?? growth(t, 0),
    tree = t.own ? t.own.tree : g.tree;
  g.age = 0;
  g.taken = clock + 40;
  g.tree = tree;
  tree.size = t.size;
  tree.a = a;
  tree.here = 1;
  // along the slope, or it would lie in the ground
  const over: Pt = [t.x + Math.sin(a) * t.size * 2.6, t.z + Math.cos(a) * t.size * 2.6],
    flat = Math.PI / 2 - Math.atan2(groundAt(...over) - y, t.size * 2.6) - (t.pine ? 0.13 : 0.2);
  tree.pose = () => {
    const k = Math.max(0, clock - since),
      down = flat * Math.min(1, (k / 1.9) ** 2.7),
      bounce = k > 1.9 ? Math.exp(-(k - 1.9) * 5) * Math.abs(Math.sin((k - 1.9) * 9)) * 0.09 : 0;
    return { x: t.x, y: y + 0.1 * t.size, z: t.z, pitch: down - bounce, a };
  };
  g.stump = thing('stump', t.x, t.z, a, () => ({ x: t.x, y: groundAt(t.x, t.z), z: t.z }), '#fff', t.size);
  fresh.push(g.stump);
  if (!t.own) {
    g.tree.here = 1;
    fresh.push(g.tree);
    growing.push(g);
    felled.add(t.key!);
    run.dirty = true;
  }
  crash = { x: over[0], z: over[1], at: clock + 1.9 };
  return g;
}
/** The last tree that fell, for it to be heard */
export let crash = { x: 0, z: 0, at: -1 };
/** Off with the branches. What is left of it lies there, and a new one begins to grow. */
function limb(g: Growth, a: number, keep = 60): Being {
  const y = groundAt(g.x, g.z),
    at: Pt = [g.x + Math.sin(a) * 0.35, g.z + Math.cos(a) * 0.35],
    end = groundAt(g.x + Math.sin(a) * 2.4 * g.size, g.z + Math.cos(a) * 2.4 * g.size),
    log = thing(
      'trunk',
      ...at,
      a,
      () => ({ x: at[0], y: y + 0.02, z: at[1], pitch: -Math.atan2(end - y, 2.4 * g.size), a }),
      '#fff',
      g.size,
    );
  g.tree.leaving = true;
  const next = growth(g, 0);
  g.tree = next.tree;
  // it waits until the stump has had its time
  g.tree.inside = true;
  lying.push({ b: log, until: clock + keep });
  fresh.push(log, g.tree);
  return log;
}
function stepTrees(dt: number) {
  for (const l of lying) if (l.until < clock) l.b.leaving = true;
  lying = lying.filter((l) => !l.b.leaving);
  for (const g of [...growing, ...sites.flatMap((s) => s.grove)]) {
    if (g.tree.pose && g.stump && !g.tree.inside && g.age === 0) {
      // it still lies there. If whoever felled it is gone, it goes too.
      if (g.taken < clock) limb(g, g.tree.a, 0);
      continue;
    }
    g.age = Math.min(GROWING, g.age + dt * (run.winter ? 0.6 : 1));
    if (g.tree.inside && g.age > 14) g.tree.inside = false;
    if (g.stump && g.age > 30) {
      g.stump.leaving = true;
      g.stump = null;
    }
    g.tree.size = sizeOf(g);
  }
  const grown = growing.filter((g) => g.age >= GROWING);
  if (!grown.length) return;
  for (const g of grown) {
    felled.delete(g.key!);
    g.tree.leaving = true;
  }
  growing = growing.filter((g) => g.age < GROWING);
  run.dirty = true;
}

/* ---- a day's work ---- */
const yard = (s: Site, u: number, v: number) => from(s.f, u, v);
/** In through the door for a while, and until there is something to do outside */
/** Nobody is here to be this one now */
const off = (s: Site, h: Hand) => !leftAt(s.f.s, h.job),
  /** a boat takes two */
  manned = (s: Site, o: Boat) => o.crew.length > 1 && !o.crew.some((h) => off(s, h));
const indoors = (s: Site, h: Hand, time: number): Task => ({
  route: along(s, [h.b.x, h.b.z], doorOf(s.f)),
  pace: working() ? 1.1 : 1.6,
  inside: true,
  time,
  hold: () => !working() || off(s, h),
});
/** Something at one place in the yard */
const at = (s: Site, h: Hand | Pt, u: number, v: number, face: Pt, t: Task): Task => ({
  route: along(s, Array.isArray(h) ? h : [h.b.x, h.b.z], yard(s, u, v)),
  pace: 1.05,
  face: yard(s, ...face),
  ...t,
});
/** Somebody looks in, and the hut is empty: whoever is closest comes to see what it is */
export function lookIn(place: number) {
  const s = sites.find((o) => o.f.s === place);
  if (!s) return;
  const door = doorOf(s.f),
    far = (h: Hand) => Math.hypot(h.b.x - door[0], h.b.z - door[1]);
  if (s.hands.some((h) => h.b.inside && far(h) < 12)) return;
  // not those in a boat, or with a hand on the crane
  const h = s.hands
    .filter((o) => !o.b.pose && !o.b.leaving && !o.boat?.aboard.has(o) && s.crane.hand !== o && far(o) < 12)
    .sort((a, b) => far(a) - far(b))[0];
  if (!h) return;
  h.todo = [];
  give(h.b, { ...indoors(s, h, 25), pace: 1.5 });
}
function next(s: Site, h: Hand): Task {
  const t = h.todo.shift();
  if (t) return t;
  if (h.boat && !(h.boat.phase === 'moored' && !h.boat.aboard.has(h))) return aboard(h.boat, h);
  if (!working() || off(s, h)) return indoors(s, h, 1 + r() * 4);
  const list = s.f.k === FISHERY ? fisher(s, h) : s.f.k === LOGGING ? logger(s, h) : mason(s, h);
  h.todo = list;
  return h.todo.shift() ?? indoors(s, h, 8);
}
function logger(s: Site, h: Hand): Task[] {
  // one of them stays and saws, the others go out
  // and one more at the second trestle of a great place
  const second = h.job === 5;
  if (h.job === 0 || second || r() < 0.12) {
    if (s.raw > 0) {
      const { u: a, v: b } = second ? BUCK2 : BUCK,
        [u, v]: Pt = [a + 0.15, h.job && !second ? b - 0.62 : b + 0.62];
      return [
        at(s, h, u, v, [u, b], { act: 'saw', kit: 'saw', time: 13 + r() * 5 }),
        then(() => {
          if (s.raw > 0) s.raw--;
        }),
        at(s, yard(s, u, v), 1.35, -0.6, [2, -1], { act: 'pick', kit: 'timber', time: 1.6 }),
      ];
    }
    return r() < 0.6
      ? [at(s, h, -0.95, 1.05, [-0.95, 1.55], { act: 'chop', kit: 'axe', time: 9 + r() * 8 })]
      : [at(s, h, 0.2, 1.4, [0.2, 0.7], { act: 'sweep', kit: 'broom', time: 6 + r() * 5 })];
  }
  const rest = (): Task => at(s, h, -0.5, 0.2 + (h.job % 5) * 0.45, [0.6, 1], { act: 'talk', time: 5 + r() * 5 });
  return woodsman(s, h) ?? [rest(), indoors(s, h, 8 + r() * 8)];
}
function mason(s: Site, h: Hand): Task[] {
  const c = s.crane,
    face = faceOf(s.f),
    second = h.job === 3;
  if (h.job === 0 || second) {
    // up with a block, around and down with it
    if (!second && !c.hand && s.raw < 3 + gradeOf(s.f) && r() < 0.65)
      return [
        at(s, h, CRANE.u, CRANE.v + 0.75, [CRANE.u, CRANE.v], { time: 0.2 }),
        then(() => void (c.hand = h)),
        { act: 'draw', face: yard(s, CRANE.u, CRANE.v), time: 1, hold: () => c.hand === h },
      ];
    if (s.raw > 0) {
      const { u, v } = second ? BENCH2 : BENCH;
      return [
        at(s, h, u, v + 0.62, [u, v], { act: 'craft', kit: 'hammer', time: 12 + r() * 6 }),
        then(() => {
          if (s.raw > 0) s.raw--;
        }),
      ];
    }
  }
  if (r() < 0.12) return [indoors(s, h, 6 + r() * 8)];
  // at the face with a pick, and then away with what came loose
  const u = face.u + ([0, -0.2, 0.17, 0.33, -0.36, 0.05, -0.1][h.job] ?? 0) * face.w + (r() - 0.5) * 0.5,
    v = FACE.v + 0.75,
    to: Pt = [1.45, 1.55];
  const tasks = [at(s, h, u, v, [u, FACE.v - 1], { act: 'chop', kit: 'pick', time: 11 + r() * 8 })];
  if (h.job === 2 || h.job === 5 || r() < 0.3)
    tasks.push(
      { act: 'scoop', kit: 'shovel', time: 4, face: yard(s, u, FACE.v - 1) },
      at(s, yard(s, u, v), ...to, [2.2, 2.2], { kit: 'barrow', pace: 0.8, time: 0.4 }),
      { act: 'pick', time: 2, face: yard(s, 2.2, 2.2) },
    );
  return tasks;
}
function fisher(s: Site, h: Hand): Task[] {
  const b = h.boat;
  if (frozen() && h.job < ICE.length) {
    // out on the ice, to a hole of their own
    const p = ICE[h.job]!,
      end = yard(s, 0, PIER_LONG - 0.2),
      hole = yard(s, ...p),
      out = from({ ...s.f, x: hole[0], z: hole[1] }, 0, -1.15);
    if (solid(...out))
      return [
        { route: along(s, [h.b.x, h.b.z], end), pace: 1, kit: 'rod' },
        { from: end, route: [out], pose: onIce, pace: 0.8, kit: 'rod', act: 'fish', time: 24 + r() * 26, face: hole },
        { act: 'cheer', pose: onIce, kit: 'fish', time: 1.6, face: hole },
        { route: [end], pose: onIce, pace: 0.8, kit: 'fish' },
        ...hang(s, end),
      ];
  }
  if (b && manned(s, b) && !frozen() && b.phase === 'moored' && b.time < clock) {
    const by = yard(s, b.side * 0.4, 4.6 + (b.crew.indexOf(h) ? 0.7 : -0.5));
    return [
      { route: along(s, [h.b.x, h.b.z], by), pace: 1.1, kit: b.crew.indexOf(h) ? 'rod' : undefined, face: b.berth },
      then(() => void b.aboard.add(h)),
    ];
  }
  if (r() < 0.2) return [indoors(s, h, 6 + r() * 8)];
  // plenty to do on land
  const rack = pick(racksOf(s.f), r),
    jobs: (() => Task)[] = [
      () => at(s, h, rack + 0.6, RACK.v + r() - 0.5, [rack, RACK.v], { act: 'pick', kit: 'basket', time: 8 + r() * 5 }),
      () => at(s, h, -0.75, -0.75, [-0.8, 0.4], { act: 'weed', time: 12 + r() * 8 }),
      () => at(s, h, 0.2, 1.2 + r() * 1.6, [0, 6], { act: 'sweep', kit: 'broom', time: 6 + r() * 5 }),
    ];
  if (!b && !frozen())
    jobs.push(() => at(s, h, 0.3, PIER_LONG - 1.6, [9, PIER_LONG], { act: 'fish', time: 16 + r() * 16 }));
  return [pick(jobs, r)()];
}
/** The catch goes up on the rack */
const hang = (s: Site, from: Pt): Task[] => [
  at(s, from, RACK.u + 0.75, RACK.v + r() - 0.5, [RACK.u, RACK.v], { act: 'pick', kit: 'fish', time: 5 + r() * 2 }),
];

/* ---- boats ---- */
const ICE: Pt[] = [
    [1.9, PIER_LONG + 1.4],
    [-1.7, PIER_LONG + 2],
    [0.4, PIER_LONG + 3.4],
  ],
  level = (x: number, z: number) => Math.max(0, samp(W, x, z)),
  solid = (x: number, z: number) => samp(H, x, z) < -0.1 && level(x, z) < 0.03;
/** Whoever is in it: one at the oars, looking back at where they came from, and one by the bow */
const seat =
  (o: Boat, h: Hand): Pose =>
  () => {
    const rows = o.crew[0] === h,
      afoot = !rows && o.phase === 'fishing',
      ahead = rows ? 0.08 : 0.72,
      q = afloat(o);
    return {
      x: o.x + Math.sin(o.a) * ahead,
      // what sits in creatures.ts has its feet this far under the bench
      y: q.y + (afoot ? 0.02 : -0.04) + ahead * -q.pitch,
      z: o.z + Math.cos(o.a) * ahead,
      a: o.a + (rows ? Math.PI : afoot ? 0.9 * o.side : 0),
    };
  };
const afloat = (o: Boat) => ({
  y: level(o.x, o.z) + 0.03 + Math.sin(run.time * 1.6 + o.side) * 0.018,
  pitch: Math.sin(run.time * 1.15 + o.side * 2) * 0.022 - o.v * 0.02,
});
function aboard(o: Boat, h: Hand): Task {
  const rows = o.crew[0] === h,
    fishing = o.phase === 'fishing';
  if (o.phase === 'moored' && o.catch.inside === false) {
    // home again: over the side with it
    const s = sites.find((q) => q.boats.includes(o))!,
      by = yard(s, o.side * 0.4, 4.6 + (rows ? -0.5 : 0.7));
    o.aboard.delete(h);
    h.todo = [{ act: 'scoop', time: 1.6, face: o.berth }, then(() => void (o.catch.inside = true)), ...hang(s, by)];
    if (r() < 0.5) h.b.say = { what: 'heart', time: 2 };
    return { from: by, time: 0.6 + (rows ? 0.8 : 0), face: o.berth };
  }
  const s = sites.find((q) => q.boats.includes(o))!;
  if (o.phase === 'moored' && (!working() || !manned(s, o))) {
    o.aboard.delete(h);
    return {
      from: yard(s, o.side * 0.4, rows ? 4.1 : 5.3),
      time: 0.3,
    };
  }
  return {
    pose: seat(o, h),
    act: fishing ? (rows ? 'haul' : 'fish') : rows && o.oars > 0.3 ? 'row' : 'sit',
    time: 0.3,
  };
}
function stepBoat(s: Site, o: Boat, dt: number) {
  const { b } = o,
    turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  if (o.phase === 'moored') {
    o.v = 0;
    const [x, z] = o.berth;
    Object.assign(o, { x: mix(o.x, x, Math.min(1, dt * 2)), z: mix(o.z, z, Math.min(1, dt * 2)) });
    o.a += turn(s.f.a + Math.PI - o.a) * Math.min(1, dt * 2);
    if (o.crew.length && o.aboard.size === o.crew.length && o.crew.every((h) => h.b.pose) && o.catch.inside) {
      const l = s.lake!,
        others = s.boats.flatMap((p) => (p !== o && p.aim ? [p.aim] : []));
      // not right outside the door, and not where the others are
      let best = 0,
        much = -1;
      for (let k = 0; k < 14; k++) {
        const i = Math.floor(r() * l.at.length),
          p = l.at[i]!,
          far = Math.hypot(p[0] - s.f.x, p[1] - s.f.z),
          score = Math.min(far, 17) + Math.min(6, ...others.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))) + r() * 5;
        if (score > much) [much, best] = [score, i];
      }
      o.aim = l.at[best]!;
      o.path = [o.out, ...rowTo(l, best)];
      o.astern = true;
      o.phase = 'out';
    }
  } else if (o.phase === 'fishing') {
    o.v = mix(o.v, 0, Math.min(1, dt * 2));
    // the catch is there at the end of it
    if ((o.time -= dt) < 6) o.catch.inside = false;
    if (o.time <= 0 || !working()) {
      const l = s.lake!,
        i = l.at.indexOf(o.aim!);
      o.catch.inside = false;
      o.path = [...rowTo(l, i).reverse(), o.out, o.berth];
      o.phase = 'home';
    }
  } else {
    const to = o.path[0]!,
      last = o.path.length === 1,
      far = Math.hypot(to[0] - o.x, to[1] - o.z),
      off = turn(Math.atan2(to[0] - o.x, to[1] - o.z) + (o.astern ? Math.PI : 0) - o.a),
      // two boats never row into one another
      blocked = s.boats.some(
        (p) =>
          p !== o &&
          p.phase !== 'moored' &&
          o.side < 0 &&
          Math.hypot(p.x - o.x, p.z - o.z) < 3.2 &&
          Math.abs(turn(Math.atan2(p.x - o.x, p.z - o.z) - o.a)) < 1.2,
      ),
      want =
        blocked || Math.abs(off) > 1.1 ? 0.05 : (o.astern ? -0.6 : 1.15) * (last ? Math.min(1, 0.3 + far * 0.6) : 1);
    o.a += clamp(off, -dt * 0.95, dt * 0.95);
    o.v = mix(o.v, want, Math.min(1, dt * 1.6));
    if (far < (last ? 0.16 : 0.75)) {
      o.path.shift();
      o.astern = false;
      if (!o.path.length) {
        if (o.phase === 'out') {
          o.phase = 'fishing';
          o.time = 26 + r() * 20;
        } else {
          o.phase = 'moored';
          o.aim = null;
          o.time = clock + 14 + r() * 20;
        }
      }
    }
  }
  o.oars = mix(o.oars, o.phase === 'out' || o.phase === 'home' ? 1 : 0, Math.min(1, dt * 2.5));
  o.x += Math.sin(o.a) * o.v * dt;
  o.z += Math.cos(o.a) * o.v * dt;
  b.step = o.oars;
  for (const q of [b, o.catch]) Object.assign(q, { x: o.x, z: o.z, a: o.a });
  for (const h of o.aboard) if (h.b.pose) Object.assign(h.b, { x: o.x, z: o.z });
}
function boat(s: Site, side: 1 | -1): Boat {
  const berth = yard(s, side * 1.32, 4.6),
    o = {
      side,
      berth,
      out: yard(s, side * 1.9, PIER_LONG + 1.5),
      x: berth[0],
      z: berth[1],
      a: s.f.a + Math.PI,
      v: 0,
      oars: 0,
      path: [],
      astern: false,
      phase: 'moored',
      time: clock + 3 + r() * 6 + (side < 0 ? 12 : 0),
      aim: null,
      crew: [],
      aboard: new Set<Hand>(),
    } as unknown as Boat;
  o.b = thing('boat', ...berth, o.a, () => ({ x: o.x, z: o.z, ...afloat(o) }), side > 0 ? '#c4685a' : '#6f94ad');
  o.catch = thing(
    'crates',
    ...berth,
    o.a,
    () => {
      const q = afloat(o);
      return { x: o.x - Math.sin(o.a) * 0.45, y: q.y - 0.27, z: o.z - Math.cos(o.a) * 0.45, pitch: q.pitch };
    },
    '#8fb3c6',
    0.62,
  );
  o.catch.inside = true;
  return o;
}

/* ---- all of it ---- */
const DRESS: Record<number, Look[]> = {
  [FISHERY]: ['hat', 'cap', 'cap', 'dress', 'dress'],
  [LOGGING]: ['cap', 'smith', 'cap'],
  [QUARRY]: ['smith', 'cap', 'hat'],
};
function found(f: Fun, sig: string): Site {
  const s: Site = {
    f,
    sig,
    hands: [],
    props: [],
    piles: [],
    boats: [],
    lake: null,
    raw: 1,
    crane: { a: f.a, rope: 1.6, full: false, turned: false, hand: null },
    grove: [],
  };
  const y = (p: Pt) => groundAt(...p);
  // what lies on a cart lies here on the ground
  const [look, tint] =
    f.k === FISHERY
      ? (['crates', '#8fb3c6'] as const)
      : f.k === LOGGING
        ? (['logs', '#9a7350'] as const)
        : (['blocks', STONE] as const);
  for (const [i, p] of pilesOf(f).entries()) {
    const q = from(f, ...p),
      a = f.a + (f.k === LOGGING ? Math.PI / 2 : i * 0.5);
    s.piles.push(
      thing(
        look,
        ...q,
        a,
        () => ({ x: q[0] + Math.sin(a) * 0.2, y: y(q) - 0.44, z: q[1] + Math.cos(a) * 0.2, a }),
        tint,
      ),
    );
  }
  let n = crewOf(f);
  if (f.k === FISHERY) {
    s.lake = lakeAt(f);
    if (s.lake) {
      s.boats.push(boat(s, 1));
      if (s.lake.at.length > ROOMY) s.boats.push(boat(s, -1));
      n = s.boats.length * 2 + 1 + gradeOf(f);
      // no more than there are jobs, when it is those of the village who do them
      if (!ownCrews()) n = Math.min(n, crewOf(f));
      // something jumps now and then
      for (let k = 0; k < 2; k++) s.props.push(leaper(s, k));
    }
    if (frozen())
      for (const p of ICE) {
        const q = from(f, ...p);
        if (solid(...q)) s.props.push(thing('hole', ...q, 0, () => ({ x: q[0], y: level(...q) + 0.01, z: q[1] })));
      }
  }
  if (f.k === QUARRY) {
    const q = from(f, CRANE.u, CRANE.v),
      c = s.crane,
      b = thing('hoist', ...q, 0, () => ({ x: q[0], y: y(q), z: q[1], a: c.a }));
    c.a = f.a + OVER;
    b.step = c.rope + 10;
    s.props.push(b);
  }
  for (let i = 0; i < n; i++) {
    const h = { todo: [], job: i } as unknown as Hand,
      [x, z] = doorOf(f);
    h.b = being({
      id: 'j' + ++count,
      look: DRESS[f.k!]![i % DRESS[f.k!]!.length]!,
      s: Math.floor(r() * 9999),
      x,
      z,
      a: f.a,
      size: 0.94 + r() * 0.14,
      tints: [pick(CLOTH, r), pick(HEADS, r), pick(SKIN, r)],
      next: () => next(s, h),
    });
    // out through the door, one after the other
    give(h.b, { inside: true, time: 0.5 + i * 1.4 + r(), hold: () => !working() || off(s, h) });
    staffed(f.s, i, h.b);
    const o = s.boats[i >> 1];
    if (o) {
      h.boat = o;
      o.crew.push(h);
    }
    s.hands.push(h);
  }
  return s;
}
/** Above the water for a moment, here and there where it is deep */
function leaper(s: Site, k: number): Being {
  const every = 9 + k * 4,
    l = s.lake!,
    b: Being = thing('trout', s.f.x, s.f.z, 0, () => {
      const t = run.time / every + k * 0.37,
        n = Math.floor(t),
        u = ((t - n) * every) / 0.95,
        p = l.at[(n * 37 + k * 101 + s.f.s) % l.at.length]!,
        a = n * 2.4;
      if (u > 1 || frozen()) return { x: b.x, y: -50, z: b.z };
      [b.x, b.z] = p;
      return {
        x: p[0] + Math.sin(a) * (u - 0.5) * 1.1,
        y: level(...p) - 0.12 + 4 * u * (1 - u) * 0.75,
        z: p[1] + Math.cos(a) * (u - 0.5) * 1.1,
        pitch: (u - 0.5) * 2.2,
        a,
      };
    });
  return b;
}
/** The crane points to the face, and then to the bench */
const OVER = Math.atan2(FACE.u - 0.6 - CRANE.u, FACE.v + 0.35 - CRANE.v),
  ONTO = Math.atan2(BENCH.u - 1 - CRANE.u, BENCH.v - 0.1 - CRANE.v),
  UP = 0.75;
function stepCrane(s: Site, dt: number) {
  const c = s.crane,
    b = s.props[0]!,
    busy = c.hand && !c.hand.b.route.length && c.hand.b.act === 'draw',
    ground = groundAt(...from(s.f, CRANE.u, CRANE.v)),
    long = (a: number, high: number) => {
      const [x, z] = from(s.f, CRANE.u + Math.sin(a) * CRANE.boom, CRANE.v + Math.cos(a) * CRANE.boom);
      return clamp(ground + CRANE.high - 0.55 - groundAt(x, z) - high, UP, 4);
    };
  if (c.hand && !s.hands.includes(c.hand)) c.hand = null;
  if (busy) {
    const rope = (to: number) => ((c.rope += clamp(to - c.rope, -dt * 0.4, dt * 0.4)), Math.abs(c.rope - to) < 0.01),
      swing = (to: number) => {
        const d = Math.atan2(Math.sin(s.f.a + to - c.a), Math.cos(s.f.a + to - c.a));
        c.a += clamp(d, -dt * 0.42, dt * 0.42);
        return Math.abs(d) < 0.01;
      };
    if (!c.full && !c.turned) {
      // down empty to where the stone was cut loose
      if (rope(long(OVER, 0.35))) c.full = true;
    } else if (c.full && !c.turned) {
      if (rope(UP) && swing(ONTO)) c.turned = true;
    } else if (c.full) {
      if (rope(long(ONTO, 0))) {
        c.full = false;
        s.raw++;
      }
    } else if (rope(UP) && swing(OVER)) {
      c.turned = false;
      c.hand = null;
    }
  }
  b.step = c.rope + (c.full ? 0 : 10);
}
const sign = (f: Fun) => {
  const l = f.k === FISHERY ? lakeAt(f, true) : null;
  return [...formOf(f), groundUnder(f), !!l, f.k === FISHERY && run.winter, ownCrews()].join();
};
/** Those at work now. A place that was moved or changed begins anew. */
export function keepWork(): Being[] {
  fresh = [];
  const old = new Map(sites.map((s) => [s.f.s, s]));
  sites = st.fun.filter(ours).map((f) => {
    const sig = sign(f),
      was = old.get(f.s);
    if (was?.sig !== sig) return found(f, sig);
    was.f = f;
    return was;
  });
  // trees that were moved or taken away meanwhile, or built upon
  const planted = new Set(st.trees.map(keyOf)),
    cut = new Set(st.cut);
  growing = growing.filter((g) => {
    const there =
      (typeof g.key === 'number' ? !cut.has(g.key) : planted.has(g.key!)) && !wet(g.x, g.z) && free(g.x, g.z, 0.3);
    if (!there) felled.delete(g.key!);
    return there;
  });
  for (const s of sites) if (s.f.k === LOGGING) plantGrove(s);
  return [
    ...sites.flatMap((s) => [
      ...s.props,
      ...s.piles,
      ...s.boats.flatMap((o) => [o.b, o.catch]),
      ...s.hands.map((h) => h.b),
      ...s.grove.flatMap((g) => (g.stump ? [g.tree, g.stump] : [g.tree])),
    ]),
    ...growing.flatMap((g) => (g.stump ? [g.tree, g.stump] : [g.tree])),
    ...lying.map((l) => l.b),
  ];
}
/** Where there is no wood to speak of, they have planted one themselves */
function plantGrove(s: Site) {
  s.grove = s.grove.filter((g) => !wet(g.x, g.z) && free(g.x, g.z, 0.5));
  if (s.grove.length || around(s.f).length + growing.length > 5) return;
  for (let k = 0; k < 14 && s.grove.length < 7; k++) {
    const a = k * 2.4 + s.f.s,
      d = 5.2 + (k % 4) * 1.3,
      [x, z] = [s.f.x + Math.sin(a) * d, s.f.z + Math.cos(a) * d];
    if (wet(x, z) || !free(x, z, 1.2) || !clear([x, z], [x + 0.1, z])) continue;
    if (st.trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < 1.6)) continue;
    if (st.fun.some((f) => f !== s.f && Math.hypot(f.x - x, f.z - z) < 4.5)) continue;
    const pine = k % 3 > 0;
    s.grove.push(
      growth(
        { key: null, x, z, size: 1.05 + ((k * 7) % 5) * 0.09, pine, color: pine ? '#5a7a3d' : '#82a045' },
        // of all ages
        k % 2 ? GROWING : GROWING * (0.25 + ((k * 3) % 7) * 0.09),
      ),
    );
  }
}
export function forgetWork() {
  sites = [];
  growing = [];
  lying = [];
  fresh = [];
  felled.clear();
  crash.at = -1;
}
export function stepWork(all: Being[], dt: number) {
  clock += dt;
  stepTrees(dt);
  for (const s of sites) {
    const much = stocked(s);
    s.piles.forEach((p, i) => (p.inside = much < Math.min(0.94, 0.12 + i * 0.25)));
    for (const o of s.boats) stepBoat(s, o, dt);
    if (s.f.k === QUARRY) stepCrane(s, dt);
  }
  if (fresh.length) all.push(...fresh);
  fresh = [];
}
