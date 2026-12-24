import { st } from '../core/village';
import { ARCHERY, CAMP, JETTY, MAYPOLE, PICNIC, PLAYGROUND, STAGE } from '../core/fun';
import { BALLOON, BATH, CAROUSEL, FOUNTAIN, HARBOUR, MARKET, MAZE, PAVILION, SKITTLES } from '../core/trades';
import { EDGE } from '../core/grid';
import { bedsIn, roomsIn } from './census';
import { pick } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { clear, doors, fenced, housesBy, route, spot, toWall, wet, type Spot } from '../world/roads';
import { run, touch } from '../state';
import { being, give, out, type Being, type Kit, type Look, type Task } from './being';
import { CLOTH, HEADS, SKIN } from './dress';
import { guests, leave, stillThere, venues, type Venue } from './leisure';
import { CAST, lasts, newShow } from './shows';

/** People from elsewhere who come to a place, stay for a while and leave again. They live nowhere in the village. */
interface Trip {
  todo: Task[];
  from: Spot;
  homeward: boolean;
  /** where they have a bed, and where its door was */
  inn?: { s: number; into: Pt };
}
const trips = new Map<string, Trip>();
let here: Being[] = [],
  count = 0;
const r = Math.random,
  MOST = touch ? 16 : 34;
/** How many the village can take: a few for every small place, and more where there are many to visit or a show to see */
function most() {
  let n = venues.some((v) => v.k === STAGE) ? 10 : 4;
  for (const h of st.houses) n += bedsIn(h) * 0.35 + roomsIn(h);
  return Math.min(MOST, Math.round(n));
}
/** How many come at a time */
const PARTY: Record<number, number> = {
  [CAMP]: 4,
  [PLAYGROUND]: 3,
  [PICNIC]: 3,
  [JETTY]: 3,
  [ARCHERY]: 2,
  [MAYPOLE]: 5,
  [STAGE]: 8,
  [CAROUSEL]: 5,
  [FOUNTAIN]: 3,
  [PAVILION]: 5,
  [SKITTLES]: 3,
  [BALLOON]: 3,
  [MAZE]: 4,
  [BATH]: 3,
  [MARKET]: 5,
  [HARBOUR]: 2,
};

