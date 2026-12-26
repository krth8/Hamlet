import type { Box, Place } from './fun';
import { along, box, busy, calls, type Disc, type Trade } from './lay';
import type { Span } from './size';
import type { Pt } from './types';

/**
 * More places where people work or come to, a part of core/trades: what beer, wine and cheese are made of, and what a
 * village needs once it is more than a few houses. All of them are pulled by their sides. For each there is one function
 * that says where everything is on so much land, and what they look like, what is done there and their rooms follow it.
 */
export const HOPS = 36,
  MALTHOUSE = 37,
  APIARY = 38,
  VINEYARD = 39,
  WINERY = 40,
  CREAMERY = 41,
  CLAYPIT = 42,
  COOPER = 43,
  SAWMILL = 44,
  TOWNHALL = 45,
  POST = 46,
  FIREHOUSE = 47,
  WASHHOUSE = 48,
  CARTER = 50;

/** The tools they are laid out with, for core/makers as well */
export const EDGE = 0.45,
  /** From one to another with at least so much between them, or none if there is no room at all */
  line = (from: number, to: number, step: number): number[] => {
    if (to < from - 1e-6) return [];
    const n = Math.floor((to - from) / step + 1e-6);
    return Array.from({ length: n + 1 }, (_, i) => from + (n ? ((to - from) * i) / n : 0));
  },
  grid = (us: number[], vs: number[]): Pt[] => vs.flatMap((v) => us.map((u): Pt => [u, v])),
  span = (w: Span['w'], d: Span['d']): Span => ({ w, d, was: [] }),
  most = (n: number, all: number) => Math.min(all, Math.floor(n));

/**
 * A house in the corner at the back, and rows of things beside it and before it, but not in the way to its door, which
 * can be so far to the side of its middle
 */
export interface Yard {
  at: Pt;
  /** where its front wall is */
  front: number;
  cells: Pt[];
}
export function yardIn(w: number, d: number, [hw, hd]: Pt, door = 0, [su, sv]: Pt = [2.1, 1.7]): Yard {
  const at: Pt = [-w / 2 + hw / 2 + EDGE, -d / 2 + hd / 2 + EDGE],
    [front, right] = [at[1] + hd / 2, at[0] + hw / 2];
  return {
    at,
    front,
    cells: [
      ...grid(line(right + 1.5, w / 2 - 0.8, su), line(-d / 2 + 0.8, d / 2 - 0.8, sv)),
      ...grid(
        line(-w / 2 + 0.8, right, su).filter((u) => Math.abs(u - at[0] - door) > 1.1),
        line(front + 2, d / 2 - 0.8, sv),
      ),
    ],
  };
}
/** What stands in such a row cannot be walked through */
export const rows = (cells: Pt[]): Pt[] => cells.flatMap(([u, v]) => [-0.45, 0, 0.45].map((e): Pt => [u + e, v]));

/* ---- hop garden ---- */
export const POLES = span([8.6, 7, 20], [7.8, 6.6, 15]);
export const HOPHUT: Pt = [2.4, 2];
export function hopsIn(w: number, d: number) {
  const hut: Pt = [-w / 2 + 1.65, -d / 2 + 1.45],
    us = line(-w / 2 + 0.5, w / 2 - 0.5, 1.5),
    vs = line(-d / 2 + 0.5, d / 2 - 0.5, 1.5),
    poles = grid(us, vs).filter(([u, v]) => u > hut[0] + 1.75 || v > hut[1] + 2.2);
  return {
    hut,
    us,
    vs,
    poles,
    /** against some of them there is a ladder, for whoever ties the strings */
    ladders: poles.filter(([u], i) => i % 9 === 5 && u < w / 2 - 1),
    crew: 2 + most(poles.length / 24, 4),
  };
}

/* ---- malthouse ---- */
export const MALTING = span([9, 8.6, 18], [7, 6.8, 12.5]);
/** A long house with a kiln at its end, and mats in front with barley that dries */
export function maltIn(w: number, d: number) {
  const long = w - 3.5,
    v = -d / 2 + EDGE + 1.8,
    front = v + 1.8,
    mats = grid(line(-w / 2 + 1.4, w / 2 - 1.4, 2.9), line(front + 1.5, d / 2 - 0.8, 2.1));
  return {
    main: { u: -w / 2 + EDGE + long / 2, v, w: long, d: 3.6 } as Box,
    kiln: [w / 2 - EDGE - 1.3, v] as Pt,
    front,
    mats,
    /** sheaves between them */
    stooks: mats.filter(([u]) => u < w / 2 - 1.8).map(([u, m]): Pt => [u + 1.45, m]),
    crew: 2 + most(long / 5, 3) + most(mats.length / 9, 1),
  };
}

