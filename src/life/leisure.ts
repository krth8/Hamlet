import {
  BUTTS,
  CAMP,
  JETTY,
  JETTY_LONG,
  MAYPOLE,
  PLAYGROUND,
  POLE,
  SEESAW,
  SWINGS,
  from,
  placesIn,
  planks,
  type Doing,
  type Place,
} from '../core/fun';
import { H, W, samp } from '../core/grid';
import { mix } from '../core/math';
import type { Fun, Pt } from '../core/types';
import { st } from '../core/village';
import { groundUnder } from '../generators/fun';
import { spot, type Spot } from '../world/roads';
import { run } from '../state';
import { RINK, findRinks, type Rink } from './rinks';
import { being, out, type Being, type Look, type Pose, type Task } from './being';

const r = Math.random;
interface Seat extends Place {
  way: Spot;
  /** whose it is, and until when it is kept for them */
  whose: string;
  until: number;
  /** who is at it right now, and when they last were */
  on: Being | null;
  used: number;
}
interface Venue {
  f: Fun;
  rink?: Rink;
  k: number;
  sig: string;
  seats: Seat[];
  /** water to swim in */
  pool: Pt[];
  /** how far the swings go, and how the seesaw lies */
  go: number[];
  tilt: number;
}
let venues: Venue[] = [],
  clock = 0,
  /** the same time as the shaders have */
  time = 0;

const SWAY = 2.15,
  swinging = (v: Venue, i: number) => (v.go[i] ?? 0) * Math.sin(time * SWAY + i * 1.9 + v.f.s),
  /** height of the ends of the seesaw over its middle */
  LIFT = 0.3;
const under = (f: Fun, u = 0, v = 0) => samp(H, ...from(f, u, v));

/** Where someone on a swing is */
function onSwing(v: Venue, i: number): Pose {
  return (b) => {
    const pitch = swinging(v, i),
      // their feet hang a little below the seat
      long = SWINGS.rope + 0.26 * b.size,
      [x, z] = from(v.f, SWINGS.at[i]!, -Math.sin(pitch) * long);
    return { x, y: under(v.f) + SWINGS.y - Math.cos(pitch) * long, z, pitch };
  };
}
const onSeesaw =
    (v: Venue, e: number): Pose =>
    (b) => ({ x: b.x, y: under(v.f, SEESAW.u) + SEESAW.y + e * v.tilt * LIFT + 0.05 - 0.27 * b.size, z: b.z }),
  /** sitting on something of a height that suits grown-ups */
  seated =
    (y: number, high = 0.28): Pose =>
    (b) => ({ x: b.x, y: y + high - 0.28 * b.size, z: b.z }),
  afloat: Pose = (b, t) => ({
    x: b.x,
    y: Math.max(0, samp(W, b.x, b.z)) - 0.62 * b.size + Math.sin(t * 1.7 + b.s) * 0.03,
    z: b.z,
    pitch: 0.12 + Math.min(1, b.v) * 0.5,
  });
/** In a bow from one place to another */
function leap(a: Pt, ya: number, b: Pt, yb: number, long: number): Pose {
  let since = -1;
  return (_, t) => {
    if (since < 0) since = t;
    const k = Math.min(1, (t - since) / long);
    return {
      x: mix(a[0], b[0], k),
      y: mix(ya, yb, k) + 4 * k * (1 - k) * 0.55,
      z: mix(a[1], b[1], k),
    };
  };
}

