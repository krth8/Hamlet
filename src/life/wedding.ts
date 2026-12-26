import { MAYPOLE } from '../core/fun';
import { groundAt } from '../core/grid';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { clear, housesBy, joined, route, spot, wet, type Spot } from '../world/roads';
import { outside } from '../core/terrain';
import { run } from '../state';
import { being, give, out, type Being, type Party, type Task } from './being';
import { homeOf, isChild, isFree, join, residents } from './people';

/**
 * Two of those who live in the village marry in the chapel. The guests stand by the door and throw petals when they come
 * out, everyone walks through the village behind them, and then they dance.
 */
export interface Feast extends Party {
  /** seed of the chapel */
  s: number;
  door: Spot;
  couple: [Being, Being];
  phase: 'gather' | 'mass' | 'out' | 'walk' | 'dance' | 'over';
  /** seconds since the phase began */
  since: number;
  /** from the door to where they dance, and the middle of that */
  way: Pt[];
  at: Pt;
  /** what each has done of the phase already */
  did: Map<Being, string>;
}
const r = Math.random,
  GUESTS = 11,
  LONG = 40,
  PACE = 0.85,
  RING = 1.7;
/** where the couple will pass each of them */
const faces = new WeakMap<Being, Pt>();
let feasts: Feast[] = [],
  petals: { b: Being; age: number }[] = [],
  fresh: Being[] = [],
  shower = 0,
  count = 0;
export const weddings = (): readonly Feast[] => feasts;

/** Room to dance: around the maypole if there is one, or else on open ground */
function floorFor(door: Spot): { at: Pt; way: Pt[] } | null {
  const reach = (at: Pt, stand: Pt) => {
      const to = spot(...stand, 24),
        way = joined(door, to) && route(door, to);
      return way ? { at, way } : null;
    },
    ring = (x: number, z: number, d: number) =>
      [0, 1, 2, 3, 4, 5].every((k) => {
        const q: Pt = [x + Math.cos(k * 1.047) * d, z + Math.sin(k * 1.047) * d];
        return !wet(...q) && clear([x, z], q);
      });
  for (const f of st.fun)
    if (f.k === MAYPOLE && Math.hypot(f.x - door.x, f.z - door.z) < 40) {
      const got = reach([f.x, f.z], [f.x + RING + 0.6, f.z]);
      if (got) return got;
    }
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.283,
      d = 7 + r() * 11,
      [x, z] = [door.x + Math.cos(a) * d, door.z + Math.sin(a) * d];
    if (housesBy(x, z).some((h) => outside(h, x, z) < 1) || wet(x, z) || !ring(x, z, RING + 0.4)) continue;
    if (st.fun.some((f) => Math.hypot(f.x - x, f.z - z) < 5)) continue;
    const got = reach([x, z], [x, z]);
    if (got) return got;
  }
  return null;
}
/** The bell has begun to ring. Null when there are too few to make a wedding of it. */
export function marry(s: number, door: Spot): Feast | null {
  if (feasts.some((f) => f.s === s)) return null;
  const near = residents()
      .filter((b) => {
        const h = homeOf(b);
        return h && isFree(b) && Math.hypot(h.x - door.x, h.z - door.z) < 45 && joined(h, door);
      })
      .sort(() => r() - 0.5),
    adults = near.filter((b) => !isChild(b)),
    one = adults.find((b) => b.look === 'dress') ?? adults[0],
    two = one && adults.find((b) => b !== one && b.look !== 'dress' && homeOf(b)!.h !== homeOf(one)!.h),
    floor = two && adults.length > 3 && floorFor(door);
  if (!one || !two || !floor) return null;
  const guests = near.filter((b) => b !== one && b !== two).slice(0, GUESTS),
    f: Feast = {
      ...{ s, door, couple: [one, two], guests, phase: 'gather', since: 0, ...floor, did: new Map() },
      next: (b) => celebrate(f, b),
    };
  feasts.push(f);
  for (const b of [one, two, ...guests]) join(b, f);
  return f;
}
/** The service begins, and it ends */
export function turn(f: Feast, phase: 'mass' | 'out') {
  if (f.phase !== 'over') Object.assign(f, { phase, since: 0 });
}

