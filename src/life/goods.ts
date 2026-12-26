import {
  BASIC,
  BASICS,
  CHEAP,
  DEAR,
  DRUNK,
  EACH,
  NEAR,
  NEED,
  NEEDED,
  PUBLIC,
  SERVES,
  SORTS,
  START,
  UPKEEP,
  WAGE,
  amuses,
  costOf,
  price,
  strides,
  taxed,
  wellBeing,
  type Much,
  type Basic,
  type Mode,
  type Need,
} from '../core/needs';
import { CATALOG, kindOf, idOf, type Good } from '../core/catalog';
import { hash } from '../core/math';
import { HARBOUR, STOREHOUSE } from '../core/trades';
import type { House, Pt } from '../core/types';
import { INN } from '../core/uses';
import { DAY, dayMode } from '../clock';
import { run } from '../state';
import { joined, type Spot } from '../world/roads';
import { BENDS, away, onFoot } from './ways';
import { yearMode } from '../weather';

/**
 * The books of a village: what is in store, who works where, what is on its way, what every household has and how they
 * are. It is the only place where any of that changes. It goes by itself, once a second, and never asks who happens to be
 * out walking: those who are seen with a basket or a cart (life/people, life/trades and life/carts) show what is written
 * here, and if nobody can be seen to do it, it is done all the same. There is no chance in it either, so the same village
 * always comes to the same, here or on a server.
 */
/** seconds to make one, for a place as large as they usually are */
const MAKING = 22,
  /** how much there is room for of each, and at a storehouse */
  ROOM = 24,
  STOCK = 60,
  /** what one person carries, and what comes on a cart */
  LOAD = 6,
  CARGO = 8,
  /** what a cart of the village takes, how fast it goes, and seconds to get it ready */
  CARTFUL = 12,
  DRIVE = 2,
  READY = 10,
  /** and what somebody can stand to carry when it is far and there is no cart */
  ARMFUL = 3,
  /** seconds for a metre there, along roads that are never quite straight */
  STRIDE = 1.1,
  /** when the time of day stands still, everybody works as much as they do in a whole day all the same */
  EVEN = 0.62,
  /** and where winter is for good, something grows under glass */
  GLASS = 0.35,
  /** seconds from when a home is ready until somebody has come to live there, and at most so many more */
  COMES = 45,
  /** days that a full pantry lasts */
  LASTS = 2;

/** Further than this, as the crow flies, is for a cart, and nothing that anybody just goes over with */
export const AFAR = 45;

export interface Store {
  /** whose it is, and where */
  h: Pick<House, 's' | 'x' | 'z'>;
  /** its number in core/catalog */
  use: number;
  /** how much faster than a small one it works */
  much?: number;
  way: Spot;
  /** whoever works there, when they are out */
  keeper?: Pt;
  /** the pasture its goods come from, or the land they grow on */
  herd?: number;
  lands?: number[];
  /** how many are needed there, and how many there are */
  jobs?: number;
  staff?: number;
  /** guests who are served there */
  seats?: number;
  /** carts that stand there, for a carter */
  carts?: number;
}
/** Those who live in one house, or in the hut where they work */
export interface Home {
  s: number;
  x: number;
  z: number;
  way: Spot;
  adults: number;
  kids: number;
  /** where they work. They stay whatever happens, or nothing would be done there. */
  hut?: boolean;
  /** where they work, when that is not at home */
  work?: { x: number; z: number }[];
}
export interface Life {
  pantry: Record<Basic, number>;
  met: Partial<Record<Need, number>>;
  /** from 0 to 1, how much it means to them to get about */
  far: number;
  /** from 0 to 1, how they are */
  well: number;
  /** when each sort of food was last brought home */
  had: Partial<Record<Good, number>>;
  /** seconds they have had enough of it, and until they are out of the village */
  low: number;
  going: number;
  gone: boolean;
  /** seconds until those who are to live there have come, while they are still on their way */
  due?: number;
  /** what they brought has yet to be put away */
  fresh?: boolean;
}
/** Something on its way. What it is taken from has given it up already, and it is there when `left` is zero. */
export interface Trip {
  id: number;
  kind: 'haul' | 'shop' | 'import' | 'export';
  g: Good;
  n: number;
  from?: Store;
  to?: Store;
  home?: Home;
  /** seconds, of all that it takes */
  left: number;
  long: number;
  /** the carter who drives it */
  by?: Store;
  /** a long way on foot, since there was no cart for it */
  slow?: boolean;
  /** somebody is seen to carry it */
  shown?: boolean;
}

