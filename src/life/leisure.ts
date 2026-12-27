import { idOf } from '../core/catalog';
import { busy, seatsNow } from './routine';
import {
  BUTT,
  CAMP,
  JETTY,
  JETTY_LONG,
  MAYPOLE,
  SLIDE,
  PLAYGROUND,
  POLE,
  SEESAW,
  STAGE,
  rangeOf,
  gradeOf,
  swingsOf,
  toysOf,
  SWINGS,
  boards,
  from,
  placesIn,
  planks,
  type Doing,
  type Place,
} from '../core/fun';
import { formOf, sizeIn } from '../core/size';
import { ALLEYS, longer } from '../core/plots';
import { BALLOON, CAROUSEL, PINS, SADDLE, SKITTLES, TRADES, BATH, cellsOf, mazeWay, poniesOf } from '../core/trades';
import { THEATRE } from '../core/makers';
import { H, W, samp } from '../core/grid';
import { mix, ss } from '../core/math';
import type { Fun, Pt } from '../core/types';
import { st } from '../core/village';
import { groundUnder } from '../generators/fun';
import { spot, type Spot } from '../world/roads';
import { run } from '../state';
import { BENDS, away } from './ways';
import { RINK, findRinks, type Rink } from './rinks';
import { being, out, type Act, type Being, type Look, type Pose, type Task } from './being';
import { playAt } from './plays';
import { JUGGLING, ball, isStage, lasts, part, stepShow, type Show } from './shows';

const r = Math.random;
export interface Seat extends Place {
  way: Spot;
  /** whose it is, and until when it is kept for them */
  whose: string;
  until: number;
  /** who is at it right now, and when they last were */
  on: Being | null;
  used: number;
}
export interface Venue {
  f: Fun;
  rink?: Rink;
  k: number;
  sig: string;
  seats: Seat[];
  /** water to swim in */
  pool: Pt[];
  /** how far the swings go, how a carousel has turned and how fast, or how high a balloon is and for how long */
  go: number[];
  tilt: number[];
  /** what is on, on a stage */
  show?: Show;
  /** seconds until people from elsewhere come by, and how much they care to */
  due: number;
  lure(light: number): number;
}
export let venues: Venue[] = [];
let clock = 0,
  /** the same time as the shaders have */
  time = 0;

const SWAY = 2.15,
  swinging = (v: Venue, i: number) => (v.go[i] ?? 0) * Math.sin(time * SWAY + i * 1.9 + v.f.s),
  /** height of the ends of the seesaw over its middle */
  LIFT = 0.3;
const under = (f: Fun, u = 0, v = 0) => samp(H, ...from(f, u, v));

/** Which of its own kind a seat is: the swings of a playground are not all in a row */
const nth = (v: Venue, i: number) => v.seats.slice(0, i).filter((s) => s.what === v.seats[i]!.what).length,
  /** and which of the lanes or balloons side by side it belongs to */
  lane = (v: Venue, i: number) => Math.floor(i / TRADES[v.k]!.places!.length);
/** How high a pair of swings hangs: over the ground in the middle of the two */
const beam = (f: Fun, i: number) => under(f, ...toysOf(f, 'swings')[i >> 1]!) + SWINGS.y;
/** Where someone on a swing is */
function onSwing(v: Venue, i: number): Pose {
  const [u, w] = swingsOf(v.f)[i]!,
    high = beam(v.f, i);
  return (b) => {
    const pitch = swinging(v, i),
      // their feet hang a little below the seat
      long = SWINGS.rope + 0.26 * b.size,
      [x, z] = from(v.f, u, w - Math.sin(pitch) * long);
    return { x, y: high - Math.cos(pitch) * long, z, pitch };
  };
}
const onSeesaw = (v: Venue, e: number, n: number): Pose => {
    const at = toysOf(v.f, 'seesaw')[n]!;
    return (b) => ({
      x: b.x,
      y: under(v.f, ...at) + SEESAW.y + e * v.tilt[n]! * LIFT + 0.05 - 0.27 * b.size,
      z: b.z,
    });
  },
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

