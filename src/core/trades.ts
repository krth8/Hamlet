import type { Act, Kit, Look } from '../life/being';
import type { Box, Place } from './fun';
import {
  ALLEYS,
  BREW,
  DRILL,
  FIELD,
  GARDEN,
  MILLS,
  SQUARE,
  STORES,
  YARD,
  brewIn,
  drillIn,
  gardenIn,
  gridIn,
  longer,
  marketIn,
  schoolIn,
  type Grid,
  type Rows,
} from './plots';
import { sizeIn, type Span } from './size';
import type { Pt } from './types';

/**
 * Everything the village has besides its houses, from the carousel to the harbour: how much land it takes, what is in
 * the way there, who works in it and what people come for. All in its own frame, where v is forward, out of the door.
 * What it is for is in core/catalog, what it looks like in generators/places, and what its people do in life/trades.
 */
export const CAROUSEL = 10,
  FOUNTAIN = 11,
  PAVILION = 12,
  SKITTLES = 13,
  BALLOON = 14,
  MAZE = 15,
  BATH = 16,
  WINDMILL = 17,
  WATERMILL = 18,
  STOREHOUSE = 19,
  HUNTER = 20,
  BREWERY = 21,
  MARKET = 22,
  HERBS = 23,
  DOCTOR = 24,
  HOSPITAL = 25,
  MINE = 26,
  CHARCOAL = 27,
  SMELTER = 28,
  SCHOOL = 29,
  LIBRARY = 30,
  BARRACKS = 31,
  LOOKOUT = 32,
  HARBOUR = 33,
  BOATYARD = 34,
  CARTWRIGHT = 35;

/** A circle, or a box, how far ahead the middle of it is and how far to the side */
export type Land = [r: number] | [w: number, d: number, ahead: number, side?: number];
/** Middle and radius */
type Disc = readonly [u: number, v: number, r: number];
export interface Trade {
  land: Land;
  /** how large it can be pulled, if there is room in it. The rest here is as it is when it is put down. */
  span?: Span;
  /** what cannot be walked through */
  walls?: Box[];
  discs?: Disc[];
  posts?: Pt[];
  /** right in front of the door */
  door?: Pt;
  /** all of them, when there are more. Those who work there share them out among themselves. */
  doors?: Pt[];
  /** ground that is levelled, when that is not all of it */
  flat?: Box[];
  /** where feet have worn the grass away */
  bare: (Box | Disc)[];
  /** how many live and work there */
  crew?: number;
  /** how much they make and need, next to one that was just put down */
  much?: number;
  /** what it has to have close by */
  needs?: 'trees' | 'cliff' | 'lake' | 'brook';
  /** how high it is where it is highest, and where that is */
  tall: [high: number, r: number, u?: number, v?: number];
  /** how much people care to come by day, in the evening and at night, and how much more children do */
  lure?: [number, number, number];
  young?: number;
  places?: Place[];
  /** where smoke or steam rises */
  smoke?: [u: number, y: number, v: number][];
}

const box = (u: number, v: number, w: number, d: number): Box => ({ u, v, w, d }),
  ring = (n: number, r: number, start = 0) =>
    Array.from({ length: n }, (_, i): Pt => {
      const a = start + (i / n) * Math.PI * 2;
      return [Math.sin(a) * r, Math.cos(a) * r];
    });
interface More {
  by?: Pt;
  who?: Place['who'];
  kit?: Kit;
  time?: number;
  high?: number;
  look?: Look;
}
/** Busy with something on the spot */
const busy = (act: Act, at: Pt, face: Pt, more: More = {}): Place => ({ what: 'do', act, at, by: at, face, ...more }),
  /** In through the door for a while, so many at a time */
  calls = (door: Pt, n: number, time: number, who?: Place['who']): Place[] =>
    Array.from({ length: n }, () => ({
      what: 'call' as const,
      at: [door[0], door[1] - 0.45] as Pt,
      by: door,
      face: [door[0], door[1] - 4] as Pt,
      time,
      who,
    }));

/** Hedges, seen from above with the way in at the foot */
export const HEDGES = [
    '###########',
    '#...#.....#',
    '#.#.#.###.#',
    '#.#...#...#',
    '#.#####.#.#',
    '#.#.....#.#',
    '#.#.#.###.#',
    '#.#.#.....#',
    '#.#.#####.#',
    '#...#.....#',
    '#####.#####',
  ],
  HEDGE = 0.72;
