import { H, W, pathAt, samp } from '../core/grid';
import { hash, pick, rng } from '../core/math';
import { outside } from '../core/terrain';
import type { House, Pt } from '../core/types';
import { st } from '../core/village';
import { BAKERY, CHAPEL, FISHER, FLORIST, PUB, SHOP, SMITHY, WEAVER, isPub } from '../core/uses';
import { FIELD, GARDEN, ORCHARD, dug, grown, within } from '../core/yards';
import { posts, type Posts } from '../generators/trade';
import { fruitTrees } from '../generators/yard';
import { plans } from '../generators/build';
import { spots, type Place } from '../world/place';
import {
  toWall,
  clear,
  doors,
  housesBy,
  hung,
  joined,
  lengthOf,
  net,
  route,
  spot,
  wet,
  type Spot,
} from '../world/roads';
import type { Herd, Thing } from '../world/rules';
import { fine } from '../quality';
import { run, touch } from '../state';
import { move, newGame, type Game } from './games';
import { downwind, kiteRoom } from './toys';
import { anywhere, leave, outing, stillThere, venues } from './leisure';
import { farming, housework, rounds, type Chore, type Land } from './chores';
import { CLOTH, HEADS, SKIN } from './dress';
import { shade } from '../world/nature';
import { PRODUCE, drop, lead, takeOut, tending, type Drive } from './herds';
import { bedsIn, fields, rentersIn } from './census';
import { called, mourning } from './church';
import { comeTo } from './sill';
import { mustTakeIn, wetClothes } from './washing';
import { reading, news } from './post';
import { haying } from './hay';
import { heapBy, raking } from './leaves';
import { bonfire, stacking } from './bonfire';
import { bazaar, shopping } from './bazaar';
import { shovelling } from './shovel';
import { putAway, sleigh } from './sledge';
import { decking } from './garlands';
import { bathing, isBathing } from './bathing';
import { panes } from '../generators/fittings';
import { harness, plod, unharness, type Team } from './plough';
import { FARM, GROVE, PATCH } from '../core/catalog';
import { CAMP, PICNIC, crewOf, doorOf, doorsOf, gradeOf } from '../core/fun';
import { edge } from './carts';
import {
  dueIn,
  empty,
  expect,
  homes,
  leaves,
  market,
  open,
  openHomes,
  stores,
  trips,
  type Home,
  type Store,
} from './goods';
import { comes } from './movers';
import { hands, kitFor } from './porters';
import { clock as sun, dayMode } from '../clock';
import { idOf } from '../core/catalog';
import { atBreak, before, busy, early, hourOf, seatsNow, shiftLeft, upLate, type Job, type Turn } from './routine';
import { helpAt, lend, lends, unlend } from './trades';
import { clockIn, clockOut, clocked, crewKey, keepCrews, ownCrews, stowed, useAt } from './crews';
import { FOUNTAIN, LOOKOUT, MARKET, PAVILION, SCHOOL, tradeOf } from '../core/trades';
import { workStores } from './work';
import { lift } from './coach';
import { BENDS, away } from './ways';
import { being, give, out, type Act, type Being, type Kit, type Look, type Party, type Say, type Task } from './being';

/** Someone who lives in the village: a being with a home, work and things to do one after the other */
interface Person {
  home: Spot;
  /** land to work on: some places in each field */
  land: Land[];
  /** a horse of their own, and where it stands at home */
  horse: { b: Being; home: Spot } | null;
  child: boolean;
  /** where they work, at home or not far from it, when it is not on the land */
  works: Post | null;
  /** the place where they lend a hand by day, or in life have their work, and whether they are at it */
  helps: number | null;
  duty?: number;
  /** which of those who work there: the first one keeps the place */
  hand: number;
  todo: Task[];
  /** a game that is going on */
  game?: Game;
  /** out with the sheep */
  drive?: Drive;
  /** out with a horse */
  team?: Team;
  /** at a wedding, around a fire or behind a stall */
  feast?: Party;
  /** out to enjoy themselves */
  idling?: boolean;
  /** on the way home for the night */
  bound?: boolean;
  /** has set out from here for good */
  parting?: boolean;
  /** on the way to a new home, and not to be asked for anything */
  moving?: boolean;
  /** what they look like on foot */
  self: Look;
}
let games: Game[] = [];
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
/** the same ones, by the house they live in */
let families = new Map<number, Being[]>();
/** A grown-up who is at home and has nothing to do */
export function atHome(house: number): Being | null {
  const free = (families.get(house) ?? []).filter((b) => {
    const p = people.get(b.id);
    return (
      p &&
      !p.child &&
      !p.feast &&
      !p.moving &&
      !p.todo.length &&
      !b.leaving &&
      b.inside &&
      !b.route.length &&
      p.home.into &&
      Math.hypot(b.x - p.home.into[0], b.z - p.home.into[1]) < 0.6
    );
  });
  return free.length ? pick(free, r) : null;
}
/** Everyone who lives in the village, and whether they are free to do something else */
export const residents = (): Being[] => [...families.values()].flat();
export const homeOf = (b: Being): Spot | undefined => people.get(b.id)?.home;
export const isChild = (b: Being) => !!people.get(b.id)?.child;
export const isFree = (b: Being) => {
  const p = people.get(b.id);
  return (
    !!p &&
    !p.idling &&
    !p.drive &&
    !p.team &&
    !p.game &&
    !p.feast &&
    !p.moving &&
    !b.pose &&
    !b.leaving &&
    // not from the middle of a visit
    (!b.inside || atDoor(b)) &&
    b.look !== 'rider' &&
    !p.horse?.b.inside
  );
};
/** Whether they live here already, and are not still on the way */
export const isHere = (b: Being) => !people.get(b.id)?.moving;
/** No longer at work */
function relieve(b: Being, p: Person) {
  if (p.duty === undefined) return;
  unlend(b);
  clockOut(b);
  delete p.duty;
}
/** At a place of work, where they see to themselves in rain and in the dark */
const atWork = (b: Being, p: Person) => p.duty !== undefined && (lends(p.duty, b) || clocked(b));
/** The fire up there is lit when it is dark */
const watches = (p: Person) => !ownCrews() && st.fun.find((f) => f.s === p.helps)?.k === LOOKOUT;
/** Which one of those who work there they are: that is what their hours follow from */
const turnOf = (p: Person): Turn => ({ n: p.hand, of: manned.get(p.works!.h.s) ?? 1 });
/** What each of them has to do by day, if anything */
const workOf = (p: Person): Job | null =>
  p.child
    ? venues.some((v) => v.k === SCHOOL)
      ? ['school']
      : null
    : p.works
      ? ['counter', p.works.use, turnOf(p)]
      : p.land.length
        ? ['land']
        : p.helps !== null
          ? [watches(p) ? 'watch' : 'helper', useAt(p.helps)]
          : null;
/** Whose door someone is right inside of */
export const doorAt = (b: Being) => doors.find((d) => d.into && Math.hypot(d.into[0] - b.x, d.into[1] - b.z) < 0.6);
/** Leave everything else for this */
export function join(b: Being, f: Party) {
  const p = people.get(b.id)!;
  p.feast = f;
  relieve(b, p);
  p.todo = [];
  if (b.halt) delete b.halt;
  // not all of them in the same moment, since finding the way takes a while
  give(b, { act: 'stand', inside: b.inside, time: 0.2 + f.guests.indexOf(b) * 0.4 + 0.4 });
}
/** Whoever is closest comes home, when someone wants to see how they live there */
export function callHome(house: number) {
  const list = (families.get(house) ?? []).filter((b) => !b.leaving);
  // somebody is there, or on the way in
  if (!list.length || list.some((b) => b.inside && atDoor(b))) return;
  const far = (b: Being) => Math.hypot(b.x - people.get(b.id)!.home.x, b.z - people.get(b.id)!.home.z),
    b = list.filter((o) => isFree(o) && out(o)).sort((m, n) => far(m) - far(n))[0],
    home = b && people.get(b.id)!.home,
    way = home && route(spot(b.x, b.z), home);
  if (way) ask(b, [{ route: [...way, home.into!], inside: true, pace: 1.6, time: 25 }]);
}
/** Where they end up is their own home */
const atDoor = (b: Being) => {
  const { into } = people.get(b.id)!.home,
    [x, z] = b.route[b.route.length - 1] ?? [b.x, b.z];
  return !!into && Math.hypot(x - into[0], z - into[1]) < 0.6;
};
/** Do this, and then go home and carry on */
export function ask(b: Being, tasks: Task[]) {
  const p = people.get(b.id)!;
  relieve(b, p);
  p.todo = [...tasks, { ...inside(p.home, 1 + r() * 5), from: p.home.into, route: [] }];
  const t = p.todo.shift()!;
  give(b, t);
  return t;
}
/** where paths meet, and by the lamps */
export let corners: Spot[] = [];
/** where to stand at each well, and where its middle is */
let wells: { by: Spot; at: Pt }[] = [],
  about: readonly Thing[] = [],
  /** until when someone sees to the lamps this evening */
  lit = 0,
  /** houses that were there already */
  built = new Set<number>(),
  /** and those that somebody was on the way to */
  awaited = new Set<number>();

