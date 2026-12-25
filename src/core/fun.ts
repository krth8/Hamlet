import { H, W, samp } from './grid';
import { clamp, mix, ss } from './math';
import type { Act, Kit, Look } from '../life/being';
import { BOATYARD, DAIS, HARBOUR, PAVILION, QUAY, SLIPS, TRADES, expands, tradeOf, type Land } from './trades';
import { GROUND, LAWN, PLAY, RANGE, buttsIn, campIn, lawnIn, rangeIn, toysIn, type Toy } from './plots';
import { sizeIn, type Span } from './size';
import type { Fun, House, Pt } from './types';
import { st } from './village';

/** Places to spend an idle hour. What more there is follows in core/trades, and what they are for is in core/catalog. */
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
  // up a ladder and down again, on foot or on the seat of one's trousers
  | 'slide'
  | 'climb'
  // in through a door, or busy with `act` on the spot
  | 'call'
  | 'do';
export interface Place {
  what: Doing;
  /** where they are, where they come from, and what they look at */
  at: Pt;
  by: Pt;
  face: Pt;
  /** a corner on the way between the two */
  via?: Pt;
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
  const trade = tradeOf(f);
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
export const crewOf = (f: Fun) => tradeOf(f)?.crew ?? (HUTS[f.k ?? 0] ? 2 + 2 * gradeOf(f) : 0);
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
/** Those with room in them, which are pulled larger by their sides */
const SPANS: Record<number, Span> = { [CAMP]: GROUND, [PLAYGROUND]: PLAY, [PICNIC]: LAWN, [ARCHERY]: RANGE };
export const spanOf = (f: Pick<Fun, 'k'>): Span | undefined => SPANS[f.k ?? 0] ?? TRADES[f.k!]?.span;
/** and all others that become larger, step by step */
export const steps = (f: Pick<Fun, 'k'>) => !spanOf(f) && (!isBuilt(f) || !!WIDER[f.k ?? 0] || expands(f.k ?? 0));
export const grows = (f: Pick<Fun, 'k'>) => !!spanOf(f) || steps(f);
export const rangeOf = (f: Fun) => {
  const [w, d] = sizeIn(RANGE, f);
  return { all: buttsIn(w), ...rangeIn(d), w, d };
};
export const campOf = (f: Fun) => campIn(...sizeIn(GROUND, f));
export const lawnOf = (f: Fun) => lawnIn(...sizeIn(LAWN, f));
/** The middle of each thing of some kind to play with */
export const toysOf = (f: Fun, what: Toy): Pt[] =>
  toysIn(...sizeIn(PLAY, f)).flatMap((o) => (o.what === what ? [[o.u, o.v] as Pt] : []));
/** How much more room the huts need */
const WIDER: Record<number, [w: number, d: number]> = {
  [FISHERY]: [2.3, 0.6],
  [LOGGING]: [1.4, 1.5],
  [QUARRY]: [1.7, 0.7],
};
/** Benches far out around a maypole: the middle of each, and which way it stands */
export const RESTS: [u: number, v: number, turn: number][] = [0.75, -0.75, 1.75, -1.75].map((a) => [
  Math.sin(a) * 3.85,
  Math.cos(a) * 3.85,
  a,
]);
/** Swings: how high they hang, how long they are, and how far apart from the middle of the two */
export const SWINGS = { y: 1.92, rope: 1.42, at: [-0.55, 0.55] },
  /** the plank goes along v */
  SEESAW = { y: 0.42, half: 1.3 },
  POLE = { y: 3.75, ring: 1.95 },
  /** how high up the middle of a target is */
  BUTT = 0.95,
  DECK = { w: 3.8, d: 2.2, v: -1.35, high: 0.36 };

const around = (n: number, r: number, start = 0) =>
  Array.from({ length: n }, (_, i): Pt => {
    const a = start + (i / n) * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * r];
  });