const onIce: Pose = (b) => ({ x: b.x, y: Math.max(samp(H, b.x, b.z), samp(W, b.x, b.z), 0) + 0.02, z: b.z });
/** Around and around, in and out a little, and now and then a turn on the spot */
function glide(v: Venue, s: Seat, i: number, child: boolean): Task[] {
  const { x, z, r: wide } = v.rink!,
    start = Math.atan2(s.at[0] - x, s.at[1] - z),
    way = v.f.s % 2 ? 1 : -1,
    pace = child ? 1.9 + r() * 0.5 : 2 + r() * 0.9,
    lane = 0.42 + 0.46 * (((i * 5) % v.seats.length) / v.seats.length),
    on = { act: 'skate' as const, pose: onIce };
  let t = start;
  const laps = (n: number): Pt[] =>
    Array.from({ length: Math.round((n * 6.283) / 0.3) }, () => {
      t += 0.3 * way;
      const d = wide * (lane + 0.12 * Math.sin(t * 1.7 + i));
      return [x + Math.sin(t) * d, z + Math.cos(t) * d];
    });
  const tasks: Task[] = [{ route: [s.at], pace: 0.8 }];
  for (let k = 0, n = 2 + Math.floor(r() * 3); k < n; k++) {
    tasks.push({ ...on, route: laps(1 + r() * 2), pace, time: 0.1 });
    if (r() < 0.55) {
      let from = -1;
      tasks.push({
        ...on,
        time: 1.6 + r() * 1.6,
        pose: (b, now) => {
          if (from < 0) from = now;
          return { ...onIce(b, now), a: b.a + (now - from) * 7.5 * way };
        },
      });
    }
  }
  return [...tasks, { ...on, route: [s.at], pace: 1.2, time: 0.2 }];
}
/** Bathing: off the end, about in the water and up again */
function bathe(v: Venue, s: Seat): Task[] {
  const deck = planks(v.f),
    water = () => Math.max(0, samp(W, ...v.pool[0]!)) - 0.6,
    shore = Array.from({ length: 4 + Math.floor(r() * 5) }, () => v.pool[Math.floor(r() * v.pool.length)]!),
    first = v.pool[0]!;
  return [
    { route: [s.at], pace: 2.2, time: 0.1, face: s.face },
    { act: 'play', time: 0.75, pose: leap(s.at, deck, first, water(), 0.75) },
    ...shore.map((p, i): Task => ({
      from: i ? undefined : first,
      route: [p],
      pace: 0.75,
      act: 'swim',
      time: 1.5 + r() * 4,
      pose: afloat,
    })),
    { route: [first], pace: 0.75, act: 'swim', time: 0.2, pose: afloat },
    { act: 'stand', time: 0.7, pose: leap(first, water(), s.at, deck, 0.7) },
    { from: s.at, act: 'stand', time: 1 + r() * 2 },
  ];
}
/** What is done in a place, once there */
function pastime(v: Venue, s: Seat, i: number, child: boolean): Task[] {
  const f = v.f,
    rest = 18 + r() * 28,
    sit = (y: number, act: Task['act'] = 'sit', long = rest): Task[] => [
      { route: [s.at], pace: 0.7 },
      { from: s.at, act, time: long, face: s.face, pose: seated(y) },
    ];
  switch (s.what) {
    case 'sit':
      return sit(samp(H, ...s.at));
    case 'lounge':
      return [
        { route: [s.at], pace: 0.7 },
        { act: 'lounge', time: rest * 1.3, face: s.face },
      ];
    case 'dangle':
      return [
        { route: [s.at], pace: 0.7 },
        { from: s.at, act: 'sit', time: rest, face: s.face, pose: seated(planks(f) + 0.03, 0) },
      ];
    case 'swing':
      return [
        { route: [s.at], pace: 0.9 },
        { from: s.at, act: 'swing', time: 14 + r() * 22, face: s.face, pose: onSwing(v, i) },
      ];
    case 'seesaw':
      return [
        { route: [s.at], pace: 0.9 },
        { from: s.at, act: 'sit', time: 16 + r() * 16, face: s.face, pose: onSeesaw(v, i === 2 ? 1 : -1) },
      ];
    case 'dance': {
      const a = Math.atan2(s.at[0] - f.x, s.at[1] - f.z),
        laps = 3 + Math.floor(r() * 3),
        step = 0.32,
        n = Math.round((laps * 6.283) / step);
      return [
        { route: [s.at], pace: 0.9 },
        {
          act: 'dance',
          pace: child ? 1.55 : 1.4,
          time: 0.4,
          route: Array.from({ length: n }, (_, k): Pt => {
            const t = a + (k + 1) * step;
            return [f.x + Math.sin(t) * POLE.ring, f.z + Math.cos(t) * POLE.ring];
          }),
        },
      ];
    }
    case 'perform':
      return [
        { route: [s.at], pace: 0.8 },
        { look: 'bard', act: 'strum', time: 30 + r() * 40, face: s.face },
        { look: 'bard', act: 'wave', time: 1.6, face: s.face },
      ];
    case 'shoot':
      return [
        { route: [s.at], pace: 0.8 },
        { look: 'archer', act: 'shoot', time: 24 + r() * 26, face: s.face },
      ];
    case 'swim':
      return bathe(v, s);
    case 'skate':
      return glide(v, s, i, child);
  }
}