export const realm: { mode: Mode; purse: number; tax: number } = { mode: 'cosy', purse: START, tax: 0.1 };
export let stores: Store[] = [],
  homes: Home[] = [],
  trips: Trip[] = [],
  /** a new number each time somebody has moved in or out */
  moved = 0,
  /** how many grown-ups have no work */
  idle = 0;
interface Service {
  id: number;
  x: number;
  z: number;
  much: number;
  /** whose it is, how many are needed there, and how many there are, where that is not taken for granted */
  s?: number;
  jobs?: number;
  staff?: number;
  /** for a pub: how many guests there is room for */
  seats?: number;
}
let services: Service[] = [],
  clock = 0,
  rest = 0,
  count = 0,
  /** the last time that anybody moved */
  last = 0,
  /** whether it is known who lives here, or that has yet to be found out */
  settled = false;
/** Carts of the village on the road: whose they are, and seconds until they are back */
let rounds: { by: number; left: number }[] = [],
  /** what was sent so far that it takes a cart in about the last half day, and how much of it went by one */
  loads = { all: 0, carted: 0 };
const stock = new Map<string, number>(),
  /** seconds each has been empty */
  dry = new Map<string, number>(),
  /** and how much of the last ten minutes of work it has been so, from 0 to 1, for what somebody makes something of */
  scant = new Map<string, number>(),
  lives = new Map<number, Life>(),
  key = (s: Store, g: Good) => s.h.s + g;

export const has = (s: Store, g: Good) => stock.get(key(s, g)) ?? 0;
/** Something here keeps running out, even if there happens to be a little of it right now */
export const runsOut = (s: Store, g: Good) => (scant.get(key(s, g)) ?? 0) > 0.25;
export const makes = (s: Store): Good | undefined => kindOf(s.use)?.good;
/** That, and what comes with it by itself */
export function gives(s: Store): Good[] {
  const { good, also } = kindOf(s.use) ?? {};
  return [...(good ? [good] : []), ...(also ? [also] : [])];
}
/** All that somebody here makes */
let made = new Set<Good>();
const isStore = (s: Store) => s.use === idOf(STOREHOUSE);
export function wants(s: Store): Good[] {
  // a storehouse takes whatever is made here
  if (isStore(s)) return [...made];
  const o = kindOf(s.use);
  return [...(o?.of ?? []), ...(o?.uses ?? []), ...(o?.more ?? []).filter((g) => made.has(g))];
}
export const room = (s: Store) => Math.round((isStore(s) ? STOCK : ROOM) * (s.much ?? 1));
export const add = (s: Store, g: Good, n: number) =>
  void stock.set(key(s, g), Math.max(0, Math.min(room(s), has(s, g) + n)));
export const lifeOf = (house: number) => lives.get(house);
/** Whether those who live there have left. In a cosy village nobody ever does. */
export const left = (house: number) => realm.mode === 'life' && !!lives.get(house)?.gone;
/** Seconds until a new family is there, and zero when nobody is on the way */
export const dueIn = (house: number) => lives.get(house)?.due ?? 0;
/** Nobody lives there now, either because they have left or because they have yet to come */
export const empty = (house: number) => left(house) || dueIn(house) > 0;
export const leaves = (house: number) => realm.mode === 'life' && (lives.get(house)?.going ?? 0) > 0;
/** Where there is work to do besides the stores: at a school, say */
export const posts = () => services.filter((o) => o.jobs);
/** Which sorts of buildings there are */
export const present = () => services.map((o) => o.id);
export const people = () => homes.reduce((n, h) => n + (empty(h.s) ? 0 : h.adults + h.kids), 0);
/** How all of them are */
export function mood(): number {
  let n = 0,
    sum = 0;
  for (const h of homes) {
    if (empty(h.s)) continue;
    n += h.adults + h.kids;
    sum += (h.adults + h.kids) * (lives.get(h.s)?.well ?? 1);
  }
  return n ? sum / n : 1;
}

