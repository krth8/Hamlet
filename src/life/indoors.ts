import { doorsOf } from '../core/fun';
import { outside } from '../core/terrain';
import { rng } from '../core/math';
import { KEEP } from '../core/uses';
import { plans } from '../generators/build';
import { climbs, seats, type Climb, type Seat } from '../generators/inside';
import { hasRooms } from '../generators/rooms';
import { section } from '../generators/section';
import { run } from '../state';
import { callHome } from './people';
import { hidden } from './crews';
import { callIn } from './trades';
import { lookIn } from './work';
import { being, give, live, type Being, type Task } from './being';
import { CLOTH, HEADS, SKIN } from './dress';

/** Those who are seen in the house that is cut open: whoever went in there, and a few who never leave the house */
export let indoors: Being[] = [];
const r = Math.random;
const place = new Map<string, Seat>();
/** What floor each stands on, and what is left to do for one who is on the way to another */
interface Foot {
  y: number;
  todo: (() => Task)[];
  climb?: { c: Climb; up: boolean; t: number };
}
const feet = new Map<string, Foot>();
/** seconds on a ladder */
const RUNGS = 2.6;
/** How high up somebody is, on the stairs as well */
function heightOf(id: string, x: number, z: number): number | undefined {
  const o = feet.get(id);
  if (!o?.climb) return o?.y;
  const { c, up, t } = o.climb,
    [u, v] = [c.top[0] - c.foot[0], c.top[1] - c.foot[1]],
    k = c.ladder
      ? up
        ? Math.min(1, t / RUNGS)
        : 1 - Math.min(1, t / RUNGS)
      : Math.max(0, Math.min(1, ((x - c.foot[0]) * u + (z - c.foot[1]) * v) / (u * u + v * v)));
  return c.y0 + (c.y1 - c.y0) * k;
}
/** Off to another floor, if there is a way and a place to be there. Null when there is not. */
function change(b: Being, old: Seat): Task | null {
  const o = feet.get(b.id),
    way = climbs.filter((c) => c.floor === old.floor || c.floor === old.floor - 1),
    c = way[Math.floor(r() * way.length)],
    up = c?.floor === old.floor,
    s = o && c && vacant(b, up ? c.floor + 1 : c.floor);
  // one at a time
  if (!s || [...feet.values()].some((q) => q.climb?.c === c || q.todo.length)) return null;
  place.set(b.id, s);
  const [first, start, end, last] = up ? [c.by, c.foot, c.top, c.off] : [c.off, c.top, c.foot, c.by],
    on = () => (o.climb = { c, up, t: 0 });
  o.todo = [
    () => {
      const now = on();
      if (!c.ladder) return { route: [end], pace: 0.6, time: 0.05 };
      return { act: 'climb', face: c.top, time: 0.1, hold: () => o.climb === now && now.t < RUNGS };
    },
    () => {
      delete o.climb;
      o.y = up ? c.y1 : c.y0;
      return { route: [last, s.by, s.at], pace: 0.7, act: s.act, face: s.face, kit: s.kit, time: 7 + r() * 14 };
    },
  ];
  return { route: [old.by, first, c.ladder ? c.foot : start], pace: 0.7, time: 0.05 };
}
let known: Seat[] = [],
  where = -1,
  due = 0;

const beast = (b: Being) => b.look === 'sheep';
/** A place nobody has, on the same floor for those who are there already */
function vacant(b: Being, floor?: number) {
  const taken = new Set(place.values()),
    who = /^inj/.test(b.id) ? 'crew' : 'guest',
    free = seats.filter(
      (s) =>
        !taken.has(s) &&
        !!s.beast === beast(b) &&
        (floor === undefined || s.floor === floor) &&
        (!s.who || s.who === who),
    ),
    // a bed that is only for some is for those who are ill, by day as well
    beds = free.filter((s) => (s.act === 'sleep' && !s.who) === (run.light === 2));
  const list = beds.length ? beds : free;
  return list[Math.floor(r() * list.length)];
}
function next(b: Being): Task {
  const old = place.get(b.id),
    ahead = feet.get(b.id)?.todo.shift();
  if (ahead) return ahead();
  const away = old && !beast(b) && climbs.length && r() < 0.3 ? change(b, old) : null;
  if (away) return away;
  let s = old;
  if (old && r() < 0.6) {
    s = vacant(b, old.floor) ?? old;
    place.set(b.id, s);
  }
  if (!s) return { time: 5 };
  const time = s.act === 'sleep' ? 20 + r() * 20 : 7 + r() * 14;
  if (s.act !== 'sleep' && !beast(b) && r() < 0.35)
    b.say = { what: r() < 0.6 ? 'chat' : r() < 0.5 ? 'tune' : 'heart', time: 2 };
  const at = { act: s.act, time, face: s.face, kit: s.kit };
  if (s === old) return at;
  return { ...at, route: [...(old ? [old.by] : []), s.by, s.at], pace: 0.7 };
}
/** Someone appears at a place of their own */
function enter(o: Pick<Being, 'id' | 'look' | 's' | 'size' | 'tints'>): Being | null {
  const b = being({ ...o, x: 0, z: 0, a: 0, next }),
    s = vacant(b);
  if (!s) return null;
  place.set(b.id, s);
  Object.assign(b, { x: s.at[0], z: s.at[1], a: Math.atan2(s.face[0] - s.at[0], s.face[1] - s.at[1]) });
  feet.set(b.id, { y: s.y, todo: [] });
  b.level = (x, z) => heightOf(b.id, x, z) ?? s.y;
  give(b, { act: s.act, face: s.face, kit: s.kit, time: 4 + r() * 12 });
  return b;
}

