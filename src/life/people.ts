import { H, W, samp } from '../core/grid';
import { clamp, hash, pick, rng } from '../core/math';
import { outside } from '../core/terrain';
import type { House, Pt } from '../core/types';
import { st } from '../core/village';
import { FISHER, PUB, SMITHY } from '../core/uses';
import { dug, grown } from '../core/yards';
import { posts, type Posts } from '../generators/trade';
import { plans } from '../generators/build';
import { spots, type Place } from '../world/place';
import { clear, doors, lengthOf, net, route, spot, type Spot } from '../world/roads';
import type { Thing } from '../world/rules';
import { run, touch } from '../state';
import { being, give, out, type Being, type Look, type Say, type Task } from './being';

/** Someone who lives in the village: a being with a home, work and things to do one after the other */
interface Person {
  home: Spot;
  /** land to work on: some places in each field */
  land: Pt[][];
  horse: boolean;
  child: boolean;
  /** what they do for a living at home, when it is not farming */
  works: Post | null;
  todo: Task[];
  /** what they look like on foot */
  self: Look;
}
/** A place of trade, and until when each seat is taken */
interface Post extends Posts {
  use: number;
  h: House;
  way: Spot;
  /** some water to fish in */
  shore: Pt | null;
  taken: number[];
}
let trades: Post[] = [];
const people = new Map<string, Person>();
let wells: Spot[] = [],
  corners: Spot[] = [];

const CLOTH = ['#d98f7c', '#8fb0c9', '#9dbb86', '#e0bd78', '#b79ac4', '#cf9fae', '#8fbfb4', '#c9a687'],
  HEADS = ['#a65f4e', '#5f7f98', '#7d9660', '#b08a4c', '#7f6590', '#f0e6d2'],
  SKIN = ['#f3cdb0', '#e8b894', '#d29c74', '#a9744f', '#7d5439', '#f7d9c0'];
const MOST = touch ? 60 : 140,
  r = Math.random;
const night = () => run.light === 2,
  evening = () => run.light === 1;

/** Walking there and back, with something to do in between. Every errand is a list of tasks like this. */
function go(b: Being, p: Person, to: Spot, there: Task[], from: Spot = p.home): Task[] | null {
  let way = route(from, to),
    back = route(to, p.home);
  if (!way || !back) return null;
  let ride = false;
  if (p.horse && lengthOf(way) > 26) {
    // a horse needs a way without stairs, there and back. Without one it stays at home.
    const [w, b] = [route(from, to, true), route(to, p.home, true)];
    if (w && b) [way, back, ride] = [w, b, true];
  }
  const pace = ride ? 2.7 + r() * 0.5 : (p.child ? 1.5 : 1) * (0.85 + hash(b.s, 3) * 0.35);
  const start: Task = { route: way, pace, look: ride ? 'rider' : p.self };
  return [
    { ...start, ...(there[0]?.route ? {} : there[0]), route: way },
    ...(there[0]?.route ? there : there.slice(1)),
    { route: back, pace },
    inside(p.home),
  ];
}
/** In through a door, and out of sight for a while */
const inside = (d: Spot, time = 6 + r() * 16): Task => ({
  route: d.into ? [d.into] : [],
  pace: 0.8,
  inside: true,
  time,
});