/** Straight from one place to another, up a ladder or down a slide */
function slope(a: Pt, ya: number, b: Pt, yb: number, long: number): Pose {
  let since = -1;
  return (_, t) => {
    if (since < 0) since = t;
    const k = Math.min(1, (t - since) / long);
    return { x: mix(a[0], b[0], k), y: mix(ya, yb, k), z: mix(a[1], b[1], k) };
  };
}
/** Up on something */
const at =
  (p: Pt, y: number): Pose =>
  () => ({ x: p[0], y, z: p[1] });

/** Where a horse on the carousel is, and the way it looks */
function gallop(v: Venue, i: number) {
  const o = poniesOf(gradeOf(v.f))[i]!,
    a = o.a + v.go[0]!,
    [x, z] = from(v.f, Math.sin(a) * o.r, Math.cos(a) * o.r);
  return { x, y: under(v.f) + SADDLE + Math.sin(i * 2.4 + v.go[0]! * 5) * 0.2, z, a: v.f.a + a + Math.PI / 2 };
}
/** How a trip with the balloon goes: seconds of waiting, of rising, up there and down again, and how high */
const TRIP = { wait: 4, rise: 9, stay: 16, high: 8 },
  /** how long a ball rolls, and when the pins are put up again */
  ROLL = 2.1,
  SET = 5.2;