/* ---- apiary ---- */
export const MEADOW = span([7, 5.8, 16], [6.6, 5.8, 13]);
export function hivesIn(w: number, d: number) {
  const house: Box = { u: 0, v: -d / 2 + EDGE + 0.9, w: w >= 10 ? 4.8 : 3.4, d: 1.8 },
    front = house.v + 0.9,
    hives = grid(line(-w / 2 + 0.7, w / 2 - 0.7, 1.7), line(front + 1.9, d / 2 - 0.7, 1.7)).filter(
      ([u]) => Math.abs(u) > 0.6,
    );
  return { house, front, hives, crew: 1 + most(hives.length / 7, 3) };
}

/* ---- vineyard ---- */
export const VINES = span([8.4, 7, 20], [7.6, 6.4, 15]);
/** Rows across the slope with ways between them, and a hut of stones piled on each other */
export function vinesIn(w: number, d: number) {
  const hut: Pt = [-w / 2 + 1.65, -d / 2 + 1.65],
    rows = line(-d / 2 + 0.5, d / 2 - 0.6, 1.7).flatMap((v) => {
      const [a, b] = [v < -d / 2 + 4 ? -w / 2 + 3.8 : -w / 2 + 0.5, w / 2 - 0.5],
        n = Math.max(1, Math.ceil((b - a) / 7.5)),
        long = (b - a - (n - 1) * 1.4) / n;
      return Array.from({ length: n }, (_, i) => {
        const from = a + i * (long + 1.4);
        return { v, from, to: from + long };
      });
    }),
    all = rows.reduce((n, o) => n + o.to - o.from, 0);
  return { hut, rows, crew: 2 + most(all / 26, 4), all };
}

/* ---- winery ---- */
export const CELLAR = span([9, 8.4, 20], [7.6, 7.4, 13]);
export function wineIn(w: number, d: number) {
  const house: Box = { u: 0, v: -d / 2 + EDGE + 1.6, w: w - 2 * EDGE, d: 3.2 },
    front = house.v + 1.6,
    v = front + 2.1;
  return {
    house,
    front,
    v,
    /** a vat to tread in, then a press, and so on */
    bays: line(-w / 2 + 1.5, w / 2 - 1.5, 2.9).map((u, i) => ({ u, press: i % 2 === 1 })),
    casks: grid(
      line(-w / 2 + 0.9, w / 2 - 0.9, 1.1).filter((_, i) => i % 4 !== 3),
      line(v + 2.1, d / 2 - 0.6, 1.5),
    ),
    crew: 1 + most((w - 1) / 2.6, 6),
  };
}

/* ---- creamery, cooper, sawmill and post office: a house and a yard ---- */
export const DAIRYING = span([8, 7.8, 16], [6.6, 6.2, 12]),
  STAVES = span([7.4, 7, 16], [6.4, 6, 11]),
  PLANKS = span([10, 9.8, 20], [7, 6.6, 12]),
  MAILS = span([8, 7.6, 14.5], [6.4, 6, 10.5]);
/** How large the house of each is */
export const CHALET: Pt = [5, 3.6],
  VAULT: Pt = [4.2, 3.4],
  MILLHALL: Pt = [7, 3.2],
  /** the part of the hall of a sawmill that has walls */
  FILING = 2.3,
  OFFICE: Pt = [4.8, 3.4];
export const working = (n: number, cells: Pt[], per: number, all: number) => n + most(cells.length / per, all);
export const dairyIn = (w: number, d: number) => {
    const y = yardIn(w, d, CHALET);
    return { ...y, crew: working(2, y.cells, 7, 3) };
  },
  cooperIn = (w: number, d: number) => {
    const y = yardIn(w, d, VAULT);
    return { ...y, crew: working(2, y.cells, 6, 4) };
  },
  sawIn = (w: number, d: number) => {
    const y = yardIn(w, d, MILLHALL);
    return { ...y, crew: working(3, y.cells, 7, 4) };
  },
  postIn = (w: number, d: number) => {
    const y = yardIn(w, d, OFFICE);
    return { ...y, crew: working(2, y.cells, 6, 3) };
  };

