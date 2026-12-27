import { clamp, pick } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { from } from '../core/fun';
import { plans } from '../generators/build';
import { floorAt, footOf, housesBy, route, spot, wet, type Spot } from '../world/roads';
import { run } from '../state';
import { being, give, type Being, type Look, type Pose, type Task } from './being';
import { CLOTH, HEADS, SKIN } from './dress';
import { lines, via, type Stop } from './ways';

/**
 * A horse and coach that goes from stop to stop all day long. Those who have far to go walk to the nearest one, sit down
 * and wait, and are taken along to the stop that is closest to where they are going. In a later era it may be a bus.
 */
const PACE = 2.7,
  /** from the middle of the horse to the middle of the coach */
  BEHIND = 2.25,
  WHEEL = 0.33,
  /** to the side, and ahead */
  SEATS: Pt[] = [
    [-0.2, -0.62],
    [0.2, -0.62],
    [-0.2, -0.06],
    [0.2, -0.06],
  ],
  HIGH = 0.44,
  /** nobody waits any longer than this */
  PATIENCE = 120,
  /** how many stops one coach can serve, and how many coaches there are at most on a line */
  EACH = 4,
  MOST = 3,
  r = Math.random;
interface Coach {
  horse: Being;
  body: Being;
  man: Being;
  a: number;
  line: Stop[];
  /** which way around the line it goes: every other one goes the other way */
  way: 1 | -1;
  /** the stop it goes to, or stands at */
  at: Stop;
  stands: boolean;
  /** when it came there */
  since: number;
}
/** Somebody on their way from one stop to another */
interface Fare {
  b: Being;
  get: Stop;
  off: Stop;
  state: 'waits' | 'boards' | 'rides' | 'over';
  since: number;
  coach?: Coach;
  seat: number;
  /** where they were let off */
  put?: Pt;
}
let coaches: Coach[] = [],
  fares: Fare[] = [],
  clock = 0,
  count = 0;
const parts = (c: Coach) => [c.horse, c.body, c.man],
  middle = (c: Coach): Pt => [c.horse.x - Math.sin(c.a) * BEHIND, c.horse.z - Math.cos(c.a) * BEHIND],
  free = ([x, z]: Pt) => !wet(x, z) && !housesBy(x, z).some((h) => outside(h, x, z) < 0.2);
/** On the ground next to it, on the side where there is room */
function beside(c: Coach, ahead: number): Pt {
  const [x, z] = middle(c),
    [s, k] = [Math.sin(c.a), Math.cos(c.a)],
    at = [1, -1].map((e): Pt => [x + k * e * 0.95 + s * ahead, z - s * e * 0.95 + k * ahead]);
  return at.find(free) ?? at[0]!;
}
/** A place on it: so far to the side and ahead, and so high */
const on = (c: () => Coach | undefined, u: number, ahead: number, high: number, tilts = false): Pose => {
  return (b) => {
    const o = c();
    if (!o) return { x: b.x, y: floorAt(b.x, b.z), z: b.z };
    const [x, z] = middle(o),
      y = footOf(o, x, z),
      pitch = -Math.atan2(floorAt(o.horse.x, o.horse.z, y) - y, BEHIND),
      [s, k] = [Math.sin(o.a), Math.cos(o.a)];
    return {
      x: x + k * u + s * ahead,
      y: y + high - Math.sin(pitch) * ahead,
      z: z - s * u + k * ahead,
      pitch: tilts ? pitch : 0,
      a: o.a,
    };
  };
};
/** With the coach instead of on foot: to the stop, along to another, and the last bit from there. Null: better to walk. */
export function lift(b: Being, start: Spot, to: Spot, walk: Task, arrive: Task = {}): Task[] | null {
  const by = via(start, to);
  if (!by || !coaches.some((c) => c.line === by.line)) return null;
  const { get, off } = by,
    there = route(start, get.way);
  if (!there || !route(off.way, to)) return null;
  // the first ones sit down, and the others stand around
  const n = fares.filter((o) => o.get === get && o.state === 'waits').length,
    place: Pt = n < 3 ? from(get.f, (n - 1) * 0.6, -0.42) : from(get.f, -1 + ((n - 3) % 4) * 0.65, 0.75 + r() * 0.3),
    f: Fare = { b, get, off, state: 'waits', since: 0, seat: 0 };
  return [
    {
      ...walk,
      route: [...there, place],
      act: n < 3 ? 'sit' : r() < 0.5 ? 'talk' : 'stand',
      time: 0.5,
      face: from(get.f, n < 3 ? (n - 1) * 0.6 : 0, 6),
      hold() {
        if (!f.since) {
          f.since = clock;
          fares.push(f);
        }
        if (f.state === 'waits' && clock > f.since + PATIENCE) f.state = 'over';
        return f.state === 'waits';
      },
    },
    {
      ...walk,
      get route() {
        return f.coach ? [beside(f.coach, SEATS[f.seat]![1])] : [];
      },
      time: 0,
    },
    {
      ...walk,
      kit: undefined,
      pose: on(() => f.coach, 0, 0, 0),
      get act() {
        return f.coach ? ('sit' as const) : ('stand' as const);
      },
      time: 0,
      hold() {
        if (f.state === 'boards') f.state = 'rides';
        return f.state === 'rides';
      },
    },
    {
      ...walk,
      ...arrive,
      get from() {
        return f.put;
      },
      // from the stop, or all the way for those who had enough of waiting
      get route() {
        const [x, z] = f.put ?? [b.x, b.z];
        return route(spot(x, z), to) ?? [[to.x, to.z] as Pt];
      },
    },
  ].map((t, i) => (i === 2 ? Object.defineProperty(t, 'pose', { get: () => seat(f) }) : t)) as Task[];
}
const seat = (f: Fare): Pose => on(() => f.coach, ...SEATS[f.seat]!, HIGH);