export const onIce: Pose = (b) => ({ x: b.x, y: Math.max(samp(H, b.x, b.z), samp(W, b.x, b.z), 0) + 0.02, z: b.z });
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
    /** some jump from higher up */
    foot = s.via ?? s.by,
    edge = deck + (s.high ?? 0),
    water = () => Math.max(0, samp(W, ...v.pool[0]!)) - 0.6,
    shore = Array.from({ length: 4 + Math.floor(r() * 5) }, () => v.pool[Math.floor(r() * v.pool.length)]!),
    first = v.pool[0]!;
  return [
    ...(s.high
      ? [
          { route: [foot], pace: 1, time: 0.1, face: s.at },
          { act: 'haul' as const, time: 1.8, from: foot, face: s.at, pose: slope(foot, deck, s.at, edge, 1.8) },
          { act: 'wave' as const, time: 1.4, from: s.at, face: s.face, pose: at(s.at, edge) },
        ]
      : [{ route: [s.at], pace: 2.2, time: 0.1, face: s.face }]),
    { act: 'play', time: 0.75, pose: leap(s.at, edge, first, water(), 0.75) },
    ...shore.map((p, i): Task => ({
      from: i ? undefined : first,
      route: [p],
      pace: 0.75,
      act: 'swim',
      time: 1.5 + r() * 4,
      pose: afloat,
    })),
    { route: [first], pace: 0.75, act: 'swim', time: 0.2, pose: afloat },
    { act: 'stand', time: 0.7, pose: leap(first, water(), s.high ? foot : s.at, deck, 0.7) },
    { from: s.high ? foot : s.at, act: 'stand', time: 1 + r() * 2 },
  ];
}
/** What is done in a place, once there */
function pastime(v: Venue, s: Seat, i: number, child: boolean): Task[] {
  const { show } = v;
  const f = v.f,
    rest = 35 + r() * 45,
    sit = (y: number, act: Task['act'] = 'sit', long = rest): Task[] => [
      { route: [s.at], pace: 0.7 },
      { from: s.at, act, time: long, face: s.face, pose: seated(y) },
    ];
  switch (s.what) {
    case 'sit':
      if (v.k === THEATRE && !isStage(f)) {
        // until the play that is on is over, or the next one if it is about to begin
        const now = () => playAt(f.s);
        return [
          { route: [s.at], pace: 0.7 },
          {
            ...{
              from: s.at,
              act: 'sit',
              time: 25 + r() * 25,
              face: s.face,
              pose: seated(s.high === undefined ? samp(H, ...s.at) : samp(H, f.x, f.z) + s.high),
            },
            hold: () => lasts(now()),
          },
          {
            ...{ route: [s.by], pace: 1, act: r() < 0.45 ? 'cheer' : 'clap', time: 0.5 + r() * 2, face: s.face },
            hold: () => now()?.phase === 'bow',
          },
        ];
      }
      if (show)
        // to the end, and then up to clap
        return [
          { route: [s.at], pace: 0.7 },
          {
            from: s.at,
            act: 'sit',
            time: 1 + r(),
            face: s.face,
            pose: seated(samp(H, ...s.at)),
            hold: () => lasts(show),
          },
          {
            route: [s.by],
            pace: 1,
            act: r() < 0.45 ? 'cheer' : 'clap',
            time: 0.5 + r() * 2,
            face: s.face,
            hold: () => show.phase === 'bow',
          },
        ];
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
    case 'angle': {
      const wait = (): Task => ({ act: 'fish', time: 9 + r() * 14, face: s.face }),
        tasks: Task[] = [{ route: [s.at], pace: 0.7 }];
      for (let k = 0, n = 2 + Math.floor(r() * 3); k < n; k++) {
        tasks.push(wait());
        // one on the hook, to be shown to all
        if (r() < 0.6) tasks.push({ act: 'cheer', kit: 'fish', time: 1.8, face: r() < 0.5 ? s.by : s.face });
      }
      return tasks;
    }
    case 'swing':
      return [
        { route: [s.at], pace: 0.9 },
        { from: s.at, act: 'swing', time: 22 + r() * 28, face: s.face, pose: onSwing(v, nth(v, i)) },
      ];
    case 'seesaw':
      return [
        { route: [s.at], pace: 0.9 },
        {
          from: s.at,
          act: 'sit',
          time: 22 + r() * 24,
          face: s.face,
          pose: onSeesaw(v, nth(v, i) % 2 ? -1 : 1, nth(v, i) >> 1),
        },
      ];
    case 'ride':
      return [
        { route: [s.at], pace: 0.9 },
        {
          act: 'sit',
          time: 26 + r() * 26,
          pose: (b) => {
            const at = gallop(v, i);
            return { ...at, y: at.y + 0.3 - 0.27 * b.size };
          },
        },
      ];
    case 'float':
      return [
        { route: [s.at], pace: 0.8 },
        {
          act: 'wave',
          time: TRIP.wait + 2,
          face: s.face,
          pose: (b) => ({ x: s.at[0], y: under(f) + 0.62 + v.go[lane(v, i) * 2]!, z: s.at[1], a: b.a }),
          hold: () => v.go[lane(v, i) * 2 + 1]! > 0,
        },
      ];
    case 'wander': {
      const in_ = mazeWay.map(([u, w]) => from(f, u, w)),
        out_ = [...in_].reverse();
      return [
        { route: in_, pace: child ? 1.3 : 0.9, act: 'cheer', time: 2 + r() * 2 },
        { route: out_, pace: child ? 1.3 : 0.9 },
      ];
    }
    case 'soak':
      return [
        {
          from: s.at,
          act: 'sit',
          time: rest * 1.2,
          face: s.face,
          pose: (b, t) => ({ x: s.at[0], y: under(f) - 0.42 * b.size + Math.sin(t * 1.3 + b.s) * 0.012, z: s.at[1] }),
        },
      ];
    case 'bowl': {
      const tasks: Task[] = [{ route: [s.at], pace: 0.9 }];
      for (let k = 0, n = 3 + Math.floor(r() * 3); k < n; k++)
        tasks.push(
          { act: 'scoop', time: 1.4, face: s.face },
          { act: 'throw', time: 0.9, face: s.face },
          { hold: () => ((v.go[lane(v, i)] = time), (strike.x = v.f.x), (strike.z = v.f.z), strike.n++, false) },
          { act: 'stand', time: ROLL, face: s.face },
          { act: r() < 0.6 ? 'cheer' : 'stand', time: SET - ROLL, face: s.face },
        );
      return tasks;
    }
    case 'play': {
      const step = from(f, 0, 2.2);
      return [
        { route: [step, s.at], pace: 0.8 },
        { look: s.look, act: s.act, time: 40 + r() * 40, face: s.face },
        { route: [step], pace: 0.8 },
      ];
    }
    case 'slide': {
      const c = toysOf(f, 'slide')[nth(v, i) >> 1]!,
        y = under(f, ...c),
        [foot, top, end, off] = [SLIDE.foot, SLIDE.top, SLIDE.end, SLIDE.off].map(([a, b]) =>
          from(f, c[0] + a!, c[1] + b!),
        ) as [Pt, Pt, Pt, Pt],
        high = y + SLIDE.high;
      return [
        ...Array.from({ length: 3 + Math.floor(r() * 4) }, (_, k): Task[] => [
          { route: k ? [off, s.by, foot] : [foot], pace: 1.5, time: 0.2, face: top },
          { from: foot, act: 'haul', time: 1.6, face: top, pose: slope(foot, y, top, high, 1.6) },
          { from: top, act: 'sit', time: 0.7, face: end, pose: at(top, high - 0.05) },
          { from: top, act: 'sit', time: 1.1, face: end, pose: slope(top, high - 0.05, end, y - 0.02, 1.1) },
          { from: end, act: 'cheer', time: 0.5 + r(), face: off },
        ]).flat(),
        { route: [off], pace: 1 },
      ];
    }
    case 'climb': {
      const y = under(f, ...toysOf(f, 'tree')[nth(v, i) >> 1]!),
        high = y + s.high!;
      return [
        { route: [s.by], pace: 1.2, time: 0.1, face: s.at },
        { from: s.by, act: 'haul', time: 2.4, face: s.at, pose: slope(s.by, y, s.at, high, 2.4) },
        ...['wave', 'cheer', 'talk'].map((o, k): Task => ({
          from: s.at,
          act: o as Act,
          time: 5 + r() * 6,
          face: k > 1 ? [s.at[0] + (s.at[1] - s.by[1]), s.at[1] - (s.at[0] - s.by[0])] : s.face,
          pose: at(s.at, high),
        })),
        {
          from: s.at,
          act: 'haul',
          time: 2.4,
          face: [2 * s.at[0] - s.by[0], 2 * s.at[1] - s.by[1]],
          pose: slope(s.at, high, s.by, y, 2.4),
        },
        { from: s.by, time: 0.2 },
      ];
    }
    case 'call':
      return [
        { route: [...(s.via ? [s.via] : []), s.at], pace: 0.8, inside: true, time: s.time! * (1 + r() * 0.9) },
        { from: s.at, route: [s.via ?? s.by], pace: 0.8 },
      ];
    case 'do': {
      const again = (): Task => ({
        act: s.act,
        kit: s.kit,
        look: s.look,
        time: s.time! * (1.1 + r() * 1.1),
        face: s.face,
      });
      return [{ route: [s.at], pace: 0.8 }, again(), { act: 'stand', time: 1 + r() * 2, face: s.face }, again()];
    }
    case 'dance': {
      const wide = Math.hypot(s.at[0] - f.x, s.at[1] - f.z),
        a = Math.atan2(s.at[0] - f.x, s.at[1] - f.z),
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
            return [f.x + Math.sin(t) * wide, f.z + Math.cos(t) * wide];
          }),
        },
      ];
    }
    case 'perform':
      return [{ route: [s.at], pace: 0.8, face: s.face }, ...part(show!, f, i as 0 | 1, s.at, s.face)];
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
    // from the end of the pier, and the other places of work
    [0.8, 0.6, 0],
    [0, 0, 0],
    [0, 0, 0],
  ],
  SKATING = [5, 4, 0.8],
  lureOf = (v: Pick<Venue, 'k' | 'f'>, light: number, k = isStage(v.f) ? STAGE : v.k) =>
    k === RINK
      ? SKATING[light]!
      : ((TRADES[k] ? TRADES[k]!.lure : LURE[k])?.[light] ?? 0) *
        // warm water is best when it is cold around it
        (k === BATH && run.winter ? 1.8 : 1);