/* ---- who and what there is ---- */
/** Who there is now. What they had in store they keep, and so does what is on its way if both ends of it are there. */
export function open(l: Store[]) {
  const old = stores;
  stores = l;
  made = new Set(l.flatMap(gives));
  // there is always a little to begin with
  for (const s of l) for (const g of gives(s)) if (!stock.has(key(s, g))) add(s, g, 2);
  const now = (s?: Store) => s && l.find((o) => o.h.s === s.h.s && o.use === s.use);
  if (!old.length) return;
  trips = trips.filter((t) => {
    if ((t.from && !now(t.from)) || (t.to && !now(t.to))) return false;
    [t.from, t.to, t.by] = [now(t.from), now(t.to), now(t.by)];
    return true;
  });
}
/** Homes there are now. To a village that is there already, those who are to live in a new one come from elsewhere. */
export function expect(houses: number[]) {
  if (!settled) return;
  for (const s of houses) if (!lives.has(s)) lives.set(s, newcomers({ s, adults: 1, kids: 0 }, true));
}
export function openHomes(l: Home[], all: typeof services, free = 0) {
  homes = l;
  idle = free;
  services = all;
  for (const h of l) {
    if (!lives.has(h.s)) lives.set(h.s, newcomers(h, false));
    const o = lives.get(h.s)!;
    if (!o.fresh || !size(h)) continue;
    delete o.fresh;
    o.pantry = full(h);
  }
  settled = true;
  trips = trips.filter((t) => {
    if (!t.home) return true;
    t.home = l.find((h) => h.s === t.home!.s);
    return !!t.home;
  });
  near.clear();
  for (const h of l) tread(h);
}
/** What is within reach of each home. It only changes when something is built. */
const near = new Map<number, typeof services>();
const within = (h: Home) => {
  let l = near.get(h.s);
  if (!l) near.set(h.s, (l = services.filter((o) => away(o, h) < NEAR * BENDS)));
  return l;
};
/** How far those who live there have to go: to work, and to the closest of each thing they need */
function tread(h: Home) {
  const l = lives.get(h.s)!,
    closest = (is: (id: number) => boolean) => {
      const all = services.filter((o) => is(o.id)).sort((a, b) => away(a, h) - away(b, h));
      return all.slice(0, 1);
    },
    to = [
      ...(h.work ?? []),
      ...closest((id) => SELLS.has(id)),
      ...closest(amuses),
      ...(h.kids ? closest((id) => !!SERVES.learning![id]) : []),
      ...closest((id) => !!SERVES.health![id]),
    ],
    { much, met } = strides(to.map((o) => ({ walk: onFoot(o, h), with: away(o, h) })));
  l.far = h.hut ? 0 : much;
  l.met.travel = met;
}
const SELLS = new Set(CATALOG.filter((o) => o.branch === 'serve' && (o.uses?.length ?? 0) > 1).map((o) => o.id));
const size = (h: Pick<Home, 'adults' | 'kids'>) => h.adults + h.kids,
  shelf = (h: Pick<Home, 'adults' | 'kids'>, b: Basic) => Math.max(1, BASICS[b].day * size(h) * LASTS);
const full = (h: Pick<Home, 'adults' | 'kids'>) =>
  Object.fromEntries(BASIC.map((b) => [b, shelf(h, b)])) as Record<Basic, number>;