export function stepIndoors(all: Being[], dt: number) {
  const { h } = section,
    f = section.f && hasRooms(section.f) ? section.f : null,
    p = h && plans.get(h.s),
    s = h && p ? h.s : f ? f.s : null;
  if (s === null) {
    if (indoors.length) indoors = [];
    place.clear();
    feet.clear();
    where = -1;
    return;
  }
  if (where !== s || known !== seats) {
    // another house, or it was furnished anew
    known = seats;
    where = s;
    indoors = [];
    place.clear();
    feet.clear();
  }
  for (const o of feet.values()) if (o.climb) o.climb.t += dt;
  // in a place of work they are behind the door, and in a house wherever they came in
  const doors = f && doorsOf(f),
    within = (b: Being) =>
      doors ? doors.some((d) => Math.hypot(b.x - d[0], b.z - d[1]) < 1.2) : outside(h!, b.x, b.z) < 0.1,
    here = all.filter((b) => b.inside && !b.route.length && within(b) && !hidden(b)),
    ids = new Set(here.map((b) => 'in' + b.id));
  for (const b of indoors) if (b.id.startsWith('inp') && !ids.has(b.id)) b.leaving = true;
  for (const b of here)
    if (!indoors.some((o) => o.id === 'in' + b.id)) {
      const o = enter({ ...b, id: 'in' + b.id, look: b.look });
      if (o) indoors.push(o);
    }
  // never quite empty
  const people = seats.filter((s) => !s.beast).length,
    // in a castle there is always someone. Elsewhere it is those who live there or came in, and they may well be out.
    // and a place is left on another floor to go to
    want = Math.min(
      Math.ceil(people * 0.6),
      p && p.use === KEEP ? 4 : 0,
      climbs.length ? Math.max(1, people - 1) : people,
    ),
    q = rng(s + indoors.length * 7),
    pick = (l: string[]) => l[Math.floor(q() * l.length)]!;
  const add = (o: Parameters<typeof enter>[0]) => {
    const b = enter(o);
    if (b) indoors.push(b);
    return !!b;
  };
  if (!here.length && (due -= dt) <= 0) {
    due = 1;
    if (h) callHome(h.s);
    else {
      callIn(s);
      lookIn(s);
    }
  }
  let count = indoors.filter((b) => !b.leaving && !beast(b)).length;
  for (let i = 0; i < 6 && count < want; i++) {
    const id = 'inx' + i;
    if (indoors.some((b) => b.id === id)) continue;
    if (
      !add({
        id,
        look: q() < 0.5 ? 'dress' : 'cap',
        s: s + i * 13,
        size: 0.92 + q() * 0.14,
        tints: [pick(CLOTH), pick(HEADS), pick(SKIN)],
      })
    )
      break;
    count++;
  }
  if (!indoors.some(beast))
    for (let i = 0; i < seats.filter((s) => s.beast).length; i++)
      add({
        id: 'inb' + i,
        look: 'sheep',
        s: s + i,
        size: i % 3 === 2 ? 0.62 : 0.88,
        tints: ['#f6efdf', i % 2 ? '#4a4038' : '#e6d2b8', '#fff'],
      });
  indoors = live(indoors, dt);
  for (const id of place.keys()) if (!indoors.some((b) => b.id === id)) place.delete(id);
  for (const id of feet.keys()) if (!indoors.some((b) => b.id === id)) feet.delete(id);
}