/* ---- clay pit ---- */
export const DIGGINGS = span([9, 8.4, 20], [8.6, 8.4, 15]);
export function clayIn(w: number, d: number) {
  const shed: Pt = [-w / 2 + 1.95, -d / 2 + 1.55],
    left = -w / 2 + 4.55,
    right = w / 2 - 0.4;
  return {
    shed,
    /** the wall of clay that is dug from, and its foot */
    bank: { u: (left + right) / 2, v: -d / 2 + 0.85, w: right - left, d: 0.9 } as Box,
    foot: -d / 2 + 1.3,
    digs: line(left + 0.6, right - 0.6, 1.9),
    /** what was dug and lies there to weather */
    heaps: grid(line(left + 0.9, right - 0.9, 2.6), line(-d / 2 + 3.5, d / 2 - 5.4, 2.2)),
    /** the horse goes around it */
    mill: [w / 2 - 2.2, d / 2 - 2.2] as Pt,
    racks: grid(line(-w / 2 + 1.5, w / 2 - 6.2, 2.9), line(shed[1] + 3, d / 2 - 0.7, 1.7)),
    crew: 3 + most((right - left - 3) / 4, 4),
  };
}
/** How far out from the middle of the mill the horse goes */
export const TREAD = 1.4;

/* ---- town hall ---- */
export const COUNCIL = span([9.6, 9.6, 18], [8.4, 8.4, 14]);
export function hallIn(w: number, d: number) {
  const main: Box = { u: 0, v: -d / 2 + EDGE + 2, w: w - 2 * EDGE, d: 4 },
    front = main.v + 2,
    side = line(1.9, w / 2 - 1.1, 2.4),
    square = grid([...side.map((u) => -u).reverse(), ...side], line(front + 2.9, d / 2 - 0.7, 2.2));
  return {
    main,
    front,
    benches: square.filter((_, i) => i % 2 === 0),
    trees: square.filter((_, i) => i % 2 === 1),
    crew: 3 + most((w - 10) / 4, 2),
  };
}

/* ---- fire station ---- */
export const WATCH = span([8.6, 8.6, 16.5], [8, 8, 13]);
export function fireIn(w: number, d: number) {
  const n = Math.floor((w - 3.3) / 2.6 + 1e-6),
    long = w - 2 * EDGE - 2,
    tower: Pt = [-w / 2 + EDGE + 1, -d / 2 + EDGE + 1.9],
    main: Box = { u: tower[0] + 1 + long / 2, v: tower[1], w: long, d: 3.8 },
    front = main.v + 1.9;
  return {
    tower,
    main,
    front,
    /** one engine for each gate */
    bays: Array.from({ length: n }, (_, i) => main.u + ((i + 0.5) / n - 0.5) * long),
    stand: front + 2,
    /** what they train at */
    drill: grid(line(-w / 2 + 1.2, w / 2 - 1.2, 2.4), line(front + 4.2, d / 2 - 0.8, 1.9)),
    crew: 2 + n,
  };
}

/* ---- wash house ---- */
export const LAUNDRY = span([8.4, 8, 17], [7.4, 7.4, 13]);
export function washIn(w: number, d: number) {
  const mid = -d / 2 + EDGE + 1.9,
    boiler: Box = { u: -w / 2 + EDGE + 1.2, v: mid, w: 2.4, d: 3.6 },
    [a, b] = [boiler.u + 1.2 + 1.5, w / 2 - 1.3],
    pool: Box = { u: (a + b) / 2, v: mid, w: b - a, d: 1.3 },
    ends = line(-w / 2 + 2, w / 2 - 2, 3.8);
  return {
    boiler,
    pool,
    /** the roof around it, on posts */
    left: boiler.u + 1.2 + 0.4,
    right: w / 2 - EDGE,
    mid,
    wash: line(a + 0.35, b - 0.35, 1),
    /** the middle of every line, and it goes so far to both sides */
    lines: grid(ends, line(mid + 3.4, d / 2 - 0.7, 1.7)),
    crew: 1 + most((w - 5) / 5, 2),
  };
}
export const LINE = 1.4;