/** Swings hang in pairs */
export const swingsOf = (f: Fun): Pt[] => toysOf(f, 'swings').flatMap(([u, v]) => SWINGS.at.map((e): Pt => [u + e, v])),
  /** where one climbs up to the slide, sits down and lands, and where it is good to stand around it. From its middle. */
  SLIDE = {
    foot: [-1.5, 0],
    top: [-0.85, 0],
    end: [1.5, 0],
    by: [-0.75, 1],
    off: [1.6, 1.1],
    high: 1.25,
  } satisfies Record<string, Pt | number>,
  SANDBOX = { w: 1.9, d: 1.8 },
  /** a hut up in a tree, and the ladder to it */
  TREEHOUSE = { v: -0.5, high: 1.75, foot: [0, 1.35] as Pt, top: [0, 0.25] as Pt },
  /** a long table when there are many on the grass */
  TABLE = { w: 3.4, d: 0.7 };
/** The end of a jetty becomes a wide deck: half its width, and where it begins. With a hut and a tower to dive from. */
export const HEADS = [JETTY_WIDE, 1.5, 2.5],
  HEAD = 3,
  CABIN: Box = { u: -1.75, v: 3.45, w: 0.95, d: 0.8 },
  TOWER = { u: 1.8, v: 3.95, high: 1.15 };
/** How far out the posts with pennants stand around a maypole */
export const postsAt = (g: number) => 2.75 + 0.85 * g;
/** Benches in front of the stage */
export const benchesOf = (g: number): Pt[] => [
  ...[1.15, 2.05, 2.95, 3.85].slice(0, g ? 4 : 2).flatMap((v) => [-0.95, 0.95].map((u): Pt => [u, v])),
  ...(g > 1 ? [1.6, 2.5, 3.4].flatMap((v) => [-2.85, 2.85].map((u): Pt => [u, v])) : []),
];
const add = ([a, b]: Pt, [c, d]: Pt): Pt => [a + c, b + d];
const doing = (act: Act, at: Pt, face: Pt, more: Partial<Place> = {}): Place => ({
    what: 'do',
    act,
    at,
    by: at,
    face,
    ...more,
  }),
  child = { who: 'child' as const };