function next(b: Being): Task {
  const t = trips.get(b.id),
    task = t?.todo.shift();
  if (task) return task;
  // out of sight again, where they came from
  leave(b);
  trips.delete(b.id);
  b.leaving = true;
  return { time: 9 };
}
export const way = (a: Spot, b: Spot): Pt[] | null => route(a, b);
/** Somewhere at a distance from which one can walk there */
export function origin(to: Spot): Spot | null {
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.283,
      d = 21 - i,
      [x, z] = [to.x + Math.cos(a) * d, to.z + Math.sin(a) * d];
    if (Math.abs(x) > EDGE - 2 || Math.abs(z) > EDGE - 2 || wet(x, z) || fenced(x, z)) continue;
    if (housesBy(x, z).some((h) => outside(h, x, z) < 1)) continue;
    const s = spot(x, z);
    if (way(s, to)) return s;
  }
  return null;
}
/** A party comes to a place. Those on the stage come first, and the audience after them. */
const watch = (v: Venue, to: Spot) => ({
  to,
  tasks: [
    { act: 'stand', time: 14 + r() * 8, face: [v.f.x, v.f.z] },
    { act: 'wave', time: 2, face: [v.f.x, v.f.z] },
    { act: 'stand', time: 14 + r() * 8, face: [v.f.x, v.f.z] },
  ] as Task[],
  keep() {},
});
function party(v: Venue): Being[] {
  const stage = v.k === STAGE,
    what = Math.floor(r() * CAST.length),
    first = v.seats[0];
  if (stage) v.show = newShow(v.show ? (v.show.what + 1) % CAST.length : what);
  const start = first && origin(first.way);
  if (!start) return [];
  let from: Spot = start;
  let detours = 4;
  const out: Being[] = [],
    n = Math.min(most() - here.length, stage ? 6 + Math.floor(r() * 3) : 1 + Math.ceil(r() * (PARTY[v.k]! - 1)));
  for (let i = 0; i < n; i++) {
    const cast = stage && i < 2,
      // children never travel alone
      child = !cast && out.some((q) => q.size > 0.8) && (v.k === PLAYGROUND || (v.k !== ARCHERY && r() < 0.25)),
      look: Look = cast ? CAST[v.show!.what]![i as 0 | 1] : child ? pick(['child', 'tot'], r) : pick(ADULTS, r),
      id = 'v' + ++count,
      b = being({
        id,
        look,
        s: Math.floor(r() * 9999),
        x: from.x + (r() - 0.5) * 1.2,
        z: from.z + (r() - 0.5) * 1.2,
        a: 0,
        size: child ? 0.68 : 0.93 + r() * 0.15,
        tints: [cast && look === 'knight' ? KNIGHTS[i]! : pick(CLOTH, r), pick(HEADS, r), pick(SKIN, r)],
        next,
      }),
      o =
        guests(v, b, child, cast ? (i as 0 | 1) : undefined) ??
        // where all the seats are for children, whoever came with them stands and looks on
        (v.k === PLAYGROUND && !i && first ? watch(v, first.way) : null),
      other: Spot | null = o && !way(from, o.to) && detours-- > 0 ? origin(o.to) : null;
    // some must come from another side
    if (other) {
      from = other;
      b.x = from.x + (r() - 0.5) * 1.2;
      b.z = from.z + (r() - 0.5) * 1.2;
    }
    const there = o && way(from, o.to),
      back = o && way(o.to, from);
    if (!o || !there || !back) {
      if (cast) break;
      continue;
    }
    o.keep();
    const pace = (child ? 1.4 : 1) * (0.95 + r() * 0.3),
      // swords are carried all the way
      kit = look === 'knight' ? ('sword' as const) : undefined;
    trips.set(id, {
      from,
      homeward: false,
      todo: [{ route: there, pace, kit, look }, ...o.tasks, { route: back, pace, kit, look }],
    });
    // one after the other
    give(b, { inside: true, time: 0.1 + i * 0.9 + r() * 0.5 });
    out.push(b);
  }
  if (stage && out.length < 2) {
    v.show!.phase = 'over';
    for (const b of out) {
      leave(b);
      trips.delete(b.id);
    }
    return [];
  }
  return out;
}
/** The inns there are, and how many can sleep in each */
const inns = () =>
  doors.flatMap((d) => {
    const beds = d.h && d.into ? roomsIn(d.h) : 0;
    return beds ? [{ d, beds }] : [];
  });
const stillOpen = (t: Trip) =>
  inns().some(
    ({ d }) => d.h!.s === t.inn!.s && Math.hypot(d.into![0] - t.inn!.into[0], d.into![1] - t.inn!.into[1]) < 0.3,
  );
/** Travellers who want a bed for the night, or somewhere to be while it rains. They go on when it is day and dry again. */
export const lodgers = () => here.filter((b) => trips.get(b.id)?.inn);
function lodge(): Being[] {
  const late = run.light !== 0 || run.rain;
  if (!late && r() < 0.6) return [];
  const all = inns().flatMap(({ d, beds }) => {
      const free = beds - here.filter((b) => trips.get(b.id)?.inn?.s === d.h!.s).length;
      return free > 0 ? [{ d, free }] : [];
    }),
    to = all.length ? pick(all, r) : null,
    start = to && origin(to.d);
  if (!to || !start) return [];
  const [there, on] = [way(start, to.d), origin(to.d)],
    away = on && way(to.d, on);
  if (!there || !away) return [];
  const out: Being[] = [],
    pack = pick(PACKS, r),
    into = to.d.into!,
    n = Math.min(to.free, most() - here.length, 1 + Math.floor(r() * 3));
  for (let i = 0; i < n; i++) {
    const id = 'v' + ++count,
      b = being({
        id,
        look: pick(ADULTS, r),
        s: Math.floor(r() * 9999),
        x: start.x + (r() - 0.5) * 1.2,
        z: start.z + (r() - 0.5) * 1.2,
        a: 0,
        size: 0.93 + r() * 0.15,
        tints: [pick(CLOTH, r), pick(HEADS, r), pick(SKIN, r)],
        next,
      }),
      pace = 0.95 + r() * 0.2,
      kit = i ? undefined : pack;
    trips.set(id, {
      from: on!,
      homeward: false,
      inn: { s: to.d.h!.s, into },
      todo: [
        { route: [...there, into], pace, kit },
        // breakfast first, and then one after the other
        { inside: true, time: (late ? 12 : 30) + r() * 25 + i * 2, hold: () => run.light !== 0 || run.rain },
        { from: into, route: [[to.d.x, to.d.z]], pace: 0.8, time: 1 + r() * 3, act: 'stand' },
        { route: away, pace, kit },
      ],
    });
    give(b, { inside: true, time: 0.1 + i * 1.1 + r() * 0.5 });
    out.push(b);
  }
  return out;
}
const PACKS: (Kit | undefined)[] = ['basket', undefined, 'basket'];
const ADULTS: Look[] = ['cap', 'dress', 'cap', 'dress', 'hat', 'merchant'],
  KNIGHTS = ['#c4513f', '#5f86a3'];