type Errand = (b: Being, p: Person, from: Spot) => Task[] | null;
/** Call on someone, usually nearby but now and then in another village as far as the paths go */
const visit: Errand = (b, p, from) => {
    const all = doors.filter((d) => d.h !== p.home.h && (net(d) === net(p.home) || net(p.home) < 0));
    if (!all.length) return null;
    const some = Array.from({ length: 6 }, () => pick(all, r)).sort(
        (m, n) => Math.hypot(m.x - from.x, m.z - from.z) - Math.hypot(n.x - from.x, n.z - from.z),
      ),
      d = some[r() < (p.horse ? 0.55 : 0.2) ? 5 : 0]!,
      tasks = go(b, p, d, [], from);
    if (!tasks) return null;
    // whoever comes on horseback stays outside with the horse
    if (tasks[0]!.look === 'rider') Object.assign(tasks[0]!, { act: 'talk', time: 4 + r() * 4, face: d.into });
    else tasks.splice(1, 0, inside(d), { route: [[d.x, d.z]] });
    return tasks;
  },
  fetch: Errand = (b, p, from) =>
    wells.length ? go(b, p, pick(wells, r), [{ act: 'work', time: 5 + r() * 3 }], from) : null,
  toil: Errand = (b, p, from) => {
    if (!p.land.length) return null;
    const places = pick(p.land, r),
      row = places.slice().sort(() => r() - 0.5),
      first = spot(...row[0]!);
    return go(
      b,
      p,
      first,
      row.slice(0, 5).map((q, i): Task => ({ route: i ? [q] : undefined, pace: 0.7, act: 'work', time: 5 + r() * 7 })),
      from,
    );
  },
  stroll: Errand = (b, p, from) =>
    corners.length ? go(b, p, pick(corners, r), [{ act: 'stand', time: 5 + r() * 8 }], from) : null,
  /** out to whatever stands outside one's own door */
  tend: Errand = (b, p, from) => {
    const w = p.works!;
    if (w.use === FISHER && w.shore && r() < 0.7) {
      const way = spot(...w.shore),
        [x, z] = w.shore;
      return go(b, p, way, [{ act: 'fish', time: 25 + r() * 30, face: waterFrom(x, z) }], from);
    }
    return go(
      b,
      p,
      w.way,
      [
        {
          route: [w.keeper.at],
          act: w.use === SMITHY ? 'craft' : w.use === PUB ? 'talk' : 'stand',
          time: 18 + r() * 25,
          face: w.keeper.face,
        },
        { route: [[w.way.x, w.way.z]] },
      ],
      from,
    );
  },
  /** buy something, or sit down with a drink when it is a pub */
  call = (pub: boolean): Errand => {
    return (b, p, from) => {
      const all = trades.filter((t) => (t.use === PUB) === pub && t.h !== p.home.h);
      if (!all.length) return null;
      const t = r() < 0.65 ? all.reduce((m, n) => (far(m, from) < far(n, from) ? m : n)) : pick(all, r),
        i = t.guests.findIndex((_, k) => (t.taken[k] ?? 0) < clock);
      if (i < 0) return null;
      const g = t.guests[i]!,
        time = pub ? 18 + r() * 28 : 4 + r() * 5,
        tasks = go(
          b,
          p,
          t.way,
          [
            { route: [g.at], pace: 0.7, act: g.sit ? 'sit' : 'talk', time, face: g.face },
            { route: [[t.way.x, t.way.z]] },
          ],
          from,
        );
      if (tasks) t.taken[i] = clock + time + 40;
      return tasks;
    };
  },
  /** a turn around the house, for want of anywhere else */
  potter: Errand = (_, p, from) => {
    const tasks: Task[] = [];
    let at: Pt = [from.x, from.z];
    for (let i = 0; i < 12 && tasks.length < 3; i++) {
      const a = r() * 6.283,
        d = 1 + r() * 4,
        q: Pt = [p.home.x + Math.cos(a) * d, p.home.z + Math.sin(a) * d];
      if (!clear(at, q)) continue;
      tasks.push({ route: [q], pace: p.child ? 1.7 : 0.8, act: r() < 0.3 ? 'work' : 'stand', time: 2 + r() * 5 });
      at = q;
    }
    const back = route({ x: at[0], z: at[1], node: -1 }, p.home);
    return tasks.length && back ? [...tasks, { route: back, pace: 0.9 }, inside(p.home)] : null;
  };

function next(b: Being): Task {
  const p = people.get(b.id)!,
    t = p.todo.shift();
  if (t) return t;
  b.look = p.self;
  const at = out(b) ? spot(b.x, b.z) : p.home;
  // most are in bed at night, but a few are out with a lantern
  if (night() && r() < 0.95)
    return {
      ...inside(p.home, 15 + r() * 30),
      route: b.here > 0.5 ? [...(route(at, p.home) ?? []), ...(p.home.into ? [p.home.into] : [])] : [],
    };
  const day = !night() && !evening(),
    wish = r(),
    first =
      day && p.land.length && wish < 0.6
        ? toil
        : p.works && wish < (day ? 0.62 : evening() && p.works.use === PUB ? 0.6 : 0.15)
          ? tend
          : !p.child && r() < (day ? 0.12 : 0.6)
            ? call(true)
            : day && r() < 0.4
              ? call(false)
              : wish < 0.68
                ? visit
                : wish < 0.8
                  ? fetch
                  : wish < 0.92
                    ? stroll
                    : potter;
  for (const e of [first, visit, stroll, potter]) {
    const tasks = e(b, p, at);
    if (!tasks) continue;
    p.todo = tasks;
    return p.todo.shift()!;
  }
  return { ...inside(p.home, 10 + r() * 10), route: [] };
}

