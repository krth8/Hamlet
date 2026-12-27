import { clamp, pick } from '../core/math';
import { outside } from '../core/terrain';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { plans } from '../generators/build';
import { doors, floorAt, footOf, housesBy, net, route, spot, wet, type Spot } from '../world/roads';
import { run, touch } from '../state';
import { being, give, type Being, type Look, type Pose, type Task } from './being';
import { CLOTH, HEADS, SKIN } from './dress';
import type { Good } from '../core/catalog';
import { SHAFTS } from '../core/holdings';
import { market, realm, stores, trips, type Store, type Trip } from './goods';
import { corners, hitch } from './people';
import { origin, way } from './visitors';

/**
 * Merchants with a horse and cart. They come along the roads from somewhere else with what nobody here makes, take what
 * is made from one place to where it is wanted, sell the rest in the middle of the village, and leave again. The carts of
 * the carters in the village are the same, but they belong there: see `drive` and life/trades.
 */
/** at a time, and up to twice as many where a lot is made and sold */
const MOST = touch ? 1 : 2,
  PACE = 1.55,
  /** a carter has more to do in a day than a merchant */
  TROT = 2.1,
  /** from the middle of the horse to the axle */
  BEHIND = SHAFTS,
  WHEEL = 0.31,
  LOADS: Record<Good, [Look, string]> = {
    hides: ['crates', '#c98a55'],
    leather: ['crates', '#9a5a38'],
    shoes: ['crates', '#7a4a34'],
    clothes: ['crates', '#6f98ab'],
    wax: ['wheels', '#e9c45c'],
    candles: ['crates', '#f8efd2'],
    glass: ['crates', '#7fb8b0'],
    grain: ['sacks', '#d8b45f'],
    flour: ['sacks', '#f0e8d6'],
    wool: ['sacks', '#fbf6ea'],
    bread: ['crates', '#d79a50'],
    fish: ['crates', '#8fb3c6'],
    cloth: ['crates', '#a985b5'],
    pots: ['crates', '#c07a5f'],
    chests: ['crates', '#8d6a48'],
    wood: ['logs', '#9a7350'],
    stone: ['blocks', '#cfc4ad'],
    cheese: ['wheels', '#f0c558'],
    eggs: ['crates', '#f6ecd9'],
    fruit: ['crates', '#c4554a'],
    greens: ['crates', '#7f9d4b'],
    herbs: ['crates', '#a99bc9'],
    meat: ['crates', '#a8584c'],
    ore: ['blocks', '#96604a'],
    charcoal: ['sacks', '#4b4542'],
    iron: ['blocks', '#8b929b'],
    tools: ['crates', '#707a86'],
    beer: ['kegs', '#a86b2e'],
    hops: ['sacks', '#9db56a'],
    malt: ['sacks', '#c08a4a'],
    honey: ['kegs', '#e8b23c'],
    grapes: ['crates', '#7a4a78'],
    wine: ['kegs', '#8c3f52'],
    milk: ['kegs', '#dfe6e4'],
    clay: ['blocks', '#c07a4e'],
    barrels: ['kegs', '#a5764a'],
    planks: ['logs', '#d8b27c'],
  },
  r = Math.random;
interface Stop {
  /** where the cart waits */
  by: Spot;
  at?: Store;
  take?: Good;
  leave?: Good;
  /** a new home that somebody's things are brought to */
  home?: number;
}
interface Cart {
  horse: Being;
  body: Being;
  load: Being;
  man: Being;
  from: Spot;
  stops: Stop[];
  todo: Task[];
  carrying: Good | null;
  state: 'drives' | 'stands' | 'leaves';
  /** direction the cart points in */
  a: number;
  /** with somebody's things, and not to trade */
  hired?: boolean;
  /** for one from the village: its driver works at the carter's, and goes on with that when they are back or lose it */
  done?: (home: boolean) => void;
}
let carts: Cart[] = [],
  fresh: Being[] = [],
  due = 25,
  count = 0;

