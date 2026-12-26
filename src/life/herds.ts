import { TIMES } from '../core/crops';
import { H, W, pathAt, samp } from '../core/grid';
import { clamp, mix, pick, rng } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { COWS, HORSES, PIGS, SHEEP, edge, within } from '../core/yards';
import { plans } from '../generators/build';
import { shade } from '../world/nature';
import { spots } from '../world/place';
import { clear, housesBy, route, spot, wet, type Spot } from '../world/roads';
import type { Herd, Thing } from '../world/rules';
import { run, touch } from '../state';
import type { Chore } from './chores';
import { DAIRY, FOLD, HENS } from '../core/catalog';
import { being, give, type Being, type Look, type Task } from './being';

/** What everybody in a pasture knows, by yard */
interface Flock {
  herd: Herd;
  things: Thing[];
  all: Being[];
  /** where one of them stands to be milked or shorn, and where whoever does that is */
  stand: Pt | null;
  by: Pt | null;
  /** the one that has been called there */
  call?: { b: Being; until: number };
  /** something to eat is being thrown out */
  lure?: { at: Pt; until: number };
  drive?: Drive;
  /** at work elsewhere */
  lent: Set<Being>;
  /** not taken out again before this */
  rest: number;
}
let flocks = new Map<number, Flock>(),
  clock = 0;
export function forgetHerds() {
  flocks = new Map();
  clock = 0;
}
const r = Math.random;
const flockOf = (b: Being) => flocks.get(+b.id.slice(1).split('_')[0]!);
/** The milk, wool or eggs of a pasture, by the kind of store its barn is */
export const PRODUCE: Record<number, number> = { [SHEEP]: FOLD, [COWS]: DAIRY, [PIGS]: HENS };

interface Way {
  /** speed when grazing, and when it goes somewhere */
  pace: number;
  brisk: number;
  /** how far it goes at a time, and how long it eats */
  step: number;
  eats: number;
  /** more room around it than a sheep needs */
  wide?: number;
}
const WAYS: Partial<Record<Look, Way>> = {
  sheep: { pace: 0.35, brisk: 0.75, step: 1.3, eats: 6 },
  cow: { pace: 0.32, brisk: 0.62, step: 1.7, eats: 11, wide: 0.35 },
  pig: { pace: 0.45, brisk: 1, step: 1.5, eats: 4 },
  goat: { pace: 0.55, brisk: 1.2, step: 2, eats: 4 },
  hen: { pace: 0.55, brisk: 1.4, step: 1.2, eats: 2 },
  cob: { pace: 0.4, brisk: 1.1, step: 2.4, eats: 10, wide: 0.35 },
};
const wayOf = (b: Being) => WAYS[b.look] ?? WAYS.sheep!;

/** Can one of them stand here? */
function fits({ herd, things }: Flock, x: number, z: number, wide = 0) {
  const p = herd.area.p;
  return (
    within(p, x, z) &&
    edge(p, x, z) > 0.45 + wide &&
    samp(H, x, z) > Math.max(0.1, samp(W, x, z) + 0.02) &&
    !st.houses.some((h) => outside(h, x, z) < 0.4 + wide) &&
    !things.some(
      (t) =>
        t.what !== 'mud' &&
        t.what !== 'flowers' &&
        Math.hypot(t.x - x, t.z - z) < (t.what === 'hay' ? 1.15 : 0.7) + wide,
    )
  );
}
/** Out with the shepherd, and so not kept in by the fence */
const abroad = (f: Flock | undefined, b: Being) => !!f?.lent.has(b) || (!!f?.drive?.out && !f.drive.free.has(b));
/** Room to be pushed about in, a little wider than where they choose to stand */
const penned = (b: Being) => (x: number, z: number) => {
  const f = flockOf(b);
  return !f || abroad(f, b) || (within(f.herd.area.p, x, z) && edge(f.herd.area.p, x, z) > 0.3);
};
function straight(f: Flock, [a, b]: Pt, [c, d]: Pt, wide = 0) {
  const n = Math.ceil(Math.hypot(c - a, d - b) / 0.4);
  for (let i = 1; i <= n; i++) if (!fits(f, a + ((c - a) * i) / n, b + ((d - b) * i) / n, wide)) return false;
  return true;
}
/** Can it walk straight there from where it is? */
const free = (f: Flock, b: Being, p: Pt) =>
  abroad(f, b) ? clear([b.x, b.z], p) : straight(f, [b.x, b.z], p, wayOf(b).wide);
