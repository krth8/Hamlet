import { H, W, samp } from './grid';
import { clamp, mix, ss } from './math';
import type { Act, Kit, Look } from '../life/being';
import { BOATYARD, DAIS, HARBOUR, PAVILION, QUAY, TRADES, type Menu } from './trades';
import type { Fun, House, Pt } from './types';
import { st } from './village';

/** Places to spend an idle hour, in the order of KINDS.fun */
export const CAMP = 0,
  PLAYGROUND = 1,
  PICNIC = 2,
  JETTY = 3,
  ARCHERY = 4,
  MAYPOLE = 5,
  STAGE = 6,
  /** and places of work, see life/work */
  FISHERY = 7,
  LOGGING = 8,
  QUARRY = 9;
/** Which builder makes each, in the order in which they are chosen. The rest of them are in core/trades. */
export const MENU = ((): Record<Menu, number[]> => {
  const of = (menu: Menu) =>
    Object.keys(TRADES)
      .map(Number)
      .filter((k) => TRADES[k]!.menu === menu);
  return {
    fun: [CAMP, PLAYGROUND, PICNIC, JETTY, ARCHERY, MAYPOLE, STAGE, ...of('fun')],
    work: [FISHERY, LOGGING, QUARRY, ...of('work')],
    town: of('town'),
    watch: of('watch'),
  };
})();
export const menuOf = (f: Pick<Fun, 'k'>) =>
  (Object.keys(MENU) as Menu[]).find((m) => MENU[m].includes(f.k ?? 0)) ?? 'fun';
/** Those that somebody lives and works at */
export const isWork = (f: Fun) => crewOf(f) > 0;
/** More than a few things on the grass: they want room around them, and nobody builds into them */
export const isBuilt = (f: Pick<Fun, 'k'>) => (f.k ?? 0) >= FISHERY;
/** They begin at the shore, and go out over the water */
export const ashore = (f: Pick<Fun, 'k'>) => f.k === JETTY || f.k === FISHERY || f.k === HARBOUR || f.k === BOATYARD;
/** They lie the way the water or the hill does, and are not turned by hand */
export const bound = (f: Pick<Fun, 'k'>) => ashore(f) || TRADES[f.k ?? 0]?.needs === 'brook';

/** From its own frame, where v is forward, to the land */
export const from = (f: Pick<Fun, 'x' | 'z' | 'a'>, u: number, v: number): Pt => {
  const c = Math.cos(f.a),
    s = Math.sin(f.a);
  return [f.x + c * u + s * v, f.z - s * u + c * v];
};
/** What people come to do in a place */
export type Doing =
  | 'sit'
  | 'swing'
  | 'seesaw'
  | 'dance'
  | 'perform'
  | 'shoot'
  | 'swim'
  | 'skate'
  | 'lounge'
  | 'dangle'
  | 'angle'
  // round on a horse, up in a balloon, into a maze and into warm water
  | 'ride'
  | 'float'
  | 'wander'
  | 'soak'
  | 'bowl'
  | 'play'
  // in through a door, or busy with `act` on the spot
  | 'call'
  | 'do';
export interface Place {
  what: Doing;
  /** where they are, where they come from, and what they look at */
  at: Pt;
  by: Pt;
  face: Pt;
  who?: 'child' | 'grown';
  act?: Act;
  kit?: Kit;
  look?: Look;
  /** about how many seconds, and how high over the ground */
  time?: number;
  high?: number;
}

/** How far out from land a jetty goes, half its width and how high it lies over the water */
export const JETTY_LONG = 4.4,
  JETTY_WIDE = 0.5,
  JETTY_HIGH = 0.34,
  PIER_LONG = 6.2,
  PIER_WIDE = 0.72;
export const longOf = (f: Pick<Fun, 'k'>) =>
  f.k === FISHERY ? PIER_LONG : f.k === HARBOUR ? QUAY.out : f.k === BOATYARD ? 2 : JETTY_LONG;