const cell = (i: number, j: number): Pt => [(i - 5) * HEDGE, (j - 5) * HEDGE];
/** From the way in to the middle, without a wrong turn */
export const mazeWay: Pt[] = (() => {
  const from = new Map<number, number>([[10 * 11 + 5, -1]]),
    queue = [10 * 11 + 5];
  for (const q of queue)
    for (const by of [1, -1, 11, -11]) {
      const n = q + by;
      if (from.has(n) || n < 0 || n > 120 || HEDGES[Math.floor(n / 11)]![n % 11] === '#') continue;
      from.set(n, q);
      queue.push(n);
    }
  const way: Pt[] = [];
  for (let q = 5 * 11 + 5; q >= 0; q = from.get(q)!) way.unshift(cell(q % 11, Math.floor(q / 11)));
  return way;
})();

/** Horses in rings, each around the one before, and the floor under them */
export const PONIES = [
    { n: 8, r: 1.95 },
    { n: 13, r: 2.95 },
    { n: 19, r: 3.95 },
  ],
  SADDLE = 1.05,
  /** the same for all the horses of a carousel, one after the other */
  poniesOf = (g: number) =>
    PONIES.slice(0, 1 + g).flatMap(({ n, r }, k) =>
      Array.from({ length: n }, (_, i) => ({ r, a: 0.2 + k * 0.13 + (i / n) * Math.PI * 2 })),
    ),
  /** where the pins of the skittles stand, and where they are bowled from */
  PINS = Array.from({ length: 9 }, (_, i): Pt => {
    const [a, b] = [i % 3, Math.floor(i / 3)];
    return [(a - b) * 0.28, -2 - (a + b) * 0.26];
  }),
  BOWL: Pt = [0, 4.9],
  /** height of the floor of the pavilion, and of the one up in the lookout */
  DAIS = 0.67,
  PERCH = 5.5,
  /** a fountain: how wide its water is, and how far out the benches stand */
  BASIN = { r: (g: number) => 1.75 + 0.5 * g, bench: (g: number) => 3.1 + 0.65 * g },
  /** more stacks of charcoal, and more furnaces, to the sides of the first */
  KILNS = [0, 8.3, -7.6],
  FURNACES = [0, -6.2, 7.2],
  /** the quay: half its length and how far out it goes, and how far out the ship lies */
  QUAY = { half: 4.4, out: 2.7, berth: 3.95 };

/** Turned around the middle */
const spin = (a: number, [u, v]: Pt): Pt => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [c * u + s * v, c * v - s * u];
  },
  riders = (g: number): Place[] => {
    const rim = 3.12 + g;
    return [
      ...poniesOf(g).map(({ r, a }): Place => {
        const [u, v] = [Math.sin(a), Math.cos(a)];
        return { what: 'ride', at: [u * r, v * r], by: [u * rim, v * rim], face: [0, 0] };
      }),
      ...ring(3 + 2 * g, 3.3 + g, 0.55).map((p, i) => busy(i % 3 ? 'cheer' : 'wave', p, [0, 0], { time: 9 })),
    ];
  },
  bathers = (g: number): Place[] => {
    const out = BASIN.bench(g);
    return [
      ...ring(4 + 2 * g, out, 0.8).flatMap(([u, v]) =>
        [-0.28, 0.28].map((e): Place => {
          const [c, s] = [v / out, u / out],
            at: Pt = [u + c * e, v - s * e];
          return { what: 'sit', at, by: [at[0] * (1 - 0.5 / out), at[1] * (1 - 0.5 / out)], face: [0, 0] };
        }),
      ),
      ...ring(4 + 2 * g, BASIN.r(g) + 0.37, 0.1).map((p, i) =>
        busy(i % 2 ? 'cheer' : 'scoop', p, [0, 0], { time: 6, who: i % 2 ? 'child' : undefined }),
      ),
    ];
  };
/** Points from one to another, close enough that nobody slips through */
const along = ([a, b]: Pt, [c, d]: Pt, by = 0.5): Pt[] => {
  const n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / by));
  return Array.from({ length: n + 1 }, (_, i): Pt => [a + ((c - a) * i) / n, b + ((d - b) * i) / n]);
};
type Sizes = (w: number, d: number, t: Trade) => Partial<Trade>;
/** All there is to know of a market so wide and deep */
function market(w: number, d: number) {
  const { stalls, hall, posts, poles } = marketIn(w, d),
    all = stalls.map(({ u, v, a }) => (e: number, ahead: number): Pt => {
      const [x, z] = spin(a, [e, ahead]);
      return [u + x, v + z];
    });
  return {
    // one with twice as many stalls takes half as much again
    much: 0.5 + stalls.length / 8,
    posts: [
      ...posts.flatMap((u) => [-1.7, 1.7].map((v): Pt => [u, hall + v])),
      ...all.flatMap((p) => [-0.5, 0, 0.5].map((e) => p(e, 0))),
      ...poles,
    ],
    bare: [box(0, SQUARE.ahead! + 0.2, w - 0.4, d - 1)],
    tall: [6.8, 1.6, 0, hall] as Trade['tall'],
    places: [
      ...all.map((p): Place => busy('talk', p(0, -0.65), p(0, 2.2), { who: 'grown', time: 24, by: p(0, -1.9) })),
      ...all.flatMap((p) => [
        busy('pick', p(-0.28, 0.85), p(0, -0.4), { time: 7 }),
        busy('talk', p(0.3, 0.95), p(0, -0.6), { time: 9 }),
      ]),
    ],
  };
}