/** They bring something with them, and may have some way to go before they are here */
const newcomers = (h: Pick<Home, 's' | 'adults' | 'kids'>, afar: boolean): Life => ({
  ...(afar && { due: Math.round(COMES * (1 + hash(h.s, count) * 0.6)), fresh: true }),
  pantry: full(h),
  met: {},
  far: 0,
  well: 0.7,
  had: {},
  low: 0,
  going: 0,
  gone: false,
});
export function forgetGoods() {
  stores = [];
  made = new Set();
  homes = [];
  trips = [];
  rounds = [];
  loads = { all: 0, carted: 0 };
  services = [];
  clock = rest = count = last = 0;
  settled = false;
  stock.clear();
  dry.clear();
  scant.clear();
  lives.clear();
  near.clear();
  market.until = 0;
}
export type Books = {
  purse: number;
  tax: number;
  stock: [string, number][];
  lives: [number, Pick<Life, 'pantry' | 'well' | 'low' | 'gone' | 'due' | 'fresh'>][];
};
const round = (n: number) => Math.round(n * 100) / 100;
/** Only of what is still there, and nothing before that is known */
export function packGoods(): Books | null {
  if (!settled) return null;
  const here = new Set(stores.map((s) => String(s.h.s))),
    kept = new Set(homes.map((h) => h.s));
  return {
    purse: round(realm.purse),
    tax: realm.tax,
    stock: [...stock].filter(([k]) => here.has(/^-?[\d.]+/.exec(k)![0])).map(([k, n]) => [k, round(n)]),
    lives: [...lives]
      .filter(([s]) => kept.has(s))
      .map(([s, { pantry, well, low, gone, due, fresh }]) => [
        s,
        {
          pantry: Object.fromEntries(BASIC.map((b) => [b, round(pantry[b])])) as Record<Basic, number>,
          well: round(well),
          low: Math.round(low),
          gone,
          ...(due && { due }),
          ...(fresh && { fresh }),
        },
      ]),
  };
}
export function unpackGoods(mode: Mode, o?: Books | null) {
  forgetGoods();
  Object.assign(realm, { mode, purse: o?.purse ?? START, tax: o?.tax ?? 0.1 });
  for (const [k, n] of o?.stock ?? []) stock.set(k, n);
  for (const [s, l] of o?.lives ?? []) lives.set(s, { met: {}, had: {}, far: 0, going: 0, ...l });
}

/** The same village played in the other way from now on. Nobody is on their way out from before. */
export function turnRealm(mode: Mode) {
  if (realm.mode === mode) return;
  realm.mode = mode;
  for (const l of lives.values()) Object.assign(l, { low: 0, going: 0, gone: false });
  last = clock;
  moved++;
}

/* ---- once a second ---- */
const held = () => dayMode() !== 'auto',
  /** how much is done now, of what can be done in a day's light */
  shift = () => (held() ? EVEN : run.light === 2 ? 0 : 1),
  about = () => held() || run.light !== 2,
  far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z),
  /** the same way as people do: along the roads, or over the grass when it is not far */
  reach = (a: Spot, b: Spot) => joined(a, b) || far(a, b) < 40,
  long = (a: Spot, b: Spot) => 8 + away(a, b) / STRIDE,
  /** Whether enough is on its way there: where it is used up while somebody walks, more than one has to be at it */
  underway = (to: Store, g: Good) => {
    const l = trips.filter((t) => t.to === to && t.g === g);
    if (!l.length) return false;
    if (!kindOf(to.use)?.of?.includes(g) || l.some((t) => t.slow || t.kind === 'import')) return true;
    const long = Math.max(...l.map((t) => t.long));
    return l.reduce((n, t) => n + t.n, 0) >= (long * (to.much ?? 1)) / MAKING;
  },
  coming = (to: Store | Home, what: readonly Good[]) =>
    trips.reduce((n, t) => n + ((t.to === to || t.home === to) && what.includes(t.g) ? t.n : 0), 0);
const send = (t: Omit<Trip, 'id' | 'left'>) => void trips.push({ ...t, id: ++count, left: t.long });

/** What is made, and what goes with it */
function make() {
  const all = shift();
  for (const s of stores) {
    const o = kindOf(s.use)!,
      of = o.of ?? [],
      uses = o.uses ?? [];
    for (const g of wants(s)) dry.set(key(s, g), has(s, g) < 0.2 ? (dry.get(key(s, g)) ?? 0) + 1 : 0);
    if (all > 0)
      for (const g of of) scant.set(key(s, g), toward(scant.get(key(s, g)) ?? 0, +(has(s, g) < 0.2), 600, 1));
    if (!o.good) {
      // those who sit down drink something, the more of them there is room for
      if (s.seats && s.staff && all > 0) for (const g of BASICS.drink.of) add(s, g, -(s.seats * DRUNK) / 2 / DAY);
      const n = (((UPKEEP[s.use] ?? 0) * (s.much ?? 1)) / DAY) * +(all > 0);
      if (n) for (const g of wants(s)) add(s, g, -n);
      continue;
    }
    const grows = o.grows && run.winter ? (yearMode() === 'auto' ? 0 : GLASS) : 1,
      hands = s.jobs ? (s.staff ?? 0) / s.jobs : 1,
      // without barrels, say, it goes slowly
      eased = uses.every((g) => has(s, g) > 0) ? 1 : 0.5,
      // and those who are miserable do not do much
      keen = realm.mode === 'life' ? 0.5 + 0.5 * Math.min(1, (lives.get(s.h.s)?.well ?? 1) / 0.5) : 1,
      most = (all * grows * hands * eased * keen * (s.much ?? 1)) / MAKING,
      n = Math.min(most, room(s) - has(s, o.good), ...of.map((g) => has(s, g)));
    if (o.also) add(s, o.also, most);
    if (n <= 0) continue;
    for (const g of of) add(s, g, -n);
    for (const g of uses) add(s, g, -n / 5);
    add(s, o.good, n);
  }
}
/** Whether something can be had there for a household */
const sells = (s: Store, g: Good) =>
    has(s, g) >= 1 &&
    (gives(s).includes(g) || isStore(s) || ((kindOf(s.use)?.branch === 'serve' || s.use === INN) && !UPKEEP[s.use])),
  /** as many metres further away: one goes to a shop, rather than to the baker, rather than out to the farm */
  detour = (s: Store) => {
    const by = kindOf(s.use)?.branch;
    return isStore(s) ? 90 : by === 'raw' ? 60 : by === 'craft' ? 15 : 0;
  };