/** A line beside another, for two who walk side by side */
function beside(way: Pt[], far: number): Pt[] {
  return way.map((p, i) => {
    const a = way[Math.max(0, i - 1)]!,
      b = way[Math.min(way.length - 1, i + 1)]!,
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      q: Pt = [p[0] + ((b[1] - a[1]) / l) * far, p[1] - ((b[0] - a[0]) / l) * far];
    return clear(p, q) ? q : p;
  });
}
/** How far there is left to go */
const left = (b: Being) => {
  let [x, z, l] = [b.x, b.z, 0];
  for (const q of b.route) {
    l += Math.hypot(q[0] - x, q[1] - z);
    [x, z] = q;
  }
  return l;
};
/** What someone at a wedding does next. Null when it is over for them. */
function celebrate(f: Feast, b: Being): Task | null {
  const bride = f.couple.indexOf(b),
    pair = bride >= 0,
    i = f.guests.indexOf(b),
    look = pair ? (bride ? 'groom' : 'bride') : undefined,
    { door } = f,
    into = door.into!,
    step: Pt = [door.x, door.z],
    was = f.did.get(b);
  if (f.phase === 'over') {
    // they keep their fine clothes on until they are home
    const way = pair && was && was !== 'home' && out(b) && route(spot(b.x, b.z, 26), homeOf(b)!);
    f.did.set(b, 'home');
    return way ? { route: [...way, homeOf(b)!.into!], pace: 1, look, inside: true, time: 2 } : null;
  }
  if (!was) {
    // in to the others
    const home = homeOf(b)!,
      in0 = b.inside && !b.route.length && Math.hypot(b.x - home.into![0], b.z - home.into![1]) < 0.6,
      way = route(in0 ? home : spot(b.x, b.z, 26), door);
    if (!way) {
      if (pair) f.phase = 'over';
      return null;
    }
    f.did.set(b, 'in');
    return {
      route: [...(in0 ? [[home.x, home.z] as Pt] : []), ...way, into],
      pace: isChild(b) ? 1.8 : 1.35,
      look,
      inside: true,
      time: 0.1,
      // one after the other, and the two of them last
      hold: () =>
        f.phase === 'gather' ||
        f.phase === 'mass' ||
        (f.phase === 'out' && f.since < (pair ? f.guests.length * 0.6 + 3.5 : 0.3 + i * 0.6)),
    };
  }
  if (pair) {
    const side = bride ? -0.24 : 0.24;
    if (was === 'in') {
      f.did.set(b, 'walk');
      if (f.phase === 'out') Object.assign(f, { phase: 'walk', since: 0 });
      return { route: [step, ...beside(f.way, side)], pace: PACE, look, time: 0.1 };
    }
    if (f.phase === 'walk' && f.couple.every((o) => o === b || f.did.get(o) === 'dance'))
      Object.assign(f, { phase: 'dance', since: 0 });
    const pole = st.fun.some((o) => o.k === MAYPOLE && Math.hypot(o.x - f.at[0], o.z - f.at[1]) < 0.1),
      // around the pole, or in the middle, and never at rest for long
      a = f.since * 0.5 + (bride ? Math.PI : 0),
      d = pole ? 0.95 : 0.36,
      at: Pt = [f.at[0] + Math.cos(a) * d, f.at[1] + Math.sin(a) * d];
    f.did.set(b, 'dance');
    if (r() < 0.2 && !b.say) b.say = { what: 'heart', time: 1.6 };
    return { route: clear([b.x, b.z], at) ? [at] : [], pace: 0.8, act: 'dance', look, time: 0.35, face: f.at };
  }
  if (was === 'in') {
    // two rows with room between them
    f.did.set(b, 'row');
    const e = i % 2 ? 1 : -1;
    // along the way they will come, and further on where there is no room
    let at = step,
      left = 1 + (i >> 1) * 0.6;
    const line = [step, ...f.way.filter((q) => Math.hypot(q[0] - door.x, q[1] - door.z) > 0.2)];
    for (let k = 1; k < line.length && at === step; k++) {
      const [p, q] = [line[k - 1]!, line[k]!],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (; left < l; left += 0.55) {
        const m: Pt = [p[0] + ((q[0] - p[0]) / l) * left, p[1] + ((q[1] - p[1]) / l) * left],
          o: Pt = [m[0] + ((q[1] - p[1]) / l) * e * 0.85, m[1] - ((q[0] - p[0]) / l) * e * 0.85];
        if (!clear(m, o) || !clear(step, o) || wet(...o)) continue;
        at = o;
        f.did.set(b, 'row');
        faces.set(b, m);
        break;
      }
      left -= l;
    }
    const waits = () => f.phase === 'out' || (f.phase === 'walk' && f.since < 3 + (i >> 1) * 1.1);
    return {
      route: [step, at],
      pace: 1.1,
      act: i % 3 ? 'clap' : 'cheer',
      face: faces.get(b) ?? into,
      time: 0.2,
      hold: waits,
    };
  }
  if (was === 'row') {
    f.did.set(b, 'walk');
    const far = [b.x, b.z] as Pt,
      line = beside(f.way, i % 2 ? 0.34 : -0.34),
      // on to the first point that can be reached without going back
      k = Math.max(
        0,
        line.findIndex(
          (q, n) => n + 1 >= line.length || !clear(far, line[n + 1]!) || Math.hypot(q[0] - far[0], q[1] - far[1]) > 2,
        ),
      );
    return { route: line.slice(k, -1), pace: PACE * 1.08, act: 'clap', time: 0.1 };
  }
  // those who can play do so
  const plays = i === 0 && !isChild(b),
    turnBy = plays ? 0 : f.since * 0.16,
    a = (i / Math.max(1, f.guests.length)) * 6.283 + turnBy,
    at: Pt = [f.at[0] + Math.cos(a) * RING, f.at[1] + Math.sin(a) * RING],
    here = Math.hypot(b.x - at[0], b.z - at[1]) < 0.25,
    first = was !== 'dance';
  f.did.set(b, 'dance');
  return {
    route: here || !(first || clear([b.x, b.z], at)) ? [] : [at],
    pace: first ? 1.1 : 0.75,
    look: plays ? 'bard' : undefined,
    act: plays ? 'strum' : f.phase === 'walk' ? 'clap' : i % 4 === 3 ? 'clap' : 'dance',
    face: f.at,
    time: plays ? 5 : 0.5 + r() * 0.8,
  };
}