/** Is there anything to go to? A stage is only worth the while when something is on. */
const open = (v: Venue) => !run.rain && (!isStage(v.f) || lasts(v.show));
/** In the evening they come from all over to see a play */
const isPlay = (v: Venue) => v.k === THEATRE && !isStage(v.f) && busy(idOf(THEATRE)) > 0.7;
export const anywhere = () => venues.some((v) => open(v) && lureOf(v, run.light) > 0);
/** Which seats someone could take. The stage itself is for the troupe. */
const vacant = (v: Venue, child: boolean, cast = false) =>
  v.seats.flatMap((s, k) =>
    s.until > clock ||
    (s.what === 'perform') !== cast ||
    (s.who && (s.who === 'child') !== child) ||
    (s.what === 'swim' && (run.winter || run.spring || !v.pool.length)) ||
    (s.what === 'angle' && run.winter)
      ? []
      : [k],
  );
interface Outing {
  to: Spot;
  tasks: Task[];
  keep(): void;
}
function take(v: Venue, i: number, b: Being, child: boolean): Outing {
  const s = v.seats[i]!;
  return {
    to: s.way,
    tasks: [...pastime(v, s, i, child), { route: [s.by], pace: 0.8 }],
    keep() {
      s.whose = b.id;
      s.until = clock + 190;
    },
  };
}
/** The last ball that was bowled at the skittles, and how many there have been */
export const strike = { x: 0, z: 0, n: 0 };
/** A place for someone from elsewhere, or for one of those on the stage */
export function guests(v: Venue, b: Being, child: boolean, cast?: 0 | 1): Outing | null {
  if (cast !== undefined) return take(v, cast, b, false);
  const free = vacant(v, child);
  return free.length ? take(v, free[Math.floor(r() * free.length)]!, b, child) : null;
}
/** Somewhere to go for fun: what there is time for, close to home, and rather where there are others */
export function outing(b: Being, child: boolean, home: Spot, only?: (k: number) => boolean): Outing | null {
  let best = 0,
    v: Venue | null = null,
    i = 0;
  for (const o of venues) {
    // as the crow flies, or as near as the coach brings it
    const d = away(o.f, home) / BENDS,
      // on a stage in the open air it is the troupe that decides when
      full = isStage(o.f) ? 1 : busy(idOf(o.k)),
      play = isPlay(o);
    if (d > (only || play ? 95 : 60) || !open(o) || (only && !only(o.k))) continue;
    const free = vacant(o, child);
    // those who work there do not count, nor what only the troupe may use
    if (
      !free.length ||
      o.seats.filter((q) => q.until > clock).length >=
        (full === 1 ? o.seats.length : seatsNow(idOf(o.k), o.seats.length))
    )
      continue;
    const taken = o.seats.length - free.length,
      young = o.k === PLAYGROUND ? 3 : (TRADES[o.k]?.young ?? 1),
      liked = lureOf(o, play ? 1 : run.light) * (child ? young : 1) * (play ? 5 : isStage(o.f) ? 2.5 : 1) * full,
      score = ((liked * (1 + taken * 0.25)) / (8 + d)) * r();
    if (score > best) [best, v, i] = [score, o, free[Math.floor((play ? r() * r() : r()) * free.length)]!];
  }
  return v && take(v, i, b, child);
}
/** Seats are free again when nobody is on their way to them */
export const leave = (b: Being) => {
  for (const v of venues)
    for (const s of v.seats) if (s.whose === b.id) Object.assign(s, { whose: '', until: 0, on: null, used: 0 });
};