/** The first of some places near a point that it can walk straight to */
function find(f: Flock, b: Being, [x, z]: Pt, near: number, far: number): Pt[] {
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.283,
      d = near + r() * (far - near),
      p: Pt = [x + Math.cos(a) * d, z + Math.sin(a) * d];
    if (free(f, b, p)) return [p];
  }
  return [];
}

function next(b: Being): Task {
  const f = flockOf(b);
  if (!f) return { time: 3 };
  if (f.lent.has(b)) return { time: 1 };
  if (abroad(f, b)) return follow(f, f.drive!, b);
  const way = wayOf(b),
    wide = way.wide ?? 0,
    home = f.herd.home,
    at: Pt = [b.x, b.z],
    off = ([x, z]: Pt) => Math.hypot(b.x - x, b.z - z);
  if (f.call?.b === b) {
    const { stand, call } = f;
    if (!stand || clock > call.until) delete f.call;
    else {
      const there = off(stand) < 0.3 ? [] : free(f, b, stand) ? [stand] : find(f, b, stand, 0.6, 3);
      return {
        route: there,
        pace: way.brisk,
        act: 'eat',
        face: home,
        time: 0.6,
        hold: () => flockOf(b)?.call === call && clock < call.until && off(stand) < 0.4,
      };
    }
  }
  if (f.lure && clock < f.lure.until && off(f.lure.at) < 14)
    return { route: find(f, b, f.lure.at, 0.2, 1.3), pace: way.brisk * 1.3, act: 'eat', time: 1.5 + r() * 3 };
  // at night, and when it rains, they lie down together by the barn
  if (run.light === 2 || run.rain) {
    const close = off(home) < 3.4 + wide * 2;
    return { route: close ? [] : find(f, b, home, 0.9 + wide, 3 + wide), act: 'rest', time: 8 + r() * 14 };
  }
  const mood = r(),
    mud = b.look === 'pig' && !run.winter && f.things.find((t) => t.what === 'mud');
  if (mud && mood < 0.24)
    return { route: find(f, b, [mud.x, mud.z], 0, 0.7), pace: 0.8, act: 'rest', time: 9 + r() * 14 };
  // calves, lambs and kids stay with the others
  if (b.size < 0.7 && mood < 0.5) {
    const m = f.all.find((o) => o.look === b.look && o.size > 0.75);
    if (m && off([m.x, m.z]) > 1.6)
      return { route: find(f, b, [m.x, m.z], 0.5, 1.1), pace: way.brisk * 1.3, act: 'stand', time: 1 + r() * 3 };
  }
  if (mood < 0.1)
    return { route: find(f, b, home, 0.75 + wide, 1 + wide), pace: 0.7, act: 'eat', time: 4 + r() * 4, face: home };
  if (mood < 0.72)
    return { route: find(f, b, at, 0.4, way.step), pace: way.pace, act: 'eat', time: 3 + r() * way.eats };
  if (mood < 0.84) return { act: 'stand', time: 2 + r() * 3 };
  if (mood < 0.9 && b.look !== 'goat') return { act: 'rest', time: 8 + r() * 10 };
  // off to somewhere in the middle of the others
  const p = pick(f.herd.area.p, r),
    k = 0.25 + r() * 0.5;
  return {
    route: find(f, b, [home[0] + (p[0] - home[0]) * k, home[1] + (p[1] - home[1]) * k], 0, 1.6),
    // young ones and horses have a run now and then
    pace: r() < (b.size < 0.7 || b.look === 'cob' ? 0.4 : 0) ? 2 : way.brisk,
    act: 'eat',
    time: 3,
  };
}

