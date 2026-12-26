import { FOUNTAIN, MARKET } from '../core/trades';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { DAY } from '../clock';
import { run, touch } from '../state';
import { joined, route, spot, type Spot } from '../world/roads';
import { type Being, type Kit, type Party, type Task } from './being';
import type { Chore } from './chores';
import { homeOf, isChild, isFree, join, residents } from './people';
import { isOpen, prop, seek } from './props';

/**
 * When the harvest is in there is a market with pumpkins, apples and grain. Some of those who live here stand behind the
 * stalls, and the others come by to look, buy something and catch apples in a tub.
 */
interface Stall {
  /** where it stands and which way it looks, and where the one who sells stands, and those who buy */
  at: Pt;
  a: number;
  keeper: Pt;
  front: Pt;
  who: Being | null;
  b: Being | null;
}
export interface Fair extends Party {
  at: Pt;
  way: Spot;
  stalls: Stall[];
  open: boolean;
  since: number;
  did: Set<Being>;
  things: Being[];
}
const r = Math.random,
  WIDE = 4.7,
  FAR = 3.1,
  LONG = 420,
  HARVEST = [2.15, 2.95] as const,
  DYES = ['#c4683c', '#d9a445', '#7f8f4c', '#a8483c', '#5f7f8c'];
let now: Fair | null = null,
  fresh: Being[] = [],
  next = 0,
  look = 3;
export const harvest = (): Fair | null => now;
const season = () => run.year >= HARVEST[0] && run.year < HARVEST[1],
  fine = () => season() && !run.rain && run.light === 0;

