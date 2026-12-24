import type { Act, Kit, Look } from '../life/being';
import type { Box, Place } from './fun';
import type { Pt } from './types';

/**
 * Everything the village has besides its houses, from the carousel to the harbour: how much land it takes, what is in
 * the way there, who works in it and what people come for. All in its own frame, where v is forward, out of the door.
 * What it looks like is in generators/places, and what its people do all day in life/trades.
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

/** The builder that makes it: for fun, for making things, for the good of all, or to keep watch */
export type Menu = 'fun' | 'work' | 'town' | 'watch';
/** A circle, or a box, how far ahead the middle of it is and how far to the side */
export type Land = [r: number] | [w: number, d: number, ahead: number, side?: number];
/** Middle and radius */
type Disc = readonly [u: number, v: number, r: number];
export interface Trade {
  menu: Menu;
  land: Land;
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
  /** the stalls of a market: at the front, at the back, and at both ends. How far out, and where along that side. */
  stallsOf = (g: number): { x: number; out: number; a: number }[] => [
    ...STALLS.map((x) => ({ x, out: 2.8, a: 0 })),
    ...(g > 0 ? STALLS.map((x) => ({ x, out: 2.8, a: Math.PI })) : []),
    ...(g > 1 ? [1, -1].flatMap((e) => [-0.9, 0.9].map((x) => ({ x, out: 5.3, a: (e * Math.PI) / 2 }))) : []),
  ],
  /** where the pins of the skittles stand, and where they are bowled from */
  PINS = Array.from({ length: 9 }, (_, i): Pt => {
    const [a, b] = [i % 3, Math.floor(i / 3)];
    return [(a - b) * 0.28, -2 - (a + b) * 0.26];
  }),
  BOWL: Pt = [0, 4.9],
  /** height of the floor of the pavilion, and of the one up in the lookout */
  DAIS = 0.67,
  PERCH = 5.5,
  STALLS = [-2.55, -0.85, 0.85, 2.55],
  /** a fountain: how wide its water is, and how far out the benches stand */
  BASIN = { r: (g: number) => 1.75 + 0.5 * g, bench: (g: number) => 3.1 + 0.65 * g },
  /** the walls of the yard of a barracks, but where a building stands in their place */
  STOCKADE = 4.4,
  /** how far out the fence of a school goes on each side */
  FENCED = (g: number, side: number) => (g > (side < 0 ? 0 : 1) ? 6.6 : 4),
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
  },
  /** along the fence of a school, and along the stakes around the yard of a barracks with what stands in it */
  fenceOf = (g: number): Pt[] =>
    [-1, 1].flatMap((e) => {
      const out = FENCED(g, e),
        n = Math.round((out - 1) / 0.6);
      return [
        ...[1, 1.6, 2.2, 2.8, 3.4, 4, 4.6].map((v): Pt => [e * out, v]),
        ...Array.from({ length: n }, (_, i): Pt => [e * (1 + i * 0.6), 4.6]),
      ];
    }),
  yardOf = (g: number): Pt[] => [
    ...Array.from({ length: 30 }, (_, i): Pt => [-STOCKADE + i * 0.303, 3.8]).filter(([u]) => Math.abs(u) > 0.9),
    ...[-1, 1]
      .filter((e) => g <= (e < 0 ? 0 : 1))
      .flatMap((e) => [0.6, 1.2, 1.8, 2.4, 3, 3.6].map((v): Pt => [e * STOCKADE, v])),
    [-2.4, 2],
    [2.5, 2],
    [-0.5, 1.1],
    [0.5, 1.1],
    [0, 1.1],
  ],
  traders = (g: number): Place[] => {
    const all = stallsOf(g).map(
      ({ x, out, a }) =>
        (u: number, v: number) =>
          spin(a, [x + u, out + v]),
    );
    return [
      ...all.map((p): Place => busy('talk', p(0, -0.65), p(0, 2.2), { who: 'grown', time: 24, by: p(0, -1.9) })),
      ...all.flatMap((p) => [
        busy('pick', p(-0.28, 0.85), p(0, -0.4), { time: 7 }),
        busy('talk', p(0.3, 0.95), p(0, -0.6), { time: 9 }),
      ]),
    ];
  };