/* ---- out to pasture with a shepherd ---- */
/** A flock goes out along the way the shepherd has walked, stays in a meadow for a while, and comes home again */
export interface Drive {
  yard: number;
  who: Being;
  phase: 'come' | 'gather' | 'out' | 'graze' | 'back' | 'in' | 'over';
  /** through the gate already, or on the way to it */
  out: boolean;
  /** those who are home again, and mind their own business */
  free: Set<Being>;
  there: Pt[];
  way: Pt[];
  back: Pt[];
  meadow: Pt;
  /** in the meadow, and free to graze there */
  arrived: boolean;
  since: number;
  until: number;
  /** where the shepherd has walked, a point for every step, and how far along it each of them is */
  trail: Pt[];
  along: Map<Being, number>;
}
const STEP = 0.3,
  /** how far it is behind the shepherd to the first of them, and from one to the next */
  BEHIND = 1.3,
  APART = 0.42,
  MOST = touch ? 1 : 2;
const dark = () => run.light !== 0 || !!run.rain || run.winter;
const driving = () => [...flocks.values()].flatMap((f) => f.drive ?? []);

/** Open and level grass that is nobody's, with a way there */
function meadow(from: Spot): { at: Pt; way: Pt[]; back: Pt[] } | null {
  let tries = 5;
  for (let i = 0; i < 60 && tries; i++) {
    const a = r() * 6.283,
      d = 11 + r() * 28,
      [x, z]: Pt = [from.x + Math.cos(a) * d, from.z + Math.sin(a) * d];
    if (wet(x, z) || pathAt(x, z) > 20 || shade(x, z) > 0.3) continue;
    if (st.houses.some((h) => outside(h, x, z) < 5) || st.fun.some((f) => Math.hypot(f.x - x, f.z - z) < 6)) continue;
    if (st.yards.some((y) => y.p.some((q) => Math.hypot(q[0] - x, q[1] - z) < 5))) continue;
    if ([...flocks.values()].some((f) => within(f.herd.area.p, x, z))) continue;
    const y = samp(H, x, z),
      open = [0, 1, 2, 3, 4, 5].every((k) => {
        const q: Pt = [x + Math.cos(k * 1.047) * 3.2, z + Math.sin(k * 1.047) * 3.2];
        return Math.abs(samp(H, ...q) - y) < 0.9 && clear([x, z], q);
      });
    if (!open) continue;
    tries--;
    const to = spot(x, z),
      way = route(from, to),
      back = way && route(to, from);
    if (back) return { at: [x, z], way: way!, back };
  }
  return null;
}
/** Somebody takes them out, if it is a day for that */
export function takeOut(yard: number, who: Being, from: Spot): Drive | null {
  const f = flocks.get(yard);
  if (!f || f.herd.k !== SHEEP || f.drive || f.call || dark() || clock < f.rest || driving().length >= MOST)
    return null;
  // whether it comes to anything or not, that took a while to find out
  f.rest = clock + 25;
  const inside = spot(...(f.by ?? f.herd.home), 30),
    there = route(from, inside),
    to = there && meadow(inside);
  if (!to) return null;
  return (f.drive = {
    yard,
    who,
    phase: 'come',
    out: false,
    free: new Set(),
    there: there!,
    way: to.way,
    back: to.back,
    meadow: to.at,
    arrived: false,
    since: clock,
    until: 0,
    trail: [],
    along: new Map(),
  });
}
const sheepOf = (f: Flock) => f.all.filter((b) => b.look === 'sheep');
/** Everyone looks up at once, and comes */
function rouse(f: Flock, d: Drive) {
  d.trail = [[d.who.x, d.who.z]];
  d.along.clear();
  for (const b of f.all) if (d.free.has(b) === false) give(b, { act: b.act, time: r() * 1.2 });
}
/** What the shepherd does next. Null: all are home, and there is nothing more to do. */
export function lead(d: Drive, b: Being): Task | null {
  const f = flocks.get(d.yard);
  if (!f || f.drive !== d) return null;
  const kit = 'crook' as const,
    began = clock,
    near = () => sheepOf(f).filter((s) => Math.hypot(s.x - b.x, s.z - b.z) < 4.5).length >= f.herd.n - 1,
    /** until they are here, or until it is no use to wait any longer */
    wait = (long: number) => () => !near() && clock < began + long,
    over = () => clock > d.until || dark();
  switch (d.phase) {
    case 'come':
      d.phase = 'gather';
      return { route: d.there, pace: 1.05, kit, act: 'wave', time: 2.2 };
    case 'gather':
      // it got late while they were on their way there
      if (dark()) {
        drop(d);
        return null;
      }
      d.phase = 'out';
      d.out = true;
      b.say = { what: 'tune', time: 2 };
      rouse(f, d);
      return { act: 'stand', kit, time: 3, hold: wait(18) };
    case 'out':
      if (dark()) {
        drop(d);
        return null;
      }
      d.phase = 'graze';
      return { route: d.way, pace: 0.66, kit, act: 'lean', time: 5 };
    case 'graze':
      if (!d.arrived) {
        d.arrived = true;
        d.until = clock + 75 + r() * 80;
      }
      if (over()) {
        d.phase = 'back';
        d.arrived = false;
        b.say = { what: 'tune', time: 2 };
        rouse(f, d);
        return { act: 'wave', kit, time: 2.5, hold: wait(16) };
      }
      if (r() < 0.6) return { act: 'lean', kit, time: 5 + r() * 6 };
      return {
        route: find(f, b, d.meadow, 0, 2.5).filter((p) => clear([b.x, b.z], p)),
        pace: 0.7,
        kit,
        act: r() < 0.5 ? 'lean' : 'stand',
        time: 4 + r() * 5,
      };
    case 'back':
      d.phase = 'in';
      return { route: d.back, pace: run.rain ? 0.9 : 0.68, kit, act: 'stand', time: 0.5 };
    case 'in':
      // they come in one after the other
      d.phase = 'over';
      d.arrived = true;
      return { act: 'stand', kit, time: 1, hold: () => f.all.some((s) => !d.free.has(s)) && clock < began + 30 };
    case 'over':
      drop(d);
      return null;
  }
}
/** That was it. Whoever is still out is home the next time one looks. */
export function drop(d: Drive) {
  const f = flocks.get(d.yard);
  if (!f || f.drive !== d) return;
  delete f.drive;
  f.rest = clock + 60 + r() * 90;
  for (const b of f.all)
    if (d.out && !within(f.herd.area.p, b.x, b.z)) {
      const [x, z] = spots(f.herd.area, 6, 0.7, r).find((p) => fits(f, ...p)) ?? f.herd.home;
      Object.assign(b, { x, z, here: 0 });
      give(b, {});
    }
}
const placeOn = (d: Drive, k: number): Pt => d.trail[Math.max(0, Math.min(d.trail.length - 1, Math.round(k / STEP)))]!;
/** In a row after the shepherd, each at its own distance */
function follow(f: Flock, d: Drive, b: Being): Task {
  if (b.look === 'dog') return drives(f, d, b);
  const i = f.all.indexOf(b),
    flock = f.herd.area.p;
  if (d.arrived && d.phase === 'graze') {
    const far = Math.hypot(b.x - d.meadow[0], b.z - d.meadow[1]) > 5;
    return {
      route: find(f, b, far || r() < 0.2 ? d.meadow : [b.x, b.z], 0.4, far ? 3.6 : 1.4),
      pace: far ? 0.8 : 0.35,
      act: r() < 0.9 ? 'eat' : 'rest',
      time: 3 + r() * 6,
    };
  }
  let at = d.along.get(b);
  if (at === undefined) {
    const from = d.trail[0]!;
    if (Math.hypot(b.x - from[0], b.z - from[1]) > 3) {
      const to = find(f, b, from, 0.8, 2.4),
        way = to.length ? to : route(spot(b.x, b.z, 30), spot(...from, 30));
      return { route: way ?? [], pace: 1.1 + r() * 0.3, act: 'stand', time: 0.3 + r() * 0.4 };
    }
    d.along.set(b, (at = 0));
  }
  const long = (d.trail.length - 1) * STEP,
    home = d.arrived && d.phase === 'over',
    goal = home ? long : long - BEHIND - i * APART;
  if (home && within(flock, b.x, b.z) && edge(flock, b.x, b.z) > 0.6 && at > long - 5) {
    d.free.add(b);
    return { act: 'stand', time: 0.2 };
  }
  if (goal - at < 0.4) return { act: r() < 0.5 ? 'eat' : 'stand', time: 0.3 + r() * 0.4 };
  const way: Pt[] = [],
    side = (((i * 7) % 5) - 2) * 0.09;
  for (let k = at + STEP * 2; k < goal; k += STEP * 2) {
    const [x, z] = placeOn(d, k),
      [u, v] = placeOn(d, k - STEP),
      l = Math.hypot(x - u, z - v) || 1;
    way.push([x + ((z - v) / l) * side, z - ((x - u) / l) * side]);
  }
  way.push(placeOn(d, goal));
  d.along.set(b, goal);
  return { route: way, pace: Math.min(1.9, 0.72 + (goal - at) * 0.16), act: 'stand', time: 0.05 };
}
/** The dog runs from side to side behind the last of them, and lies down when they graze */
function drives(f: Flock, d: Drive, b: Being): Task {
  const at: Pt = [b.x, b.z],
    all = sheepOf(f).filter((s) => !d.free.has(s)),
    { who } = d;
  if (d.arrived && d.phase === 'graze') {
    if (r() < 0.35) {
      // a turn around them
      const a0 = Math.atan2(b.x - d.meadow[0], b.z - d.meadow[1]),
        way = r() < 0.5 ? 1 : -1,
        ring = [1, 2, 3, 4, 5].map((k): Pt => [
          d.meadow[0] + Math.sin(a0 + k * 0.6 * way) * 5.2,
          d.meadow[1] + Math.cos(a0 + k * 0.6 * way) * 5.2,
        ]);
      if (ring.every((p, i) => clear(i ? ring[i - 1]! : at, p)))
        return { route: ring, pace: 2.6, act: 'rest', time: 4 + r() * 6 };
    }
    return { act: 'rest', time: 3 + r() * 5 };
  }
  const last = all.reduce<Being | null>(
    (m, s) => (m && Math.hypot(m.x - who.x, m.z - who.z) > Math.hypot(s.x - who.x, s.z - who.z) ? m : s),
    null,
  );
  if (!last) {
    // all are in, and so it goes in too
    const [x, z] = d.trail[d.trail.length - 1]!;
    if (!within(f.herd.area.p, ...at) || edge(f.herd.area.p, ...at) < 0.5)
      return { route: route(spot(...at, 30), spot(x, z, 30)) ?? [], pace: 2.2, time: 0.3 };
    d.free.add(b);
    return { time: 0.2 };
  }
  const l = Math.hypot(last.x - who.x, last.z - who.z) || 1,
    [u, v] = [(last.x - who.x) / l, (last.z - who.z) / l],
    side = Math.sin(clock * 1.7) > 0 ? 0.9 : -0.9,
    p = [side, -side, 0].map((e): Pt => [last.x + u * 1 + v * e, last.z + v * 1 - u * e]).find((q) => clear(at, q));
  if (p)
    return { route: [p], pace: Math.min(3, 1.2 + Math.hypot(p[0] - b.x, p[1] - b.z) * 0.6), time: 0.15 + r() * 0.3 };
  const way = route(spot(...at, 30), spot(last.x, last.z, 30));
  return { route: way?.slice(0, 6) ?? [], pace: 2.4, time: 0.4 };
}
/** By the trough, with an eye on them */
function minds(b: Being): Task {
  const f = flockOf(b);
  if (!f) return { time: 3 };
  if (abroad(f, b)) return drives(f, f.drive!, b);
  const calm = run.light === 2 || run.rain;
  if (!calm && r() < 0.35) return { route: find(f, b, f.herd.home, 1, 4), pace: 1.5, act: 'stand', time: 2 + r() * 4 };
  const far = Math.hypot(b.x - f.herd.home[0], b.z - f.herd.home[1]) > 5;
  return { route: far ? find(f, b, f.herd.home, 1, 2.5) : [], pace: 1.6, act: 'rest', time: 6 + r() * 12 };
}
export function stepHerds(dt: number) {
  clock += dt;
  for (const f of flocks.values()) for (const b of f.all) if (kids.has(b)) b.size = sizeOf(kids.get(b)!);
  for (const d of driving()) {
    const last = d.trail[d.trail.length - 1];
    if (last) {
      const [x, z] = last,
        far = Math.hypot(d.who.x - x, d.who.z - z);
      if (far > STEP) d.trail.push([x + ((d.who.x - x) / far) * STEP, z + ((d.who.z - z) / far) * STEP]);
    }
    if (d.who.leaving || clock > d.since + 600) drop(d);
  }
}