/** Who lives where. Those who still have a home keep it, and carry on unless something was built in their way. */
export function folk(place: Place, things: Thing[], old: Map<string, Being>): Being[] {
  wells = things
    .filter((t) => t.what === 'well')
    .map((t) => {
      const l = [0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
        spot(t.x + Math.cos(k * 0.785) * 0.95, t.z + Math.sin(k * 0.785) * 0.95),
      );
      return l.find((s) => s.node >= 0) ?? l[0]!;
    });
  corners = [...place.crossings, ...st.lamps].map((c) => spot(c.x + 0.7, c.z + 0.5)).filter((s) => s.node >= 0);
  const before = trades;
  trades = st.houses.flatMap((h) => {
    const p = plans.get(h.s),
      o = p && posts(h, p);
    if (!o) return [];
    return [
      {
        ...o,
        use: p.use,
        h,
        way: spot(...o.front),
        shore: p.use === FISHER ? shoreBy(h) : null,
        taken: before.find((t) => t.h === h)?.taken ?? [],
      },
    ];
  });
  const farms = new Map<House, Pt[][]>();
  for (const a of place.areas) {
    if (!grown(a.yard) || !dug(a.yard)) continue;
    let owner: House | null = null,
      best = 30;
    for (const h of st.houses) {
      const d = outside(h, ...a.p[0]!) + (plans.get(h.s)?.kind === 'barn' ? 10 : 0);
      if (d < best) [best, owner] = [d, h];
    }
    const land = spots(a, 8, 0.5);
    if (owner && land.length) farms.set(owner, [...(farms.get(owner) ?? []), land]);
  }
  const now: Being[] = [];
  for (const home of doors) {
    const h = home.h!,
      kind = plans.get(h.s)!.kind,
      land = farms.get(h) ?? [],
      n =
        kind === 'barn' || kind === 'shed'
          ? land.length
            ? 1
            : 0
          : clamp(Math.round((h.n * (h.r ? 8 : h.w * h.d)) / 12), 1, 4);
    for (let i = 0; i < n && now.length < MOST; i++) {
      const id = 'p' + h.s + '_' + i,
        q = rng(h.s * 31 + i * 7),
        child = i > 1 && q() < 0.6,
        self: Look = land.length && i < 2 ? 'hat' : q() < 0.5 ? 'cap' : 'dress',
        horse = !child && (q() < 0.22 || (land.length > 0 && q() < 0.3)),
        was = old.get(id),
        works = i === 0 ? (trades.find((t) => t.h === h) ?? null) : null,
        mine = { works, home, land: i < 2 ? land : [], horse, child, self },
        p = people.get(id);
      if (was && p) {
        Object.assign(p, mine);
        if (was.look !== 'rider') was.look = self;
        const stuck = [[was.x, was.z] as Pt, ...was.route.slice(0, 12)].some(([x, z]) =>
          st.houses.some((o) => !plans.get(o.s)?.pass && outside(o, x, z) < -0.35),
        );
        if (was.inside && !was.route.length) {
          // at home, or calling on someone who is still there
          if (!doors.some((d) => d.into && d.h !== h && Math.hypot(d.into[0] - was.x, d.into[1] - was.z) < 0.6)) {
            [was.x, was.z] = home.into!;
            p.todo = [];
          }
        } else if (stuck) {
          p.todo = [];
          if (st.houses.some((o) => outside(o, was.x, was.z) < 0))
            Object.assign(was, { x: home.x, z: home.z, here: 0 });
          give(was, {});
        }
        now.push(was);
        continue;
      }
      people.set(id, { ...mine, todo: [] });
      const [x, z] = home.into!,
        b = being({
          id,
          look: self,
          s: h.s + i * 17,
          x,
          z,
          a: Math.atan2(home.x - x, home.z - z),
          size: child ? 0.68 : 0.94 + q() * 0.14,
          tints: [pick(CLOTH, q), self === 'hat' ? '#e6cc8a' : pick(HEADS, q), pick(SKIN, q)],
          next,
        });
      // the first comes out to look at the new house, the others in their own time
      give(b, { inside: true, time: 0.5 + i * 4 + q() * 9 });
      now.push(b);
    }
  }
  const ids = new Set(now.map((b) => b.id));
  for (const id of people.keys()) if (!ids.has(id)) people.delete(id);
  return now;
}