const ahead = (c: Coach) => c.line[(c.line.indexOf(c.at) + c.way + c.line.length) % c.line.length]!,
  /** how many stops from one to another, the way it goes */
  hops = (c: Coach, a: Stop, b: Stop) =>
    (c.way * (c.line.indexOf(b) - c.line.indexOf(a)) + c.line.length) % c.line.length;
/** On to the next stop that there is a way to */
function onward(c: Coach): Pt[] | null {
  const here = spot(c.horse.x, c.horse.z);
  for (let i = 1; i < c.line.length; i++) {
    c.at = ahead(c);
    const way = route(here, c.at.way, true);
    if (way?.length) return way;
  }
  return null;
}
function drive(c: Coach): Task {
  if (!c.stands) {
    c.stands = true;
    c.since = clock;
    let n = 0;
    for (const f of aboard(c))
      if (f.off === c.at) {
        f.state = 'over';
        f.put = beside(c, 0.9 - n++ * 0.6);
        f.coach = undefined;
      }
    for (const f of fares) {
      if (run.light === 2 || f.state !== 'waits' || f.get !== c.at || !c.line.includes(f.off)) continue;
      // there is one the other way that gets there sooner, unless they have waited for long
      const both = coaches.some((o) => o.line === c.line && o.way !== c.way);
      if (both && hops(c, f.get, f.off) > c.line.length / 2 && clock < f.since + PATIENCE / 2) continue;
      const taken = aboard(c).map((o) => o.seat),
        left = SEATS.findIndex((_, i) => !taken.includes(i));
      if (left < 0) break;
      Object.assign(f, { coach: c, seat: left, state: 'boards' });
    }
  }
  const stays = () =>
    c.stands && (clock < c.since + 5 || (clock < c.since + 14 && aboard(c).some((f) => f.state === 'boards')));
  if (stays()) return { act: 'eat', hold: stays };
  // somebody did not make it
  for (const f of aboard(c)) if (f.state === 'boards') Object.assign(f, { coach: undefined, state: 'over' });
  // it goes home when it is dark and everybody is where they were going
  const way = run.light === 2 && !aboard(c).length ? null : onward(c);
  if (!way) {
    stop(c);
    return { time: 9 };
  }
  c.stands = false;
  return { route: way, pace: PACE };
}
const aboard = (c: Coach) => fares.filter((f) => f.coach === c);
/** It is gone, and whoever sat in it stands where it was */
function stop(c: Coach) {
  for (const f of aboard(c)) Object.assign(f, { put: beside(c, 0), coach: undefined, state: 'over' });
  for (const b of parts(c)) b.leaving = true;
}
function setOut(line: Stop[], at: Stop, along: Coach['way']): Coach {
  const to = line[(line.indexOf(at) + along + line.length) % line.length]!,
    first = route(at.way, to.way, true)?.[1] ?? [to.x, to.z],
    a = Math.atan2(first[0] - at.way.x, first[1] - at.way.z),
    id = 'z' + ++count + 'o',
    make = (part: string, look: Look, next: Being['next'], tints: Being['tints'] = ['#fff', '#fff', '#fff']) =>
      being({ id: id + part, look, s: count * 37 + 5, x: at.way.x, z: at.way.z, a, size: 1, tints, next }),
    c = { a, line, at, way: along, stands: false, since: 0 } as unknown as Coach,
    idle = (): Task => ({ time: Infinity }),
    color = pick(['#b5533f', '#5f8299', '#7a8f4c'], r);
  c.horse = make('h', 'horse', () => drive(c));
  c.horse.turn = 1.5;
  c.body = Object.assign(make('c', 'coach', idle, [color, color, color]), {
    pose: on(() => c, 0, 0, 0, true),
    time: Infinity,
  });
  c.man = make('m', 'merchant', idle, [pick(CLOTH, r), pick(HEADS, r), pick(SKIN, r)]);
  give(c.man, { pose: on(() => c, 0, 0.62, 0.52), act: 'sit', time: Infinity });
  follow(c);
  return c;
}
function follow(c: Coach) {
  const [x, z] = middle(c);
  for (const b of [c.body, c.man]) Object.assign(b, { x, z, a: c.a });
  for (const f of aboard(c)) if (f.state === 'rides') Object.assign(f.b, { x, z, a: c.a, v: 0 });
}