/** Nobody wants the same again: so many metres further is as good, and less by and by. Wares are not bought every day.
 * And of what is new to them, they do not all begin with the same. */
const again = (b: Basic, since: number) => 45 * Math.max(0, 1 - since / (DAY * (b === 'wares' ? 6 : 1.5)));
const pays = (cost: number) => {
  if (realm.mode === 'cosy') return true;
  // something is kept for those who work for everybody
  if (realm.purse < cost + 25) return false;
  realm.purse -= cost;
  return true;
};
const harbours = () => stores.length && services.filter((o) => o.id === idOf(HARBOUR)).length;
/** How many carts a carter has somebody to drive, and how many of them are out */
export const cartsAt = (s: Store) => Math.min(s.carts ?? 0, s.staff ?? Infinity);
export const cartsOut = (s: Store) => rounds.filter((o) => o.by === s.h.s).length;
/** A cart that is free, the closest one, and how long it takes to get there with it and back again */
function cartFor(from: Store, to: Store): { by: Store; long: number; back: number } | null {
  let by: Store | undefined,
    best = Infinity;
  for (const s of stores) {
    if (!s.carts || !joined(s.way, from.way) || cartsAt(s) <= cartsOut(s)) continue;
    const d = far(s.way, from.way);
    if (d < best) [best, by] = [d, s];
  }
  if (!by) return null;
  // hungry horses are in no hurry
  const pace = wants(by).every((g) => has(by, g) > 0) ? DRIVE : DRIVE / 2,
    ride = (a: Store, b: Store) => onFoot(a.way, b.way) / pace;
  return { by, long: READY * 2 + ride(by, from) + ride(from, to), back: READY + ride(to, by) };
}
/** So much in half a day over long ways is as much as a village thinks about */
const BUSY = 100;
/**
 * Whether goods get from the one place to the other in time: how much it matters grows with the places that are far apart
 * and send each other something, and it is met as far as there are carts for it. In a cosy village there always are.
 */
export const deliveries = () =>
  realm.mode === 'cosy' || loads.all < 0.5
    ? { met: 1, much: 0 }
    : { met: loads.carted / loads.all, much: Math.min(1, loads.all / BUSY) };