/** Buildings and what stands around them where people work: middle, width and depth, in their own frame */
export interface Box {
  u: number;
  v: number;
  w: number;
  d: number;
}
const HUTS: Record<number, Box> = {
    [FISHERY]: { u: 2, v: -2, w: 2.3, d: 2 },
    [LOGGING]: { u: -1.9, v: -1.5, w: 2.1, d: 1.8 },
    [QUARRY]: { u: 2.9, v: -0.9, w: 1.5, d: 1.5 },
  },
  /** which way they grow, and how much in each step */
  GROWS: Record<number, [side: number, w: number, d: number]> = {
    [FISHERY]: [1, 0.7, 0.3],
    [LOGGING]: [-1, 0.7, 0.35],
    [QUARRY]: [1, 0.55, 0.3],
  };
/** 0, 1 or 2: a small place where a few work, one that does well, and a great one */
export const gradeOf = (f: Pick<Fun, 'g'>) => f.g ?? 0;
export function hutOf(f: Fun): Box {
  const trade = TRADES[f.k ?? 0];
  if (trade) {
    const [u = 0, v = 0, r = 1] = trade.discs?.[0] ?? [];
    return trade.walls?.[0] ?? { u, v, w: r * 2, d: r * 2 };
  }
  const h = HUTS[f.k!]!,
    g = gradeOf(f),
    [side, w, d] = GROWS[f.k!]!;
  return { u: h.u + (side * w * g) / 2, v: h.v - (d * g) / 2, w: h.w + w * g, d: h.d + d * g };
}
/** How many work there. At a fishery it depends on the boats as well. */
export const crewOf = (f: Fun) => TRADES[f.k ?? 0]?.crew ?? (HUTS[f.k ?? 0] ? 2 + 2 * gradeOf(f) : 0);
export const /** where fish hangs to dry, and where what has been made is piled up */
  RACK = { u: -2, v: -1.7, long: 2 },
  PILES: Record<number, Pt[]> = {
    [FISHERY]: [
      [0.15, -1.75],
      [-0.6, -2.2],
      [0.2, -2.75],
    ],
    [LOGGING]: [
      [1.95, -1.55],
      [1.95, -0.65],
      [1.05, -1.75],
    ],
    [QUARRY]: [
      [1.6, 2.2],
      [2.7, 2.1],
      [2.75, 1],
    ],
  },
  /** and when there is more of it */
  MORE: Record<number, Pt[]> = {
    [FISHERY]: [
      [-0.75, -3.05],
      [-1.2, -2.55],
    ],
    [LOGGING]: [
      [3.4, -1.45],
      [3.4, -0.55],
    ],
    [QUARRY]: [
      [3.65, 2.15],
      [3.7, 1.1],
    ],
  },
  /** where trunks are sawn, the face the stone is cut from, the crane and the bench of the mason */
  BUCK = { u: 0.3, v: 0.75 },
  FACE = { v: -1.75, w: 4.4, u: -0.6 },
  CRANE = { u: -2.75, v: 0.1, boom: 1.9, high: 2.7 },
  BENCH = { u: 0.35, v: 1.1 },
  /** the second of them, in a great place */
  BUCK2 = { u: 0.3, v: 2.7 },
  BENCH2 = { u: -1.25, v: 2.35 };