/** Carousels that go round just now */
export const turning = () => venues.filter((v) => v.k === CAROUSEL && v.go[1]! > 0.1).map((v) => v.f);

const COLTS = ['#f4ecdb', '#8a5f42', '#c9b08a', '#5e4e44'];
const RIBBONS = ['#c4685a', '#6f94ad', '#d9a94f', '#f1e5ca', '#7f9a68', '#9a7ba8'];
/** Things that move because of those who use them */
function props(old: Map<string, Being>): Being[] {
  const list: Being[] = [];
  const add = (v: Venue, name: string, look: Look, at: Pt, a: number, pose: Pose, tint = '#fff', size = 1) => {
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
          size,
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
      swingsOf(f).forEach(([u, w], i) => {
        const at = from(f, u, w),
          y = beam(f, i);
        add(v, 'swing' + i, 'swing', at, f.a, () => ({ x: at[0], y, z: at[1], pitch: swinging(v, i) }));
      });
      toysOf(f, 'seesaw').forEach((c, n) => {
        const at = from(f, ...c);
        add(v, 'seesaw' + (n || ''), 'seesaw', at, f.a, () => ({
          x: at[0],
          y: under(f, ...c) + SEESAW.y,
          z: at[1],
          pitch: -Math.atan((v.tilt[n]! * LIFT) / (SEESAW.half - 0.16)),
        }));
      });
    }
    if (v.k === CAROUSEL)
      poniesOf(gradeOf(f)).forEach((_, i) =>
        add(v, 'pony' + i, 'pony', [f.x, f.z], f.a, () => gallop(v, i), COLTS[i % COLTS.length]),
      );
    if (v.k === BALLOON)
      cellsOf(f).forEach(([u, w], n) => {
        const [x, z] = from(f, u, w),
          up = () => v.go[n * 2]!,
          b = () => ({ x, y: under(f) + up(), z, a: f.a + Math.sin(time * 0.13 + n) * 0.04 * up() });
        add(v, 'balloon' + (n || ''), 'balloon', [x, z], f.a, (o) => ((o.step = up()), b()));
      });
    for (const [n, [off, on]] of v.k === SKITTLES ? cellsOf(f).entries() : []) {
      const s = longer(sizeIn(ALLEYS, f)[1]);
      const y = under(f) + 0.17,
        since = () => time - v.go[n]!,
        own = n || '';
      add(
        v,
        'bowl' + own,
        'ball',
        [f.x, f.z],
        f.a,
        () => {
          const k = since() / ROLL,
            [x, z] = from(f, off + 0.06, on + (k > 1 ? 1.4 + s : mix(4.4 + s, -3.4 - s, k)));
          return { x, y: y + 0.2, z };
        },
        '#5e4534',
        3.6,
      );
      PINS.forEach(([p, q], i) => {
        const [x, z] = from(f, off + p, on + q - s),
          // each game leaves other ones standing
          luck = () => ((Math.sin((v.go[n]! + i * 7.7) * 91.7) + 1) * 0.5 < 0.72 ? 1 : 0);
        add(
          v,
          'pin' + own + '_' + i,
          'pin',
          [x, z],
          f.a,
          () => {
            const t = since() - ROLL * 0.86 - Math.max(0, -q - 2) * 0.35,
              down = t < 0 || t > SET - ROLL ? 0 : Math.min(1, t * 3.2) ** 2 * luck();
            return { x, y: y + 0.05 * down, z, a: f.a + Math.PI + p * 1.6, pitch: down * 1.45 };
          },
          i === 4 ? '#d9a94f' : '#c4685a',
        );
      });
    }
    if (v.k === MAYPOLE)
      v.seats.slice(0, 6).forEach((s, i) => {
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
    if (isStage(f))
      for (const i of [0, 1, 2])
        add(
          v,
          'ball' + i,
          'ball',
          [f.x, f.z],
          0,
          () => {
            const s = v.seats[0]!,
              b = s.on;
            if (!b || v.show?.what !== JUGGLING || b.act !== 'juggle') return { x: f.x, y: -50, z: f.z };
            const [u, y, ahead] = ball(i, time, b.size),
              [c, d] = [Math.cos(b.a), Math.sin(b.a)];
            return { x: b.x + c * u + d * ahead, y: boards(f) + y, z: b.z - d * u + c * ahead };
          },
          ['#d9604e', '#e9b44c', '#6f94ad'][i],
        );
    if (v.seats[0]?.what === 'shoot') {
      const { all, line, far } = rangeOf(f),
        // the further it goes the higher and longer it flies
        long = (far - line - 0.75) / 6.45;
      all.forEach((u, i) => {
        const s = v.seats[i]!,
          [x0, z0] = from(f, u, line + 0.4),
          [x1, z1] = from(f, u + 0.08 - (i % 4) * 0.09, far - 0.35);
        add(v, 'arrow' + i, 'arrow', [x0, z0], f.a, () => {
          const b = s.on,
            // the same turn of the bow as in render/creatures
            c = b ? (((time + ((b.s % 97) / 100) * 9) * DRAW) % 1) - LOOSE : 1;
          if (!b || b.settled < 0.8 || c < 0) return { x: x0, y: -50, z: z0 };
          const k = Math.min(1, c / (0.07 * long)),
            [ya, yb] = [samp(H, x0, z0) + 0.72, samp(H, x1, z1) + BUTT + 0.05];
          return {
            x: mix(x0, x1, k),
            y: mix(ya, yb, k) + 4 * k * (1 - k) * 0.28 * long,
            z: mix(z0, z1, k),
            pitch: k < 1 ? (k - 0.5) * 0.3 : 0.06,
          };
        });
      });
    }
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
    const sig = [...formOf(f), rink ? rink.r + ',' + rink.by : groundUnder(f)].join(),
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
    return {
      f,
      rink,
      k,
      sig,
      seats,
      pool,
      go: same ? was!.go : Array<number>(Math.max(6, seats.length)).fill(0),
      tilt: same ? was!.tilt : seats.map(() => 1),
      show: same ? was!.show : undefined,
      // right away when it has just been made, and else some time soon
      due: same ? was!.due : run.time - (f.born ?? -99) < 8 ? 0.8 : 3 + r() * 25,
      lure: (light) => lureOf({ f, k }, light),
    };
  });
  return props(old);
}
const near = (f: Fun, p: Pt) => {
  const [x, z] = from(f, 0, JETTY_LONG + 0.6);
  return Math.hypot(p[0] - x, p[1] - z);
};
/** Is the place someone was at still as it was? */
export const stillThere = (b: Being) => venues.some((v) => v.seats.some((s) => s.whose === b.id));