/** How much the needs matter to a household that grow with how far it is to things */
export const muchOf = (l?: { far: number }) => ({ travel: l?.far ?? 0, deliveries: deliveries().much });
/** What somewhere waits for that is on its way on foot, when a cart would have been there long ago */
export const late = (s: Store, g?: Good) => trips.find((t) => t.slow && t.to === s && (!g || t.g === g))?.g;
/** From the one place to the other, the emptiest first. What nobody here has is ordered from far away. */
function haul() {
  if (!about()) return;
  const short = stores
      .flatMap((s) => {
        const o = kindOf(s.use);
        return wants(s).map((g) => {
          const have = has(s, g) + coming(s, [g]);
          // what others live by goes first, and what is only laid by goes last
          return { s, g, have, share: have / room(s) - (o?.of?.includes(g) ? 0.1 : 0) + (isStore(s) ? 1 : 0) };
        });
      })
      .filter((o) => o.have < room(o.s) * 0.6)
      .sort((a, b) => a.share - b.share),
    out = new Map<Store, number>();
  for (const t of trips) if (t.kind === 'haul') out.set(t.from!, (out.get(t.from!) ?? 0) + 1);
  let orders = trips.filter((t) => t.kind === 'import' && t.to).length;
  const most = 3 + Math.floor(stores.length / 6) + harbours() * 3;
  for (const { s, g, have } of short) {
    if (underway(s, g)) continue;
    let from: Store | undefined,
      best = Infinity,
      here = false;
    for (const q of stores) {
      const maker = gives(q).includes(g);
      if (q === s || !(maker || (isStore(q) && !isStore(s))) || !reach(q.way, s.way)) continue;
      here ||= maker;
      if (has(q, g) < (isStore(s) ? room(q) * 0.7 : 1) || (out.get(q) ?? 0) > 1 + (q.staff ?? 1)) continue;
      const d = far(q.way, s.way);
      if (d < best) [best, from] = [d, q];
    }
    if (from) {
      const cart = best > AFAR ? cartFor(from, s) : null,
        // in a cosy village somebody always comes by who can take it
        slow = best > AFAR && !cart && realm.mode === 'life';
      // one at a time from each place, and nobody goes that far only to lay something by, or while there is enough left and
      // a cart will soon be back
      if (
        slow &&
        (isStore(s) ||
          (have >= room(s) * 0.4 && stores.some((o) => cartsAt(o) && joined(o.way, from.way))) ||
          trips.some((t) => t.slow && t.from === from))
      )
        continue;
      const n = Math.min(cart ? CARTFUL : slow ? ARMFUL : LOAD, Math.floor(has(from, g)), Math.ceil(room(s) - have));
      // a cart does not go for next to nothing, unless somebody waits for it
      if (cart && n < 6 && have >= 1) continue;
      add(from, g, -n);
      out.set(from, (out.get(from) ?? 0) + 1);
      if (best > AFAR) {
        loads.all += n;
        if (cart) loads.carted += n;
      }
      if (cart) rounds.push({ by: cart.by.h.s, left: cart.long + cart.back });
      send({
        ...{ kind: 'haul', g, n, from, to: s },
        ...(cart
          ? { by: cart.by, long: cart.long }
          : { long: long(from.way, s.way) * (slow ? 2 : 1), ...(slow && { slow }) }),
      });
    } else if (!isStore(s) && orders < most && have < room(s) * 0.3) {
      // those who are supposed to make it get a while to do so
      if (here && (dry.get(key(s, g)) ?? 0) < 150) continue;
      if (!pays(price(g) * CARGO * (harbours() ? 1.3 : DEAR))) continue;
      orders++;
      send({ kind: 'import', g, n: CARGO, to: s, long: (harbours() ? 60 : 90) + hash(s.h.s, count) * 60 });
    }
  }
}
/** What there is more than enough of is sold elsewhere */
function sell() {
  if (!about() || trips.filter((t) => t.kind === 'export').length > 1 + harbours() * 2) return;
  const full = stores
    .filter((s) => !trips.some((t) => t.from === s))
    .flatMap((from) => gives(from).map((g) => ({ from, g })))
    .filter(({ from, g }) => has(from, g) > room(from) * 0.9)
    // not the same one each time
    .sort((a, b) => hash(a.from.h.s, clock) - hash(b.from.h.s, clock))[0];
  if (!full) return;
  add(full.from, full.g, -CARGO);
  send({ kind: 'export', ...full, n: CARGO, long: 90 });
}
/** Out for what there is little of at home */
function shop() {
  if (!about()) return;
  let peddled = trips.filter((t) => t.kind === 'import' && t.home).length;
  for (const h of homes) {
    if (empty(h.s) || !size(h)) continue;
    const l = lives.get(h.s)!;
    for (const b of BASIC) {
      const { of } = BASICS[b],
        all = shelf(h, b);
      if (l.pantry[b] >= all * 0.6 || trips.some((t) => t.home === h && of.includes(t.g))) continue;
      let from: Store | undefined,
        g: Good | undefined,
        best = Infinity;
      for (const s of stores)
        for (const [i, o] of of.entries()) {
          if (!sells(s, o) || !reach(s.way, h.way)) continue;
          // rather not the same as the last time
          const d = far(s.way, h.way) + detour(s) + again(b, clock - (l.had[o] ?? -Infinity)) + hash(h.s, i) * 8;
          if (d < best) [best, from, g] = [d, s, o];
        }
      const n = Math.min(LOAD, Math.ceil(all - l.pantry[b]));
      if (from && g) {
        const some = Math.min(n, Math.floor(has(from, g)));
        add(from, g, -some);
        l.had[g] = clock;
        send({ kind: 'shop', g, n: some, from, home: h, long: long(from.way, h.way) });
      } else if ((b === 'food' || b === 'heat') && l.pantry[b] < all * 0.25 && peddled < 6) {
        // a pedlar comes to the door
        const o = of[Math.floor(hash(h.s, count) * of.length)]!;
        if (!pays(price(o) * n * DEAR)) continue;
        peddled++;
        l.had[o] = clock;
        send({ kind: 'import', g: o, n, home: h, long: 80 + hash(h.s, count) * 40 });
      }
    }
  }
}
function arrive(t: Trip) {
  trips.splice(trips.indexOf(t), 1);
  if (t.to) add(t.to, t.g, t.n);
  else if (t.home) {
    const b = BASIC.find((o) => BASICS[o].of.includes(t.g))!,
      l = lives.get(t.home.s)!;
    l.pantry[b] = Math.min(shelf(t.home, b) * 1.5, l.pantry[b] + t.n);
  } else if (realm.mode === 'life') realm.purse += price(t.g) * t.n * CHEAP;
}
const toward = (was: number, to: number, seconds: number, dt: number) => was + (to - was) * Math.min(1, dt / seconds);
/** What they use at home */
function eat() {
  for (const h of homes) {
    const l = lives.get(h.s)!;
    if (empty(h.s)) continue;
    for (const b of BASIC) {
      const cold = b === 'heat' ? (run.winter ? 2 : run.autumn ? 1 : run.spring ? 0.8 : 0.6) : 1;
      l.pantry[b] = Math.max(0, l.pantry[b] - (BASICS[b].day * size(h) * cold) / DAY);
      const sorts = b === 'food' ? BASICS.food.of.filter((g) => clock - (l.had[g] ?? -1e9) < DAY * 1.5).length : 3;
      l.met[b] = toward(l.met[b] ?? 1, l.pantry[b] > 0 ? 0.7 + 0.1 * Math.min(3, sorts) : 0, 240, 1);
    }
  }
}
/** How much there is of what cannot be carried home */
const manned = (o: Service) => (o.jobs ? (o.staff ?? 0) / o.jobs : 1);
function provide(n: number) {
  // nobody is paid, so nobody does more than half of it
  const paid = realm.mode === 'cosy' || realm.purse > 0 ? 1 : 0.5;
  for (const h of homes) {
    const l = lives.get(h.s)!,
      near = within(h);
    const sorts = new Map<number, number>();
    // a pub is only company for as many as there is room for
    for (const o of near)
      if (amuses(o.id))
        sorts.set(
          o.id,
          Math.min(1, (sorts.get(o.id) ?? 0) + (o.seats === undefined ? 1 : (o.seats * EACH) / Math.max(1, n))),
        );
    l.met.fun = Math.min(1, [...sorts.values()].reduce((sum, k) => sum + k, 0) / SORTS);
    for (const [need, by] of Object.entries(SERVES) as [Need, Record<number, number>][]) {
      const all = near.reduce((sum, o) => {
        const does = by[o.id];
        if (!does) return sum;
        const s = stores.find((q) => q.use === o.id && q.h.x === o.x && q.h.z === o.z),
          // a doctor without herbs can still do something
          stocked = !s || wants(s).every((g) => has(s, g) > 0) ? 1 : 0.5;
        return sum + does * o.much * manned(o) * stocked * (PUBLIC.has(o.id) ? paid : 1);
      }, 0);
      l.met[need] = Math.min(1, all / Math.max(1, n));
    }
  }
}
/** How they are follows from that, slowly: one bad day is not the end of the world */
function feel(dt: number) {
  const n = people();
  provide(n);
  const life = realm.mode === 'life',
    { met } = deliveries();
  for (const h of homes) {
    const l = lives.get(h.s)!;
    if (empty(h.s)) continue;
    l.met.deliveries = met;
    const all = wellBeing(l.met, n, muchOf(l));
    l.well = toward(l.well, life ? taxed(all, realm.tax) : all, DAY * 0.4, dt);
    l.low = l.well < 0.3 ? l.low + dt : Math.max(0, l.low - dt * 2);
  }
}
/** Some have had enough of it, and others have heard that it is a good place to be */
function move() {
  for (const l of lives.values())
    if (l.due && (l.due -= 1) <= 0) {
      delete l.due;
      moved++;
    }
  if (realm.mode !== 'life') return;
  for (const l of lives.values())
    if (l.going > 0 && (l.going -= 1) <= 0) {
      l.gone = true;
      moved++;
    }
  if (clock - last < 240) return;
  // the last few stay too: a village is never quite given up
  const all = homes.filter((h) => !h.hut),
    here = all.filter((h) => !empty(h.s)),
    worst = here
      .filter((h) => lives.get(h.s)!.low > DAY && !lives.get(h.s)!.going)
      .sort((a, b) => lives.get(b.s)!.low - lives.get(a.s)!.low)[0];
  if (worst && here.length > 3) {
    lives.get(worst.s)!.going = 60;
    last = clock;
    return;
  }
  const vacant = all.find((h) => left(h.s));
  if (vacant && (mood() > 0.55 || here.length < 3)) {
    lives.set(vacant.s, newcomers(vacant, true));
    last = clock;
    moved++;
  }
}
/** What tax brings in in a day, and what those who work for everybody are paid */
export const budget = () => ({
  comes: homes.reduce((n, h) => n + (empty(h.s) ? 0 : h.adults), 0) * WAGE * realm.tax,
  goes: services.reduce((n, o) => n + costOf(o.id) * manned(o), 0),
});
function turn() {
  clock++;
  make();
  eat();
  for (const t of [...trips]) if ((t.left -= 1) <= 0) arrive(t);
  rounds = rounds.filter((o) => (o.left -= 1) > 0);
  // it is slowly forgotten how it was
  for (const k of ['all', 'carted'] as const) loads[k] *= 1 - 2 / DAY;
  if (clock % 3 === 0) {
    haul();
    shop();
  }
  if (clock % 10 === 0) feel(10);
  if (clock % 45 === 0) sell();
  if (realm.mode === 'life') {
    const { comes, goes } = budget();
    realm.purse = Math.max(0, realm.purse + (comes - goes) / DAY);
  }
  move();
}
export function stepGoods(dt: number) {
  rest += dt;
  for (let i = 0; rest >= 1 && i < 5; i++) {
    rest -= 1;
    turn();
  }
}