/** Where a road leads out of the village, or else just out of sight */
export function edge(to: Spot): Spot | null {
  const ends = st.paths
    .flatMap((f) => [f.p[0]!, f.p[f.p.length - 1]!])
    .filter(([x, z]) => !wet(x, z) && !st.houses.some((h) => outside(h, x, z) < 5))
    .map(([x, z]) => ({ x, z, far: Math.hypot(x - to.x, z - to.z) }))
    .filter((e) => e.far > 14 && e.far < 75)
    .sort(() => r() - 0.5);
  for (const e of ends.slice(0, 4)) {
    const s = spot(e.x, e.z);
    if (route(s, to, true) && route(to, s, true)) return s;
  }
  for (let i = 0; i < 2; i++) {
    const s = origin(to);
    if (s && route(s, to, true) && route(to, s, true)) return s;
  }
  return null;
}
/** What needs doing now, out of what is on its way in life/goods: something to bring, then things to take around */
function plan(): Stop[] {
  const stops: Stop[] = [],
    at = new Map<Store, Spot | null>(),
    by = (s?: Store) => {
      if (!s) return null;
      if (!at.has(s)) at.set(s, hitch(s.way));
      return at.get(s) ?? null;
    },
    waits = trips.filter((t) => !t.shown && t.left > t.long * 0.3);
  let brought: Good | null = null;
  for (const t of waits) {
    if (stops.length > 2) break;
    // only one kind at a time from far away
    const to = t.kind === 'import' && (!brought || brought === t.g) && by(t.to);
    if (!to) continue;
    brought = t.g;
    t.shown = true;
    stops.push({ by: to, at: t.to, leave: t.g });
  }
  for (const t of waits) {
    if (stops.length > 4) break;
    // what is close by is carried, and in life they do the rest themselves as well
    if (
      t.kind !== 'haul' ||
      t.by ||
      realm.mode === 'life' ||
      Math.hypot(t.from!.h.x - t.to!.h.x, t.from!.h.z - t.to!.h.z) < 35
    )
      continue;
    const [get, to] = [by(t.from), by(t.to)];
    if (!get || !to || net(get) !== net(to)) continue;
    t.shown = true;
    stops.push({ by: get, at: t.from, take: t.g }, { by: to, at: t.to, leave: t.g });
  }
  // what is sold elsewhere stays on the cart, so there is nothing after that
  const away = waits.find((t) => t.kind === 'export'),
    pile = by(away?.from);
  if (away && pile) {
    away.shown = true;
    return [...stops, { by: pile, at: away.from, take: away.g }];
  }
  // the first ones are where the road comes in; then something for everybody
  if (market.until < run.time && !run.rain) {
    const c = corners.length ? pick(corners, r) : pick(doors, r),
      to = c && hitch(c);
    if (to) stops.push({ by: to });
  }
  return stops;
}
/** Somebody sets out. False when nobody is there to sell to, there is nothing to do, or no road a cart can use. */
export function setOut(): boolean {
  if (!doors.length) return false;
  const stops = plan(),
    from = stops[0] && edge(stops[0].by);
  if (!from) return false;
  send(stops, from, route(from, stops[0]!.by, true)!, PACE);
  return true;
}
/** What a family owns, on a cart that goes ahead of them to their new home */
export function bring(house: number, from: Spot, pace: number): boolean {
  const home = doors.find((d) => d.h?.s === house),
    by = home && hitch(home),
    way = by && route(from, by, true);
  if (!by || !way?.length || carts.filter((c) => c.hired).length >= MOST) return false;
  send([{ by, home: house, leave: 'chests' }], from, way, pace).hired = true;
  return true;
}
/** Somebody who works at the carter's takes the cart that points this way out for this, and comes back with it */
export function drive(man: Being, at: Pt, a: number, t: Trip, done: (home: boolean) => void): boolean {
  const from = spot(...at, 30),
    [get, to] = [hitch(t.from!.way), hitch(t.to!.way)],
    first = get && route(from, get, true);
  if (!first?.length || !to || !route(get!, to, true) || !route(to, from, true)) return false;
  const stops: Stop[] = [
    { by: get!, at: t.from, take: t.g },
    { by: to, at: t.to, leave: t.g },
  ];
  send(stops, from, first, TROT, { man, a, done });
  return true;
}
function send(
  stops: Stop[],
  from: Spot,
  first: Pt[],
  pace: number,
  own?: { man: Being; a: number; done: (home: boolean) => void },
): Cart {
  const a = own?.a ?? Math.atan2(first[0]![0] - from.x, first[0]![1] - from.z),
    id = 'z' + ++count,
    make = (part: string, look: Look, next: Being['next'], tints: Being['tints'] = ['#fff', '#fff', '#fff']) =>
      being({ id: id + part, look, s: count * 31 + 7, x: from.x, z: from.z, a, size: 1, tints, next }),
    c = { from, stops, todo: [], state: 'drives', a, done: own?.done } as unknown as Cart,
    /** a place on the cart: so far forward, and so high */
    on = (ahead: number, high: number, tilts: boolean): Pose => {
      return () => {
        const [x, z] = axle(c),
          y = footOf(c, x, z),
          pitch = -Math.atan2(floorAt(c.horse.x, c.horse.z, y) - y, BEHIND);
        return {
          x: x + Math.sin(c.a) * ahead,
          y: y + high - Math.sin(pitch) * ahead,
          z: z + Math.cos(c.a) * ahead,
          pitch: tilts ? pitch : 0,
          a: c.a,
        };
      };
    },
    idle = (): Task => ({ time: Infinity });
  c.horse = make('h', 'horse', () => pull(c));
  c.horse.turn = 1.5;
  c.body = Object.assign(make('c', 'cart', idle), { pose: on(0, 0, true), time: Infinity });
  c.load = Object.assign(make('l', 'sacks', idle), { pose: on(0, 0, true), time: Infinity });
  const work = () => serve(c, on(0.42, 0.36, false));
  if (own) own.man.next = work;
  c.man = own?.man ?? make('m', 'merchant', work, [pick(CLOTH, r), pick(HEADS, r), pick(SKIN, r)]);
  // it comes with whatever it is to leave first
  carry(c, stops[0]!.leave ?? (stops[0]!.take ? null : pick(['cloth', 'pots', 'fish'], r)));
  give(c.horse, { route: first, pace });
  give(c.man, { pose: on(0.42, 0.36, false), act: 'sit', hold: () => c.state === 'drives' });
  follow(c);
  carts.push(c);
  fresh.push(...parts(c));
  return c;
}
const parts = (c: Cart) => [c.horse, c.body, c.load, ...(c.done ? [] : [c.man])],
  /** The cart is out of sight, and whoever drove it is not when they live here */
  end = (c: Cart, home: boolean) => {
    for (const b of parts(c)) b.leaving = true;
    if (!c.man.leaving) c.done?.(home);
  },
  axle = (c: Cart): Pt => [c.horse.x - Math.sin(c.a) * BEHIND, c.horse.z - Math.cos(c.a) * BEHIND];