/* ---- carter ---- */
export const HAULAGE = span([12.4, 7.6, 20], [7.6, 7.2, 12.5]);
/** from the axle of a cart to the middle of the horse in front of it */
export const SHAFTS = 1.62;
/** A stable, and beside it a long roof with a cart under each part of it, ready to go. Nothing stands in their way out. */
export function cartsIn(w: number, d: number) {
  const n = Math.floor((w - 5) / 2.4 + 1e-6),
    stable: Box = { u: -w / 2 + EDGE + 2, v: -d / 2 + EDGE + 1.9, w: 4, d: 3.8 },
    front = stable.v + 1.9,
    [left, right] = [stable.u + 2.1, w / 2 - EDGE],
    wide = (right - left) / n;
  return {
    stable,
    front,
    left,
    right,
    /** the middle of every part of the roof */
    bays: Array.from({ length: n }, (_, i) => left + (i + 0.5) * wide),
    /** where the posts between them stand */
    posts: Array.from({ length: n + 1 }, (_, i) => left + 0.1 + i * ((right - left - 0.2) / n)),
    /** how far in the axles are */
    axle: stable.v - 0.35,
    trough: [stable.u - 1.2, front + 1.5] as Pt,
    /** hay, sacks and wheels, further out when there is room for it */
    cells: grid([stable.u - 1.2, stable.u + 1.2], line(front + 3.4, d / 2 - 0.8, 1.7)),
    crew: 1 + n,
  };
}

export type Fit = (w: number, d: number) => Partial<Trade>;
export const disc = ([u, v]: Pt, r: number): Disc => [u, v, r],
  /** a box with a little more than what is seen of it, as walls are thick */
  solid = (b: Box, more = 0.1): Box => ({ ...b, w: b.w + more, d: b.d + more }),
  house = (at: Pt, [w, d]: Pt): Box => box(at[0], at[1], w + 0.1, d + 0.1),
  path = (door: Pt, wide = 2): Box => box(door[0], door[1] + 0.2, wide, 1.2),
  /** a yard where people go back and forth, with a house in its corner */
  yard = (o: Yard & { crew: number }, size: Pt, usual: number, off = 0): Partial<Trade> & { door: Pt } => {
    const door: Pt = [o.at[0] + off, o.front + 0.4];
    return {
      walls: [house(o.at, size)],
      posts: rows(o.cells),
      door,
      bare: [path(door, 2.6), ...o.cells.map(([u, v]) => box(u, v + 0.6, 1.8, 0.9))],
      crew: o.crew,
      much: 1 + (o.crew - usual) / 2,
    };
  };