const /** how far from home somebody works */
  REACH = 80,
  /** and how far to lend a hand */
  NEARBY = 50,
  /** how often one thing leads to another, without going home in between */
  ROAM = 0.65,
  r = Math.random;
const night = () => run.light === 2,
  evening = () => run.light === 1,
  /** the hours only mean something when the day goes by */
  between = (a: number, b: number) => dayMode() === 'auto' && sun.hour >= a && sun.hour < b,
  /** those who are up when others sleep: behind the bar, by the oven before dawn, and a few who cannot sleep */
  late = (b: Being, p: Person) =>
    !p.child &&
    (watches(p) ||
      (p.works && (isPub(p.works.use) || (p.works.use === BAKERY && between(3.5, 6)))) ||
      hash(b.s, 21) < 0.07),
  /** time to be in: for children before it is dark */
  curfew = (b: Being, p: Person) =>
    night() ? !late(b, p) && (p.child || !upLate(b.s)) : evening() && p.child && between(18.7, 24);

/** Seconds until they are done at work, and zero when they are not there */
const timeLeft = (b: Being, p: Person) => {
  const w = workOf(p);
  return w ? shiftLeft(b.s, ...w) : 0;
};
/** A place for a guest somewhere not far away, as long as it is open and not as full as it is at this hour */
export function tableAt(from: Spot, pub: boolean, not?: House): { to: Spot; tasks: Task[]; keep(): void } | null {
  const all = trades.filter((t) => isPub(t.use) === pub && t.h !== not);
  if (!all.length) return null;
  const t = r() < 0.08 ? pick(all, r) : closest(all, (o) => o.way, from, 3),
    room = t.guests.length + t.inside,
    open = [...Array(room).keys()].filter((k) => (t.taken[k] ?? 0) < clock),
    outside = open.filter((k) => k < t.guests.length);
  if (!open.length || room - open.length >= seatsNow(t.use, room, manned.get(t.h.s) ?? 0)) return null;
  // rather outside, as long as it is warm and light
  const i = pick(outside.length && r() < (run.winter || run.rain || night() ? 0.2 : 0.7) ? outside : open, r),
    g = t.guests[i],
    door = g ? null : doors.find((d) => d.into && d.h === t.h),
    time = pub ? (evening() ? 80 + r() * 80 : 45 + r() * 50) : 10 + r() * 12;
  if (!g && !door) return null;
  return {
    to: door ?? t.way,
    tasks: g
      ? [{ route: [g.at], pace: 0.7, act: g.sit ? 'sit' : 'talk', time, face: g.face }, { route: [[t.way.x, t.way.z]] }]
      : [inside(door!, time), { route: [[door!.x, door!.z]] }],
    keep: () => void (t.taken[i] = clock + time + 40),
  };
}
/** Walking there and back, with something to do in between. Every errand is a list of tasks like this. */
/** When each horse has rested enough to go out again */
const tired = new WeakMap<Being, number>();
function go(
  b: Being,
  p: Person,
  to: Spot,
  there: Task[],
  from: Spot = p.home,
  { kit, end = to, on, stay, foot }: { kit?: Kit; end?: Spot; on?: boolean; stay?: boolean; foot?: boolean } = {},
): Task[] | null {
  const way = route(from, to),
    back = route(end, p.home);
  if (!way || !back) return null;
  const pace = (p.child ? 1.5 : 1) * (0.85 + hash(b.s, 3) * 0.35),
    look = p.self,
    walk = (route: Pt[]): Task => ({ route, pace, look, kit }),
    start = { ...from },
    // whoever has nothing to bring home, and no horse there, mostly finds something else to do right away
    home = () =>
      stay || (on && !p.horse && !night() && !raining() && r() < ROAM)
        ? []
        : [...(lift(b, end, p.home, walk([])) ?? [walk(back)]), inside(p.home)];
  const [first, ...rest] = there,
    // the first thing to do may be right there, or a few steps further on
    begin = first?.route ? there : rest,
    arrive = first?.route ? {} : first;
  const ride =
    p.horse && !stay && !foot && end === to && lengthOf(way) > 26 && clock > (tired.get(p.horse.b) ?? 0)
      ? trip(p, p.horse, from, to)
      : null;
  if (!ride)
    return [
      ...(lift(b, start, to, walk([]), arrive) ?? [{ ...walk(way), ...arrive, route: way }]),
      ...begin,
      ...home(),
    ];
  const saddle = { pace: raining() ? 2.6 : 1.7 + r() * 0.3, look: 'rider' as const, act: 'stand' as const, time: 0.5 };
  return [
    walk(ride.up),
    { ...saddle, route: ride.out },
    { ...walk(ride.off), ...arrive, route: ride.off },
    ...begin,
    walk(ride.on),
    { ...saddle, route: ride.home },
    walk(ride.in),
    inside(p.home),
  ];
}
const raining = () => run.rain,
  /** some do not mind getting wet, and children least of all */
  brave = (b: Being, p: Person) => hash(b.s, 8) < (p.child ? 0.3 : 0.08);
/** Those still out in the rain, who have yet to find the way in. Not all of them at once: that takes a while. */
let caught: Being[] = [],
  dry = true;
function shelter(b: Being): Task[] | null {
  const p = people.get(b.id)!,
    from = spot(b.x, b.z),
    off = (d: Spot) => Math.hypot(d.x - b.x, d.z - b.z),
    near = doors.filter((d) => d.into && off(d) < 40).sort((m, n) => off(m) - off(n)),
    hurry = p.child ? 2.4 : 2.1;
  // home if it is not much further than any other door, or if there is washing to take in
  const list =
    !(p.home.h && !p.child && mustTakeIn(p.home.h.s)) && near[0] && off(p.home) > 9 && off(p.home) > off(near[0]) * 1.6
      ? [near[0], p.home]
      : [p.home, near[0]];
  for (const d of list) {
    if (!d) continue;
    const way = route(from, d),
      wait = inside(d, 1 + r() * 6, raining);
    if (!way) continue;
    if (d.h === p.home.h) return [{ route: way, pace: hurry, look: p.self }, wait];
    const back = route(d, p.home);
    if (back)
      return [
        { route: way, pace: hurry, look: p.self },
        wait,
        { route: [[d.x, d.z], ...back], look: p.self, pace: 1 },
        inside(p.home),
      ];
  }
  return null;
}
function flee(all: Being[]) {
  if (dry === !run.rain) {
    if (!caught.length) return;
  } else {
    dry = !run.rain;
    caught = dry
      ? []
      : all.filter((b) => people.has(b.id) && out(b) && !brave(b, people.get(b.id)!)).sort(() => r() - 0.5);
  }
  while (caught.length && planning < PLANS) {
    const b = caught.pop()!,
      p = people.get(b.id);
    // riders make their horses trot, and whoever is in the water is wet already
    if (b.look === 'rider') b.pace = 2.6;
    if (!p || !out(b) || p.drive || p.team || p.moving || b.pose || b.look === 'rider' || wet(b.x, b.z) || atWork(b, p))
      continue;
    planning++;
    const tasks = shelter(b);
    if (!tasks) continue;
    if (p.idling) leave(b);
    p.idling = false;
    relieve(b, p);
    delete p.game;
    delete p.feast;
    delete b.halt;
    p.todo = tasks;
    give(b, p.todo.shift()!);
  }
}
/** When it gets late those who are still about go home, a few at a time. They finish what they cannot leave. */
function turnIn(all: Being[]) {
  for (const b of all) {
    const p = people.get(b.id);
    if (!p) continue;
    if (!curfew(b, p)) {
      p.bound = false;
      continue;
    }
    if (planning >= PLANS) return;
    if (
      p.bound ||
      !out(b) ||
      p.drive ||
      p.team ||
      p.feast ||
      p.parting ||
      p.moving ||
      b.pose ||
      b.look === 'rider' ||
      atWork(b, p)
    )
      continue;
    p.bound = true;
    planning++;
    const way = route(spot(b.x, b.z, 26), p.home);
    if (!way) continue;
    if (p.idling) leave(b);
    p.idling = false;
    relieve(b, p);
    delete p.game;
    delete b.halt;
    p.todo = [bed(b, p)];
    give(b, { route: way, pace: p.child ? 1.5 : 1.1, look: p.self });
  }
}
/** In, and there until morning */
const bed = (b: Being, p: Person): Task => inside(p.home, 2 + r() * 25, () => curfew(b, p));
/** Up to a horse, but not into it */
const upTo = (way: Pt[], q: Spot): Pt[] => {
  const [x, z] = way[way.length - 2] ?? way[0]!,
    d = Math.hypot(x - q.x, z - q.z) || 1;
  return [...way.slice(0, -1), [q.x + ((x - q.x) / d) * 0.85, q.z + ((z - q.z) / d) * 0.85]];
};
/** Room for a horse near a door, clear of the walls and the way in */
export function hitch(to: Spot): Spot | null {
  // off the path if there is room, and else beside whoever goes by
  let second: Spot | null = null;
  for (let i = 0; i < 48; i++) {
    const a = i * 2.4,
      d = 1.6 + i * 0.055,
      x = to.x + Math.cos(a) * d,
      z = to.z + Math.sin(a) * d,
      busy = pathAt(x, z) > 60;
    if ((busy && second) || housesBy(x, z).some((h) => outside(h, x, z) < 0.9) || depth(x, z) > -0.1) continue;
    if (!clear([to.x, to.z], [x, z])) continue;
    const s = spot(x, z);
    if (net(s) !== net(to)) continue;
    if (!busy) return s;
    second = s;
  }
  return second;
}
/**
 * All the ways of an errand on horseback, or null when it has to be done on foot. A horse needs a way without stairs,
 * there and back, and it waits outside: nobody rides in through a door.
 */