function follow(c: Cart) {
  const [x, z] = axle(c);
  for (const b of [c.body, c.load, c.man]) if (b !== c.man || b.pose) Object.assign(b, { x, z, a: c.a });
}
function carry(c: Cart, g: Good | null) {
  c.carrying = g;
  c.load.inside = !g;
  if (!g) return;
  const [look, tint] = LOADS[g];
  Object.assign(c.load, { look, tints: [tint, tint, tint] });
}
/** The horse has come to the end of its way, or has stood long enough */
function pull(c: Cart): Task {
  if (c.state === 'leaves') {
    end(c, true);
    return { time: 9 };
  }
  if (c.state === 'drives') {
    c.state = 'stands';
    return { act: 'eat', hold: () => c.state === 'stands' };
  }
  return { act: 'eat', time: 0.2, hold: () => c.state === 'stands' };
}
/** On to the next place there is a way to, and in the end home */
function onward(c: Cart): Pt[] | null {
  const here = spot(c.horse.x, c.horse.z);
  while (c.stops.length) {
    const s = c.stops[0]!,
      w = (!s.leave || s.leave === c.carrying || c.stops.length > 1) && route(here, s.by, true);
    if (w && (!s.leave || s.leave === c.carrying)) return w;
    c.stops.shift();
  }
  c.state = 'leaves';
  return route(here, c.from, true);
}
/** What the one with the cart does: down from the seat, in to those who live there, and back up */
function serve(c: Cart, seat: Pose): Task {
  const { man } = c,
    t = c.todo.shift();
  if (t) return t;
  if (c.state !== 'stands') return { pose: seat, act: 'sit', time: 0.3 };
  const s = c.stops[0],
    [x, z] = axle(c),
    beside = [1, -1]
      .map((e): Pt => [x + Math.cos(c.a) * e * 0.85, z - Math.sin(c.a) * e * 0.85])
      .find((q) => !wet(...q) && !housesBy(...q).some((h) => outside(h, ...q) < 0.25));
  const leave = (): Task => {
    c.stops.shift();
    const go = onward(c);
    c.state = c.state === 'leaves' ? 'leaves' : 'drives';
    if (go) give(c.horse, { route: go, pace: c.done ? TROT : PACE });
    else end(c, false);
    return { pose: seat, act: 'sit', time: 0.3 };
  };
  if (!s || man.pose === undefined || !beside) return leave();
  if (!s.at && s.home === undefined) {
    // open for business, and what is for sale comes out
    if (!c.carrying) carry(c, pick(['cloth', 'pots', 'fish', 'bread'], r));
    const time = 26 + r() * 14;
    Object.assign(market, { way: spot(...beside), at: beside, until: run.time + time - 6 });
    c.todo = [
      { act: 'wave', time: 2.5 },
      { act: 'stand', time: time * 0.4 },
      { act: 'cheer', time: 2 },
      { act: 'stand', time: time * 0.6 },
    ];
    return { from: beside, act: 'stand', time: 1 };
  }
  const to = s.at?.way ?? doors.find((d) => d.h?.s === s.home);
  if (!to) return leave();
  const by = spot(...beside),
    there = way(by, to),
    back = way(to, by);
  if (!there || !back) {
    // near enough to hand it over from here
    c.todo = [{ act: 'talk', time: 4 }];
    trade(c, s);
    return { from: beside, act: 'pick', kit: 'basket', time: 3, face: [x, z] };
  }
  const full = 'basket' as const,
    face = s.at?.keeper ?? to.into ?? [to.x, to.z],
    done = (): boolean => (trade(c, s), false);
  c.todo = [
    { route: there, pace: 1.1, kit: s.leave && full, act: 'talk', time: 4 + r() * 3, face },
    { act: 'bow', time: 1.4, face, hold: s.take ? undefined : done },
    {
      route: back,
      pace: 1.1,
      kit: s.take && full,
      act: 'pick',
      time: 2,
      face: [x, z],
      hold: s.take ? done : undefined,
    },
  ];
  return { from: beside, act: 'pick', kit: s.leave && full, time: 2, face: [x, z] };
}
/** Only what is seen of it: how much there is where is in life/goods */
function trade(c: Cart, s: Stop) {
  if (s.leave) carry(c, c.stops[1]?.leave === s.leave ? s.leave : null);
  else if (s.take) carry(c, s.take);
}