const far = (t: Post, from: Spot) => Math.hypot(t.h.x - from.x, t.h.z - from.z);
/** A dry spot by the water not far from a house */
function shoreBy(h: House): Pt | null {
  for (let d = 2; d < 20; d += 1)
    for (let k = 0; k < 12; k++) {
      const a = k * 0.5236 + hash(h.s, 6),
        x = h.x + Math.cos(a) * d,
        z = h.z + Math.sin(a) * d;
      if (depth(x, z) > -0.05 || depth(x, z) < -0.5 || st.houses.some((o) => outside(o, x, z) < 0.3)) continue;
      if (waterFrom(x, z)) return [x, z];
    }
  return null;
}
const depth = (x: number, z: number) => Math.max(0, samp(W, x, z)) - samp(H, x, z);
function waterFrom(x: number, z: number): Pt | undefined {
  for (let k = 0; k < 12; k++) {
    const p: Pt = [x + Math.cos(k * 0.5236) * 1.5, z + Math.sin(k * 0.5236) * 1.5];
    if (depth(...p) > 0.2) return p;
  }
  return undefined;
}

const met = new Map<string, number>();
let clock = 0,
  due = 0;
/** Not sitting down or in the middle of something */
const free = (b: Being) => b.route.length > 0 || b.act === 'stand' || b.act === 'talk';
const speak = (b: Being, what: Say, time = 1.8) => void (b.say = { what, time });
/** People who come across one another stop for a chat, and riders shout at whoever is in their way */
export function meet(all: Being[], dt: number) {
  clock += dt;
  if ((due -= dt) > 0) return;
  due = 0.25;
  if (met.size > 400) met.clear();
  const about = all.filter((b) => people.has(b.id) && out(b));
  about.forEach((b, i) => {
    if (!b.halt && !b.say && !b.route.length && (b.act === 'sit' || b.act === 'talk') && r() < 0.1)
      speak(b, b.act === 'talk' || r() < 0.4 ? 'chat' : r() < 0.7 ? 'tune' : 'heart', 1.8);
    if (b.halt?.act === 'talk' && !b.say && r() < 0.25)
      speak(b, r() < 0.8 ? 'chat' : r() < 0.5 ? 'heart' : 'tune', 1.4);
    for (let j = i + 1; j < about.length; j++) {
      const o = about[j]!,
        d = Math.hypot(b.x - o.x, b.z - o.z);
      if (d > 2.8 || b.halt || o.halt || !free(b) || !free(o)) continue;
      const pair = b.id + o.id;
      if (clock < (met.get(pair) ?? 0)) continue;
      const [rider, other] = b.look === 'rider' ? [b, o] : [o, b];
      if (rider.look === 'rider') {
        const ahead = Math.sin(rider.a) * (other.x - rider.x) + Math.cos(rider.a) * (other.z - rider.z);
        if (rider.v < 1 || other.look === 'rider' || ahead < d * 0.75) continue;
        if (clock < (met.get(rider.id) ?? 0)) continue;
        met.set(pair, clock + 60);
        met.set(rider.id, clock + 12 + r() * 10);
        rider.halt = { time: 1.5 + r(), act: 'wave', face: [other.x, other.z] };
        speak(rider, 'cross', 2.4);
        // jump aside, off the path
        const e = Math.cos(rider.a) * (other.x - rider.x) - Math.sin(rider.a) * (other.z - rider.z) > 0 ? 1 : -1,
          aside: Pt = [other.x + Math.cos(rider.a) * e * 0.9, other.z - Math.sin(rider.a) * e * 0.9];
        if (clear([other.x, other.z], aside)) {
          other.route.unshift(aside);
          other.v = 1.8;
        } else other.halt = { time: 2, act: 'stand', face: [rider.x, rider.z] };
        continue;
      }
      if (d > 1.25) continue;
      met.set(pair, clock + 45);
      if (r() > 0.55 || b.act === 'work' || o.act === 'work') continue;
      const time = 3 + r() * 5;
      b.halt = { time, act: 'talk', face: [o.x, o.z] };
      o.halt = { time, act: 'talk', face: [b.x, b.z] };
      speak(b, 'chat');
    }
  });
}
/** A tap: whoever is there waves back */
export function greet(all: Being[], x: number, z: number) {
  let best = 1.3,
    who: Being | null = null;
  for (const b of all) {
    const d = Math.hypot(b.x - x, b.z - z);
    if (people.has(b.id) && out(b) && d < best) [best, who] = [d, b];
  }
  if (!who) return false;
  who.halt = { time: 2, act: 'wave', face: [x, z] };
  speak(who, who.look === 'rider' ? 'cross' : r() < 0.5 ? 'heart' : 'tune', 2);
  return true;
}