/** The roof over the place where they saw */
export const sawmill = (g: number): Box => ({ u: 0.55, v: g > 1 ? 1.75 : 0.8, w: 2.5, d: g > 1 ? 3.7 : 2.1 });
export const pilesOf = (f: Fun) => [...PILES[f.k!]!, ...MORE[f.k!]!.slice(0, gradeOf(f))];
export const racksOf = (f: Fun) => Array.from({ length: 1 + gradeOf(f) }, (_, i) => RACK.u - i * 1.15);
/** The face of a quarry reaches further into the hill */
export const faceOf = (f: Fun) => ({ ...FACE, w: FACE.w + gradeOf(f) * 1.1, u: FACE.u - gradeOf(f) * 0.55 });
/** How much more room they need, for those that grow */
export const grows = (f: Pick<Fun, 'k'>) => !!WIDER[f.k ?? 0];
const WIDER: Record<number, [w: number, d: number]> = {
  [FISHERY]: [2.3, 0.6],
  [LOGGING]: [1.4, 1.5],
  [QUARRY]: [1.7, 0.7],
};
/** Swings: how high they hang, how long they are, and how far apart from the middle of the playground */
export const SWINGS = { y: 1.92, rope: 1.42, at: [-1.95, -0.85] },
  /** the plank goes along v */
  SEESAW = { u: 1.65, y: 0.42, half: 1.3 },
  POLE = { y: 3.75, ring: 1.95 },
  BUTTS = { u: [-0.85, 0.85], far: 3.7, y: 0.95 },
  DECK = { w: 3.8, d: 2.2, v: -1.35, high: 0.36 };