/* ---- at work among them ---- */
/** Something to do in a pasture: milk a cow, shear a sheep, brush a horse, or feed them all */
export function tending(yard: number): Chore | null {
  const f = flocks.get(yard);
  if (!f || f.drive) return null;
  const { herd, stand, by } = f,
    grown = f.all.filter((b) => !f.lent.has(b) && b.size > 0.75 && b.look !== 'hen' && b.look !== 'dog');
  if (herd.k !== PIGS && stand && by && !f.call && r() < 0.72 && !run.rain) {
    const b = grown.sort(
      (m, n) => Math.hypot(m.x - stand[0], m.z - stand[1]) - Math.hypot(n.x - stand[0], n.z - stand[1]),
    )[Math.floor(r() * Math.min(2, grown.length))];
    if (!b) return null;
    const call = (f.call = { b, until: clock + 120 }),
      here = () => Math.hypot(b.x - stand[0], b.z - stand[1]) < 0.45,
      milk = herd.k === COWS,
      // the village may have been built on in the meantime
      waits = () => flocks.get(yard)?.call === call,
      done = () => {
        if (waits()) delete flocks.get(yard)!.call;
        return false;
      };
    give(b, next(b));
    return {
      to: spot(...by, 30),
      kit: milk ? 'bucket' : 'basket',
      tasks: [
        {
          route: [by],
          pace: 0.8,
          act: 'stand',
          kit: milk ? 'bucket' : 'basket',
          time: 0.5,
          face: stand,
          hold: () => !here() && waits() && clock < call.until - 25,
        },
        {
          // looked at when it begins: nobody sits down to milk one that never came
          get act() {
            if (!here() || !waits()) return 'stand';
            call.until = Math.max(call.until, clock + 25);
            return milk ? 'milk' : 'groom';
          },
          get kit() {
            return milk ? (here() && waits() ? 'stool' : 'bucket') : undefined;
          },
          get time() {
            return here() && waits() ? (milk ? 12 : 9) + r() * 8 : 1.5;
          },
          face: stand,
          hold: done,
        },
      ],
    };
  }
  const at = by ?? spots(herd.area, 12, 0.8, r).find((p) => fits(f, ...p));
  if (!at) return null;
  const a = Math.atan2(herd.home[0] - at[0], herd.home[1] - at[1]) + 2.4 + r() * 1.4,
    front: Pt = [at[0] + Math.sin(a) * 1.3, at[1] + Math.cos(a) * 1.3],
    to = spot(...at, 30);
  // muck out, or throw them something
  if (r() < (herd.k === PIGS ? 0.25 : 0.5))
    return {
      to,
      kit: 'shovel',
      tasks: [{ route: [at], pace: 0.8, act: 'scoop', kit: 'shovel', time: 9 + r() * 10, face: herd.home }],
    };
  let thrown = false;
  return {
    to,
    kit: 'basket',
    tasks: [
      {
        route: [at],
        pace: 0.8,
        act: 'stand',
        kit: 'basket',
        time: 0.4,
        face: front,
        hold: () => {
          if (!thrown) (flocks.get(yard) ?? f).lure = { at: front, until: clock + 16 };
          thrown = true;
          for (const b of f.all)
            if (b.act !== 'eat' && !b.route.length && b.look !== 'dog') b.time = Math.min(b.time, r());
          return false;
        },
      },
      { act: 'sow', kit: 'basket', time: 10 + r() * 6, face: front },
    ],
  };
}