/** Those who are on a visit now. Whoever finds that the place has moved or gone turns around. */
export function visitors(): Being[] {
  here = here.filter((b) => !b.leaving && trips.has(b.id));
  for (const b of here) {
    const t = trips.get(b.id)!,
      walled = housesBy(b.x, b.z).some((h) => toWall(h, b.x, b.z) < 0);
    if (t.homeward) continue;
    if (t.inn ? stillOpen(t) && !wet(b.x, b.z) : stillThere(b) && !walled) continue;
    t.homeward = true;
    const back = b.pose || walled || wet(b.x, b.z) ? null : way(spot(b.x, b.z), spot(t.from.x, t.from.z));
    t.todo = [];
    leave(b);
    if (back) give(b, { route: back, pace: 1.2 });
    else {
      b.leaving = true;
      delete b.pose;
    }
  }
  here = here.filter((b) => !b.leaving);
  return here;
}
export function forgetVisitors() {
  here = [];
  trips.clear();
}
let wait = 0,
  bed = 8;
/** Who comes now, if anyone. The village itself fills its places too, so the more live there the fewer come. */
export function arrive(dt: number, all: Being[]): Being[] {
  if (here.length) {
    here = here.filter((b) => trips.has(b.id));
    for (const b of here)
      if (b.act === 'sit' && out(b) && !b.say && r() < dt * 0.06) b.say = { what: 'heart', time: 1.8 };
  }
  for (const v of venues) v.due -= dt;
  if (run.rain) {
    // the day is spoilt: they go home, one after the other
    const b = here.find((o) => !trips.get(o.id)?.homeward && !trips.get(o.id)?.inn && !wet(o.x, o.z));
    if (b) {
      const t = trips.get(b.id)!,
        back = b.inside ? null : way(spot(b.x, b.z), spot(t.from.x, t.from.z));
      t.homeward = true;
      t.todo = [];
      leave(b);
      delete b.halt;
      if (back) give(b, { route: back, pace: 2 });
      else b.leaving = true;
    }
    for (const v of venues) if (v.show) v.show.phase = 'over';
  }
  // in the evening and in bad weather most of them come
  if ((bed -= dt) <= 0) {
    const come = here.length < most() ? lodge() : [];
    bed = come.length ? (run.light !== 0 || run.rain ? 14 : 40) + r() * 25 : 5;
    here.push(...come);
    all.push(...come);
    if (come.length) return come;
  }
  if (run.rain) return [];
  // one party at a time, since finding the way takes a while
  if ((wait -= dt) > 0) return [];
  wait = 0.4;
  if (here.length >= most()) return [];
  const v = venues.find((o) => o.due <= 0 && PARTY[o.k] && o.lure(run.light) > 0 && !lasts(o.show));
  if (!v) return [];
  const free = v.seats.some((s) => !s.whose);
  v.due = (v.k === STAGE ? 95 + r() * 60 : 55 + r() * 90) * (run.light === 1 ? 0.75 : 1) * (1 + doors.length / 25);
  if (!free) return [];
  const come = party(v);
  // no way there just now: try again soon
  if (!come.length) v.due = 6;
  here.push(...come);
  all.push(...come);
  return come;
}
