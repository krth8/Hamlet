import { FOUNTAIN, MARKET } from '../core/trades';
import { groundAt } from '../core/grid';
import { YULE } from '../core/crops';
import type { Pt } from '../core/types';
import { st } from '../core/village';
import { DAY } from '../clock';
import { run, touch } from '../state';
import { joined, route, spot, type Spot } from '../world/roads';
import type { Being, Kit, Party, Task } from './being';
import type { Chore } from './chores';
import { shed, type Light } from './lights';
import { homeOf, isChild, isFree, join, residents } from './people';
import { isOpen, prop, seek } from './props';

/**
 * Markets that some of those who live here hold for the others. When the harvest is in there are pumpkins, apples and
 * grain, and apples to catch in a tub. Before Christmas a tall tree is put up and stands there lit until it is over, and
 * the stalls around it are open in the evening too: people warm themselves at a fire basket and walk around the tree.
 */
export type Season = 'harvest' | 'yule';
interface Stall {
  /** where it stands and which way it looks, and where the one who sells stands, and those who buy */
  at: Pt;
  a: number;
  keeper: Pt;
  front: Pt;
  who: Being | null;
  b: Being | null;
}
export interface Bazaar extends Party {
  kind: Season;
  at: Pt;
  /** where one comes in, on the side that is open, and which side that is */
  way: Spot;
  side: number;
  stalls: Stall[];
  open: boolean;
  since: number;
  did: Set<Being>;
  things: Being[];
}
interface Kind {
  year: readonly [from: number, to: number];
  /** the darkest it is held in */
  light: number;
  /** seconds it lasts, and until the next one */
  long: number;
  rest: number;
  /** the ground it takes, how far out the stalls stand and how far apart */
  wide: number;
  far: number;
  apart: number;
  dyes: string[];
  goods: string[];
  stall: 'stall' | 'booth';
}
const r = Math.random,
  KINDS: Record<Season, Kind> = {
    harvest: {
      ...{ year: [2.15, 2.95], light: 0, long: 420, rest: DAY * 0.7, wide: 4.7, far: 3.1, apart: 0.86, stall: 'stall' },
      dyes: ['#c4683c', '#d9a445', '#7f8f4c', '#a8483c', '#5f7f8c'],
      goods: ['#e07a2c', '#c8452f', '#dcbc72'],
    },
    yule: {
      ...{ year: YULE, light: 1, long: 700, rest: DAY * 0.12, wide: 5.2, far: 3.85, apart: 0.7, stall: 'booth' },
      dyes: ['#a8392f', '#3f6b4a', '#b98a3a', '#7c3f3a', '#456a7c'],
      goods: ['#8f5a34', '#b5432f', '#d9b25a'],
    },
  },
  /** how far from the tree people walk around it */
  RING = 1.95,
  /** and how close anybody gets to it */
  TRUNK = 1.45;
let now: Bazaar | null = null,
  /** it stays where it is through it all */
  tree: { at: Pt; b: Being } | null = null,
  fresh: Being[] = [],
  next = 0,
  look = 3;
export const bazaar = (): Bazaar | null => now;
export const yuletree = () => tree;
const season = () =>
    (Object.keys(KINDS) as Season[]).find((k) => run.year >= KINDS[k].year[0] && run.year < KINDS[k].year[1]) ?? null,
  fine = (k: Season) => season() === k && !run.rain && run.light <= KINDS[k].light;