const WOOL = ['#f6eee0', '#f0e6d4', '#faf4e8', '#e9dcc6'],
  HIDES: Being['tints'][] = [
    ['#f3eadb', '#5a4336', '#e3b5a0'],
    ['#b4724a', '#f1e6d2', '#d9a58c'],
    ['#a9683f', '#a9683f', '#d9a58c'],
    ['#efe3ce', '#c08a5a', '#e3b5a0'],
  ],
  SWINE: Being['tints'][] = [
    ['#eebfae', '#e2a392', '#fff'],
    ['#e9b4a1', '#d99a89', '#fff'],
    ['#c79a86', '#a87a6a', '#fff'],
  ],
  GOATS: Being['tints'][] = [
    ['#f1e8d8', '#e3d3b8', '#b9a98c'],
    ['#a8876a', '#efe2ca', '#8d7a62'],
    ['#6f6259', '#d8c9b0', '#8d7a62'],
  ],
  COBS: Being['tints'][] = [
    ['#8d6547', '#efe4d0', '#3f2f26'],
    ['#6a4d3b', '#6a4d3b', '#2f2520'],
    ['#b9aea0', '#d9d0c2', '#6f675e'],
  ],
  FEATHERS = ['#fbf4e6', '#c98a5c', '#8f6248', '#f0dcb8'];