/** A brewery: everything is drawn around its first house, wherever that is */
const brewery: Sizes = (w, d, t) => {
  const { at, tap, pairs, hops, crew } = brewIn(w, d),
    kilns = Array.from({ length: pairs }, (_, i) => i * 4.9);
  return moved(at, {
    walls: [...t.walls!, ...(tap ? [box(-5.7, -0.2, 3.3, 4.3)] : [])],
    discs: kilns.flatMap((o) => t.discs!.map(([u, v, r]): Disc => [u + o, v, r])),
    posts: [...t.posts!, ...(tap ? [[-7, 2.7] as Pt] : []), ...hops],
    door: t.door,
    doors: [t.door!, ...(tap ? [[-5.7, 2.4] as Pt] : [])],
    bare: [
      ...t.bare,
      ...(tap ? [box(-5.7, 2.6, 2.8, 1)] : []),
      ...kilns.slice(1).map((o) => box(1.5 + o, 2.6, 2.6, 0.9)),
    ],
    crew,
    much: 1 + (crew - 3) / 2,
    tall: t.tall,
    smoke: kilns.flatMap((o) => t.smoke!.map(([u, y, v]): [number, number, number] => [u + o, y, v])),
  });
};
const herbs: Sizes = (w, d, t) => {
  const { hut, beds, hives, crew } = gardenIn(w, d);
  return {
    ...moved(hut, { discs: t.discs, posts: t.posts, door: t.door, places: t.places, tall: t.tall, smoke: t.smoke }),
    posts: [
      ...t.posts!.map(([u, v]): Pt => [u + hut[0], v + hut[1]]),
      ...hives.flatMap((b) => along([b.u - b.w / 2 + 0.1, b.v], [b.u + b.w / 2 - 0.1, b.v])),
    ],
    // the paths between the beds
    bare: [
      box(hut[0] - 0.9, hut[1] + 1.6, 2.4, 1.2),
      ...[...beds, ...hives].map((b) => box(b.u, b.v + b.d / 2 + 0.35, b.w + 0.7, 0.3)),
    ],
    crew,
    much: 1 + (crew - 1) / 2,
  };
};
const school: Sizes = (w, d, t) => {
  const { main, back, front, out, wings, toys } = schoolIn(w, d),
    doors = wings.map(({ u }): Pt => [u, 2 + back]),
    first = moved([main, back], { walls: t.walls, door: t.door, bare: t.bare, places: t.places, tall: t.tall });
  return {
    ...first,
    walls: [...first.walls!, ...wings.map(({ u }) => box(u, back, 3.3, 3))],
    posts: [
      [main - 2.9, 3.3 + back],
      [main - 2.3, 3.3 + back],
      ...[-1, 1].flatMap((e) => [
        ...along([e * out, 1 + back], [e * out, front], 0.6),
        ...along([main + e, front], [e * out, front], 0.6),
      ]),
      ...toys.filter((o) => o.tree).map((o): Pt => [o.u, o.v]),
    ],
    doors: [first.door!, ...doors],
    bare: [
      ...first.bare!,
      ...doors.map(([u, v]) => box(u, v + 0.2, 1.4, 1.2)),
      box(main, (back + front) / 2 + 1.7, 1.6, front - back - 3.4),
      ...toys.map((o) => box(o.u, o.v, 1.6, 1.8)),
    ],
    crew: 1 + wings.length,
    places: [
      ...first.places!,
      ...doors.flatMap((p) => calls(p, 4, 38, 'child')),
      ...toys.flatMap(({ u, v, tree }) =>
        tree
          ? [-1, 1].map((e) =>
              busy('read', [u + e * 0.6, v + 0.35], [u + e * 3, v + 2], { who: 'child', time: 14, kit: 'book' }),
            )
          : [
              busy('play', [u, v - 0.4], [u, v + 3], { who: 'child', time: 9 }),
              busy('cheer', [u - 0.9, v + 0.4], [u, v], { who: 'child', time: 5 }),
            ],
      ),
    ],
  };
};
const barracks: Sizes = (w, d) => {
  const { main, back, front, long, left, right, wings, rows, straw, crew } = drillIn(w, d);
  return {
    walls: [box(main, back - 1.6, long + 0.1, 2.7), ...wings.map(({ u }) => box(u, 1.1, 2.7, d - 1.8))],
    posts: [
      ...along([left, front], [main - 0.95, front], 0.303),
      ...along([main + 0.95, front], [right, front], 0.303),
      ...(wings[0] ? [] : along([left, 0.6 + back], [left, front], 0.6)),
      ...(wings[1] ? [] : along([right, 0.6 + back], [right, front], 0.6)),
      ...straw,
      ...[-0.5, 0, 0.5].map((e): Pt => [main + e, 1.1 + back]),
    ],
    door: [main, 0.2 + back],
    doors: [[main, 0.2 + back], ...wings.map(({ u, e }): Pt => [u - e * 1.7, 1.1])],
    bare: rows.map((v) => box((left + right) / 2, v + 0.1, right - left - 0.8, 3)),
    crew,
    much: 1 + (crew - 4) / 4,
    tall: [3.3, 1.4, main, back - 1.6],
  };
};
/** The same so much further to the side and ahead */
function moved([a, b]: Pt, t: Partial<Trade>): Partial<Trade> {
  const to = ([u, v]: Pt): Pt => [u + a, v + b],
    boxes = (l?: Box[]) => l?.map((q) => ({ ...q, u: q.u + a, v: q.v + b })),
    [high, r, u = 0, v = 0] = t.tall ?? [0, 0];
  return {
    ...t,
    walls: boxes(t.walls),
    discs: t.discs?.map(([u, v, r]): Disc => [u + a, v + b, r]),
    posts: t.posts?.map(to),
    door: t.door && to(t.door),
    doors: t.doors?.map(to),
    bare: t.bare?.map((q) => ('w' in q ? { ...q, u: q.u + a, v: q.v + b } : ([q[0] + a, q[1] + b, q[2]] as Disc))),
    tall: [high, r, u + a, v + b],
    places: t.places?.map((p) => ({ ...p, at: to(p.at), by: to(p.by), face: to(p.face) })),
    smoke: t.smoke?.map(([u, y, v]): [number, number, number] => [u + a, y, v + b]),
  };
}