/** How much people care for each kind of place by day, in the evening and at night, in the order of core/fun */
const LURE = [
  [0.5, 3, 1.5],
  [1.4, 0.8, 0],
  [1.2, 0.6, 0],
  [1.3, 0.6, 0],
  [1, 0.4, 0],
  [1, 1.6, 0],
  [0.8, 2.2, 0.5],
  // skating
  [5, 4, 0.8],
];
export const anywhere = () => venues.some((v) => LURE[v.k]![run.light]! > 0);
/** Somewhere to go for fun: what there is time for, close to home, and rather where there are others */
export function outing(b: Being, child: boolean, home: Spot): { to: Spot; tasks: Task[]; keep(): void } | null {
  let best = 0,
    v: Venue | null = null,
    i = 0;
  for (const o of venues) {
    const d = Math.hypot(o.f.x - home.x, o.f.z - home.z);
    if (d > 60) continue;
    const open = o.seats.flatMap((s, k) =>
      s.until > clock ||
      (s.who && (s.who === 'child') !== child) ||
      (s.what === 'swim' && (run.winter || !o.pool.length))
        ? []
        : [k],
    );
    if (!open.length) continue;
    const taken = o.seats.length - open.length,
      liked = LURE[o.k]![run.light]! * (child && o.k === PLAYGROUND ? 3 : 1),
      score = ((liked * (1 + taken * 0.25)) / (8 + d)) * r();
    if (score <= best) continue;
    // someone has to play before there is anything to listen to
    const lead = open.find((k) => o.seats[k]!.what === 'perform');
    [best, v, i] = [score, o, lead ?? open[Math.floor(r() * open.length)]!];
  }
  if (!v) return null;
  const s = v.seats[i]!;
  return {
    to: s.way,
    tasks: [...pastime(v, s, i, child), { route: [s.by], pace: 0.8 }],
    keep() {
      s.whose = b.id;
      s.until = clock + 130;
    },
  };
}
/** Seats are free again when nobody is on their way to them */
export const leave = (b: Being) => {
  for (const v of venues)
    for (const s of v.seats) if (s.whose === b.id) Object.assign(s, { whose: '', until: 0, on: null, used: 0 });
};

const RIBBONS = ['#c4685a', '#6f94ad', '#d9a94f', '#f1e5ca', '#7f9a68', '#9a7ba8'];
/** Things that move because of those who use them */
function props(old: Map<string, Being>): Being[] {
  const list: Being[] = [];
  const add = (v: Venue, name: string, look: Look, at: Pt, a: number, pose: Pose, tint = '#fff') => {
    const id = 'x' + v.f.s + name,
      b =
        old.get(id) ??
        being({
          id,
          look,
          s: v.f.s,
          x: at[0],
          z: at[1],
          a,
          size: 1,
          tints: [tint, tint, tint],
          next: () => ({ time: Infinity }),
        });
    // it does not go anywhere, and nobody gives way to it
    Object.assign(b, { x: at[0], z: at[1], a, face: undefined, level: () => 0 });
    // its place and turn are its own for good: a new task would take them away
    b.pose = pose;
    b.time = Infinity;
    list.push(b);
  };
  for (const v of venues) {
    const f = v.f;
    if (v.k === CAMP) add(v, 'fire', 'blaze', [f.x, f.z], f.a, () => ({ x: f.x, y: under(f) + 0.06, z: f.z }));
    if (v.k === PLAYGROUND) {
      SWINGS.at.forEach((u, i) => {
        const at = from(f, u, 0);
        add(v, 'swing' + i, 'swing', at, f.a, () => ({
          x: at[0],
          y: under(f) + SWINGS.y,
          z: at[1],
          pitch: swinging(v, i),
        }));
      });
      const at = from(f, SEESAW.u, 0);
      add(v, 'seesaw', 'seesaw', at, f.a, () => ({
        x: at[0],
        y: under(f, SEESAW.u) + SEESAW.y,
        z: at[1],
        pitch: -Math.atan((v.tilt * LIFT) / (SEESAW.half - 0.16)),
      }));
    }
    if (v.k === MAYPOLE)
      v.seats.forEach((s, i) => {
        const idle = (i / v.seats.length) * 6.283;
        let a = idle,
          wide = 0.1;
        add(
          v,
          'ribbon' + i,
          'ribbon',
          [f.x, f.z],
          0,
          () => {
            const b = s.on;
            if (b) a = Math.atan2(b.x - f.x, b.z - f.z);
            wide = mix(wide, b ? 0.56 : 0.075 + Math.sin(time * 1.3 + i * 2) * 0.03, 0.08);
            return { x: f.x, y: under(f) + POLE.y - 0.05, z: f.z, a, pitch: -wide };
          },
          RIBBONS[i % RIBBONS.length],
        );
      });
    if (v.seats[0]?.what === 'shoot')
      v.seats.forEach((s, i) => {
        const u = BUTTS.u[i]!,
          [x0, z0] = from(f, u, -3.1),
          [x1, z1] = from(f, u + 0.08 - i * 0.15, BUTTS.far - 0.35);
        add(v, 'arrow' + i, 'arrow', [x0, z0], f.a, () => {
          const b = s.on,
            // the same turn of the bow as in render/creatures
            c = b ? (((time + ((b.s % 97) / 100) * 9) * DRAW) % 1) - LOOSE : 1;
          if (!b || b.settled < 0.8 || c < 0) return { x: x0, y: -50, z: z0 };
          const k = Math.min(1, c / 0.07),
            [ya, yb] = [samp(H, x0, z0) + 0.72, samp(H, x1, z1) + BUTTS.y + 0.05];
          return {
            x: mix(x0, x1, k),
            y: mix(ya, yb, k) + 4 * k * (1 - k) * 0.28,
            z: mix(z0, z1, k),
            pitch: k < 1 ? (k - 0.5) * 0.3 : 0.06,
          };
        });
      });
  }
  return list;
}
/** How often a bow is drawn, and when in that time the arrow goes. Known to render/creatures. */
export const DRAW = 0.22,
  LOOSE = 0.62;