type Kin = [look: Look, size: number, tints: Being['tints']];
/** Who the one with this number is, in a pasture of a kind */
function kin(k: number, i: number, n: number, seed: number, q: () => number): Kin {
  // a herd is mostly of one colour
  const like = (l: Being['tints'][]) => (q() < 0.65 ? l[seed % l.length]! : pick(l, q)),
    grown = 0.9 + q() * 0.18;
  switch (k) {
    case COWS:
      return ['cow', i % 3 === 2 ? 0.56 : grown, like(HIDES)];
    case HORSES:
      return ['cob', i === 2 ? 0.6 : grown, like(COBS)];
    case PIGS: {
      if (i % 3 === 1) return ['goat', i > 3 ? 0.62 : grown, like(GOATS)];
      if (i % 3 === 2) return ['hen', 0.85 + q() * 0.25, [pick(FEATHERS, q), '#d9604e', '#e8a94c']];
      return ['pig', n > 5 && i > 3 ? 0.55 : grown, like(SWINE)];
    }
    default: {
      const black = q() < 0.12;
      return [
        'sheep',
        i % 4 === 3 ? 0.62 : 0.9 + q() * 0.2,
        [black ? '#6f6058' : pick(WOOL, q), black || q() < 0.4 ? '#4a4038' : '#e6d2b8', '#fff'],
      ];
    }
  }
}
/** Born in the spring, and almost as large as the others by winter */
const young = (size: number) => size < 0.7,
  /** how large they are when it is summer */
  kids = new WeakMap<Being, number>(),
  sizeOf = (size: number) => size * mix(0.68, 1.1, clamp((run.year - TIMES.young[0]) / 2.4, 0, 1));