/* ---- what there is to tell ---- */
export interface State {
  /** what it cannot do without, and has been without for a while */
  lacks: Good[];
  hands: boolean;
  road: boolean;
  full: boolean;
}
export function stateOf(s: Store): State {
  const o = kindOf(s.use),
    g = makes(s),
    out = wants(s).filter((q) => (dry.get(key(s, q)) ?? 0) > 60),
    // a shop does well enough as long as it has most of it
    shop = !o?.of && !UPKEEP[s.use];
  return {
    lacks: isStore(s) || (shop && out.length * 2 <= wants(s).length) ? [] : out,
    hands: !!s.jobs && !s.staff,
    road: s.way.node < 0 && stores.length > 1,
    full: !!g && has(s, g) >= room(s) * 0.98,
  };
}
/** What a household is out of, the worst first */
export function wantsOf(house: number): Need[] {
  const l = lives.get(house);
  if (!l) return [];
  const n = people(),
    grows: Much = muchOf(l);
  return NEEDED.filter((k) => n >= NEED[k].from && (l.met[k] ?? 1) < 0.5 && (grows[k] ?? 1) > 0.25).sort(
    (a, b) => NEED[b].weight * (1 - (l.met[b] ?? 1)) - NEED[a].weight * (1 - (l.met[a] ?? 1)),
  );
}
export const storesAt = (seed: number) =>
  stores.filter((s) => s.h.s === seed || s.herd === seed || s.lands?.includes(seed));

/** Where a merchant is selling from a cart, and until when */
export const market: { way: Spot; at: Pt; until: number } = { way: { x: 0, z: 0, node: -1 }, at: [0, 0], until: 0 };