const PLACES: Record<number, (g: number, f: Fun) => Place[]> = {
  [CAMP]: (_, f) => {
    const { tents, logs, large } = campOf(f);
    return [
      ...logs.flatMap(({ u, v, a }) =>
        [-0.32, 0.32].map((e): Place => {
          const at: Pt = [u + Math.cos(a) * e, v - Math.sin(a) * e],
            k = large ? 1.33 : 1.62;
          return { what: 'sit', at, by: [at[0] * k, at[1] * k + (large || a ? 0 : 0.1)], face: [0, 0] };
        }),
      ),
      // somebody stirs the pot, and some have gone to lie down
      ...(large ? [doing('sweep', [0.62, -0.62], [0, 0], { who: 'grown', kit: 'stick', time: 14 })] : []),
      ...tents.slice(1).map(({ u, v, a }): Place => {
        const to = (r: number): Pt => [u + Math.sin(a) * r, v + Math.cos(a) * r];
        return { what: 'lounge', at: to(0.75), by: to(-0.4), face: to(-9) };
      }),
    ];
  },
  [PLAYGROUND]: (_, f) => [
    ...swingsOf(f).map(([u, v]): Place => ({
      what: 'swing',
      at: [u, v],
      by: [u, v + 1.65],
      face: [u, v + 9],
      ...child,
    })),
    ...toysOf(f, 'seesaw').flatMap(([u, v]) =>
      [1, -1].map((e): Place => ({
        what: 'seesaw',
        at: [u, v + e * (SEESAW.half - 0.16)],
        by: [u, v + e * 1.7],
        face: [u, v],
        ...child,
      })),
    ),
    ...toysOf(f, 'slide').flatMap((c) =>
      [0, 1].map((): Place => ({
        what: 'slide',
        at: add(c, SLIDE.foot),
        by: add(c, SLIDE.by),
        face: add(c, SLIDE.top),
        ...child,
      })),
    ),
    ...toysOf(f, 'sand').flatMap(([u, v]) =>
      (
        [
          [-0.45, 0.3],
          [0.5, 0.35],
          [0.05, -0.45],
        ] as Pt[]
      ).map(([a, b], i) => doing('weed', [u + a, v + b], [u, v], { by: [u + a, v + 1.3], time: 9 + i * 3, ...child })),
    ),
    ...toysOf(f, 'tree').flatMap(([u, v]) =>
      [-0.35, 0.35].map((e): Place => ({
        what: 'climb',
        act: 'wave',
        at: [u + e, v + TREEHOUSE.top[1]],
        by: [u, v + TREEHOUSE.foot[1]],
        face: [u + e * 4, v + 9],
        high: TREEHOUSE.high,
        ...child,
      })),
    ),
  ],
  [PICNIC]: (_, f) => {
    const { blankets, tables } = lawnOf(f);
    return [
      ...blankets.flatMap(([x, z]) =>
        [
          [0.55, 0.42],
          [-0.55, 0.42],
          [0.55, -0.42],
          [-0.55, -0.42],
        ].map(([u, v]): Place => ({
          what: 'lounge',
          at: [x + u!, z + v!],
          by: [x + u! * 2.3, z + v! * 2.2],
          face: [x, z + v! * -0.6],
        })),
      ),
      ...tables.flatMap(([x, z]) =>
        [-1, 1].flatMap((e) =>
          [-1.2, -0.4, 0.4, 1.2].map((u): Place => ({
            what: 'sit',
            at: [x + u, z + e * 0.6],
            by: [x + u, z + e * 1.05],
            face: [x + u, z],
          })),
        ),
      ),
    ];
  },
  [JETTY]: (g) => [
    ...[-0.22, 0.22, ...(g ? [-0.95, 0.95] : [])].map((u): Place => ({
      what: 'dangle',
      at: [u, JETTY_LONG - 0.12],
      by: [0, JETTY_LONG - 0.9],
      face: [u, JETTY_LONG + 9],
    })),
    ...[0, 1, 2, 3].slice(0, 3 + (g ? 1 : 0)).map((): Place => ({
      what: 'swim',
      at: [0, JETTY_LONG - 0.35],
      by: [0, JETTY_LONG - 1.2],
      face: [0, JETTY_LONG + 9],
    })),
    ...[-1, 1].map((e): Place => ({
      what: 'angle',
      at: [e * 0.24, 2.35 + e * 0.35],
      by: [0, 2.35 + e * 0.35],
      face: [e * 9, 2.95 + e * 0.35],
    })),
    // in the sun on the wide deck
    ...(g
      ? [-1, 1].map((e): Place => ({
          what: 'lounge',
          at: g > 1 ? [e < 0 ? -0.75 : 0.85, 3.45] : [e * 1.05, 3.45],
          by: [0, 3.3],
          face: [e * 0.8, 9],
        }))
      : []),
    ...(g > 1
      ? [
          ...[0, 1].map((): Place => ({
            what: 'swim',
            at: [TOWER.u, TOWER.v + 0.25],
            by: [0, TOWER.v],
            via: [TOWER.u - 0.75, TOWER.v],
            face: [TOWER.u, JETTY_LONG + 9],
            high: TOWER.high,
            who: 'grown',
          })),
          {
            what: 'call',
            at: [CABIN.u, CABIN.v + 0.1],
            by: [0, CABIN.v + 0.65],
            via: [CABIN.u, CABIN.v + 0.65],
            face: [CABIN.u, CABIN.v - 9],
            time: 9,
          } as Place,
        ]
      : []),
  ],
  [ARCHERY]: (_, f) => {
    const { all, line, far } = rangeOf(f),
      last = all[all.length - 1]!;
    return [
      ...all.map((u): Place => ({ what: 'shoot', at: [u, line], by: [u, line - 0.6], face: [u, far] })),
      // and those who look on
      ...(all.length > 2
        ? [-1, 1].map((q, i) => doing(i ? 'cheer' : 'talk', [q * (last - 0.85), line - 0.6], [q * 0.8, 0], { time: 9 }))
        : []),
    ];
  },
  [MAYPOLE]: (g) => [
    ...around(6, POLE.ring).map(([u, v]): Place => ({
      what: 'dance',
      at: [u, v],
      by: [u * 1.25, v * 1.25],
      face: [0, 0],
    })),
    // a ring around the ring, and then those who play for them and those who rest
    ...(g ? around(8, 2.75, 0.2) : []).map(([u, v]): Place => ({
      what: 'dance',
      at: [u, v],
      by: [u * 1.15, v * 1.15],
      face: [0, 0],
    })),
    ...(g > 1
      ? [
          ...[-0.35, 0.35].map((u, i) =>
            doing('strum', [u, -3.75], [u, 0], { who: 'grown', time: 30, look: i ? 'archer' : 'bard' }),
          ),
          ...RESTS.flatMap(([u, v, turn]) =>
            [-0.35, 0.35].map((e): Place => {
              const at: Pt = [u + Math.cos(turn) * e, v - Math.sin(turn) * e];
              return { what: 'sit', at, by: [at[0] * 0.87, at[1] * 0.87], face: [0, 0] };
            }),
          ),
        ]
      : []),
  ],
  [STAGE]: (g) => [
    ...[-0.75, 0.75].map((u): Place => ({
      what: 'perform',
      at: [u, DECK.v + 0.35],
      by: [Math.sign(u) * 2.45, DECK.v],
      face: [u * 0.6, 9],
      who: 'grown',
    })),
    ...benchesOf(g).flatMap(([u, v]) =>
      [-0.38, 0.38].map((e): Place => ({
        what: 'sit',
        at: [u + e, v],
        by: [u + e, v + 0.45],
        face: [(u + e) * 0.3, DECK.v],
      })),
    ),
  ],
  [FISHERY]: () => [
    {
      what: 'angle',
      at: [0, PIER_LONG - 0.3],
      by: [0, PIER_LONG - 1],
      face: [0, PIER_LONG + 9],
    },
  ],
};
/** The places people can take, in the land */
export const placesIn = (f: Fun): Place[] =>
  (tradeOf(f)?.places ?? PLACES[f.k ?? 0]?.(gradeOf(f), f) ?? []).map((p) => ({
    ...p,
    at: from(f, ...p.at),
    by: from(f, ...p.by),
    via: p.via && from(f, ...p.via),
    face: from(f, ...p.face),
  }));