/** Looking for a place, a little at a time */
let hunt: ReturnType<typeof seek> | null = null;
function search(kind: Season) {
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
  hunt = seek(from, [5, by ? 28 : 36], KINDS[kind].wide, r, { ok, tries: 110 });
}
const round = (at: Pt, a: number, d: number): Pt => [at[0] + Math.sin(a) * d, at[1] + Math.cos(a) * d];
const angle = (at: Pt, [x, z]: Pt) => Math.atan2(x - at[0], z - at[1]);
/** Along a circle from where somebody is to an angle, so that nobody goes through what stands in the middle */
function arc(at: Pt, from: Pt, to: number, d: number): Pt[] {
  const a = angle(at, from),
    turn = Math.atan2(Math.sin(to - a), Math.cos(to - a)),
    n = Math.max(1, Math.ceil(Math.abs(turn) / 0.45));
  return Array.from({ length: n }, (_, i) => round(at, a + (turn * (i + 1)) / n, d));
}
function plant(at: Pt) {
  const b = prop('yule', at, { a: r() * 6.283 }),
    y = groundAt(...at);
  tree = { at, b };
  fresh.push(b);
  shed(
    'yule',
    [0, 1, 2].map((k) => {
      const [x, z] = round(at, k * 2.094, 0.95);
      return { s: b.s + 0.35 + k * 1000, x, z, at: () => [x, y + 1.5 + k * 0.45, z] };
    }),
  );
}
function fell() {
  if (!tree) return;
  tree.b.leaving = true;
  tree = null;
  shed('yule', []);
}
function set(kind: Season, at: Pt) {
  const { wide, far, apart } = KINDS[kind],
    people = residents(),
    mid = spot(...at, 26),
    free = people
      .filter((b) => {
        const h = homeOf(b);
        return h && !isChild(b) && isFree(b) && Math.hypot(h.x - at[0], h.z - at[1]) < 60 && joined(h, mid);
      })
      // rather those who grow it themselves, unless they are far away
      .map((b) => ({ b, d: Math.hypot(b.x - at[0], b.z - at[1]) - (b.look === 'hat' ? 18 : 0) + r() * 6 }))
      .sort((a, b) => a.d - b.d)
      .map((q) => q.b),
    n = Math.min(touch ? 4 : 5, Math.floor(people.length / 6) + 1, free.length);
  if (n < 2) return;
  // open towards where people come from
  const home = homeOf(free[0]!)!,
    came = route(home, mid)?.at(-2),
    first = came ? angle(at, came) : r() * 6.283,
    enter = (side: number) => spot(...round(at, side, wide - 0.6), 26),
    side = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1].map((k) => first + k).find((a) => joined(home, enter(a)));
  if (side === undefined) return;
  const way = enter(side);
  const put = (a: number, d: number) => round(at, side + a, d),
    stalls = Array.from({ length: n }, (_, i): Stall => {
      const a = Math.PI + (i - (n - 1) / 2) * apart;
      return {
        ...{ at: put(a, far), a: side + a + Math.PI, who: free[i]!, b: null },
        keeper: put(a, far + 0.72),
        front: put(a, far - 0.95),
      };
    }),
    // one of them plays, when there are enough
    player = people.length > 14 ? free[n] : undefined,
    f: Bazaar = {
      ...{ kind, at, way, side, stalls, open: true, since: 0, did: new Set() },
      guests: [...stalls.map((s) => s.who!), ...(player ? [player] : [])],
      things:
        kind === 'yule'
          ? [
              prop('brazier', put(0.75, 3.3), { a: side }),
              prop('blaze', put(0.75, 3.3), { size: 0.62, up: 0.62 }),
              prop('gifts', put(-0.8, 3.4), { a: side }),
            ]
          : [
              prop('tub', put(0.9, 1.6), { a: side }),
              prop('bale', put(-0.75, 3), { a: side + 0.9 }),
              prop('bale', put(0.8, 3.1), { a: side - 0.7 }),
              prop('pumpkins', put(1.15, 3.2), { a: side }),
            ],
      next: (b) => serve(f, b),
    };
  now = f;
  fresh.push(...f.things);
  lights(f);
  for (const b of f.guests) join(b, f);
}
/** A lantern in every booth, and the fire basket */
function lights(f: Bazaar) {
  if (f.kind !== 'yule') return;
  const [{ s, x, z }] = f.things as [Being],
    y = groundAt(x, z);
  shed('booths', [
    { s: s + 0.15, x, z, at: () => [x, y + 1.05, z], fire: true },
    ...f.stalls.flatMap((o): Light[] => {
      if (!o.b) return [];
      const [u, v] = round(o.at, o.a, 0.5),
        high = groundAt(u, v) + 1.5;
      return [{ s: o.b.s + 0.15, x: u, z: v, at: () => [u, high, v] }];
    }),
  ]);
}
function serve(f: Bazaar, b: Being): Task | null {
  if (!f.open || now !== f) return null;
  const s = f.stalls.find((o) => o.who === b),
    yule = f.kind === 'yule',
    place: Pt = s ? s.keeper : round(f.at, f.side + (yule ? -0.35 : -0.75), yule ? 2.75 : 2.3);
  if (!f.did.has(b)) {
    f.did.add(b);
    const home = homeOf(b)!,
      [u, v] = home.into ?? [home.x, home.z],
      way = route(b.inside && Math.hypot(b.x - u, b.z - v) < 0.6 ? home : spot(b.x, b.z, 26), f.way);
    if (!way) return null;
    // around the back of the row, not through it
    const behind = s ? arc(f.at, [f.way.x, f.way.z], angle(f.at, s.at), KINDS[f.kind].far + 1) : [];
    return {
      route: [...way, ...behind, place],
      ...{ pace: 1.2, time: 0.4 },
      kit: s && (f.stalls.indexOf(s) % 2 ? (yule ? 'gift' : 'pumpkin') : 'sack'),
    };
  }
  const there = Math.hypot(b.x - place[0], b.z - place[1]) < 0.5;
  if (!s) return { route: there ? [] : [place], act: 'strum', look: 'bard', time: 9, face: f.at };
  if (!s.b) {
    fresh.push((s.b = stall(f, s)));
    lights(f);
  }
  const buyers = r();
  return {
    ...{ route: there ? [] : [place], pace: 0.8, face: s.front, time: 4 + r() * 7 },
    act: buyers < 0.5 ? 'talk' : buyers < 0.75 ? 'stand' : buyers < 0.9 ? 'pick' : 'wave',
  };
}
const stall = (f: Bazaar, s: Stall) => {
  const i = f.stalls.indexOf(s),
    { dyes, goods, stall } = KINDS[f.kind];
  return prop(stall, s.at, { a: s.a, tints: [dyes[i % dyes.length]!, goods[i % goods.length]!, '#fff'] });
};
/** A turn at the market: something to look at and something to bring home, and for children the apples or the tree */
export function shopping(from: Spot, child: boolean): (Chore & { buys?: Kit }) | null {
  const f = now;
  if (!f?.open || f.since > KINDS[f.kind].long - 40 || Math.hypot(from.x - f.at[0], from.z - f.at[1]) > 60) return null;
  const open = f.stalls.filter((s) => s.b);
  if (!open.length) return null;
  const tasks: Task[] = [],
    yule = f.kind === 'yule',
    { x, z } = f.things[0]!,
    way: Pt = [f.way.x, f.way.z];
  let at = way;
  const to = (p: Pt, then: Task = {}): Task => {
    // the tree stands in the middle
    const route = yule ? [...arc(f.at, at, angle(f.at, p), RING + 0.35), p] : [p];
    at = p;
    return { pace: 0.8, ...then, route };
  };
  if (yule && r() < (child ? 0.75 : 0.35)) {
    // around the tree, once or twice, all the same way
    const a = f.side + (r() - 0.5) * 0.6,
      n = 14 * (1 + Math.floor(r() * 2));
    tasks.push(to(round(f.at, a, RING), { pace: 1.2, time: 0.4, face: f.at }), {
      ...{ pace: 0.95, act: 'dance', time: 0.2, face: f.at },
      route: Array.from({ length: n }, (_, i) => round(f.at, a + ((i + 1) / 14) * 6.283, RING)),
    });
  }
  if (!yule && child && r() < 0.65) {
    const by = round([x, z], r() * 6.283, 0.72);
    tasks.push(to(by, { pace: 1.6, act: 'scrub', time: 7 + r() * 9, face: [x, z] }), {
      ...{ act: 'cheer', time: 1.6, face: [x, z] },
    });
  } else if (!child || !tasks.length)
    for (let i = 0, k = Math.floor(r() * open.length); i < Math.min(open.length, 2); i++, k++) {
      const s = open[k % open.length]!,
        side = (r() - 0.5) * 0.9,
        p: Pt = [s.front[0] + Math.cos(s.a) * side, s.front[1] - Math.sin(s.a) * side];
      tasks.push(to(p, { act: r() < 0.65 ? 'talk' : 'pick', time: 5 + r() * 7, face: s.at }));
    }
  if (!yule) tasks.push(to([f.at[0] + (r() - 0.5) * 1.4, f.at[1] + (r() - 0.5) * 1.4], { time: 1 + r() * 4 }));
  else if (r() < 0.6) {
    // cold hands
    const by = round([x, z], f.side + 0.75 + Math.PI + (r() - 0.5) * 2.4, 0.85);
    tasks.push(to(by, { act: r() < 0.6 ? 'clap' : 'talk', time: 5 + r() * 7, face: [x, z] }));
  }
  tasks.push(to(way));
  return {
    ...{ to: f.way, foot: true, tasks },
    buys: child ? undefined : r() < 0.6 ? (yule ? 'gift' : 'pumpkin') : 'basket',
  };
}
function close(f: Bazaar) {
  f.open = false;
  f.since = 0;
  next = run.time + KINDS[f.kind].rest;
}
export function keepBazaar(): Being[] {
  fresh = [];
  if (now?.open && !isOpen(...now.at, 2)) close(now);
  if (tree && !isOpen(...tree.at, 2)) fell();
  return [...(tree ? [tree.b] : []), ...(now ? [...now.things, ...now.stalls.flatMap((s) => s.b ?? [])] : [])];
}
export function forgetBazaar() {
  now = null;
  tree = null;
  hunt = null;
  fresh = [];
  next = 0;
  look = 3;
  shed('yule', []);
  shed('booths', []);
}
export function stepBazaar(all: Being[], dt: number) {
  const kind = season();
  if (!kind) next = 0;
  if (kind !== 'yule') fell();
  if (tree) {
    // whoever takes the shortest way over the grass goes around it
    const [x, z] = tree.at;
    for (const b of all) {
      const d = Math.hypot(b.x - x, b.z - z);
      if (d >= TRUNK || b === tree.b || b.pose || b.up || !d) continue;
      const k = Math.min(1, dt * 12) * (TRUNK - d);
      // and to one side, or they would only walk against it
      b.x += ((b.x - x) / d) * k + ((b.z - z) / d) * k * 0.6;
      b.z += ((b.z - z) / d) * k - ((b.x - x) / d) * k * 0.6;
    }
  }
  if (!now) {
    const trees = kind === 'yule' && !tree;
    if (!kind || (!trees && (!fine(kind) || run.time < next))) hunt = null;
    else if (hunt) {
      const at = hunt();
      if (at) {
        if (trees) plant(at);
        else set(kind, at);
      }
      if (at !== undefined) hunt = null;
    } else if ((look -= dt) <= 0) {
      look = 6;
      if (tree) set(kind, tree.at);
      else search(kind);
    }
  } else {
    const f = now;
    f.since += dt;
    if (f.open && (!fine(f.kind) || f.since > KINDS[f.kind].long)) close(f);
    // those who sold there pack up, and then it is all gone
    if (!f.open && f.since > 6) {
      for (const b of [...f.things, ...f.stalls.flatMap((s) => s.b ?? [])]) b.leaving = true;
      now = null;
      shed('booths', []);
    }
  }
  all.push(...fresh);
  fresh = [];
}
