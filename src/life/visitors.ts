import { ARCHERY, CAMP, JETTY, MAYPOLE, PICNIC, PLAYGROUND, STAGE } from '../core/fun';
import { EDGE } from '../core/grid';
import { pick } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { clear, doors, fenced, housesBy, route, spot, wet, type Spot } from '../world/roads';
import { run, touch } from '../state';
import { being, give, out, type Being, type Look, type Task } from './being';
import { CLOTH, HEADS, SKIN } from './dress';
import { guests, leave, stillThere, venues, type Venue } from './leisure';
import { CAST, lasts, newShow } from './shows';

/** People from elsewhere who come to a place, stay for a while and leave again. They live nowhere in the village. */
const trips = new Map<string, { todo: Task[]; from: Spot; homeward: boolean }>();
let here: Being[] = [],
  count = 0;
const r = Math.random,
  MOST = touch ? 16 : 34;
/** How many come at a time */
const PARTY: Record<number, number> = {
  [CAMP]: 4,
  [PLAYGROUND]: 3,
  [PICNIC]: 3,
  [JETTY]: 3,
  [ARCHERY]: 2,
  [MAYPOLE]: 5,
  [STAGE]: 8,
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
export const way = (a: Spot, b: Spot): Pt[] | null => (clear([a.x, a.z], [b.x, b.z]) ? [[b.x, b.z]] : route(a, b));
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
    n = Math.min(MOST - here.length, stage ? 6 + Math.floor(r() * 3) : 1 + Math.ceil(r() * (PARTY[v.k]! - 1)));
  for (let i = 0; i < n; i++) {
    const cast = stage && i < 2,
      child = !cast && (v.k === PLAYGROUND || (v.k !== ARCHERY && r() < 0.25)),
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
      o = guests(v, b, child, cast ? (i as 0 | 1) : undefined),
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
const ADULTS: Look[] = ['cap', 'dress', 'cap', 'dress', 'hat', 'merchant'],
  KNIGHTS = ['#c4513f', '#5f86a3'];

/** Those who are on a visit now. Whoever finds that the place has moved or gone turns around. */
export function visitors(): Being[] {
  here = here.filter((b) => !b.leaving && trips.has(b.id));
  for (const b of here) {
    const t = trips.get(b.id)!,
      walled = housesBy(b.x, b.z).some((h) => outside(h, b.x, b.z) < 0);
    if (t.homeward || (stillThere(b) && !walled)) continue;
    t.homeward = true;
    const back = b.pose || walled || wet(b.x, b.z) ? null : way(spot(b.x, b.z), t.from);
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
let wait = 0;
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
    const b = here.find((o) => !trips.get(o.id)?.homeward && !wet(o.x, o.z));
    if (b) {
      const t = trips.get(b.id)!,
        back = b.inside ? null : way(spot(b.x, b.z), t.from);
      t.homeward = true;
      t.todo = [];
      leave(b);
      delete b.halt;
      if (back) give(b, { route: back, pace: 2 });
      else b.leaving = true;
    }
    for (const v of venues) if (v.show) v.show.phase = 'over';
    return [];
  }
  // one party at a time, since finding the way takes a while
  if ((wait -= dt) > 0 || here.length > MOST - 3) return [];
  wait = 0.4;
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