/** A handful of petals over the two of them */
function toss(f: Feast) {
  const by = f.guests.filter((b) => out(b) && f.did.get(b) === 'row'),
    [to] = f.couple.filter(out);
  if (!to || !by.length) return;
  const from = by[Math.floor(r() * by.length)]!;
  if (Math.hypot(from.x - to.x, from.z - to.z) > 3) return;
  const b = being({
      id: 'fp' + ++count,
      look: 'petals',
      s: count,
      x: from.x,
      z: from.z,
      a: r() * 6,
      size: 0.8 + r() * 0.5,
      tints: [['#f3b6c0', '#f7ead2', '#e88fa0'][count % 3]!, '#fff', '#fff'],
      next: () => ({ time: Infinity }),
    }),
    p = { b, age: 0 },
    [x, z] = [from.x, from.z],
    [tx, tz] = [to.x + (r() - 0.5) * 0.7, to.z + (r() - 0.5) * 0.7],
    ground = groundAt(x, z);
  b.here = 1;
  b.time = Infinity;
  b.pose = () => {
    const k = Math.min(1, p.age / 0.8),
      // up in an arc, and then they float down
      y = p.age < 0.8 ? 0.8 + Math.sin(k * 2.2) * 0.85 : Math.max(0.05, 1.48 - (p.age - 0.8) * 0.8);
    return { x: x + (tx - x) * k, y: ground + y, z: z + (tz - z) * k, a: b.a + p.age };
  };
  petals.push(p);
  fresh.push(b);
}
export function keepWeddings(): Being[] {
  fresh = [];
  return petals.map((p) => p.b);
}
export function forgetWeddings() {
  for (const f of feasts) f.phase = 'over';
  feasts = [];
  petals = [];
  fresh = [];
}
/** `standing` are the chapels there are */
export function stepWeddings(all: Being[], dt: number, standing: ReadonlySet<number>) {
  for (const f of feasts) {
    f.since += dt;
    const gone = f.couple.some((b) => b.leaving || !homeOf(b));
    if (gone || run.rain || run.light === 2 || !standing.has(f.s)) f.phase = 'over';
    if (f.phase === 'dance' && f.since > LONG) {
      f.phase = 'over';
      for (const b of [...f.couple, ...f.guests]) if (out(b)) b.say = { what: 'heart', time: 2 };
    }
    // somebody never got there
    if ((f.phase === 'walk' && f.since > 90) || (f.phase === 'out' && f.since > 45) || f.since > 150) f.phase = 'over';
    if (f.phase === 'walk' && f.couple.every((b) => f.did.get(b) === 'walk')) {
      // side by side: whoever is ahead waits a little
      const [a, b] = f.couple,
        d = left(a) - left(b);
      a.pace = PACE * Math.max(0.35, Math.min(1.35, 1 + d));
      b.pace = PACE * Math.max(0.35, Math.min(1.35, 1 - d));
    }
    if (f.phase === 'walk' && f.since < 6 && (shower -= dt) <= 0) {
      shower = 0.16;
      toss(f);
    }
    if (f.phase === 'over')
      for (const b of [...f.couple, ...f.guests])
        if (homeOf(b) && b.inside && b.hold && f.did.get(b) === 'in' && !b.route.length) give(b, b.next(b));
  }
  feasts = feasts.filter((f) => f.phase !== 'over');
  for (const p of petals) if ((p.age += dt) > 3.2) p.b.leaving = true;
  petals = petals.filter((p) => !p.b.leaving);
  all.push(...fresh);
  fresh = [];
}