export const TRADES: Record<number, Trade> = {
  [CAROUSEL]: {
    land: [3.2],
    discs: [[0, 0, 2.7]],
    bare: [[0, 0, 3.4]],
    tall: [5, 1.6],
    lure: [1.3, 1.5, 0],
    young: 2.5,
    places: riders(0),
  },
  [FOUNTAIN]: {
    land: [3.6],
    discs: [[0, 0, 1.75]],
    bare: [[0, 0, 3.7]],
    tall: [3.7, 0.9],
    lure: [1.1, 1.1, 0.2],
    places: bathers(0),
  },
  [PAVILION]: {
    land: [4.3],
    discs: [],
    posts: ring(26, 2.32, 0.42).filter(([u, v]) => !(v > 0 && Math.abs(u) < 0.75)),
    bare: [
      [0, 0, 2.6],
      [0, 0, 3.9],
    ],
    tall: [5.4, 1.8],
    lure: [0.8, 2.4, 0.4],
    places: [
      ...([-0.65, 0.65] as const).map((u, i): Place => ({
        what: 'play',
        at: [u, 0.35],
        by: [0, 3.3],
        face: [u * 0.5, 9],
        who: 'grown',
        high: DAIS,
        act: 'strum',
        look: i ? 'archer' : 'bard',
      })),
      ...ring(6, 3.75, 0.5).map(([u, v]): Place => ({
        what: 'dance',
        at: [u, v],
        by: [u * 1.1, v * 1.1],
        face: [0, 0],
      })),
    ],
  },
  [SKITTLES]: {
    span: ALLEYS,
    land: [5.4, 10.6, 0.3],
    walls: [box(0, 0, 2.3, 9)],
    posts: [
      [1.7, 2.2],
      [1.7, 2.8],
      [1.7, 3.4],
      [2.4, -1],
    ],
    bare: [box(0, 4.9, 2.6, 1), box(-1.8, 1.6, 0.8, 4)],
    tall: [3.2, 1.2, 0, -3.6],
    lure: [1, 1.6, 0],
    places: [
      { what: 'bowl', at: BOWL, by: [-0.9, 5.2], face: [0, -4], who: 'grown' },
      ...[0.35, 0.95, 2.35, 2.95].map((v): Place => ({
        what: 'sit',
        at: [-2.3, v],
        by: [-1.85, v],
        face: [0, v - 1.4],
      })),
      busy('cheer', [1.1, 5.1], [0, -3], { time: 8 }),
      busy('talk', [2, 5], [1.1, 5.1], { time: 9 }),
    ],
  },
  [BALLOON]: {
    span: FIELD,
    land: [8.6, 8.6, 0],
    discs: [[0, 0, 0.75]],
    posts: [
      [-3, 2],
      [3, 2.2],
      [2.4, -2.6],
      [-2.6, -2.4],
    ],
    bare: [[0, 0, 1.9]],
    tall: [9.4, 2.2],
    lure: [1.5, 1, 0],
    places: [
      ...[-0.26, 0.26].map((u): Place => ({ what: 'float', at: [u, 0], by: [u, 1.35], face: [u * 3, 9] })),
      busy('wave', [1.7, 2.6], [0, 0], { time: 9 }),
      busy('cheer', [-1.8, 2.5], [0, 0], { time: 8, who: 'child' }),
      busy('wave', [0.3, 3.3], [0, 0], { time: 10 }),
    ],
  },
  [MAZE]: {
    land: [8.4, 8.4, 0],
    posts: HEDGES.flatMap((l, j) =>
      [...l].flatMap((c, i) => {
        const [u, v] = cell(i, j);
        return c === '#' ? [[u, v] as Pt] : [];
      }),
    ),
    bare: mazeWay.map(([u, v]) => box(u, v, 0.8, 0.8)),
    tall: [2.4, 0.4],
    lure: [1.2, 0.7, 0],
    young: 1.5,
    places: Array.from({ length: 5 }, () => ({
      what: 'wander' as const,
      at: [0, 0] as Pt,
      by: [0, 4.5] as Pt,
      face: [0, 0] as Pt,
    })),
  },
  [BATH]: {
    land: [8.4, 8.6, 0.6],
    walls: [box(-0.6, -1.2, 5.7, 3.1), box(0, 2.9, 5, 2.7)],
    door: [-0.6, 0.85],
    bare: [box(-0.4, 0.95, 5.4, 0.9)],
    tall: [4, 1.3, -0.6, -1.2],
    lure: [1, 1.4, 0.6],
    places: [
      ...(
        [
          [-1.8, 2.15],
          [-0.4, 3.75],
          [1.1, 2.15],
          [1.7, 3.6],
        ] as Pt[]
      ).map(([u, v]): Place => ({
        what: 'soak',
        at: [u, v],
        by: [u, v < 3 ? 1.2 : 4.75],
        face: [0, 2.9],
        who: 'grown',
      })),
      ...calls([-0.6, 0.85], 3, 22),
    ],
    smoke: [
      [-1.2, 0.2, 2.9],
      [1.1, 0.2, 2.9],
    ],
  },
  [WINDMILL]: {
    span: MILLS,
    land: [6.2, 6.2, 0],
    discs: [[0, 0, 1.95]],
    door: [0, 2.35],
    bare: [box(0, 2.6, 2.2, 1.4)],
    crew: 2,
    tall: [7.8, 1.6],
  },
  [WATERMILL]: {
    land: [6.6, 5.6, 0.4],
    walls: [box(-0.6, 0, 5.1, 3.5)],
    door: [-1.8, 2.1],
    flat: [box(-0.9, 0.4, 5.6, 4.6)],
    bare: [box(-1.4, 2.4, 3.6, 1.2)],
    crew: 2,
    needs: 'brook',
    tall: [3.9, 2],
  },
  [STOREHOUSE]: {
    span: STORES,
    land: [6.4, 6.4, 0.3],
    walls: [box(0, 0, 3, 2.6)],
    posts: [
      [1.9, 2.3],
      [2.3, 1.9],
      [-1.9, 2.2],
      [-2.4, 1.9],
      [2.6, 2.7],
    ],
    door: [0, 3],
    bare: [box(0, 2.9, 2.6, 1.6)],
    crew: 2,
    tall: [5.8, 1.7],
  },
  [HUNTER]: {
    land: [8.4, 7.2, 0.2],
    walls: [box(0, 0, 4.6, 3.7)],
    posts: [
      [3.1, 0.55],
      [3.1, 1.2],
      [3.1, 1.85],
      [3.5, -1.2],
      [3.5, -0.6],
      [3.5, 0],
      [-3.7, 2.4],
      [-2.9, 2.4],
      [-2.1, 2.4],
    ],
    door: [0, 2.35],
    bare: [box(0, 2.8, 3, 1.3), box(2.6, 0.8, 0.8, 3)],
    crew: 2,
    needs: 'trees',
    tall: [3.9, 1.5],
    smoke: [[-1.1, 4.2, -0.9]],
  },
  [BREWERY]: {
    span: BREW,
    land: [9.4, 7.4, 0.2],
    walls: [box(-1.6, 0, 3.9, 3.5)],
    discs: [
      [1.6, 0.9, 1.25],
      [2.2, -1.5, 1.25],
    ],
    posts: [...[2.6, 1.5, 0.4, -0.7, -1.8].map((v): Pt => [4.2, v]), [-3.4, 2.6], [-2.9, 2.6], [-2.4, 2.6], [0.4, 2.8]],
    door: [-1.6, 2.1],
    bare: [box(-1.2, 2.5, 4, 1.2), box(3.6, 0.6, 0.6, 5)],
    crew: 3,
    tall: [6.3, 1.2, 1.9, -0.3],
    smoke: [
      [1.6, 6.3, 0.9],
      [2.2, 6.3, -1.5],
    ],
  },
  [MARKET]: { span: SQUARE, land: [8.4, 8, 1], ...market(SQUARE.w[0], SQUARE.d[0]), lure: [2.2, 0.8, 0] },
  [HERBS]: {
    span: GARDEN,
    land: [9, 7.4, 0.3],
    discs: [[-0.8, -1, 1.8]],
    posts: [
      [-3.9, -0.9],
      [-3.9, 0.2],
      [-3.9, 1.3],
      [-2.3, 2.2],
    ],
    door: [-0.8, 1.1],
    bare: [box(-0.9, 1.6, 2.4, 1.2), box(1.8, 1.9, 4.6, 0.4)],
    crew: 1,
    tall: [5.4, 1.2, -0.8, -1],
    lure: [0.5, 0.3, 0],
    places: calls([-0.8, 1.1], 2, 16),
    smoke: [[0.5, 4.3, -1.7]],
  },
  [DOCTOR]: {
    land: [5.4, 6, 0.5],
    walls: [box(0, 0, 2.7, 3.1), box(0.65, 1.65, 1, 0.5)],
    posts: [[1.9, 2.3]],
    door: [-0.45, 2.45],
    bare: [box(-0.4, 2.7, 1.8, 1.4)],
    crew: 1,
    tall: [7.4, 1.3],
    lure: [0.5, 0.3, 0],
    places: calls([-0.45, 2.45], 2, 18),
  },
  [HOSPITAL]: {
    land: [10.6, 8.6, 0],
    walls: [box(0, -2.8, 9.7, 2.7), box(-3.6, 0.6, 2.7, 4.7), box(3.6, 0.6, 2.7, 4.7)],
    discs: [[0, 3, 0.5]],
    posts: [
      [-1, 0.9],
      [-1, 1.5],
      [1, 0.9],
      [1, 1.5],
    ],
    door: [0, -0.35],
    bare: [box(0, 0.6, 0.9, 3.4), box(0, -0.1, 4, 0.7)],
    crew: 3,
    tall: [6.6, 1.2, 0, -2.8],
    lure: [0.6, 0.3, 0],
    places: [
      ...calls([0, -0.35], 3, 26),
      busy('rest', [-1.9, 2.2], [0, 3], { time: 16 }),
      busy('rest', [1.9, 2.2], [0, 3], { time: 16 }),
    ],
  },
  [MINE]: {
    land: [8, 8, 0.6],
    walls: [box(0, -1.2, 5.4, 2.4)],
    discs: [[-3, 2, 0.9]],
    posts: [[2.9, 1]],
    door: [0, 0.75],
    flat: [box(0, 2, 7, 4)],
    bare: [box(0, 2, 7, 4.4)],
    crew: 3,
    needs: 'cliff',
    tall: [6.6, 1, 0, -1.4],
  },
  [CHARCOAL]: {
    land: [9.6, 7.6, -0.1],
    discs: [[0, 0, 2.25]],
    walls: [box(-3.9, -0.1, 1.7, 3), box(3.6, -2.4, 2.2, 2)],
    door: [3.6, -1],
    bare: [
      [0, 0, 3.2],
      [2.9, 0.2, 1.5],
    ],
    crew: 2,
    needs: 'trees',
    tall: [2.2, 1.8],
    smoke: [[0, 1.9, 0]],
  },
  [SMELTER]: {
    land: [9.4, 6.8, 0.6],
    discs: [
      [-0.4, 0, 1.85],
      [-3, -0.4, 0.8],
    ],
    walls: [box(-2.8, 1.9, 1.4, 1), box(2.9, -0.8, 2.7, 1.3)],
    door: [3.1, 0.25],
    bare: [box(0.4, 1.8, 6.6, 3.2), box(2.8, 0.4, 3, 1.6)],
    crew: 3,
    tall: [5.6, 1.4, -0.4, 0],
    smoke: [[-0.4, 5.7, 0]],
  },
  [SCHOOL]: {
    span: YARD,
    land: [8.6, 7.4, 1.2],
    walls: [box(0, 0, 5.6, 3.4), box(0, 1.9, 1.4, 1)],
    door: [0, 2.75],
    bare: [box(0, 3.5, 2, 2.4), box(2.4, 3.2, 1, 2.2)],
    crew: 1,
    tall: [5.8, 0.9, 0, 1.9],
    lure: [1.6, 0, 0],
    young: 4,
    places: [
      ...calls([0, 2.75], 6, 38, 'child'),
      busy('play', [2.4, 3], [2.4, 6], { who: 'child', time: 9 }),
      busy('read', [-1.5, 3.7], [-2.6, 3.3], { who: 'child', time: 12, kit: 'book' }),
      busy('cheer', [1.4, 3.9], [2.4, 3], { who: 'child', time: 5 }),
    ],
  },
  [LIBRARY]: {
    land: [3.9],
    discs: [[0, 0, 2.55]],
    posts: [
      [1.6, 3.2],
      [-1.6, 3.2],
    ],
    door: [0, 3.55],
    bare: [box(0, 3.4, 1.9, 1.2)],
    crew: 1,
    tall: [7.2, 1.9],
    lure: [0.7, 0.7, 0.2],
    places: [
      ...calls([0, 3.55], 3, 28),
      busy('read', [2.6, 2.75], [2.4, 6], { kit: 'book', time: 20 }),
      busy('read', [-2.6, 2.75], [-2.4, 6], { kit: 'book', time: 20 }),
    ],
  },
  [BARRACKS]: {
    span: DRILL,
    land: [9.2, 7.2, 0.5],
    walls: [box(0, -1.6, 7.1, 2.7)],
    door: [0, 0.2],
    bare: [box(0, 2.1, 8, 3)],
    crew: 4,
    tall: [3.3, 1.4, 0, -1.6],
  },
  [LOOKOUT]: {
    land: [6, 5.4, 0.2],
    walls: [box(0, 0, 3, 3)],
    posts: [[2.9, 1.6]],
    door: [0.2, 2.6],
    bare: [
      [0, 0, 1.8],
      [0.4, 2.6, 1],
    ],
    crew: 2,
    tall: [9, 1.4],
  },
  [HARBOUR]: {
    land: [9.4, 3.8, -1.9],
    walls: [box(-1.6, -1.9, 2.5, 2.3)],
    posts: [[1.4, -1.6]],
    door: [-1.6, -0.45],
    flat: [box(0, -1.9, 8.4, 3)],
    bare: [box(0.6, -0.6, 7, 0.9)],
    crew: 3,
    needs: 'lake',
    tall: [6, 1.6, -1.6, 0],
    lure: [0.7, 0.4, 0],
    places: [busy('wave', [3.7, 1.9], [2, 9], { time: 9 }), busy('talk', [0.4, 0.6], [2, 9], { time: 12 })],
  },
  [BOATYARD]: {
    land: [9.4, 6.4, -3.2],
    walls: [box(-3, -3.6, 2.7, 2.7), box(0.9, -2.4, 2, 4.8)],
    posts: [
      [3.6, -4],
      [3.6, -3.2],
      [3.6, -2.4],
    ],
    door: [-3, -1.95],
    flat: [box(0, -3.6, 8.4, 4.4)],
    bare: [box(0.4, -2.6, 6.4, 5)],
    crew: 3,
    needs: 'lake',
    tall: [3.6, 1.6, 0.9, -2.4],
  },
  [CARTWRIGHT]: {
    land: [8, 6.6, 0.4],
    walls: [box(-1, -0.8, 4.4, 3)],
    posts: [
      [2.6, -0.6],
      [2.6, 0],
      [2.6, 0.6],
      [2.4, 2.2],
      [-2.4, 2.6],
      [-1.8, 2.6],
    ],
    door: [-1, 0.95],
    bare: [box(0, 1.9, 6.4, 2.2)],
    crew: 2,
    tall: [4, 1.7, -1, -0.8],
  },
};