function trip(p: Person, horse: { b: Being; home: Spot }, from: Spot, to: Spot) {
  const here = spot(horse.b.x, horse.b.z),
    there = hitch(to);
  if (!there || Math.hypot(here.x - from.x, here.z - from.z) > 12) return null;
  const up = route(from, here),
    out = route(here, there, true),
    off = route(there, to),
    on = route(to, there),
    home = route(there, horse.home, true),
    last = route(horse.home, p.home);
  if (!up || !out || !off || !on || !home || !last) return null;
  return {
    up: upTo([[from.x, from.z], ...up], here),
    out,
    off,
    on: upTo([[to.x, to.z], ...on], there),
    home,
    in: last,
  };
}
/** In through a door, and out of sight for a while */
const inside = (d: Spot, time = 6 + r() * 16, hold?: () => boolean): Task => ({
  hold,
  route: d.into ? [d.into] : [],
  pace: 0.8,
  inside: true,
  time,
});

/** One of the few that are not so far away */
function closest<V>(all: readonly V[], at: (v: V) => Spot, from: Spot, few: number): V {
  const by = all
    .map((v) => ({ v, d: Math.hypot(at(v).x - from.x, at(v).z - from.z) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, few);
  return pick(by, r).v;
}
type Errand = (b: Being, p: Person, from: Spot) => Task[] | null;
/** Off to do something, with what is needed for it in hand */
const bring = (b: Being, p: Person, from: Spot, c: Chore | null, stay = false) =>
    c && go(b, p, c.to, c.tasks, from, { kit: c.kit, end: c.end, stay, foot: c.foot }),
  /** a bucket down the well and up again */
  draws = (from: Spot): Chore | null => {
    if (!wells.length) return null;
    const { by, at } = closest(wells, (w) => w.by, from, 1);
    return { to: by, kit: 'bucket', tasks: [{ route: [[by.x, by.z]], act: 'draw', time: 5 + r() * 4, face: at }] };
  },
  /** in to the others when the bell rings */
  worship: Errand = (b, p, from) => {
    const c = called(from, p.home);
    return (
      c &&
      go(
        b,
        p,
        c.door,
        [
          inside(c.door, 2, c.stay),
          { route: [[c.door.x, c.door.z]], pace: 0.9 },
          { act: r() < 0.6 ? 'talk' : 'stand', time: 1 + r() * 5, face: c.face },
        ],
        from,
      )
    );
  },
  /** to someone who is no longer here */
  mourn: Errand = (b, p, from) => {
    const c = p.child ? null : mourning(p.home),
      tasks = bring(b, p, from, c);
    // the flowers stay behind
    if (tasks) tasks[tasks.length - 2]!.kit = undefined;
    return tasks;
  },
  /** down to the water with the dirty clothes. Those of the house are hung out afterwards. */
  launder: Errand = (b, p, from) => {
    const at =
        run.winter || p.child
          ? []
          : about.filter((t) => t.what === 'laundry' && Math.hypot(t.x - from.x, t.z - from.z) < 32),
      t = at.length ? pick(at, r) : null,
      side = r() < 0.5 ? 0.42 : -0.42;
    if (!t) return null;
    const on = (u: number, v: number): Pt => [
        t.x + Math.cos(t.a) * u + Math.sin(t.a) * v,
        t.z - Math.sin(t.a) * u + Math.cos(t.a) * v,
      ],
      place = on(side, 0.12);
    if (residents().some((o) => o !== b && o.act === 'scrub' && Math.hypot(o.x - place[0], o.z - place[1]) < 0.7))
      return null;
    const tasks = go(
      b,
      p,
      spot(...on(side, -1)),
      [
        { route: [place], pace: 0.7, act: 'scrub', time: 16 + r() * 16, face: on(side, 2) },
        { route: [on(side, -1)], kit: 'basket', time: 0.3 },
      ],
      from,
      { kit: 'basket' },
    );
    if (tasks) tasks[tasks.length - 1] = { ...tasks[tasks.length - 1]!, hold: () => (wetClothes(p.home.h!.s), false) };
    return tasks;
  },
  /** in the evening light or the morning, a little water for what grows under the window */
  sprinkle = (b: Being, p: Person) => {
    const l = (panes.get(p.home.h!.s) ?? []).filter((o) => o.flowers && o.f);
    return l.length ? comeTo(pick(l, r), p.home.h!.s, 'water', 7 + r() * 5, 'can', b) : null;
  },
  /** what is new on the board */
  gossip: Errand = (b, p, from) => bring(b, p, from, reading(p.home)),
  /** a hoop from a barrel, around the village as fast as it goes */
  trundle: Errand = (b, p, from) => {
    if (run.winter) return null;
    const near = [...corners, ...doors.map((d): Spot => ({ x: d.x, z: d.z, node: d.node }))].filter((c) => {
        const d = Math.hypot(c.x - from.x, c.z - from.z);
        return d > 5 && d < 24 && joined(c, from);
      }),
      tasks: Task[] = [];
    let at = from;
    for (let i = 0; i < 3 && near.length; i++) {
      const c = pick(near, r),
        w = c !== at && route(at, c);
      if (!w) continue;
      tasks.push({ route: w, pace: 2, act: 'hoop', kit: 'stick', time: 0.1, look: p.self });
      at = c;
    }
    const back = tasks.length ? route(at, p.home) : null;
    return back ? [...tasks, { route: back, pace: 2, act: 'hoop', kit: 'stick', time: 0.3 }, inside(p.home)] : null;
  },
  chores: Errand = (b, p, from) => (p.child ? null : bring(b, p, from, housework(p.home, about))),
  /** one of them goes around with a light on a pole */
  kindle: Errand = (b, p, from) => {
    if (p.child || lit > clock) return null;
    const tasks = bring(b, p, from, rounds(p.home, st.lamps));
    if (tasks) lit = clock + 150;
    return tasks;
  };
/** Call on someone, usually nearby but now and then in another village as far as the paths go */
const visit: Errand = (b, p, from) => {
    const all = doors.filter((d) => d.h !== p.home.h && (joined(d, p.home) || p.home.node < 0));
    if (!all.length) return null;
    // mostly to the neighbours, and now and then all the way across, rather on horseback
    const d = r() < (p.horse ? 0.25 : 0.06) ? pick(all, r) : closest(all, (o) => o, from, 5);
    return go(
      b,
      p,
      d,
      [
        // children would rather be out again
        inside(
          d,
          p.child ? 15 + r() * 25 : 35 + r() * 45,
          () => raining() && !(p.home.h && !p.child && mustTakeIn(p.home.h.s)),
        ),
        { route: [[d.x, d.z]] },
      ],
      from,
      { on: !p.child },
    );
  },
  fetch: Errand = (b, p, from) => bring(b, p, from, draws(from)),
  toil: Errand = (b, p, from) => {
    if (!p.land.length) return null;
    const land = pick(p.land, r);
    // on with the next row, until it is time to eat
    return bring(
      b,
      p,
      from,
      land.herd ? ((r() < 0.7 ? haying(land.herd) : null) ?? tending(land.herd)) : farming(land),
      timeLeft(b, p) > 40,
    );
  },
  /** out on a bridge that hangs, to look down from it */
  dizzy: Errand = (b, p, from) => {
    const l = hung.filter((o) => Math.hypot(o.at.x - from.x, o.at.z - from.z) < 70 && joined(o.at, from)),
      o = l.length ? pick(l, r) : null;
    return o && go(b, p, o.at, [{ act: 'stand', time: 6 + r() * 9, face: o.face }], from, { foot: true });
  },
  stroll: Errand = (b, p, from) =>
    (hung.length && r() < 0.4 ? dizzy(b, p, from) : null) ??
    (corners.length
      ? go(
          b,
          p,
          closest(corners, (c) => c, from, 5),
          [{ act: 'stand', time: 8 + r() * 12 }],
          from,
          { on: true },
        )
      : null),
  /** out to whatever stands outside one's own door, and there for as long as they are at work */
  tend: Errand = (b, p, from) => {
    const w = p.works!,
      left = timeLeft(b, p),
      stay = left > 20,
      /** nobody stays much longer than they have to */
      long = (time: number) => (stay ? Math.min(time, left + r() * 15) : time),
      // whoever takes over takes the place behind the counter too, once the first has gone
      [x, z] = w.keeper.at,
      over = p.hand > 0 && !residents().some((o) => o !== b && Math.hypot(o.x - x, o.z - z) < 0.9),
      help = p.hand && !over ? w.hands[p.hand - 1] : null;
    const door = help?.in && doors.find((d) => d.into && d.h === w.h);
    if (door) return go(b, p, door, [inside(door, long(70 + r() * 70)), { route: [[door.x, door.z]] }], from, { stay });
    if (help) {
      const [act, kit] = pick(HELP, r);
      return go(
        b,
        p,
        w.way,
        [{ route: [help.at], act, kit, time: long(70 + r() * 70), face: help.face }, { route: [[w.way.x, w.way.z]] }],
        from,
        { stay },
      );
    }
    if (w.use === FISHER && w.shore && r() < 0.7) {
      const way = spot(...w.shore),
        [x, z] = w.shore;
      return go(b, p, way, [{ act: 'fish', time: long(50 + r() * 50), face: waterFrom(x, z) }], from, {
        stay,
      });
    }
    return go(
      b,
      p,
      w.way,
      [
        // now and then the step is swept first
        ...(stay && r() < 0.35
          ? [{ route: [[w.way.x, w.way.z] as Pt], act: 'sweep' as const, kit: 'broom' as const, time: 8 + r() * 8 }]
          : []),
        {
          route: [w.keeper.at],
          act: w.use === SMITHY ? 'craft' : isPub(w.use) ? 'talk' : 'stand',
          time: long(90 + r() * 80),
          face: w.keeper.face,
        },
        { route: [[w.way.x, w.way.z]] },
      ],
      from,
      { stay },
    );
  },
  /** have a look at what there is, or sit down with a drink when it is a pub */
  call = (pub: boolean): Errand => {
    return (b, p, from) => {
      const t = tableAt(from, pub, p.home.h),
        tasks = t && go(b, p, t.to, t.tasks, from, { on: true });
      if (tasks) t.keep();
      return tasks;
    };
  },
  /** for what they are out of at home */
  provide: Errand = (b, p, from) => {
    const t = !p.child && trips.find((o) => o.kind === 'shop' && !o.shown && o.home!.s === p.home.h!.s);
    if (!t) return null;
    const { way, keeper, h } = t.from!,
      tasks = go(b, p, way, [{ act: 'talk', time: 3 + r() * 4, face: keeper ?? way.into ?? [h.x, h.z] }], from);
    if (!tasks) return null;
    t.shown = true;
    tasks[tasks.length - 2]!.kit = kitFor(t.g, true);
    return tasks;
  },
  /** with what was made to those who need it: from where they work, or for a neighbour */
  carry: Errand = (b, p, from) => {
    const t = !p.child && hands((s) => s.h === p.works?.h || Math.hypot(s.h.x - p.home.x, s.h.z - p.home.z) < 30),
      on = t && route(t.from!.way, t.to!.way);
    if (!t || !on) return null;
    const kit = kitFor(t.g),
      { h } = t.from!,
      tasks = go(
        b,
        p,
        t.from!.way,
        [
          { act: 'pick', time: 2.5, face: [h.x, h.z] },
          { route: on, kit, pace: kit === 'barrow' ? 0.9 : 1.1, act: 'pick', time: 2.5, face: [t.to!.h.x, t.to!.h.z] },
        ],
        from,
        { end: t.to!.way, on: true },
      );
    if (tasks) t.shown = true;
    return tasks;
  },
  /** what children do in the morning, where there is a school */
  lesson: Errand = (b, p, from) => relax(b, p, from, (k) => k === SCHOOL),
  /** when the hay is dry everybody is needed, whether it is theirs or not */
  helpHay: Errand = (b, p, from) => (p.child ? null : bring(b, p, from, haying(from))),
  /** and the leaves in front of the house */
  tidy: Errand = (b, p, from) => (p.child ? null : bring(b, p, from, raking(p.home))),
  /** wood for the fire at midsummer */
  gatherWood: Errand = (b, p, from) => (p.child ? null : bring(b, p, p.home, from === p.home ? stacking(from) : null)),
  /** out in the lake */
  dip: Errand = (b, p, from) => bring(b, p, from, bathing(b, p.child, from)),
  /** the streets, when snow has fallen */
  shovel: Errand = (b, p, from) => (p.child ? null : bring(b, p, from, shovelling(p.home))),
  /** lights over the streets before Christmas */
  deck: Errand = (b, p, from) => (p.child ? null : bring(b, p, from, decking(p.home))),
  /** to the hill with the sledge, which is at home */
  sledge: Errand = (b, p, from) => {
    const tasks = from === p.home ? bring(b, p, from, sleigh(b, from)) : null;
    if (!tasks) putAway(b);
    return tasks;
  },
  /** at the market when the harvest is in, and before Christmas */
  browse: Errand = (b, p, from) => {
    const c = shopping(from, p.child),
      tasks = bring(b, p, from, c);
    if (tasks && c?.buys) tasks[tasks.length - 2]!.kit = c.buys;
    return tasks;
  },
  /** to the cart of a merchant, while it is there */
  fair: Errand = (b, p, from) => {
    const { way, at, until } = market,
      left = until - run.time;
    if (left < 8 || Math.hypot(from.x - at[0], from.z - at[1]) > 34) return null;
    for (let i = 0; i < 6; i++) {
      const a = r() * 6.283,
        d = 0.9 + r() * 0.7,
        q: Pt = [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d];
      if (!clear([way.x, way.z], q) || wet(...q)) continue;
      const tasks = go(b, p, spot(...q), [{ act: r() < 0.7 ? 'talk' : 'stand', time: 4 + r() * 6, face: at }], from);
      if (tasks && !p.child) tasks[tasks.length - 2]!.kit = 'basket';
      return tasks;
    }
    return null;
  },
  /** not everybody is out of the door as soon as it is light */
  morning: Errand = (b, p, from) => {
    const k = r();
    if (k < 0.7 && b.inside && atDoor(b)) return [{ ...inside(p.home, 25 + r() * 45), route: [] }];
    return (k < 0.85 ? chores : fetch)(b, p, from);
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
      tasks.push({ route: [q], pace: p.child ? 1.7 : 0.8, act: 'stand', time: 2 + r() * 5 });
      at = q;
    }
    const back = route({ x: at[0], z: at[1], node: -1 }, p.home);
    return tasks.length && back ? [...tasks, { route: back, pace: 0.9 }, inside(p.home)] : null;
  };

/** Off to play: with others who are at it nearby, or first in a place that has room */
const play: Errand = (b, p, from) => {
  games = games.filter((g) => g.until > clock);
  const heap = heapBy(p.home.x, p.home.z, 38);
  if (heap && !games.some((g) => g.heap === heap))
    games.push({ x: heap.at[0], z: heap.at[1], it: '', heap, until: clock + 45 + r() * 35 });
  let g = games.find(
    (o) =>
      Math.hypot(o.x - p.home.x, o.z - p.home.z) < (heap ? 38 : 24) &&
      (!heap || o.heap === heap) &&
      o.until > clock + 8,
  );
  if (!g) {
    for (let i = 0; i < 10 && !g; i++) {
      const a = r() * 6.283,
        d = 3 + r() * 5,
        [x, z] = [p.home.x + Math.cos(a) * d, p.home.z + Math.sin(a) * d];
      if (
        depth(x, z) < -0.15 &&
        [0, 1, 2, 3, 4].every((k) => clear([x, z], [x + Math.cos(k * 1.257) * 1.8, z + Math.sin(k * 1.257) * 1.8]))
      )
        g = newGame(x, z, clock, b.id, run.winter);
    }
    if (!g) return null;
    games.push(g);
  }
  const tasks = go(b, p, spot(g.x, g.z), [], from);
  if (!tasks) return null;
  p.game = g;
  // the way home is found when the game is over
  return [{ ...tasks[0]!, pace: 2 }];
};
/** A place with nothing overhead, where a kite can go up and its line meets no tree or roof */
function meadow(home: Spot): Pt | null {
  for (let i = 0; i < 12; i++) {
    const a = r() * 6.283,
      d = 6 + r() * 16,
      at: Pt = [home.x + Math.cos(a) * d, home.z + Math.sin(a) * d],
      free = [0, 2, 4, 6].every((k) => {
        const [u, v] = downwind(...at),
          x = at[0] + ((u - at[0]) * k) / 9,
          z = at[1] + ((v - at[1]) * k) / 9;
        return shade(x, z) < 0.12 && !housesBy(x, z).some((h) => outside(h, x, z) < 1.5);
      });
    if (free && depth(...at) < -0.15 && pathAt(...at) < 60) return at;
  }
  return null;
}
const kite: Errand = (b, p, from) => {
  const at = !run.winter && !run.rain && kiteRoom() ? meadow(p.home) : null;
  if (!at) return null;
  const fly = (time: number): Task => ({ act: 'fly', time, face: downwind(...at) });
  return go(b, p, spot(...at), [{ ...fly(28 + r() * 35), route: [at] }], from);
};
/** Out to a place made for leisure */
const relax = (b: Being, p: Person, from: Spot, only?: (k: number) => boolean): Task[] | null => {
  // children do not go far from home, and the others not far from where they are
  const o = outing(b, p.child, p.child ? p.home : from, only);
  if (!o) return null;
  const tasks = go(b, p, o.to, o.tasks, from, { on: true, stay: p.child && timeLeft(b, p) > 40 });
  if (!tasks) return null;
  // the evening is long, and nobody waits for them anywhere
  if (evening())
    for (const t of tasks)
      if ((t.act === 'sit' || t.act === 'talk' || t.act === 'rest') && t.time! > 15)
        t.time = Math.min(t.time! * 1.8, 120);
  o.keep();
  p.idling = true;
  return tasks;
};
/** Where one can sit down with something to eat */
const EATS = new Set([PICNIC, CAMP, MARKET, FOUNTAIN, PAVILION]);
/** Something to eat in the middle of the day: at home when it is close, and else wherever there is a place for it */
const lunch: Errand = (b, p, from) => {
    if (r() < 0.45 && Math.hypot(from.x - p.home.x, from.z - p.home.z) < 40) {
      const way = route(from, p.home);
      if (way) return [{ route: way, pace: p.child ? 1.5 : 1.05, look: p.self }, inside(p.home, 30 + r() * 30)];
    }
    return (
      (r() < 0.6 ? relax(b, p, from, (k) => EATS.has(k)) : null) ??
      (p.child ? null : call(true)(b, p, from)) ??
      // or right there, with a word to those who come by
      (b.inside
        ? null
        : [
            { act: 'rest', time: 25 + r() * 25 },
            { act: 'talk', time: 6 + r() * 8 },
          ])
    );
  },
  /** to work, or on with it */
  labour: Errand = (b, p, from) => {
    if (p.child) return lesson(b, p, from);
    if (p.works) return (r() < 0.2 ? carry(b, p, from) : null) ?? tend(b, p, from);
    if (p.land.length) return toil(b, p, from);
    const f = st.fun.find((o) => o.s === p.helps);
    if (!f) return null;
    const tasks = go(b, p, spot(...doorOf(f), 30), [{ time: 0.2 }], from, { stay: true });
    // what there is to do is found out there, see `lend`
    if (tasks) p.duty = f.s;
    return tasks;
  };
/** In through the door at work, and there until the day is done and the one they were out there is in again */
function shiftAt(b: Being, p: Person): Task | null {
  const f = st.fun.find((o) => o.s === p.duty);
  if (!f || !timeLeft(b, p)) return null;
  const { s, x, z } = f,
    n = p.hand,
    all = doorsOf(f),
    door = all[n % all.length] ?? doorOf(f),
    there = () => !ownCrews() && p.duty === s && st.fun.some((o) => o.s === s && o.x === x && o.z === z);
  return {
    route: b.inside && Math.hypot(b.x - door[0], b.z - door[1]) < 1 ? [] : [door],
    inside: true,
    time: 1,
    hold: () => {
      if (!there()) return false;
      clockIn(s, n, b, () => timeLeft(b, p));
      return timeLeft(b, p) > 0 || !stowed(s, n);
    },
  };
}
/** Those who are there and in the game */
function* friends(g: Game) {
  for (const b of children) if (people.get(b.id)?.game === g && out(b) && Math.hypot(b.x - g.x, b.z - g.z) < 6) yield b;
}
let children: Being[] = [];
/** What there is to do for those who do not stand behind the counter */
const HELP: [Act, Kit][] = [
  ['sweep', 'broom'],
  ['pick', 'basket'],
  ['scoop', 'basket'],
];
/** What the time of the year has to offer, in the light of day. Those at work now and then get away for it. */
function ofSeason(p: Person, on: boolean, day: boolean): Errand | null {
  const { year } = run,
    some = (free: number, busy: number) => r() < (on ? busy : free);
  if (bazaar()?.open && !night() && some(0.6, 0.12)) return browse;
  if (!day) return null;
  if (run.winter)
    return p.child ? (some(0.5, 0) ? sledge : null) : some(0.3, 0.05) ? (r() < 0.35 ? deck : shovel) : null;
  if (p.child) {
    if (run.autumn && some(0.45, 0) && heapBy(p.home.x, p.home.z, 38)) return play;
    return year >= 1 && year < 2 && some(0.16, 0) ? dip : null;
  }
  if (run.autumn) return some(0.16, 0.05) ? tidy : null;
  if (year < 1 || year >= 2) return null;
  if (bonfire()?.phase === 'pile' && some(0.3, 0.05)) return gatherWood;
  if (year > 1.1 && year < 1.8 && some(0.35, 0.1)) return helpHay;
  return some(0.1, 0) ? dip : null;
}
/** How many have made plans in this frame, and how many may */
let planning = 0;
const PLANS = 2;

function next(b: Being): Task {
  const p = people.get(b.id)!;
  if (p.drive && !p.todo.length) {
    const t = lead(p.drive, b);
    if (t) return { ...t, look: p.self };
    delete p.drive;
  }
  if (p.feast && !p.todo.length) {
    const t = p.feast.next(b);
    if (t) return { ...t, look: t.look ?? p.self };
    delete p.feast;
  }
  if (p.team && !p.todo.length) {
    const t = plod(p.team, b);
    if (t) return { ...t, look: p.self };
    delete p.team;
  }
  if (p.duty !== undefined && !p.todo.length) {
    const t = !ownCrews() ? shiftAt(b, p) : lend(p.duty, b, () => timeLeft(b, p));
    if (t) return { ...t, look: p.self };
    relieve(b, p);
  }
  if (p.game && !p.todo.length) {
    if (p.game.until > clock && !night())
      return move(
        b,
        p.game,
        [...friends(p.game)].filter((o) => o !== b),
        clock,
      );
    delete p.game;
  }
  const t = p.todo.shift();
  if (t) return t;
  delete p.moving;
  // finding a way takes a while, so only a few make plans at once and the rest wait their turn
  if (planning >= PLANS) return { act: b.act, pose: b.pose, face: b.face, inside: b.inside, time: 0.05 + r() * 0.15 };
  planning++;
  b.look = p.self;
  if (p.idling) {
    leave(b);
    p.idling = false;
  }
  // they may be out on the grass without being quite there yet, so where they stand is what counts
  const near = [[p.home.x, p.home.z], p.home.into ?? []].some(([x = 1e9, z = 1e9]) => Math.hypot(x - b.x, z - b.z) < 1),
    // or inside somewhere else, where the only way out is the door
    at = near ? p.home : (b.inside && doorAt(b)) || spot(b.x, b.z, 26);
  // most are in bed at night, but a few are out with a lantern
  const free = anywhere();
  // bed comes before shelter
  if (run.rain && !curfew(b, p) && !brave(b, p)) {
    if (near) {
      const stay = inside(p.home, 3 + r() * 8, raining);
      return b.inside ? { ...stay, route: [] } : stay;
    }
    const tasks = shelter(b);
    if (tasks) {
      p.todo = tasks;
      return p.todo.shift()!;
    }
  }
  const work = workOf(p),
    on = !!work && timeLeft(b, p) > 0;
  if (curfew(b, p) || (night() && !on && r() < 0.4)) {
    const stay = curfew(b, p) ? bed(b, p) : inside(p.home, 15 + r() * 30);
    return {
      ...stay,
      // nobody sleeps at work or at school
      route: !near ? [...(route(at, p.home) ?? []), ...(p.home.into ? [p.home.into] : [])] : [],
    };
  }
  const day = !night() && !evening(),
    herds = day && !p.child && (near || !b.inside) ? p.land.flatMap((l) => l.herd ?? []) : [];
  if (herds.length && on && r() < 0.5) {
    const yard = pick(herds, r),
      d = takeOut(yard, b, at),
      t = d ? null : harness(yard, b, at);
    if (d) p.drive = d;
    if (t) p.team = t;
    const task = d ? lead(d, b) : t && plod(t, b);
    if (task) return { ...task, look: p.self };
  }
  const wish = r(),
    noon = !!work && atBreak(b.s, ...work),
    /** what is needed at home is brought there on the way from work, and by those who are not at work */
    due =
      !on &&
      !noon &&
      !night() &&
      !p.child &&
      // no shop has opened yet when it is that early
      hourOf(b.s) > 7.8 &&
      (!work || before(b.s, ...work) || hourOf(b.s) > 12) &&
      r() < (work ? 0.9 : 0.5) &&
      (provide(b, p, at) ?? (day && r() < 0.6 ? carry(b, p, at) : null)),
    first =
      day && r() < (on ? 0.3 : 0.6) && called(at, p.home)
        ? worship
        : market.until > run.time + 10 && !night() && r() < (on ? 0.4 : 0.85)
          ? fair
          : (ofSeason(p, on, day) ??
            (on && r() < 0.95
              ? labour
              : noon && r() < 0.85
                ? lunch
                : early(b.s) && r() < 0.75
                  ? morning
                  : !p.child && r() < busy(PUB) * 0.4
                    ? call(true)
                    : day && !p.child && r() < 0.1
                      ? mourn
                      : news.until > run.time + 8 && !night() && r() < 0.22
                        ? gossip
                        : day && !p.child && r() < 0.09
                          ? launder
                          : evening() && st.lamps.length && lit < clock && !p.child && !p.works
                            ? kindle
                            : free && r() < (night() ? 0.5 : p.child ? 0.6 : evening() ? 0.65 : 0.42)
                              ? relax
                              : p.child && !night() && r() < 0.85
                                ? r() < 0.35 && !evening()
                                  ? kite
                                  : r() < 0.3
                                    ? trundle
                                    : play
                                : day && p.land.length && wish < 0.6
                                  ? toil
                                  : p.works && turnOf(p).of < 2 && wish < 0.12
                                    ? tend
                                    : !p.child && r() < busy(PUB) * 0.6
                                      ? call(true)
                                      : day && r() < 0.4
                                        ? call(false)
                                        : wish < 0.68
                                          ? visit
                                          : wish < 0.77
                                            ? fetch
                                            : wish < 0.92
                                              ? chores
                                              : stroll));
  const l = day && near && b.inside && !p.child && !run.winter && r() < 0.12 ? sprinkle(b, p) : null;
  if (l) return l.task;
  if (due) {
    p.todo = due;
    return p.todo.shift()!;
  }
  for (const e of [
    first,
    p.child && (first === kite || first === trundle) ? play : first,
    r() < 0.25 ? chores : visit,
    visit,
    stroll,
    potter,
  ]) {
    const tasks = e(b, p, at);
    if (!tasks) continue;
    p.todo = tasks;
    return p.todo.shift()!;
  }
  // whoever was pushed into a corner with no way out of it is at home the next time one looks
  if (!near) return { ...inside(p.home, 0.6), route: [], from: b.inside && !b.here ? p.home.into : undefined };
  return { ...inside(p.home, 10 + r() * 10), route: [] };
}

const grownOn = (l: Land[]) => ({ much: l.length, lands: l.map((o) => o.s!) });
/** how many of a family there is work for at home */
const FAMILY = 3;
/** How many live in a house. The priest has a life of their own, see church.ts, and some have moved out or are yet to come. */
const living = (h: House) => (plans.get(h.s)!.use === CHAPEL || empty(h.s) ? 0 : bedsIn(h)),
  /** whether the next one in a house is a child */
  young = (q: () => number, i: number, staff: number, h: House) =>
    // those who rent a room are grown up, and come after the family
    i >= Math.max(1, staff) && q() < (i > 1 ? 0.75 : 0.35) && i < bedsIn(h) - rentersIn(h);
/** Where those without work of their own lend a hand */
const helping = new Map<string, { place: number; n: number }>(),
  /** and how many there are at each place of trade */
  manned = new Map<number, number>();
/** Which place everybody works at, and as which of those who do: the first one keeps it */
const jobs = new Map<string, { at: Post; n: number }>();
/** For so many guests, when anybody is there to serve them */
const seatsAt = (s: number) => {
  const t = trades.find((o) => o.h.s === s);
  return t && isPub(t.use) && (ownCrews() || manned.get(s)) ? t.guests.length + t.inside : 0;
};
const placeAt = (s: number) => st.fun.find((f) => f.s === s);
/** Everybody gets a place to work: first those who live there, and then whoever lives closest and has nothing to do */
function hire(farms: Map<House, Land[]>) {
  jobs.clear();
  helping.clear();
  manned.clear();
  const idle: { id: string; x: number; z: number }[] = [],
    all: Home[] = [],
    own = ownCrews(),
    open: { h: { s: number; x: number; z: number }; at?: Post; n: number }[] = own
      ? []
      : st.fun.flatMap((f) => Array.from({ length: crewOf(f) }, (_, n) => ({ h: f, n })));
  for (const d of doors) {
    const h = d.h!,
      n = living(h),
      at = trades.find((t) => t.h === h),
      total = at ? 1 + at.hands.length : 0,
      // the family does what it can, and the rest are from other houses
      staff = Math.min(FAMILY, total);
    let kids = 0;
    for (let i = 0; i < n; i++) {
      const id = 'p' + h.s + '_' + i;
      if (young(rng(h.s * 31 + i * 7), i, staff, h)) kids++;
      else if (at && i < staff) jobs.set(id, { at, n: i });
      // the first two look after the land
      else if (i > 1 || !farms.get(h)?.length) idle.push({ id, x: h.x, z: h.z });
    }
    // an empty house is still a home, for those who may come
    if (plans.get(h.s)!.use !== CHAPEL && bedsIn(h))
      all.push({ s: h.s, x: h.x, z: h.z, way: d, adults: n - kids, kids });
    // it opens when those who are to run it have come
    if (at && !dueIn(h.s)) for (let i = Math.min(n, staff); i < total; i++) open.push({ h: at.h, at, n: i });
  }
  // somebody behind every counter before there are two behind any
  for (const o of open.sort((a, b) => a.n - b.n)) {
    let best = REACH,
      who = -1;
    idle.forEach((q, i) => {
      const d = away(q, o.h) / BENDS;
      if (d < best) [best, who] = [d, i];
    });
    if (who < 0) continue;
    const { id } = idle.splice(who, 1)[0]!;
    if (o.at) jobs.set(id, { at: o.at, n: o.n });
    else helping.set(id, { place: o.h.s, n: o.n });
  }
  for (const o of jobs.values()) manned.set(o.at.h.s, (manned.get(o.at.h.s) ?? 0) + 1);
  if (own) lendOut(all, idle);
  const crews = new Map<number, number>();
  if (!own) for (const o of helping.values()) crews.set(o.place, (crews.get(o.place) ?? 0) + 1);
  const house = (id: string) => +id.slice(1, id.lastIndexOf('_')),
    goes = new Map<number, { x: number; z: number }[]>(),
    to = (id: string, at: { x: number; z: number }) => goes.set(house(id), [...(goes.get(house(id)) ?? []), at]);
  for (const [id, o] of jobs) if (o.at.h.s !== house(id)) to(id, o.at.h);
  if (!own)
    for (const [id, o] of helping) {
      const f = st.fun.find((q) => q.s === o.place);
      if (f) to(id, f);
    }
  for (const h of all) h.work = goes.get(h.s) ?? [];
  for (const s of stores)
    if (!own && s.h.s === placeAt(s.h.s)?.s)
      Object.assign(s, { jobs: crewOf(placeAt(s.h.s)!), staff: crews.get(s.h.s) ?? 0 });
    else if (s.jobs) s.staff = [...jobs.values()].filter((o) => o.at.h === s.h && o.at.use === s.use).length;
  for (const f of st.fun) {
    const n = crewOf(f);
    if (n && own) all.push({ s: f.s, x: f.x, z: f.z, way: spot(...doorOf(f), 30), adults: n, kids: 0, hut: true });
  }
  openHomes(
    all,
    [
      ...st.fun.map((f) => ({
        id: idOf(f.k ?? 0),
        x: f.x,
        z: f.z,
        much: tradeOf(f)?.much ?? 1 + gradeOf(f) / 2,
        ...(own ? {} : { s: f.s, jobs: crewOf(f), staff: crews.get(f.s) ?? 0 }),
      })),
      ...st.houses.map((h) => ({ id: plans.get(h.s)?.use ?? 0, x: h.x, z: h.z, much: 1, seats: seatsAt(h.s) })),
    ],
    own ? 0 : idle.length,
  );
}
/**
 * Most of those who have nothing of their own to do work at a place not far away. The books do not count them: those who
 * run a place live there. Somebody stays at home in every house with more than one, to see to that and to be about.
 */
function lendOut(all: Home[], idle: { id: string; x: number; z: number }[]) {
  const free = new Map(
      all.filter((h) => !h.hut).map((h) => [h.s, h.adults > 1 ? h.adults - 1 : hash(h.s, 43) < 0.6 ? 1 : 0]),
    ),
    house = (id: string) => +id.slice(1, id.lastIndexOf('_'));
  for (const id of jobs.keys()) free.set(house(id), (free.get(house(id)) ?? 0) - 1);
  const places = st.fun.map((f) => ({ f, room: helpAt(f) })).filter((o) => o.room);
  for (let n = 0; places.some((o) => o.room > n); n++)
    for (const { f, room } of places) {
      if (room <= n) continue;
      let best = NEARBY,
        who = -1;
      idle.forEach((q, i) => {
        const d = Math.hypot(q.x - f.x, q.z - f.z);
        if (d < best && (free.get(house(q.id)) ?? 0) > 0) [best, who] = [d, i];
      });
      if (who < 0) continue;
      const { id } = idle.splice(who, 1)[0]!;
      free.set(house(id), free.get(house(id))! - 1);
      helping.set(id, { place: f.s, n: 0 });
    }
}
/** The horse that belongs to someone, near their door. While they ride, the two are one. */
function stable(id: string, home: Spot, old: Map<string, Being>): Person['horse'] {
  const place = hitch(home);
  if (!place) return null;
  const was = old.get('q' + id),
    b =
      was ??
      being({
        id: 'q' + id,
        look: 'horse',
        s: home.h!.s + 5,
        x: place.x,
        z: place.z,
        a: hash(home.h!.s, 12) * 6.283,
        size: 1,
        tints: ['#fff', '#fff', '#fff'],
        next: () => ({ act: r() < 0.55 ? 'eat' : 'stand', time: 4 + r() * 9 }),
      });
  // they do not all set out at once
  if (!was) tired.set(b, clock + r() * 150);
  // something was built where it stood
  if (housesBy(b.x, b.z).some((h) => outside(h, b.x, b.z) < 0.6)) Object.assign(b, { x: place.x, z: place.z, here: 0 });
  return { b, home: place };
}
/** Into the saddle and out of it */
export function mount(all: Being[]) {
  for (const b of all) {
    const p = people.get(b.id),
      q = p?.horse?.b;
    if (!p || !q) continue;
    const rides = b.look === 'rider';
    if (rides && !q.inside) {
      Object.assign(b, { x: q.x, z: q.z, a: q.a });
      Object.assign(q, { inside: true, route: [], time: Infinity });
    } else if (!rides && q.inside) {
      tired.set(q, clock + 90 + r() * 130);
      Object.assign(q, { x: b.x, z: b.z, a: b.a, inside: false, here: 1, v: 0, act: 'stand', time: 2 + r() * 4 });
      const side: Pt = [b.x + Math.cos(b.a) * 0.75, b.z - Math.sin(b.a) * 0.75];
      if (clear([b.x, b.z], side)) [b.x, b.z] = side;
    }
    if (rides) q.here = 0;
    else if (b.inside && !b.route.length && Math.hypot(q.x - p.horse!.home.x, q.z - p.horse!.home.z) > 6)
      // left behind somewhere, because the errand came to nothing: it finds its own way home
      if (Math.hypot(b.x - p.home.x, b.z - p.home.z) < 2)
        Object.assign(q, { x: p.horse!.home.x, z: p.horse!.home.z, here: 0 });
  }
}

/** Who lives where. Those who still have a home keep it, and carry on unless something was built in their way. */
export function folk(place: Place, things: Thing[], old: Map<string, Being>, herds: Herd[] = []): Being[] {
  about = things;
  expect(st.houses.filter((h) => plans.get(h.s)?.use !== CHAPEL && bedsIn(h)).map((h) => h.s));
  wells = things
    .filter((t) => t.what === 'well')
    .map((t) => {
      const l = [0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
        spot(t.x + Math.cos(k * 0.785) * 0.95, t.z + Math.sin(k * 0.785) * 0.95),
      );
      return { by: l.find((s) => s.node >= 0) ?? l[0]!, at: [t.x, t.z] };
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
  const farms = new Map<House, Land[]>(),
    door = (h: House) => doors.find((d) => d.h === h);
  const barns: Store[] = [];
  for (const a of place.areas) {
    const herd = herds.find((h) => h.area === a);
    if (!grown(a.yard) && !herd) continue;
    let owner: House | null = null,
      best = 45;
    for (const h of st.houses) {
      if (empty(h.s)) continue;
      const d = outside(h, ...a.p[0]!) + (plans.get(h.s)?.kind === 'barn' ? 10 : 0);
      if (d < best) [best, owner] = [d, h];
    }
    if (herd) {
      const h = a.barn ?? owner,
        way = h && door(h),
        use = PRODUCE[herd.k] ?? (herds.length && place.areas.some((o) => o.yard.k === FIELD) ? FARM : 0);
      // whoever has the barn at hand looks after them
      if (owner) farms.set(owner, [...(farms.get(owner) ?? []), { k: -1, places: [], herd: a.yard.s }]);
      if (h && way && use) barns.push({ h, use, way, herd: a.yard.s });
      continue;
    }
    // mostly along the edge, where the crops do not hide them
    const places = dug(a.yard)
      ? [...rim(a.p, a.yard.k === GARDEN ? 0.75 : 0.35), ...spots(a, 5, 0.6)]
      : fruitTrees(a.p);
    if (owner && places.length) farms.set(owner, [...(farms.get(owner) ?? []), { k: a.yard.k!, places, s: a.yard.s }]);
  }
  open([
    ...workStores(),
    ...trades.map((t): Store => ({
      h: t.h,
      use: t.use,
      // what stands behind the house is brought in at the door
      way: t.way.node < 0 ? (door(t.h) ?? t.way) : t.way,
      keeper: t.keeper.at,
      much: 1 + t.hands.length / 2,
      jobs: 1 + t.hands.length,
      seats: isPub(t.use) ? t.guests.length + t.inside : 0,
    })),
    ...[...farms].flatMap(([h, l]): Store[] => {
      const way = door(h);
      return [
        [FIELD, FARM],
        [ORCHARD, GROVE],
        [GARDEN, PATCH],
      ].flatMap(([k, use]) =>
        way && l.some((o) => o.k === k) ? [{ h, use: use!, way, ...grownOn(l.filter((o) => o.k === k)) }] : [],
      );
    }),
    ...barns,
  ]);
  fields.clear();
  for (const [h, l] of farms) fields.set(h.s, l.length);
  hire(farms);
  const now: Being[] = [];
  let many = 0;
  for (const home of doors) {
    const h = home.h!,
      land = farms.get(h) ?? [],
      // the priest has a life of their own, see church.ts
      moving = dueIn(h.s) > 0,
      n = moving ? bedsIn(h) : living(h),
      place = trades.find((t) => t.h === h) ?? null,
      // a large one has more hands than one
      staff = place ? Math.min(FAMILY, 1 + place.hands.length) : 0;
    // the books in life/goods count everybody, however many are seen
    for (let i = 0; i < n && many < fine.people; i++) {
      many++;
      const id = 'p' + h.s + '_' + i,
        q = rng(h.s * 31 + i * 7),
        child = young(q, i, staff, h),
        job = jobs.get(id),
        trade = i < staff ? place!.use : undefined,
        self: Look = child
          ? q() < 0.5
            ? 'child'
            : 'tot'
          : trade === SMITHY
            ? 'smith'
            : trade === SHOP || trade === FLORIST || trade === WEAVER
              ? 'merchant'
              : land.length && i < 2
                ? 'hat'
                : q() < 0.5
                  ? 'cap'
                  : 'dress',
        horse = !moving && !child && (q() < 0.22 || (land.length > 0 && q() < 0.3)),
        was = old.get(id),
        p = people.get(id),
        mine = {
          works: job?.at ?? null,
          helps: helping.get(id)?.place ?? null,
          hand: job?.n ?? helping.get(id)?.n ?? 0,
          home,
          land: i < 2 && !child ? land : [],
          horse: horse ? stable(id, home, old) : null,
          child,
          self,
        };
      if (mine.horse) now.push(mine.horse.b);
      if (was && p) {
        // it is not there any more, or somebody else has it now
        if (p.duty !== undefined && (p.duty !== mine.helps || p.hand !== mine.hand)) relieve(was, p);
        Object.assign(p, mine);
        if (was.look !== 'rider' && !p.idling && !p.feast) was.look = self;
        const stuck =
          !isBathing(was) &&
          [[was.x, was.z] as Pt, ...was.route.slice(0, 12)].some(
            ([x, z]) => wet(x, z) || housesBy(x, z).some((o) => !plans.get(o.s)?.pass && toWall(o, x, z) < -0.35),
          );
        if (p.moving && !stuck) {
          // they are on their way
        } else if (p.idling && !stillThere(was)) {
          // the place they were at was moved or taken away
          p.todo = [];
          p.idling = false;
          if (was.pose || wet(was.x, was.z)) Object.assign(was, { x: home.x, z: home.z, here: 0 });
          give(was, { look: self });
        } else if (was.inside && !was.route.length && !p.idling && p.duty === undefined) {
          // at home, or calling on someone who is still there
          if (!doors.some((d) => d.into && d.h !== h && Math.hypot(d.into[0] - was.x, d.into[1] - was.z) < 0.6)) {
            [was.x, was.z] = home.into!;
            p.todo = [];
          }
        } else if (stuck && !(p.idling && was.pose)) {
          if (p.drive) drop(p.drive);
          if (p.team) unharness(p.team);
          p.todo = [];
          if (wet(was.x, was.z) || housesBy(was.x, was.z).some((o) => toWall(o, was.x, was.z) < 0))
            Object.assign(was, { x: home.x, z: home.z, here: 0 });
          give(was, {});
        }
        now.push(was);
        continue;
      }
      const way = moving ? comes(home, i, n, child) : null;
      people.set(id, { ...mine, todo: way?.tasks ?? [], moving });
      const [x, z] = way?.from ?? home.into!,
        b = being({
          id,
          look: self,
          s: h.s + i * 17,
          x,
          z,
          a: Math.atan2(home.x - x, home.z - z),
          size: child ? 0.68 : 0.94 + q() * 0.14,
          tints: [
            self === 'smith' ? '#cfc09e' : pick(CLOTH, q),
            self === 'hat' ? '#d3b26a' : pick(HEADS, q),
            pick(SKIN, q),
          ],
          next,
        });
      // the first comes out to look at the new house, the others in their own time
      give(
        b,
        way
          ? people.get(id)!.todo.shift()!
          : moving
            ? { inside: true, hold: () => dueIn(h.s) > 0 }
            : { inside: true, time: 0.5 + i * 4 + q() * 9 },
      );
      now.push(b);
    }
  }
  families = new Map();
  for (const b of now) {
    const h = people.get(b.id)?.home.h!.s;
    if (h !== undefined) families.set(h, [...(families.get(h) ?? []), b]);
  }
  const ids = new Set(now.map((b) => b.id));
  for (const id of people.keys()) if (!ids.has(id)) people.delete(id);
  keepCrews(
    new Set(st.fun.map((f) => f.s)),
    new Set([...helping].flatMap(([id, o]) => (people.has(id) ? [] : [crewKey(o.place, o.n)]))),
  );
  children = now.filter((b) => people.get(b.id)?.child && isHere(b));
  admire(now);
  return now;
}
/** Places just within an outline, about two steps apart */
function rim(p: Pt[], far: number): Pt[] {
  const out: Pt[] = [];
  for (const [i, [x, z]] of p.entries()) {
    const [a, b] = p[(i + p.length - 1) % p.length]!,
      [c, d] = p[(i + 1) % p.length]!,
      l = Math.hypot(c - a, d - b) || 1;
    if (out.some((q) => Math.hypot(q[0] - x, q[1] - z) < 1.7)) continue;
    for (const e of [far, -far]) {
      const q: Pt = [x - ((d - b) / l) * e, z + ((c - a) / l) * e];
      if (within(p, ...q) && !wet(...q)) out.push(q);
    }
  }
  return out;
}
/** When a house goes up, some of the neighbours come to see it */
function admire(all: Being[]) {
  const waited = awaited;
  awaited = new Set(homes.filter((h) => dueIn(h.s)).map((h) => h.s));
  // and when somebody moves in, they come to say hello
  const fresh = doors.filter(
      ({ h }) => (!built.has(h!.s) && run.time - (h!.born ?? -99) < 9) || (waited.has(h!.s) && !awaited.has(h!.s)),
    ),
    first = !built.size;
  built = new Set(st.houses.map((h) => h.s));
  if (first || !fresh.length || fresh.length > 2 || night()) return;
  const d = fresh[0]!,
    h = d.h!,
    near = all
      .filter((b) => {
        const p = people.get(b.id);
        return (
          p &&
          p.home.h !== h &&
          !p.moving &&
          !p.idling &&
          !p.drive &&
          !p.team &&
          !p.game &&
          !b.pose &&
          !b.halt &&
          b.look !== 'rider' &&
          b.look !== 'horse'
        );
      })
      .map((b) => ({ b, far: Math.hypot(b.x - d.x, b.z - d.z) }))
      .filter((o) => o.far < 26)
      .sort((a, b) => a.far - b.far)
      .slice(0, 3);
  near.forEach(({ b }, i) => {
    const p = people.get(b.id)!,
      [u, v] = [d.x - (d.into ?? [h.x])[0]!, d.z - (d.into ?? [0, h.z])[1]!],
      l = Math.hypot(u, v) || 1,
      side = (i - 1) * 0.8,
      at: Pt = [d.x + (u / l) * 1.5 + (v / l) * side, d.z + (v / l) * 1.5 - (u / l) * side],
      from = b.inside && !b.route.length ? p.home : spot(b.x, b.z),
      face: Pt = [h.x, h.z];
    if (!clear([d.x, d.z], at)) return;
    const tasks = go(
      b,
      p,
      spot(...at),
      [
        { act: 'stand', time: 2 + r() * 2, face },
        { act: i % 2 ? 'cheer' : 'clap', time: 2.5 + r() * 2, face },
        { act: 'talk', time: 3 + r() * 4, face: [d.x, d.z] },
      ],
      from,
    );
    if (!tasks) return;
    p.todo = tasks;
    give(b, p.todo.shift()!);
  });
}

const far = (t: Post, from: Spot) => Math.hypot(t.h.x - from.x, t.h.z - from.z);
/** A dry spot by the water not far from a house */
function shoreBy(h: House): Pt | null {
  for (let d = 2; d < 20; d += 1)
    for (let k = 0; k < 12; k++) {
      const a = k * 0.5236 + hash(h.s, 6),
        x = h.x + Math.cos(a) * d,
        z = h.z + Math.sin(a) * d;
      if (depth(x, z) > -0.05 || depth(x, z) < -0.5 || housesBy(x, z).some((o) => outside(o, x, z) < 0.3)) continue;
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

/** People, whether they live here or are on a visit */
const known = (b: Being) => people.has(b.id) || b.id[0] === 'v' || b.look === 'priest';
const met = new Map<string, number>();
let clock = 0,
  due = 0;
/** Not sitting down or in the middle of something */
const free = (b: Being) =>
  !people.get(b.id)?.feast &&
  !b.pose &&
  b.act !== 'dance' &&
  b.act !== 'roll' &&
  (b.route.length > 0 || b.act === 'stand' || b.act === 'talk');
const speak = (b: Being, what: Say, time = 1.8) => void (b.say = { what, time });
/** People who come across one another stop for a chat, and riders stop to let others step aside */
/** The last market that they know of */
let heard = 0;
export function meet(all: Being[], dt: number) {
  clock += dt;
  planning = 0;
  flee(all);
  part(all);
  turnIn(all);
  if (market.until > heard) {
    heard = market.until;
    // a call from the street brings those who are at home to the door
    for (const b of all)
      if (known(b) && b.inside && !b.route.length && !b.hold && !night() && r() < 0.7)
        b.time = Math.min(b.time, 0.5 + r() * 5);
  }
  if ((due -= dt) > 0) return;
  due = 0.25;
  // whoever has washing out does not stay on a visit when it rains
  if (run.rain)
    for (const b of all) {
      const p = people.get(b.id);
      if (p && !p.child && b.inside && !b.route.length && b.time > 4 && mustTakeIn(p.home.h!.s) && !atDoor(b))
        b.time = 1 + r() * 3;
    }
  if (met.size > 400) for (const [k, until] of met) if (until < clock) met.delete(k);
  const abroad = all.filter((b) => known(b) && !b.level && out(b));
  abroad.forEach((b, i) => {
    if (!b.halt && !b.say && !b.route.length && (b.act === 'sit' || b.act === 'talk') && r() < 0.1)
      speak(b, b.act === 'talk' || r() < 0.4 ? 'chat' : r() < 0.7 ? 'tune' : 'heart', 1.8);
    if (b.act === 'strum' && !b.say && r() < 0.18) speak(b, 'tune', 2.2);
    if (b.halt?.act === 'talk' && !b.say && r() < 0.25)
      speak(b, r() < 0.8 ? 'chat' : r() < 0.5 ? 'heart' : 'tune', 1.4);
    for (let j = i + 1; j < abroad.length; j++) {
      const o = abroad[j]!,
        d = Math.hypot(b.x - o.x, b.z - o.z);
      if (d > 2.8 || b.halt || o.halt || !free(b) || !free(o)) continue;
      // not in the doorway
      if (d <= 1.25 && (doorAt(b) || doorAt(o))) continue;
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
        speak(rider, 'tune', 2.2);
        // aside, off the path
        const e = Math.cos(rider.a) * (other.x - rider.x) - Math.sin(rider.a) * (other.z - rider.z) > 0 ? 1 : -1,
          aside: Pt = [other.x + Math.cos(rider.a) * e * 0.9, other.z - Math.sin(rider.a) * e * 0.9];
        if (clear([other.x, other.z], aside)) {
          other.route.unshift(aside);
        } else other.halt = { time: 2, act: 'stand', face: [rider.x, rider.z] };
        continue;
      }
      if (d > 1.25 || clock < Math.max(met.get(b.id) ?? 0, met.get(o.id) ?? 0)) continue;
      met.set(pair, clock + 45);
      if (r() > 0.55 || b.act === 'work' || o.act === 'work') continue;
      const time = 3 + r() * 5;
      // enough talk for now, there are things to do
      for (const w of [b, o]) met.set(w.id, clock + time + 20 + r() * 25);
      b.halt = { time, act: 'talk', face: [o.x, o.z] };
      o.halt = { time, act: 'talk', face: [b.x, b.z] };
      speak(b, 'chat');
    }
  });
}
/** Those who have had enough of it take what they can carry, and are not seen again */
function part(all: Being[]) {
  if (!homes.some((h) => leaves(h.s))) return;
  for (const b of all) {
    const p = people.get(b.id);
    if (!p || p.parting || !leaves(p.home.h!.s)) continue;
    p.parting = true;
    if (p.drive || p.team || p.feast || b.look === 'rider' || (b.pose && out(b))) continue;
    const to = edge(p.home),
      from = b.inside ? p.home : spot(b.x, b.z, 26),
      way = to && route(from, to);
    if (!way) continue;
    if (p.idling) leave(b);
    p.idling = false;
    relieve(b, p);
    delete p.game;
    p.todo = [{ act: 'stand', time: 90 }];
    give(b, { route: way, pace: p.child ? 1.2 : 1.05, kit: p.child ? undefined : 'basket', look: p.self });
  }
}
/** A tap: whoever is there waves back */
export function greet(all: Being[], x: number, z: number) {
  let best = 1.3,
    who: Being | null = null;
  for (const b of all) {
    const d = Math.hypot(b.x - x, b.z - z);
    if (known(b) && out(b) && d < best) [best, who] = [d, b];
  }
  if (!who) return false;
  who.halt = { time: 2, act: 'wave', face: [x, z] };
  speak(who, who.look === 'rider' ? 'cross' : r() < 0.5 ? 'heart' : 'tune', 2);
  return true;
}