/** Where one stands to be milked, by the trough, and beside it whoever does that */
function stall(f: Flock): [stand: Pt, by: Pt] | null {
  const [x, z] = f.herd.home,
    wide = f.herd.k === SHEEP ? 0 : 0.35,
    far = 0.95 + wide * 1.2,
    off = f.herd.k === SHEEP ? 0.62 : 0.8,
    a0 = f.things.find((t) => t.what === 'trough')?.a ?? 0;
  for (const turn of [0, 3.142, 0.5, -0.5, 2.6, -2.6, 1, -1, 2.1, -2.1, 1.57, -1.57])
    for (const e of [1, -1]) {
      const [u, v] = [Math.sin(a0 + turn), Math.cos(a0 + turn)],
        stand: Pt = [x + u * far, z + v * far],
        by: Pt = [stand[0] + v * e * off + u * 0.12, stand[1] - u * e * off + v * 0.12];
      if (fits(f, ...stand, wide * 0.9) && fits(f, ...by)) return [stand, by];
    }
  return null;
}

/** The animals there should be. Those already there stay where they are. `folk` are those who live here. */
export function herds(list: Herd[], things: Thing[], old: Map<string, Being>, folk: Being[]): Being[] {
  const before = flocks;
  flocks = new Map();
  return list.flatMap((herd) => {
    const s = herd.area.yard.s,
      was = before.get(s),
      f: Flock = {
        herd,
        things: things.filter((t) => within(herd.area.p, t.x, t.z)),
        all: [],
        stand: null,
        by: null,
        lent: new Set(),
        rest: was?.rest ?? clock + 20,
      },
      q = rng(s),
      start = spots(herd.area, herd.n * 3, 0.7 + (herd.k === SHEEP ? 0 : 0.3), q).filter((p) => fits(f, ...p));
    flocks.set(s, f);
    [f.stand, f.by] = stall(f) ?? [null, null];
    const drive = was?.drive;
    if (drive && was.herd.k === herd.k) {
      f.drive = drive;
    }
    f.call = was?.herd.k === herd.k ? was.call : undefined;
    f.lure = was?.lure;
    const one = (id: string, i: number, make: (x: number, z: number) => Being): Being => {
      const b = old.get(id),
        [x, z] = start[i] ?? herd.home;
      if (!b) return make(x, z);
      if (was?.lent.has(b)) f.lent.add(b);
      const lost = abroad(f, b)
        ? wet(b.x, b.z) || housesBy(b.x, b.z).some((h) => outside(h, b.x, b.z) < 0.1)
        : !fits(f, b.x, b.z);
      if (lost) Object.assign(b, { x, z, route: [], here: 0 });
      return b;
    };
    f.all = Array.from({ length: herd.n }, (_, i): Being | null => {
      const [look, size, tints] = kin(herd.k, i, herd.n, s, q),
        a = q() * 6.283;
      if (young(size) && run.year < TIMES.young[i % 3]!) return null;
      const b = one(`s${s}_${look}${i}`, i, (x, z) =>
        being({ id: `s${s}_${look}${i}`, look, s: s + i, x, z, a, size, tints, next }),
      );
      b.within ??= penned(b);
      if (young(size)) {
        kids.set(b, size);
        b.size = sizeOf(size);
      }
      return b;
    }).filter((b) => b !== null);
    if (herd.k === SHEEP && herd.n > 2 && folk.length) {
      const id = `s${s}_dog`,
        b = one(id, herd.n, (x, z) =>
          being({ id, look: 'dog', s, x, z, a: 0, size: 1.05, tints: ['#3f3833', '#f1e6d0', '#fff'], next: minds }),
        );
      b.within ??= penned(b);
      f.all.push(b);
    }
    // a way that is no longer open, or nobody to lead them
    if (f.drive) {
      const d = f.drive,
        /** on a path it is enough that the points are free, but over the grass there may be something between them */
        shut = ([x, z]: Pt, i: number, l: Pt[]) =>
          wet(x, z) ||
          housesBy(x, z).some((h) => !plans.get(h.s)?.pass && outside(h, x, z) < -0.35) ||
          (i > 0 && Math.hypot(l[i - 1]![0] - x, l[i - 1]![1] - z) > 1.6 && !clear(l[i - 1]!, [x, z]));
      if (!folk.includes(d.who) || (d.out ? [...d.way, d.meadow] : d.there).some(shut)) drop(d);
    }
    return f.all;
  });
}
/** Something startled them: they trot off, away from it */
export function startle(all: Being[], x: number, z: number, reach = 2.6) {
  for (const b of all) {
    const f = b.look in WAYS && b.id[0] === 's' && flockOf(b);
    if (!f || f.call?.b === b || Math.hypot(b.x - x, b.z - z) > reach) continue;
    const from = Math.atan2(b.x - x, b.z - z);
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const p: Pt = [b.x + Math.sin(from + off) * 2.4, b.z + Math.cos(from + off) * 2.4];
      if (!free(f, b, p)) continue;
      Object.assign(b, { route: [p], pace: 2.1, act: 'stand', time: 1.5 + r() * 2, face: [x, z] });
      break;
    }
  }
}
/** The horse of a pasture that works */
export const horseOf = (yard: number) => flocks.get(yard)?.all.find((b) => b.look === 'cob' && b.size > 0.75);
/** Out to work, and then home again */
export const borrow = (yard: number, b: Being) => void flocks.get(yard)?.lent.add(b);
export function comeBack(yard: number, b: Being) {
  const f = flocks.get(yard);
  if (!f?.lent.delete(b)) return;
  if (!within(f.herd.area.p, b.x, b.z)) {
    const [x, z] = f.stand ?? f.herd.home;
    Object.assign(b, { x, z, here: 0 });
  }
  give(b, {});
}