/** Where people skate, for the ice to be swept there */
export let rinks: Rink[] = [];
/** The places there are now, and everything that moves in them */
export function chartFun(old: Map<string, Being>): Being[] {
  const before = new Map(venues.map((v) => [v.f.s, v]));
  rinks = run.winter ? findRinks() : [];
  const all: [Fun, Rink?][] = [
    ...st.fun.map((f): [Fun] => [f]),
    ...rinks.map((q): [Fun, Rink] => [{ x: q.x, z: q.z, a: 0, s: q.s, k: RINK }, q]),
  ];
  venues = all.map(([f, rink]): Venue => {
    const sig = [f.x, f.z, f.a, f.k, rink ? rink.r + ',' + rink.by : groundUnder(f)].join(),
      was = before.get(f.s),
      same = was?.sig === sig,
      k = f.k ?? 0,
      seats = (rink?.places ?? placesIn(f)).map((p, i): Seat => {
        const o = same ? was!.seats[i] : undefined;
        return {
          ...p,
          way: spot(...p.by, 30),
          whose: o?.whose ?? '',
          until: o?.until ?? 0,
          on: null,
          used: o?.used ?? 0,
        };
      });
    const pool: Pt[] = [];
    if (k === JETTY)
      for (let v = 1; v < 4.5; v += 0.8)
        for (let u = -2.4; u <= 2.5; u += 0.8) {
          const p = from(f, u, JETTY_LONG + v - 0.4);
          if (Math.max(0, samp(W, ...p)) - samp(H, ...p) > 0.55) pool.push(p);
        }
    pool.sort((a, b) => near(f, a) - near(f, b));
    return { f, rink, k, sig, seats, pool, go: same ? was!.go : [0, 0], tilt: same ? was!.tilt : 1 };
  });
  return props(old);
}
const near = (f: Fun, p: Pt) => {
  const [x, z] = from(f, 0, JETTY_LONG + 0.6);
  return Math.hypot(p[0] - x, p[1] - z);
};
/** Is the place someone was at still as it was? */
export const stillThere = (b: Being) => venues.some((v) => v.seats.some((s) => s.whose === b.id));

const BUSY: Record<Doing, Being['act']> = {
  sit: 'sit',
  lounge: 'lounge',
  dangle: 'sit',
  swing: 'swing',
  seesaw: 'sit',
  dance: 'dance',
  perform: 'strum',
  shoot: 'shoot',
  swim: 'swim',
  skate: 'skate',
};
export function stepFun(all: Being[], dt: number, now: number) {
  clock += dt;
  time = now;
  if (!venues.length) return;
  const who = new Map(all.map((b) => [b.id, b]));
  for (const v of venues) {
    for (const s of v.seats) {
      const b = s.whose ? who.get(s.whose) : undefined;
      s.on = b && !b.halt && out(b) && b.act === BUSY[s.what] && (s.what !== 'seesaw' || !!b.pose) ? b : null;
      if (s.on) s.used = clock;
      // up and gone
      else if (b && s.used && clock - s.used > 4) leave(b);
    }
    if (v.k !== PLAYGROUND) continue;
    SWINGS.at.forEach((_, i) => (v.go[i] = mix(v.go[i]!, v.seats[i]!.on ? 0.62 : 0.05, Math.min(1, dt * 0.5))));
    const [a, b] = [v.seats[2]!.on, v.seats[3]!.on],
      to = a && b ? Math.sin(now * 1.9) : a ? -1 : b ? 1 : Math.sign(v.tilt) || 1;
    v.tilt = mix(v.tilt, to, Math.min(1, dt * 5));
  }
}