/** Those of which there are simply more, side by side and behind each other */
const ROWS: Record<number, Rows> = { [SKITTLES]: ALLEYS, [BALLOON]: FIELD, [WINDMILL]: MILLS, [STOREHOUSE]: STORES };
type Sized = { k?: number; g?: number; w?: number; d?: number };
/** All that is known of how they stand, or nothing for all others */
export const gridOf = (f: Sized): Grid | undefined => {
  const s = ROWS[f.k ?? 0];
  return s && gridIn(s, ...sizeIn(s, f));
};
/** Where each of them stands. Only one, for all others. */
export const cellsOf = (f: Sized): Pt[] => gridOf(f)?.cells ?? [[0, 0]];
/** So many of the same, on a piece of land */
const inRows =
  (k: number): Sizes =>
  (w, d, t) => {
    const { cells, spare } = gridOf({ k, w, d })!,
      s = k === SKITTLES ? longer(d) : 0,
      // both ends of an alley are further away when it is long
      end = ([u, v]: Pt): Pt => [u, v > 0 ? v + s : v - s],
      each: Partial<Trade> = s
        ? {
            ...t,
            walls: [box(0, 0, 2.3, 9 + 2 * s)],
            posts: t.posts!.map(end),
            bare: [box(0, 4.9 + s, 2.6, 1), box(-1.8, 1.6 + s, 0.8, 4)],
            places: t.places!.map((p) => ({ ...p, at: end(p.at), by: end(p.by), face: end(p.face) })),
          }
        : t,
      all = cells.map((c) => moved(c, each)),
      [high, r, u = 0, v = 0] = t.tall;
    return {
      walls: all.flatMap((o) => o.walls ?? []),
      discs: all.flatMap((o) => o.discs ?? []),
      posts: [...all.flatMap((o) => o.posts ?? []), ...spare],
      door: all[0]!.door,
      doors: t.door && all.map((o) => o.door!),
      bare: all.flatMap((o) => o.bare!),
      crew: t.crew && t.crew * cells.length,
      much: (1 + cells.length) / 2,
      tall: [high, r, u + cells[0]![0], v + cells[0]![1]],
      places: t.places && all.flatMap((o) => o.places!),
      smoke: t.smoke && all.flatMap((o) => o.smoke!),
    };
  };