/** Those on the road now. Where something was built in their way, they are gone. */
export function keepCarts(): Being[] {
  fresh = [];
  const goes = (c: Cart) => {
    // nobody is left to come to
    if (c.horse.leaving || !doors.length) return false;
    for (const s of c.stops) if (s.at) s.at = stores.find((o) => o.h.s === s.at!.h.s && o.use === s.at!.use);
    const blocked = [[c.horse.x, c.horse.z] as Pt, ...c.horse.route].some(
      ([x, z]) => wet(x, z) || housesBy(x, z).some((h) => !plans.get(h.s)?.pass && outside(h, x, z) < -0.35),
    );
    // a place that is not there any more
    if (c.stops.some((s) => (s.take || s.leave) && !s.at && s.home === undefined) || blocked) return false;
    c.stops = c.stops.map((s) => ({ ...s, by: spot(s.by.x, s.by.z) }));
    c.from = spot(c.from.x, c.from.z, c.done && 30);
    return true;
  };
  carts = carts.filter((c) => {
    if (goes(c)) return true;
    if (!c.horse.leaving) end(c, false);
    return false;
  });
  return carts.flatMap(parts);
}
export function forgetCarts() {
  carts = [];
  fresh = [];
  due = 25;
}
export function stepCarts(all: Being[], dt: number) {
  // with nobody to drive it, it is not there either
  for (const c of carts) if (c.man.leaving && !c.horse.leaving) end(c, false);
  carts = carts.filter((c) => !c.horse.leaving);
  for (const c of carts) {
    // the cart follows where it is pulled, and is never folded up against the horse
    const { horse, body } = c,
      turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    c.a += turn(horse.a - c.a) * Math.min(1, (horse.v * dt) / BEHIND);
    c.a = horse.a - clamp(turn(horse.a - c.a), -0.95, 0.95);
    body.step += (horse.v * dt) / WHEEL;
    follow(c);
  }
  if ((due -= dt) <= 0) {
    due = 12;
    if (
      carts.filter((c) => !c.hired && !c.done).length < Math.min(MOST * 2, MOST + Math.floor(stores.length / 8)) &&
      run.light !== 2 &&
      !run.rain &&
      setOut()
    )
      due = (45 + r() * 60) * (0.5 + 9 / (2 + stores.length));
  }
  if (fresh.length) all.push(...fresh);
  fresh = [];
}