/** The land each takes, and what it takes when it has grown. The huts grow by WIDER instead, and some have a Span. */
const SIZE: Land[][] = [
  [],
  [],
  [],
  [
    [1.3, 1.2, 0],
    [1.3, 1.2, 0],
    [1.3, 1.2, 0],
  ],
  [],
  [[2.9], [3.75], [4.6]],
  [
    [4.4, 5, 0],
    [4.8, 6.9, 0.95],
    [8, 6.9, 0.95],
  ],
  [[6.4, 3.4, -1.8]],
  [[6.2, 5, 0]],
  [[7.6, 6.2, 0]],
];
export function landOf(f: Pick<Fun, 'k' | 'g' | 'w' | 'd'>): Land {
  const span = spanOf(f);
  if (span) return [...sizeIn(span, f), span.ahead ?? 0];
  const g = gradeOf(f),
    trade = tradeOf(f);
  if (trade) return trade.land;
  const all = SIZE[f.k ?? 0]!,
    land = all[g] ?? all[0]!,
    [w, d] = WIDER[f.k ?? 0] ?? [0, 0];
  return land.length === 1 ? land : [land[0] + w * g, land[1] + d * g, land[2]];
}
export function plot(f: Fun): Pick<House, 'x' | 'z' | 'a' | 'w' | 'd' | 'r'> {
  const [a, b, v = 0, u = 0] = landOf(f);
  if (b === undefined) return { x: f.x, z: f.z, a: f.a, w: 0, d: 0, r: a };
  const [x, z] = from(f, u, v);
  return { x, z, a: f.a, w: a, d: b };
}
/** A line around it, for showing which one is held */
export function rim(f: Fun): Pt[] {
  const p = plot(f);
  if (p.r) return around(33, p.r).map(([u, v]) => from(f, u, v));
  const e = p.w / 2,
    b = p.d - 0.1,
    [, , ahead = 0, aside = 0] = landOf(f);
  if (f.k === JETTY && gradeOf(f)) {
    const wide = HEADS[gradeOf(f)]! + 0.2;
    return [
      [-e, -0.6],
      [e, -0.6],
      [e, HEAD - 0.2],
      [wide, HEAD - 0.2],
      [wide, JETTY_LONG + 0.3],
      [-wide, JETTY_LONG + 0.3],
      [-wide, HEAD - 0.2],
      [-e, HEAD - 0.2],
      [-e, -0.6],
    ].map(([u, v]) => from(f, u!, v!));
  }
  if (f.k === HARBOUR || f.k === BOATYARD) {
    const back = ahead - p.d / 2,
      out = longOf(f) + (f.k === HARBOUR ? 2.4 : 0.8),
      [l, r] = [aside - p.w / 2, aside + p.w / 2],
      // what goes out into the water, from the right
      parts =
        f.k === HARBOUR
          ? [[-QUAY.half - 0.3, QUAY.half + 0.3]]
          : [...(gradeOf(f) > 1 ? [[SLIPS[1]! - 1.4, SLIPS[1]! + 1.4]] : []), [-1.4, 1.4]];
    return [
      [l, back],
      [r, back],
      [r, 0.1],
      ...parts.flatMap(([a, b]) => [
        [b!, 0.1],
        [b!, out],
        [a!, out],
        [a!, 0.1],
      ]),
      [l, 0.1],
      [l, back],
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
  const long = (f.k ?? 0) === JETTY ? [-0.6, JETTY_LONG + 0.3] : [ahead - p.d / 2, ahead + p.d / 2],
    w = p.w / 2;
  return [
    [-w, long[0]!],
    [w, long[0]!],
    [w, long[1]!],
    [-w, long[1]!],
    [-w, long[0]!],
  ].map(([u, v]) => from(f, u! + aside, v!));
}

const box = (u: number, v: number, w: number, d: number, soft = 0.35) =>
  1 - ss(-soft, soft, Math.max(Math.abs(u) - w / 2, Math.abs(v) - d / 2));
/** How worn the ground is by those who come, from 0 to 1, at each point in its own frame */
export function wornIn(f: Fun): (u: number, v: number) => number {
  if (f.k === ARCHERY) {
    const { all, line, far } = rangeOf(f);
    return (u, v) =>
      0.65 *
      Math.max(...all.map((at) => Math.max(box(u - at, v - line, 0.5, 0.6), box(u - at, v - far + 0.1, 0.8, 0.6))));
  }
  if (!f.k) {
    const { tents, logs, large } = campOf(f),
      out = large ? Math.hypot(logs[0]!.u, logs[0]!.v) - 0.2 : 1;
    return (u, v) =>
      Math.max(
        0.75 * (1 - ss(out, out + 1.1, Math.hypot(u, v))),
        // turned so that each tent is straight ahead
        ...tents.map((t) => {
          const [c, s] = [Math.cos(t.a), Math.sin(t.a)],
            [x, y] = [u - t.u, v - t.v];
          return 0.7 * box(c * x - s * y, s * x + c * y - 0.58, 1.7, 1.7);
        }),
      );
  }
  if (f.k === PLAYGROUND) {
    const at = (what: Toy) => toysOf(f, what),
      all = [
        ...swingsOf(f).map((p) => [...p, 0.5, 1.7]),
        ...at('seesaw').map((p) => [...p, 0.4, 3]),
        ...at('slide').flatMap((p) => [
          [...add(p, SLIDE.foot), 0.6, 0.6],
          [...add(p, SLIDE.end), 0.8, 0.7],
        ]),
        ...at('tree').map((p) => [...p, 1.8, 1.8]),
      ] as [number, number, number, number][],
      sand = at('sand');
    return (u, v) =>
      0.7 *
      Math.max(
        ...all.map(([a, b, w, d]) => box(u - a, v - b, w, d)),
        // no grass comes up through the sand
        ...sand.map(([a, b]) => 1.4 * box(u - a, v - b, SANDBOX.w, SANDBOX.d, 0.2)),
      );
  }
  if (f.k === PICNIC) {
    const { blankets, tables } = lawnOf(f);
    return (u, v) =>
      0.6 *
      Math.max(
        ...blankets.map(([a, b]) => box(u - a, v - b, 1.8, 1.4, 0.25)),
        ...tables.map(([a, b]) => box(u - a, v - b, TABLE.w, 1.7)),
      );
  }
  const trade = tradeOf(f);
  if (trade)
    return (u, v) =>
      0.75 *
      Math.max(
        0,
        ...trade.bare.map((b) =>
          'w' in b ? box(u - b.u, v - b.v, b.w, b.d) : 1 - ss(-0.35, 0.35, Math.hypot(u - b[0], v - b[1]) - b[2]),
        ),
      );
  return (u, v) => worn(f.k!, u, v, gradeOf(f));
}
function worn(k: number, u: number, v: number, g: number): number {
  if (g && WIDER[k]) {
    u /= 1 + g * 0.16;
    v /= 1 + g * 0.16;
  }
  const r = Math.hypot(u, v);
  if (k === MAYPOLE)
    return (
      0.75 * Math.max(...[POLE.ring, 2.75].slice(0, g ? 2 : 1).map((q) => 1 - ss(0.45, 0.9, Math.abs(r - q + 0.25))))
    );
  if (k === STAGE)
    return Math.max(
      0.6 * box(u, v - DECK.v, DECK.w, DECK.d),
      0.5 * (g ? box(u, v - 2.3, g > 1 ? 7.2 : 3.4, 3.8) : box(u, v - 1.3, 3.4, 1.8)),
    );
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
/** Height of one of the slips in a yard for boats: from the land and down into the water */
export const slipAt = (f: Fun, v: number, u = SLIPS[0]!) =>
  Math.max(
    samp(H, ...from(f, u, v)) + 0.14,
    mix(
      samp(H, ...from(f, 0, -3.6)) + 0.18,
      Math.max(0, samp(W, ...from(f, u, 3))) - 0.3,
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
  } else if (ashore(f) && f.k !== BOATYARD) {
    const y = planks(f);
    for (let v = 0.2; v <= longOf(f); v += 0.3) add(0, v, y);
    const half = f.k === JETTY && gradeOf(f) ? HEADS[gradeOf(f)]! : 0;
    for (let u = -half + 0.2; u <= half - 0.15; u += 0.4)
      for (let v = HEAD + 0.25; v <= JETTY_LONG - 0.1; v += 0.4)
        if (gradeOf(f) < 2 || Math.abs(u - CABIN.u) > 0.6 || v > CABIN.v + 0.5) add(u, v, y);
  }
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
/** Right in front of the door there */
export const doorOf = (f: Fun): Pt => {
  const door = tradeOf(f)?.door;
  if (door) return from(f, ...door);
  const h = hutOf(f);
  return from(f, h.u, h.v + h.d / 2 + 0.28);
};
/** and of all of them, when there are more */
export const doorsOf = (f: Fun): Pt[] => tradeOf(f)?.doors?.map((d) => from(f, ...d)) ?? [doorOf(f)];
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
  const trade = tradeOf(f);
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
    g = gradeOf(f),
    trade = tradeOf(f),
    l: Pt[] = trade
      ? [
          ...(trade.walls ?? []).flatMap(sidesOf),
          ...(trade.discs ?? []).flatMap(([u, v, r]) =>
            around(Math.ceil((r * 6.283) / 0.45), r).map(([a, b]): Pt => [u + a, v + b]),
          ),
          ...(trade.posts ?? []),
        ]
      : k === CAMP
        ? [
            ...around(8, 0.4),
            ...campOf(f).tents.flatMap(({ u, v, a }) =>
              [-0.5, 0, 0.5].flatMap((e) =>
                [1.28, 0.88, 0.48, 0.08].map((d): Pt => {
                  const [c, s] = [Math.cos(a), Math.sin(a)];
                  return [u + c * e + s * d, v + c * d - s * e];
                }),
              ),
            ),
          ]
        : k === PLAYGROUND
          ? [
              ...toysOf(f, 'swings').flatMap(([u, v]) => [-1.35, 1.35].map((e): Pt => [u + e, v])),
              ...toysOf(f, 'seesaw').flatMap(([u, v]) => [-1, -0.5, 0, 0.5, 1].map((e): Pt => [u, v + e])),
              ...toysOf(f, 'slide').flatMap(([u, v]) => [-0.85, -0.4, 0.05, 0.5, 0.95].map((e): Pt => [u + e, v])),
              ...toysOf(f, 'tree').flatMap(([u, v]) => around(6, 0.35).map((p) => add(p, [u, v + TREEHOUSE.v]))),
            ]
          : k === PICNIC
            ? lawnOf(f).tables.flatMap(([u, v]) => sidesOf({ u, v, ...TABLE }))
            : k === ARCHERY
              ? rangeOf(f).all.flatMap((u) => [-0.3, 0, 0.3].map((e): Pt => [u + e, rangeOf(f).far]))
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