const FITS: Record<number, Sizes> = {
  ...Object.fromEntries(Object.keys(ROWS).map((k) => [k, inRows(+k)])),
  [MARKET]: market,
  [BREWERY]: brewery,
  [HERBS]: herbs,
  [SCHOOL]: school,
  [BARRACKS]: barracks,
};

/** What else changes with each step */
const GROWN: Record<number, (g: number, t: Trade) => Partial<Trade>> = {
  [CAROUSEL]: (g) => ({
    land: [3.2 + g],
    discs: [[0, 0, 2.7 + g]],
    bare: [[0, 0, 3.4 + g]],
    tall: [5 + g * 0.7, 1.6 + g],
    places: riders(g),
  }),
  [FOUNTAIN]: (g) => ({
    land: [3.6 + g * 0.65],
    discs: [[0, 0, BASIN.r(g)]],
    bare: [[0, 0, 3.7 + g * 0.65]],
    tall: [3.7 + g * 0.6, 0.9],
    places: bathers(g),
  }),
  [CHARCOAL]: (g, t) => ({
    land: g > 1 ? [21.6, 7.6, -0.1, 0.35] : [16.2, 7.6, -0.1, 3.1],
    discs: KILNS.slice(0, 1 + g).map((u): Disc => [u, 0, 2.25]),
    bare: [...t.bare, ...KILNS.slice(1, 1 + g).map((u): Disc => [u, 0, 3])],
    crew: 2 + g,
    smoke: KILNS.slice(0, 1 + g).map((u) => [u, 1.9, 0]),
  }),
  [SMELTER]: (g, t) => ({
    land: g > 1 ? [18.2, 6.8, 0.6, 0.2] : [13.6, 6.8, 0.6, -2.1],
    discs: [...t.discs!, ...FURNACES.slice(1, 1 + g).map((u): Disc => [u - 0.4, 0, 1.85])],
    bare: [...t.bare, ...FURNACES.slice(1, 1 + g).map((u) => box(u - 0.4, 2.2, 3.4, 2.6))],
    crew: 3 + g,
    smoke: FURNACES.slice(0, 1 + g).map((u) => [u - 0.4, 5.7, 0]),
  }),
};
const known = new Map<number, Trade>();
/** All there is to know of a place as large as it has become */
export function tradeOf(f: Sized): Trade | undefined {
  const { k = 0, g = 0 } = f,
    t = TRADES[k];
  if (!t) return;
  if (t.span) {
    const [w, d] = sizeIn(t.span, f),
      id = -(Math.round(w * 10) * 1000 + Math.round(d * 10)) * 100 - k;
    // it goes through many sizes while it is pulled
    if (known.size > 300) known.clear();
    if (!known.has(id)) known.set(id, { ...t, ...FITS[k]!(w, d, t), land: [w, d, t.span.ahead ?? 0] });
    return known.get(id);
  }
  if (!g || !expands(k)) return t;
  const id = k * 3 + g;
  if (!known.has(id)) known.set(id, { ...t, ...GROWN[k]!(g, t) });
  return known.get(id);
}
export const expands = (k: number) => !!GROWN[k];