const around = (n: number, r: number, start = 0) =>
  Array.from({ length: n }, (_, i): Pt => {
    const a = start + (i / n) * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
/** The logs around a fire: where the middle of each is, and which way it lies */
export const LOGS: [u: number, v: number, turn: number][] = [
  [1.35, 0.1, Math.PI / 2],
  [-1.35, 0.1, Math.PI / 2],
  [0, 1.45, 0],
];
/** Benches in front of the stage */
export const BENCHES: Pt[] = [
  [-0.95, 1.15],
  [0.95, 1.15],
  [-0.95, 2.05],
  [0.95, 2.05],
];
const PLACES: Place[][] = [
  LOGS.flatMap(([u, v, turn]) =>
    [-0.32, 0.32].map((e): Place => {
      const at: Pt = [u + Math.cos(turn) * e, v - Math.sin(turn) * e],
        k = 1.62;
      return { what: 'sit', at, by: [at[0] * k, at[1] * k + (turn ? 0 : 0.1)], face: [0, 0] };
    }),
  ),
  [
    ...SWINGS.at.map((u): Place => ({ what: 'swing', at: [u, 0], by: [u, 1.7], face: [u, 9], who: 'child' })),
    ...[1, -1].map((e): Place => ({
      what: 'seesaw',
      at: [SEESAW.u, e * (SEESAW.half - 0.16)],
      by: [SEESAW.u, e * 1.95],
      face: [SEESAW.u, 0],
      who: 'child',
    })),
  ],
  [
    [0.55, 0.42],
    [-0.55, 0.42],
    [0.55, -0.42],
    [-0.55, -0.42],
  ].map(([u, v]): Place => ({ what: 'lounge', at: [u!, v!], by: [u! * 2.3, v! * 2.2], face: [0, v! * -0.6] })),
  [
    ...[-0.22, 0.22].map((u): Place => ({
      what: 'dangle',
      at: [u, JETTY_LONG - 0.12],
      by: [0, JETTY_LONG - 0.9],
      face: [u, JETTY_LONG + 9],
    })),
    ...[0, 1, 2].map((): Place => ({
      what: 'swim',
      at: [0, JETTY_LONG - 0.35],
      by: [0, JETTY_LONG - 1.2],
      face: [0, JETTY_LONG + 9],
    })),
    ...[-1, 1].map((e): Place => ({
      what: 'angle',
      at: [e * 0.24, 2.6 + e * 0.35],
      by: [0, 2.6 + e * 0.35],
      face: [e * 9, 3.2 + e * 0.35],
    })),
  ],
  BUTTS.u.map((u): Place => ({
    what: 'shoot',
    at: [u, -3.5],
    by: [u, -4.1],
    face: [u, BUTTS.far],
    who: 'grown' as const,
  })),
  around(6, POLE.ring).map(([u, v]): Place => ({ what: 'dance', at: [u, v], by: [u * 1.25, v * 1.25], face: [0, 0] })),
  [
    ...[-0.75, 0.75].map((u): Place => ({
      what: 'perform',
      at: [u, DECK.v + 0.35],
      by: [Math.sign(u) * 2.45, DECK.v],
      face: [u * 0.6, 9],
      who: 'grown',
    })),
    ...BENCHES.flatMap(([u, v]) =>
      [-0.38, 0.38].map((e): Place => ({
        what: 'sit',
        at: [u + e, v],
        by: [u + e, v + 0.45],
        face: [(u + e) * 0.3, DECK.v],
      })),
    ),
  ],
  [
    {
      what: 'angle',
      at: [0, PIER_LONG - 0.3],
      by: [0, PIER_LONG - 1],
      face: [0, PIER_LONG + 9],
    },
  ],
  [],
  [],
];
/** The places people can take, in the land */
export const placesIn = (f: Fun): Place[] =>
  (TRADES[f.k ?? 0]?.places ?? PLACES[f.k ?? 0] ?? []).map((p) => ({
    ...p,
    at: from(f, ...p.at),
    by: from(f, ...p.by),
    face: from(f, ...p.face),
  }));

/** The land it takes: a circle, or a box and how far ahead the middle of it is */
const SIZE: ([r: number] | [w: number, d: number, ahead: number])[] = [
  [2.7],
  [5.8, 3.4, 0],
  [2.2, 1.8, 0],
  [1.3, 1.2, 0],
  [3.2, 8.4, 0],
  [2.9],
  [4.4, 5, 0],
  [6.4, 3.4, -1.8],
  [6.2, 5, 0],
  [7.6, 6.2, 0],
];
export function plot(f: Fun): Pick<House, 'x' | 'z' | 'a' | 'w' | 'd' | 'r'> {
  const [a, b, v = 0] = TRADES[f.k ?? 0]?.land ?? SIZE[f.k ?? 0]!;
  if (b === undefined) return { x: f.x, z: f.z, a: f.a, w: 0, d: 0, r: a };
  const [x, z] = from(f, 0, v),
    [w, d] = WIDER[f.k ?? 0] ?? [0, 0],
    g = gradeOf(f);
  return { x, z, a: f.a, w: a! + w * g, d: b + d * g };
}
/** A line around it, for showing which one is held */
export function rim(f: Fun): Pt[] {
  const p = plot(f);
  if (p.r) return around(33, p.r).map(([u, v]) => from(f, u, v));
  const e = p.w / 2,
    b = p.d - 0.1;
  if (f.k === HARBOUR || f.k === BOATYARD) {
    const e = f.k === HARBOUR ? p.w / 2 : 1.4,
      back = TRADES[f.k]!.land[2]! - p.d / 2,
      out = longOf(f) + (f.k === HARBOUR ? 2.4 : 0.8),
      w = p.w / 2;
    return [
      [-w, back],
      [w, back],
      [w, 0.1],
      [e, 0.1],
      [e, out],
      [-e, out],
      [-e, 0.1],
      [-w, 0.1],
      [-w, back],
    ].map(([u, v]) => from(f, u!, v!));
  }
  if (f.k === FISHERY)
    return [
      [-e, -b],
      [e, -b],
      [e, 0.1],
      [1, 0.1],
      [1, PIER_LONG + 0.3],
      [-1, PIER_LONG + 0.3],
      [-1, 0.1],
      [-e, 0.1],
      [-e, -b],
    ].map(([u, v]) => from(f, u!, v!));
  const ahead = TRADES[f.k ?? 0]?.land[2] ?? 0,
    long = (f.k ?? 0) === JETTY ? [-0.6, JETTY_LONG + 0.3] : [ahead - p.d / 2, ahead + p.d / 2],
    w = p.w / 2;
  return [
    [-w, long[0]!],
    [w, long[0]!],
    [w, long[1]!],
    [-w, long[1]!],
    [-w, long[0]!],
  ].map(([u, v]) => from(f, u!, v!));
}

const box = (u: number, v: number, w: number, d: number, soft = 0.35) =>
  1 - ss(-soft, soft, Math.max(Math.abs(u) - w / 2, Math.abs(v) - d / 2));
/** How worn the ground is by those who come, from 0 to 1, in its own frame */
export function worn(k: number, u: number, v: number, g = 0): number {
  if (g && WIDER[k]) {
    u /= 1 + g * 0.16;
    v /= 1 + g * 0.16;
  }
  const r = Math.hypot(u, v),
    trade = TRADES[k];
  if (trade)
    return (
      0.75 *
      Math.max(
        0,
        ...trade.bare.map((b) =>
          'w' in b ? box(u - b.u, v - b.v, b.w, b.d) : 1 - ss(-0.35, 0.35, Math.hypot(u - b[0], v - b[1]) - b[2]),
        ),
      )
    );
  if (k === CAMP) return Math.max(0.75 * (1 - ss(1, 2.1, r)), 0.7 * box(u, v + 2, 1.7, 1.7));
  if (k === PLAYGROUND)
    return 0.7 * Math.max(...SWINGS.at.map((at) => box(u - at, v, 0.5, 1.7)), box(u - SEESAW.u, v, 0.4, 3));
  if (k === PICNIC) return 0.6 * box(u, v, 1.8, 1.4, 0.25);
  if (k === ARCHERY)
    return (
      0.65 * Math.max(...BUTTS.u.map((at) => Math.max(box(u - at, v + 3.5, 0.5, 0.6), box(u - at, v - 3.6, 0.8, 0.6))))
    );
  if (k === MAYPOLE) return 0.75 * (1 - ss(0.45, 0.9, Math.abs(r - POLE.ring + 0.25)));
  if (k === STAGE) return Math.max(0.6 * box(u, v - DECK.v, DECK.w, DECK.d), 0.5 * box(u, v - 1.3, 3.4, 1.8));
  if (k === FISHERY) return 0.55 * Math.max(box(u, v + 1.2, 1.7, 2.6), box(u + 0.4, v + 0.7, 5, 0.6));
  if (k === LOGGING) return 0.6 * Math.max(1 - ss(0.9, 2.4, Math.hypot(u - 0.4, v - 0.2)), box(u, v + 0.3, 3.6, 1));
  if (k === QUARRY) return 0.95 * box(u + 0.2, v + 0.1, 6, 4.4, 0.7);
  return 0;
}

const depth = (x: number, z: number) => Math.max(0, samp(W, x, z)) - samp(H, x, z);
/** The nearest place where land and water meet, and straight out from there */
export function shoreBy(x: number, z: number): { at: Pt; out: number } | null {
  let best = 6,
    shore: Pt | null = null;
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2,
      s = Math.sin(a),
      c = Math.cos(a),
      wet = depth(x, z) > 0;
    for (let d = 0.2; d < best; d += 0.2)
      if (depth(x + s * d, z + c * d) > 0 !== wet) {
        best = d;
        shore = [x + s * (d - 0.1), z + c * (d - 0.1)];
        break;
      }
  }
  if (!shore) return null;
  let [u, v] = [0, 0];
  for (let k = 0; k < 48; k++)
    for (const d of [0.8, 1.6, 2.4]) {
      const [s, c] = [Math.sin((k / 48) * Math.PI * 2), Math.cos((k / 48) * Math.PI * 2)],
        e = depth(shore[0] + s * d, shore[1] + c * d) > 0 ? 1 : -1;
      [u, v] = [u + e * s, v + e * c];
    }
  return { at: shore, out: Math.atan2(u, v) };
}
/** Where a jetty goes from land nearest to a point, or null when there is no water worth the while */
export function moor(x: number, z: number, long = JETTY_LONG): Pick<Fun, 'x' | 'z' | 'a'> | null {
  const steps = [1, 1.8, 2.6, 3.4, 4.2, 5, 5.8, 6.6].filter((d) => d < long + 0.7),
    by = shoreBy(x, z);
  if (!by) return null;
  const { at: shore, out } = by;
  let deep = 0,
    most = -Infinity,
    a = 0;
  for (let k = 0; k < 48; k++) {
    const t = (k / 48) * Math.PI * 2;
    let sum = 0;
    // all the way out over water, and as deep as can be at the end
    for (const d of steps) {
      const w = depth(shore[0] + Math.sin(t) * d, shore[1] + Math.cos(t) * d);
      sum += w > 0.05 ? clamp(w, 0, 0.9) : -1;
    }
    // a little less deep is better than along the shore
    const good = sum + 1.6 * Math.cos(t - out);
    if (sum > 1.2 && good > most) [most, deep, a] = [good, sum, t];
  }
  return deep > 1.2 ? { x: shore[0], z: shore[1], a } : null;
}
/** Height of the planks of a jetty */
export const planks = (f: Fun) =>
  Math.max(
    // the land matters only to one that is drawn where it cannot be
    ...[1.5, 3, longOf(f)].map((v) => Math.max(0, samp(W, ...from(f, 0, v)), samp(H, ...from(f, 0, v)))),
  ) + JETTY_HIGH;
/** Height of the slip in a yard for boats: from the land and down into the water */
export const slipAt = (f: Fun, v: number) =>
  Math.max(
    samp(H, ...from(f, 0.9, v)) + 0.14,
    mix(
      samp(H, ...from(f, 0, -3.6)) + 0.18,
      Math.max(0, samp(W, ...from(f, 0.9, 3))) - 0.3,
      clamp((v + 5) / 6.8, 0, 1.4),
    ),
  );
/** Height of the floor of a stage: level, and over the ground everywhere */
export const boards = (f: Fun) =>
  Math.max(
    ...[-1, 0, 1].flatMap((i) =>
      [-1, 0, 1].map((j) => samp(H, ...from(f, (i * DECK.w) / 2, DECK.v + (j * DECK.d) / 2))),
    ),
  ) + DECK.high;
/** What one can walk on there, above the ground */
export function floors(f: Fun): { x: number; z: number; y: number }[] {
  const out: { x: number; z: number; y: number }[] = [],
    add = (u: number, v: number, y: number) => {
      const [x, z] = from(f, u, v);
      out.push({ x, z, y });
    };
  if (f.k === HARBOUR) {
    const y = planks(f);
    for (let u = -QUAY.half + 0.3; u <= QUAY.half - 0.2; u += 0.5)
      for (let v = 0.2; v <= QUAY.out - 0.3; v += 0.4) add(u, v, y);
  } else if (ashore(f) && f.k !== BOATYARD) for (let v = 0.2; v <= longOf(f); v += 0.3) add(0, v, planks(f));
  if (f.k === PAVILION) {
    const y = samp(H, f.x, f.z);
    for (let u = -1.8; u <= 1.8; u += 0.45)
      for (let v = -1.8; v <= 2.1; v += 0.45) if (Math.hypot(u, v) < 2.15) add(u, v, y + DAIS);
    for (const e of [-0.35, 0.35]) for (const [i, v] of [3, 2.72, 2.44].entries()) add(e, v, y + 0.2 + i * 0.17);
  }
  if (f.k === STAGE)
    for (let u = -DECK.w / 2 + 0.7; u <= DECK.w / 2 - 0.6; u += 0.6)
      for (let v = -DECK.d / 2 + 0.7; v <= DECK.d / 2 - 0.6; v += 0.4) add(u, DECK.v + v, boards(f));
  return out;
}
const wallsOf = (f: Fun): Pt[] => {
  const { u, v, w, d } = hutOf(f),
    side = [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5];
  return side.flatMap((e): Pt[] => [
    [u + e * w, v - d / 2],
    [u + e * w, v + d / 2 - 0.15],
    [u - w / 2, v + e * (d - 0.15)],
    [u + w / 2, v + e * (d - 0.15)],
  ]);
};
/** Right in front of the door of the hut there */
export const doorOf = (f: Fun): Pt => {
  const door = TRADES[f.k ?? 0]?.door;
  if (door) return from(f, ...door);
  const h = hutOf(f);
  return from(f, h.u, h.v + h.d / 2 + 0.28);
};
const postsOf = (b: Box): Pt[] =>
  [-1, 1].flatMap((e) => [-1, 1].map((q): Pt => [b.u + (e * b.w) / 2, b.v + (q * b.d) / 2]));
/** Points all along the sides of a box, close enough that nobody slips through */
const sidesOf = ({ u, v, w, d }: Box): Pt[] => {
  const [n, m] = [Math.ceil(w / 0.45), Math.ceil(d / 0.45)];
  return [
    ...Array.from({ length: n + 1 }, (_, i) => [-d / 2, d / 2].map((e): Pt => [u + (i / n - 0.5) * w, v + e])).flat(),
    ...Array.from({ length: m + 1 }, (_, i) => [-w / 2, w / 2].map((e): Pt => [u + e, v + (i / m - 0.5) * d])).flat(),
  ];
};
/** Ground that is made level for it */
export const flats = (f: Fun): Pick<House, 'x' | 'z' | 'a' | 'w' | 'd' | 'r'>[] => {
  const trade = TRADES[f.k ?? 0];
  if (!trade) return [];
  if (!trade.flat) return [plot(f)];
  return trade.flat.map(({ u, v, w, d }) => {
    const [x, z] = from(f, u, v);
    return { x, z, a: f.a, w, d };
  });
};
/** What one cannot walk through */
export function solids(f: Fun): Pt[] {
  const k = f.k ?? 0,
    trade = TRADES[k],
    l: Pt[] = trade
      ? [
          ...(trade.walls ?? []).flatMap(sidesOf),
          ...(trade.discs ?? []).flatMap(([u, v, r]) =>
            around(Math.ceil((r * 6.283) / 0.45), r).map(([a, b]): Pt => [u + a, v + b]),
          ),
          ...(trade.posts ?? []),
        ]
      : k === CAMP
        ? [...around(8, 0.4), ...[-0.5, 0, 0.5].flatMap((u) => [-2.7, -2.3, -1.9, -1.5].map((v): Pt => [u, v]))]
        : k === PLAYGROUND
          ? [[-2.75, 0], [-0.05, 0], ...[-1, -0.5, 0, 0.5, 1].map((v): Pt => [SEESAW.u, v])]
          : k === ARCHERY
            ? BUTTS.u.flatMap((u) => [-0.3, 0, 0.3].map((e): Pt => [u + e, BUTTS.far]))
            : k === MAYPOLE
              ? [[0, 0]]
              : k === STAGE
                ? Array.from({ length: 13 }, (_, i): Pt => [(i / 6 - 1) * (DECK.w / 2), DECK.v - DECK.d / 2])
                : k === FISHERY
                  ? [
                      ...wallsOf(f),
                      ...racksOf(f).flatMap((u) => [-1, -0.5, 0, 0.5, 1].map((e): Pt => [u, RACK.v + e * 0.9])),
                    ]
                  : k === LOGGING
                    ? [...wallsOf(f), ...(gradeOf(f) ? postsOf(sawmill(gradeOf(f))) : [])]
                    : k === QUARRY
                      ? [
                          ...wallsOf(f),
                          ...Array.from({ length: 16 }, (_, i): Pt => [
                            faceOf(f).u + (i / 15 - 0.5) * faceOf(f).w,
                            FACE.v,
                          ]),
                          [CRANE.u, CRANE.v],
                        ]
                      : [];
  return l.map(([u, v]) => from(f, u, v));
}
/** Where the fire is */
export const fire = (f: Fun): [number, number, number] => [f.x, samp(H, f.x, f.z) + 0.42, f.z];
export const fires = () => st.fun.filter((f) => !f.k);