export const TRADES: Record<number, Trade> = {
  [CAROUSEL]: {
    menu: 'fun',
    land: [3.2],
    discs: [[0, 0, 2.7]],
    bare: [[0, 0, 3.4]],
    tall: [5, 1.6],
    lure: [1.3, 1.5, 0],
    young: 2.5,
    places: riders(0),
  },
  [FOUNTAIN]: {
    menu: 'fun',
    land: [3.6],
    discs: [[0, 0, 1.75]],
    bare: [[0, 0, 3.7]],
    tall: [3.7, 0.9],
    lure: [1.1, 1.1, 0.2],
    places: bathers(0),
  },
  [PAVILION]: {
    menu: 'fun',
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
    menu: 'fun',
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
    menu: 'fun',
    land: [4.3],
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
    menu: 'fun',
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
    menu: 'fun',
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
    menu: 'work',
    land: [3.1],
    discs: [[0, 0, 1.95]],
    door: [0, 2.35],
    bare: [box(0, 2.6, 2.2, 1.4)],
    crew: 2,
    tall: [7.8, 1.6],
  },
  [WATERMILL]: {
    menu: 'work',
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
    menu: 'work',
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
    menu: 'work',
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
    menu: 'work',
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
  [MARKET]: {
    menu: 'town',
    land: [8.4, 8, 1],
    posts: [
      ...[-3.4, -1.7, 0, 1.7, 3.4].flatMap((u) => [-1.7, 1.7].map((v): Pt => [u, v])),
      ...STALLS.flatMap((u) => [-0.5, 0, 0.5].map((e): Pt => [u + e, 2.8])),
    ],
    bare: [box(0, 1.2, 8, 7)],
    tall: [6.8, 1.6],
    lure: [2.2, 0.8, 0],
    places: traders(0),
  },
  [HERBS]: {
    menu: 'town',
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
    menu: 'town',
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
    menu: 'town',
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
    menu: 'work',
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
    menu: 'work',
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
    menu: 'work',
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
    menu: 'town',
    land: [8.6, 7.4, 1.2],
    walls: [box(0, 0, 5.6, 3.4), box(0, 1.9, 1.4, 1)],
    posts: [[-2.9, 3.3], [-2.3, 3.3], ...fenceOf(0)],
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
    menu: 'town',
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
    menu: 'watch',
    land: [9.2, 7.2, 0.5],
    walls: [box(0, -1.6, 7.1, 2.7)],
    posts: [...yardOf(0)],
    door: [0, 0.2],
    bare: [box(0, 2.1, 8, 3)],
    crew: 4,
    tall: [3.3, 1.4, 0, -1.6],
  },
  [LOOKOUT]: {
    menu: 'watch',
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
    menu: 'town',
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
    menu: 'work',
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
    menu: 'work',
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

/** Those of which there are simply more, side by side, and how far it is from one to the next */
const ROWS: Record<number, number> = { [SKITTLES]: 4.9, [BALLOON]: 8.4, [WINDMILL]: 7.4, [STOREHOUSE]: 5.7 };
/** How far to the side each of them stands. Only one, for all others. */
export const rowOf = ({ k = 0, g = 0 }: { k?: number; g?: number }) =>
  ROWS[k] ? [0, ROWS[k]!, -ROWS[k]!].slice(0, 1 + g) : [0];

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
  [MARKET]: (g, t) => ({
    land: [g > 1 ? 14.4 : 8.4, 10, 0],
    posts: [
      ...t.posts!.slice(0, 10),
      ...stallsOf(g).flatMap(({ x, out, a }) => [-0.5, 0, 0.5].map((e) => spin(a, [x + e, out]))),
    ],
    bare: [box(0, 0, g > 1 ? 13.6 : 8, 9)],
    places: traders(g),
  }),
  [BREWERY]: (g, t) => ({
    land: g > 1 ? [16.4, 7.4, 0.2, 0.7] : [12.2, 7.4, 0.2, -1.4],
    walls: [...t.walls!, box(-5.7, -0.2, 3.3, 4.3)],
    discs: [
      ...t.discs!,
      ...(g > 1
        ? ([
            [6.5, 0.9, 1.25],
            [7.1, -1.5, 1.25],
          ] as Disc[])
        : []),
    ],
    posts: [...t.posts!, [-7, 2.7]],
    doors: [t.door!, [-5.7, 2.4]],
    bare: [...t.bare, box(-5.7, 2.6, 2.8, 1), ...(g > 1 ? [box(6.4, 2.6, 2.6, 0.9)] : [])],
    crew: 3 + g,
    smoke: [
      ...t.smoke!,
      ...(g > 1
        ? ([
            [6.5, 6.3, 0.9],
            [7.1, 6.3, -1.5],
          ] as [number, number, number][])
        : []),
    ],
  }),
  [HERBS]: (g, t) => ({
    land: g > 1 ? [14.2, 7.4, 0.3, 0.1] : [11.7, 7.4, 0.3, 1.35],
    posts: [...t.posts!, ...(g > 1 ? [-1.2, -0.2, 0.8, 1.8].map((v): Pt => [-6.1, v]) : [])],
    bare: [...t.bare, box(4.9, 1.2, 0.6, 5), ...(g > 1 ? [box(-5.2, 0.3, 0.7, 4)] : [])],
    crew: 1 + g,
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
  [SCHOOL]: (g, t) => {
    const wings = [-1, 1].slice(0, g).map((e) => e * 4.45),
      doors = wings.map((u): Pt => [u, 2]);
    return {
      land: g > 1 ? [14, 7.4, 1.2] : [11.3, 7.4, 1.2, -1.35],
      walls: [...t.walls!, ...wings.map((u) => box(u, 0, 3.3, 3))],
      posts: [[-2.9, 3.3], [-2.3, 3.3], ...fenceOf(g)],
      doors: [t.door!, ...doors],
      bare: [...t.bare, ...doors.map(([u]) => box(u, 2.2, 1.4, 1.2))],
      crew: 1 + g,
      places: [...t.places!, ...doors.flatMap((d) => calls(d, 4, 38, 'child'))],
    };
  },
  [BARRACKS]: (g, t) => {
    const wings = [-1, 1].slice(0, g);
    return {
      land: g > 1 ? [14.8, 7.2, 0.5] : [12, 7.2, 0.5, -1.4],
      walls: [...t.walls!, ...wings.map((e) => box(e * 5.75, 1.1, 2.7, 5.4))],
      posts: yardOf(g),
      doors: [t.door!, ...wings.map((e): Pt => [e * 4.05, 1.1])],
      crew: 4 + 2 * g,
    };
  },
};
/** Side by side: everything there is again, so much further to the side */
function inRow(k: number, g: number): Partial<Trade> {
  const t = TRADES[k]!,
    off = rowOf({ k, g }),
    step = ROWS[k]!,
    [a, b = a * 2, ahead = 0] = t.land,
    pts = (l?: Pt[]) => l && off.flatMap((o) => l.map(([u, v]): Pt => [u + o, v])),
    boxes = (l?: Box[]) => l && off.flatMap((o) => l.map((q) => ({ ...q, u: q.u + o })));
  return {
    land: [(t.land.length === 1 ? a * 2 : a) + step * g, b, ahead, g === 1 ? step / 2 : 0],
    walls: boxes(t.walls),
    discs: off.flatMap((o) => (t.discs ?? []).map(([u, v, r]): Disc => [u + o, v, r])),
    posts: pts(t.posts),
    doors: t.door && pts([t.door]),
    bare: off.flatMap((o) => t.bare.map((q) => ('w' in q ? { ...q, u: q.u + o } : ([q[0] + o, q[1], q[2]] as Disc)))),
    crew: t.crew && t.crew * (1 + g),
    places:
      t.places &&
      off.flatMap((o) => {
        const to = ([u, v]: Pt): Pt => [u + o, v];
        return t.places!.map((p) => ({ ...p, at: to(p.at), by: to(p.by), face: to(p.face) }));
      }),
    smoke: t.smoke && off.flatMap((o) => t.smoke!.map(([u, y, v]): [number, number, number] => [u + o, y, v])),
  };
}
const known = new Map<number, Trade>();
/** All there is to know of a place as large as it has become */
export function tradeOf({ k = 0, g = 0 }: { k?: number; g?: number }): Trade | undefined {
  const t = TRADES[k];
  if (!t || !g || !expands(k)) return t;
  const id = k * 3 + g;
  if (!known.has(id)) known.set(id, { ...t, ...(ROWS[k] ? inRow(k, g) : GROWN[k]!(g, t)) });
  return known.get(id);
}
export const expands = (k: number) => !!ROWS[k] || !!GROWN[k];