/** The lines may have been drawn anew */
export function keepCoaches(): Being[] {
  coaches = coaches.filter((c) => {
    if (c.horse.leaving) return false;
    const line = lines.find((l) => l.some((s) => s.f === c.at.f)),
      at = line?.find((s) => s.f === c.at.f),
      way = at && (c.stands ? [] : route(spot(c.horse.x, c.horse.z), at.way, true)),
      blocked = [[c.horse.x, c.horse.z] as Pt].some(
        ([x, z]) => wet(x, z) || housesBy(x, z).some((h) => !plans.get(h.s)?.pass && outside(h, x, z) < -0.35),
      );
    if (!line || !at || !way || blocked) {
      stop(c);
      return false;
    }
    Object.assign(c, { line, at });
    if (!c.stands && way.length) give(c.horse, { route: way, pace: PACE });
    return true;
  });
  for (const f of fares) {
    const line = lines.find((l) => l.some((s) => s.f === f.get.f)),
      [get, off] = [f.get, f.off].map((s) => line?.find((o) => o.f === s.f));
    if (get && off) Object.assign(f, { get, off });
    else if (f.state === 'rides' && f.coach)
      Object.assign(f, { put: beside(f.coach, 0), coach: undefined, state: 'over' });
    else if (f.state !== 'over') Object.assign(f, { coach: undefined, state: 'over' });
  }
  return coaches.flatMap(parts);
}
export function forgetCoaches() {
  coaches = [];
  fares = [];
  clock = 0;
}
export function stepCoaches(all: Being[], dt: number) {
  clock += dt;
  coaches = coaches.filter((c) => !c.horse.leaving);
  // those who were called away have given up their seat
  const here = new Set(all);
  fares = fares.filter((f) => {
    // no use in sitting there when none will come
    if (f.state === 'waits' && !coaches.some((c) => c.line.includes(f.get))) f.state = 'over';
    const gone = !here.has(f.b) || (f.state === 'rides' && !f.b.pose) || (f.state === 'waits' && !f.b.hold);
    return f.state !== 'over' && !gone;
  });
  for (const c of coaches) {
    const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    c.a += turn(c.horse.a - c.a) * Math.min(1, (c.horse.v * dt) / BEHIND);
    c.a = c.horse.a - clamp(turn(c.horse.a - c.a), -0.95, 0.95);
    c.body.step += (c.horse.v * dt) / WHEEL;
    follow(c);
  }
  if (run.light === 2) return;
  for (const line of lines) {
    const n = coaches.filter((c) => c.line === line).length;
    if (n >= Math.min(MOST, Math.ceil(line.length / EACH))) continue;
    // as far as can be from those that are out already
    const at = line[Math.floor((n * line.length) / MOST)]!;
    if (coaches.some((c) => Math.hypot(c.horse.x - at.way.x, c.horse.z - at.way.z) < 6)) continue;
    const c = setOut(line, at, coaches.some((o) => o.line === line && o.way > 0) ? -1 : 1);
    coaches.push(c);
    all.push(...parts(c));
  }
}