const BUSY: Partial<Record<Doing, Act>> = {
  sit: 'sit',
  lounge: 'lounge',
  dangle: 'sit',
  angle: 'fish',
  swing: 'swing',
  seesaw: 'sit',
  dance: 'dance',
  shoot: 'shoot',
  swim: 'swim',
  skate: 'skate',
  ride: 'sit',
  float: 'wave',
  soak: 'sit',
};
/** What is not done on one spot */
const LONG = new Set<Doing>(['wander', 'slide', 'climb']);
/** Doing what one came for. At a show that is more than one thing. */
const atIt = (v: Venue, s: Seat, b: Being) =>
  v.k === THEATRE
    ? !b.route.length && Math.hypot(b.x - s.at[0], b.z - s.at[1]) < 1.2
    : s.what === 'bowl' || LONG.has(s.what)
      ? s.what !== 'bowl' || (!b.route.length && Math.hypot(b.x - s.at[0], b.z - s.at[1]) < 1.2)
      : !b.halt && b.act === (s.act ?? BUSY[s.what]) && (s.what !== 'seesaw' || !!b.pose);
export function stepFun(all: Being[], dt: number, now: number) {
  clock += dt;
  time = now;
  if (!venues.length) return;
  const who = new Map(all.map((b) => [b.id, b]));
  for (const v of venues) {
    for (const s of v.seats) {
      const b = s.whose ? who.get(s.whose) : undefined;
      s.on = b && out(b) && atIt(v, s, b) ? b : null;
      if (s.on) {
        s.used = clock;
        // nobody else gets it for as long as they stay
        s.until = Math.max(s.until, clock + 6);
      }
      // up and gone
      else if (b && s.used && clock - s.used > 4) leave(b);
    }
    if (!isStage(v.f)) v.show = playAt(v.f.s);
    else if (v.show && v.show.phase !== 'over') {
      const on = v.seats.filter((s) => s.on);
      stepShow(v.show, dt, on.filter((s) => s.what === 'perform').length, on.filter((s) => s.what === 'sit').length);
    }
    if (v.k === CAROUSEL) {
      // it takes a while to get going, and to stop again
      v.go[1] = mix(v.go[1]!, v.seats.some((s) => s.what === 'ride' && s.on) ? 0.62 : 0, Math.min(1, dt * 0.45));
      v.go[0] = v.go[0]! + v.go[1]! * dt;
    }
    if (v.k === BALLOON) {
      const all = TRIP.wait + TRIP.rise * 2 + TRIP.stay;
      cellsOf(v.f).forEach((_, n) => {
        let t = v.go[n * 2 + 1]!;
        // it waits for those who are on their way into the basket, and a while before the next ones
        if (t > 0 || t < -dt || v.seats.some((s, i) => s.what === 'float' && s.on && lane(v, i) === n)) t += dt;
        if (t > all) t = -6;
        v.go[n * 2 + 1] = t;
        v.go[n * 2] = TRIP.high * ss(TRIP.wait, TRIP.wait + TRIP.rise, t) * ss(all, all - TRIP.rise, t);
      });
    }
    if (v.k !== PLAYGROUND) continue;
    v.seats
      .filter((s) => s.what === 'swing')
      .forEach((s, i) => (v.go[i] = mix(v.go[i]!, s.on ? 0.62 : 0.05, Math.min(1, dt * 0.5))));
    const ends = v.seats.filter((s) => s.what === 'seesaw');
    for (let n = 0; n * 2 < ends.length; n++) {
      const [a, b] = [ends[n * 2]!.on, ends[n * 2 + 1]!.on],
        was = v.tilt[n]!,
        to = a && b ? Math.sin(now * 1.9 + n) : a ? -1 : b ? 1 : Math.sign(was) || 1;
      v.tilt[n] = mix(was, to, Math.min(1, dt * 5));
    }
  }
}