/** Looking for a place, a little at a time */
let hunt: ReturnType<typeof seek> | null = null;
function search() {
  const homes = residents().flatMap((b) => homeOf(b) ?? []);
  if (homes.length < 8) return;
  // by the market square, or else the fountain, or else in the middle of where people live
  const by = st.fun.find((f) => f.k === MARKET) ?? st.fun.find((f) => f.k === FOUNTAIN),
    some = homes[Math.floor(r() * homes.length)]!,
    from: Pt = by ? [by.x, by.z] : [some.x, some.z],
    ok = (p: Pt) => {
      const to = spot(...p, 26);
      return joined(some, to) && !!route(some, to);
    };
  hunt = seek(from, [5, by ? 26 : 34], WIDE, r, { ok, tries: 90 });
}
function set(at: Pt) {
  const people = residents(),
    way = spot(...at, 26),
    free = people
      .filter((b) => {
        const h = homeOf(b);
        return h && !isChild(b) && isFree(b) && Math.hypot(h.x - at[0], h.z - at[1]) < 60 && joined(h, way);
      })
      // rather those who grow it themselves, unless they are far away
      .map((b) => ({ b, d: Math.hypot(b.x - at[0], b.z - at[1]) - (b.look === 'hat' ? 18 : 0) + r() * 6 }))
      .sort((a, b) => a.d - b.d)
      .map((o) => o.b),
    n = Math.min(touch ? 4 : 5, Math.floor(people.length / 6) + 1, free.length);
  if (n < 2) return;
  // in a half circle around the tub
  const first = r() * 6.283,
    out = (a: number, d: number): Pt => [at[0] + Math.sin(a) * d, at[1] + Math.cos(a) * d],
    stalls = Array.from({ length: n }, (_, i): Stall => {
      const a = first + (i - (n - 1) / 2) * 0.86;
      return {
        at: out(a, FAR),
        a: a + Math.PI,
        keeper: out(a, FAR + 0.72),
        front: out(a, FAR - 0.95),
        who: free[i]!,
        b: null,
      };
    }),
    // one of them plays, when there are enough
    player = people.length > 14 ? free[n] : undefined,
    opposite = first + Math.PI,
    f: Fair = {
      ...{ at, way, stalls, open: true, since: 0, did: new Set() },
      guests: [...stalls.map((s) => s.who!), ...(player ? [player] : [])],
      things: [
        prop('tub', out(opposite, 1.5), { a: first }),
        prop('bale', out(opposite - 0.75, 3), { a: opposite + 0.9 }),
        prop('bale', out(opposite + 0.8, 3.1), { a: opposite - 0.7 }),
        prop('pumpkins', out(opposite + 1.15, 3.2), { a: opposite }),
      ],
      next: (b) => serve(f, b),
    };
  now = f;
  fresh.push(...f.things);
  for (const b of f.guests) join(b, f);
}
function serve(f: Fair, b: Being): Task | null {
  if (!f.open || now !== f) return null;
  const s = f.stalls.find((o) => o.who === b),
    a = Math.atan2(f.things[1]!.x - f.at[0], f.things[1]!.z - f.at[1]),
    place: Pt = s ? s.keeper : [f.at[0] + Math.sin(a) * 2.3, f.at[1] + Math.cos(a) * 2.3];
  if (!f.did.has(b)) {
    f.did.add(b);
    const home = homeOf(b)!,
      [u, v] = home.into ?? [home.x, home.z],
      way = route(b.inside && Math.hypot(b.x - u, b.z - v) < 0.6 ? home : spot(b.x, b.z, 26), f.way),
      kit: Kit | undefined = s ? (f.stalls.indexOf(s) % 2 ? 'pumpkin' : 'sack') : undefined;
    // around the end of the row, not through it
    return way ? { route: [...way, ...(s ? behind(f, s) : [place])], pace: 1.2, kit, time: 0.4 } : null;
  }
  const there = Math.hypot(b.x - place[0], b.z - place[1]) < 0.5;
  if (!s) return { route: there ? [] : [place], act: 'strum', look: 'bard', time: 9, face: f.at };
  if (!s.b) fresh.push((s.b = stall(f, s)));
  const buyers = r();
  return {
    ...{ route: there ? [] : [place], pace: 0.8, face: s.front, time: 4 + r() * 7 },
    act: buyers < 0.5 ? 'talk' : buyers < 0.75 ? 'stand' : buyers < 0.9 ? 'pick' : 'wave',
  };
}
const stall = (f: Fair, s: Stall) => {
  const i = f.stalls.indexOf(s),
    dye = DYES[i % DYES.length]!;
  return prop('stall', s.at, { a: s.a, tints: [dye, ['#e07a2c', '#c8452f', '#dcbc72'][i % 3]!, '#fff'] });
};
/** The way in behind the stalls: out past the end of the row, and along the back of it */
function behind(f: Fair, s: Stall): Pt[] {
  const i = f.stalls.indexOf(s),
    n = f.stalls.length,
    e = i < n / 2 ? -1 : 1,
    a0 = s.a - Math.PI,
    steps = e < 0 ? i + 1 : n - i,
    at = (a: number, d: number): Pt => [f.at[0] + Math.sin(a) * d, f.at[1] + Math.cos(a) * d];
  return [
    at(a0 + e * steps * 0.86, FAR - 1),
    ...Array.from({ length: steps }, (_, k) => at(a0 + e * (steps - k) * 0.86, FAR + 0.8)),
    s.keeper,
  ];
}
/** A turn at the market: something to look at and something to bring home, and for children the apples in the tub */
export function shopping(from: Spot, child: boolean): (Chore & { buys?: Kit }) | null {
  const f = now;
  if (!f?.open || f.since > LONG - 40 || Math.hypot(from.x - f.at[0], from.z - f.at[1]) > 60) return null;
  const open = f.stalls.filter((s) => s.b);
  if (!open.length) return null;
  const tasks: Task[] = [],
    near = (): Pt => [f.at[0] + (r() - 0.5) * 1.4, f.at[1] + (r() - 0.5) * 1.4];
  if (child && r() < 0.65) {
    const t = f.things[0]!,
      a = r() * 6.283,
      by: Pt = [t.x + Math.sin(a) * 0.72, t.z + Math.cos(a) * 0.72];
    tasks.push(
      { route: [by], pace: 1.6, act: 'scrub', time: 7 + r() * 9, face: [t.x, t.z] },
      { act: 'cheer', time: 1.6, face: [t.x, t.z] },
    );
  } else
    for (let i = 0, k = Math.floor(r() * open.length); i < Math.min(open.length, 2); i++, k++) {
      const s = open[k % open.length]!,
        side = (r() - 0.5) * 0.9;
      tasks.push({
        route: [[s.front[0] + Math.cos(s.a) * side, s.front[1] - Math.sin(s.a) * side]],
        ...{ pace: 0.8, act: r() < 0.65 ? 'talk' : 'pick', time: 5 + r() * 7, face: s.at },
      });
    }
  tasks.push(
    { route: [near()], pace: 0.8, act: 'stand', time: 1 + r() * 4, face: f.at },
    { route: [[f.way.x, f.way.z]] },
  );
  return { to: f.way, foot: true, tasks, buys: child ? undefined : r() < 0.6 ? 'pumpkin' : 'basket' };
}
function close(f: Fair) {
  f.open = false;
  f.since = 0;
  next = run.time + DAY * 0.7;
}
export function keepHarvest(): Being[] {
  fresh = [];
  if (!now) return [];
  if (now.open && !isOpen(...now.at, 2)) close(now);
  return [...now.things, ...now.stalls.flatMap((s) => s.b ?? [])];
}
export function forgetHarvest() {
  now = null;
  hunt = null;
  fresh = [];
  next = 0;
  look = 3;
}
export function stepHarvest(all: Being[], dt: number) {
  if (!season()) next = 0;
  if (!now) {
    if (!fine() || run.time < next) hunt = null;
    else if (hunt) {
      const at = hunt();
      if (at) set(at);
      if (at !== undefined) hunt = null;
    } else if ((look -= dt) <= 0) {
      look = 6;
      search();
    }
  } else {
    const f = now;
    f.since += dt;
    if (f.open && (!fine() || f.since > LONG)) close(f);
    // those who sold there pack up, and then it is all gone
    if (!f.open && f.since > 6) {
      for (const b of [...f.things, ...f.stalls.flatMap((s) => s.b ?? [])]) b.leaving = true;
      now = null;
    }
  }
  all.push(...fresh);
  fresh = [];
}