/** What changes with how wide and deep each of them is */
export const FIT: Record<number, Fit> = {
  [HOPS](w, d) {
    const { hut, poles, crew } = hopsIn(w, d),
      door: Pt = [hut[0], hut[1] + 1.4];
    return {
      walls: [house(hut, HOPHUT)],
      posts: poles,
      door,
      bare: [path(door), ...poles.filter((_, i) => i % 2).map(([u, v]) => box(u + 0.7, v, 0.5, 1.3))],
      crew,
      much: 1 + (crew - 3) / 2,
      tall: [3.6, 1.5, hut[0] + 3, 0],
    };
  },
  [MALTHOUSE](w, d) {
    const { main, kiln, front, mats, stooks, crew } = maltIn(w, d),
      door: Pt = [main.u, front + 0.4];
    return {
      walls: [solid(main), house(kiln, [2.6, 2.8])],
      posts: stooks,
      door,
      bare: [path(door, 3), ...mats.map(([u, v]) => box(u, v, 2.6, 1.7))],
      crew,
      much: 1 + (crew - 3) / 2,
      tall: [5.6, 1.7, ...kiln],
      smoke: [[kiln[0], 6.4, kiln[1]]],
    };
  },
  [APIARY](w, d) {
    const { house: h, front, hives, crew } = hivesIn(w, d),
      door: Pt = [0, front + 0.4];
    return {
      walls: [solid(h)],
      posts: hives,
      door,
      bare: [path(door), ...hives.map(([u, v]) => box(u, v + 0.6, 0.9, 0.6))],
      crew,
      much: 0.6 + hives.length / 12,
      tall: [3.6, 1.4, h.u, h.v],
    };
  },
  [VINEYARD](w, d) {
    const { hut, rows, crew, all } = vinesIn(w, d),
      door: Pt = [hut[0], hut[1] + 1.6];
    return {
      discs: [disc(hut, 1.2)],
      posts: rows.flatMap((o) => along([o.from, o.v], [o.to, o.v])),
      door,
      bare: [path(door), ...rows.map((o) => box((o.from + o.to) / 2, o.v + 0.8, o.to - o.from, 0.5))],
      crew,
      much: 0.5 + all / 50,
      tall: [3.3, 1.2, ...hut],
    };
  },
  [WINERY](w, d) {
    const { house: h, front, v, bays, casks, crew } = wineIn(w, d),
      door: Pt = [0, front + 0.4];
    return {
      walls: [solid(h), ...bays.filter((o) => o.press).map(({ u }) => box(u, v, 1.4, 1.1))],
      discs: bays.filter((o) => !o.press).map(({ u }): Disc => [u, v, 0.8]),
      posts: casks,
      door,
      bare: [box(0, v - 0.2, w - 1.4, 3.4), ...casks.map(([a, b]) => box(a, b + 0.5, 1, 0.8))],
      crew,
      much: 1 + (crew - 4) / 2.5,
      tall: [3.9, 1.8, h.u, h.v],
    };
  },
  [CREAMERY](w, d) {
    const o = dairyIn(w, d),
      t = yard(o, CHALET, 2);
    return { ...t, posts: [...t.posts!, [o.at[0] + 1.7, o.front + 0.55]], tall: [4, 1.8, ...o.at] };
  },
  [COOPER](w, d) {
    const o = cooperIn(w, d);
    return { ...yard(o, VAULT, 2), tall: [4.4, 1.7, ...o.at] };
  },
  [SAWMILL](w, d) {
    const o = sawIn(w, d),
      [u, v] = o.at,
      left = u - MILLHALL[0] / 2,
      mid = left + FILING + (MILLHALL[0] - FILING) / 2,
      door: Pt = [left + FILING / 2, o.front + 0.4];
    return {
      ...yard(o, MILLHALL, 3),
      // only one end of it has walls, and the rest is a roof over the saw
      walls: [box(left + FILING / 2, v, FILING + 0.1, MILLHALL[1] + 0.1), box(mid, v, 3.6, 0.7)],
      posts: [
        ...rows(o.cells),
        ...[mid, u + MILLHALL[0] / 2 - 0.1].flatMap((a) => [-1.5, 1.5].map((e): Pt => [a, v + e])),
      ],
      door,
      bare: [path(door), box(mid, v, 4.4, 3.4), ...o.cells.map(([a, b]) => box(a, b + 0.6, 1.8, 0.9))],
      tall: [4, 2, ...o.at],
    };
  },
  [CLAYPIT](w, d) {
    const { shed, bank, foot, heaps, mill, racks, crew } = clayIn(w, d),
      door: Pt = [shed[0], shed[1] + 1.5];
    return {
      walls: [house(shed, [3, 2.2]), bank],
      discs: [disc(mill, 1.85), ...heaps.map((p) => disc(p, 0.6))],
      posts: racks.flatMap(([u, v]) => along([u - 0.9, v], [u + 0.9, v])),
      door,
      bare: [
        path(door),
        box(bank.u, foot + 1, bank.w, 2.4),
        disc(mill, 1.9),
        ...heaps.map((p) => disc(p, 1.3)),
        ...racks.map(([u, v]) => box(u, v + 0.6, 2.2, 0.7)),
      ],
      crew,
      much: 1 + (crew - 3) / 2,
      tall: [2.7, 1.4, ...mill],
    };
  },
  [TOWNHALL](w, d) {
    const { main, front, benches, trees, crew } = hallIn(w, d),
      door: Pt = [0, front + 1.9];
    return {
      walls: [solid(main), box(0, front + 0.6, 2.3, 1.5)],
      posts: trees,
      door,
      bare: [box(0, (front + d / 2) / 2 + 0.6, w - 1.4, d / 2 - front - 1.4)],
      crew,
      tall: [8.4, 1.3, 0, front],
      places: [
        ...calls(door, 4, 24, 'grown'),
        ...benches.flatMap(([u, v]) =>
          [-0.3, 0.3].map((e): Place => ({ what: 'sit', at: [u + e, v], by: [u + e, v + 0.5], face: [u + e, v + 5] })),
        ),
        busy('talk', [-1.4, front + 2.4], [-0.8, front + 2.4], { who: 'grown', time: 14 }),
        busy('read', [1.6, front + 0.9], [1.6, front], { who: 'grown', time: 10 }),
      ],
    };
  },
  [POST](w, d) {
    const o = postIn(w, d),
      t = yard(o, OFFICE, 2),
      [u] = o.at;
    return {
      ...t,
      tall: [4.6, 1.6, ...o.at],
      places: [...calls(t.door, 3, 12), busy('read', [u - 1.7, o.front + 0.75], [u - 1.7, o.front], { time: 9 })],
    };
  },
  [FIREHOUSE](w, d) {
    const { tower, main, front, bays, stand, drill, crew } = fireIn(w, d),
      doors = bays.map((u): Pt => [u, front + 0.4]);
    return {
      walls: [solid(main), box(tower[0], tower[1], 2.1, 2.1), ...bays.map((u) => box(u, stand, 1.1, 1))],
      posts: rows(drill),
      door: doors[0]!,
      doors,
      bare: [box(main.u, front + 1.4, main.w, 2.8), ...drill.map(([u, v]) => box(u, v + 0.6, 1.8, 0.8))],
      crew,
      tall: [7.6, 1.2, ...tower],
    };
  },
  [WASHHOUSE](w, d) {
    const { boiler, pool, left, right, mid, wash, lines, crew } = washIn(w, d),
      door: Pt = [boiler.u, boiler.v + 2.2];
    return {
      walls: [solid(boiler), pool],
      posts: [
        ...[left, right].flatMap((u) => [-1.8, 1.8].map((e): Pt => [u, mid + e])),
        ...lines.flatMap(([u, v]) => [-LINE, LINE].map((e): Pt => [u + e, v])),
      ],
      door,
      bare: [box((left + right) / 2, mid, right - left, 3.6), ...lines.map(([u, v]) => box(u, v + 0.5, 2.6, 0.5))],
      crew,
      tall: [3.2, 1.2, boiler.u, boiler.v],
      smoke: [[boiler.u - 0.6, 4.2, boiler.v - 1]],
      places: [
        ...wash.flatMap((u) =>
          [1, -1].map((e) =>
            busy('scrub', [u, mid + e * 1.05], [u, mid], { who: 'grown', time: 16, kit: 'brush', high: undefined }),
          ),
        ),
        busy('talk', [right - 0.6, mid + 2.4], [right - 1.4, mid + 2.4], { time: 10 }),
      ],
    };
  },
  [CARTER](w, d) {
    const { stable, front, left, right, bays, posts, axle, trough, cells, crew } = cartsIn(w, d),
      door: Pt = [stable.u, front + 0.4];
    return {
      walls: [
        solid(stable),
        box((left + right) / 2, stable.v - 1.9, right - left, 0.1),
        ...bays.map((u) => box(u, axle, 1.1, 1.4)),
        box(...trough, 1.3, 0.5),
      ],
      posts: [...posts.map((u): Pt => [u, front - 0.1]), ...rows(cells)],
      door,
      bare: [
        path(door, 2.6),
        box((left + right) / 2, front + 1, right - left, 3),
        box(trough[0], trough[1] + 0.6, 2, 0.9),
      ],
      crew,
      much: bays.length / 2,
      tall: [4.4, 1.7, stable.u, stable.v],
    };
  },
};
/** For those that people come to: how much by day, in the evening and at night */
const LURES: Record<number, Trade['lure']> = {
  [TOWNHALL]: [0.9, 0.5, 0],
  [POST]: [0.6, 0.2, 0],
  [WASHHOUSE]: [1.1, 0.3, 0],
};
const SPANS: Record<number, Span> = {
  [HOPS]: POLES,
  [MALTHOUSE]: MALTING,
  [APIARY]: MEADOW,
  [VINEYARD]: VINES,
  [WINERY]: CELLAR,
  [CREAMERY]: DAIRYING,
  [CLAYPIT]: DIGGINGS,
  [COOPER]: STAVES,
  [SAWMILL]: PLANKS,
  [TOWNHALL]: COUNCIL,
  [POST]: MAILS,
  [FIREHOUSE]: WATCH,
  [WASHHOUSE]: LAUNDRY,
  [CARTER]: HAULAGE,
};
/** All there is to know of each of them, as large as it is when it is put down */
export const asTrades = (
  spans: Record<number, Span>,
  fit: Record<number, Fit>,
  lures: Record<number, Trade['lure']>,
): Record<number, Trade> =>
  Object.fromEntries(
    Object.entries(spans).map(([k, s]): [number, Trade] => {
      const [w, d] = [s.w[0], s.d[0]];
      return [+k, { span: s, land: [w, d, 0], lure: lures[+k], bare: [], tall: [3, 1], ...fit[+k]!(w, d) }];
    }),
  );
export const HOLDINGS = asTrades(SPANS, FIT, LURES);
