import type { Box, Place } from './fun';
import {
  EDGE,
  asTrades,
  disc,
  grid,
  line,
  most,
  path,
  rows,
  solid,
  span,
  working,
  yard,
  yardIn,
  type Fit,
} from './holdings';
import { box, busy, type Trade } from './lay';
import { sizeIn, type Span } from './size';
import type { Fun, Pt } from './types';

/**
 * Those who make what one wears and lights the house with, and the theatre. A part of core/trades, laid out the way
 * core/holdings does it: one function says where everything is on so much land.
 */
export const TANNERY = 51,
  SHOEMAKER = 52,
  TAILOR = 53,
  CHANDLER = 54,
  GLASSWORKS = 55,
  THEATRE = 56;

/* ---- tannery ---- */
export const TANNING = span([10, 9, 19], [8, 7.4, 13.5]);
export const TANHOUSE: Pt = [4.6, 3.6],
  /** how wide a pit is, from its middle */
  PIT = 0.75;
/** A house to dry in, pits full of colours beside it, and hides on frames in front */
export function tanIn(w: number, d: number) {
  const { at, front } = yardIn(w, d, TANHOUSE),
    right = at[0] + TANHOUSE[0] / 2,
    pits = grid(line(right + 1.3, w / 2 - 1, 2.5), line(-d / 2 + 1, d / 2 - 1, 2.3));
  return {
    at,
    front,
    pits,
    frames: grid(
      line(-w / 2 + 1.1, right - 0.5, 2.3).filter((u) => Math.abs(u - at[0]) > 1.15),
      line(front + 2, d / 2 - 0.7, 1.7),
    ),
    crew: 2 + most(pits.length / 4, 5),
  };
}

/* ---- shoemaker, tailor, chandler and glassworks: something to live in, and a yard ---- */
export const COBBLING = span([8.6, 8.2, 15.5], [6.8, 6.4, 11.5]),
  SEWING = span([8, 7.6, 15], [6.8, 6.4, 11.5]),
  DIPPING = span([8.6, 8.2, 16], [6.8, 6.4, 11.5]),
  BLOWING = span([10.4, 10, 19], [8.6, 8.2, 14]);
/** What they make stands further apart than barrels do, or a large one would be nothing but shelves */
const APART: Pt = [2.5, 2.4];
/** The house is a boot: how large it is, and where from the middle of it its leg and its foot are */
export const BOOT: Pt = [5.4, 3],
  LEG = { u: -1.2, r: 1.4 },
  FOOT = { u: 0.95, w: 3.1, d: 2.5 },
  ATELIER: Pt = [4.4, 3.6],
  /** a tower like a candle, with a low house beside it */
  WAXWORKS: Pt = [5.6, 3],
  CANDLE = { u: -1.4, r: 1.3 },
  LEANTO = { u: 1.25, w: 3, d: 2.7 },
  /** and one of bricks with a fire in the middle, beside where the glass is sold */
  FURNACE: Pt = [7.6, 4.6],
  CONE = { u: -1.6, r: 2.1 },
  SALES = { u: 2.2, v: 0.75, w: 3.2, d: 3 };
const withYard = (size: Pt, off: number, usual: number, per: number, all: number) => (w: number, d: number) => {
  const y = yardIn(w, d, size, off, APART);
  return { ...y, crew: working(usual, y.cells, per, all) };
};
export const bootIn = withYard(BOOT, LEG.u, 2, 4, 5),
  sewIn = withYard(ATELIER, 0, 2, 4, 5),
  waxIn = withYard(WAXWORKS, LEANTO.u, 2, 4, 5),
  /** a fire this large has room for more around it before there is another rack */
  glassIn = (w: number, d: number) => ({
    ...yardIn(w, d, FURNACE, SALES.u, APART),
    crew: 3 + most((w * d - 89) / 24, 6),
  });

/* ---- theatre ---- */
/** It begins as a tiny stage in the open air */
export const PLAYHOUSE: Span = { ...span([12, 4.4, 18], [11, 5, 15]), first: [4.4, 5] };
/** How high the boards are */
export const BOARDS = 0.75,
  /** the same in the open air */
  LOW = 0.36;
/** From this much on there is room for a house behind the stage, and for rows that go around it */
const HOUSED: Pt = [9, 9.4],
  ROUND: Pt = [11.4, 10.6];
/** One row of a round theatre: half as wide as this, so far out from the edge of the stage, and so high up */
export interface Tier {
  a: number;
  b: number;
  high: number;
}
/** How deep each row is, half of the way between them, and where the rows begin */
export const ROW = 1.1,
  AISLE = 0.95,
  AHEAD = 0.5;
/** As many rows as there is room for, each a step higher than the one before it */
function tiersIn(w: number, d: number, lip: number): Tier[] {
  const [a, b] = [w / 2 - 0.75, d / 2 - 0.75 - lip],
    n = 1 + most(Math.min((a - 2.6) / ROW, (b - 1.9) / ROW), 5);
  return Array.from({ length: n }, (_, i) => ({
    ...{ a: a - (n - 1 - i) * ROW, b: b - (n - 1 - i) * ROW, high: 0.08 + i * 0.32 },
  }));
}
/** Points along a row, so far apart and not in the way that goes up the middle. `at` is one there, so much further out. */
export function along({ a, b }: Pick<Tier, 'a' | 'b'>, lip: number, apart: number, gap = AISLE + 0.4) {
  const from = Math.asin(gap / a),
    to = Math.acos(AHEAD / b),
    steps = 60,
    way = [0];
  for (let i = 0; i < steps; i++) {
    const t = from + ((i + 0.5) / steps) * (to - from);
    way.push(way[i]! + (Math.hypot(a * Math.cos(t), b * Math.sin(t)) * (to - from)) / steps);
  }
  const n = Math.max(1, Math.floor(way[steps]! / apart)),
    long = way[steps]! / n;
  return [-1, 1].flatMap((e) =>
    Array.from({ length: n }, (_, k) => {
      const i = way.findIndex((q) => q >= (k + 0.5) * long),
        t = from + (i / steps) * (to - from),
        out = e * Math.atan2(b * Math.sin(t), a * Math.cos(t)),
        at = (off: number): Pt => [
          e * a * Math.sin(t) + Math.sin(out) * off,
          lip + b * Math.cos(t) + Math.cos(out) * off,
        ];
      return { at, out, long };
    }),
  );
}
/** How high one stands somewhere among the rows */
export function tierAt(tiers: Tier[], lip: number, u: number, v: number): number {
  if (Math.abs(u) < AISLE || v < lip + AHEAD - 0.2) return 0;
  const within = (o: Tier, more: number) => Math.hypot(u / (o.a + more), (v - lip) / (o.b + more)) < 1;
  if (!tiers.length || within(tiers[0]!, -ROW / 2)) return 0;
  return tiers.find((o) => within(o, ROW / 2))?.high ?? 0;
}
/**
 * A house for the actors behind the stage, and rows that rise around it. Pulled in, the rows
 * become benches first, and then the house goes: what is left is a stage in the open air, for those who come by with a song.
 */
export function theatreIn(w: number, d: number) {
  const open = w < HOUSED[0] || d < HOUSED[1],
    round = w >= ROUND[0] && d >= ROUND[1];
  if (open) {
    const deck: Box = { u: 0, v: -d / 2 + 1.15, w: Math.min(w - 0.6, 5.4), d: 2.2 },
      us = line(0.95, w / 2 - 1.2, 1.9);
    return {
      ...{
        open,
        deck,
        front: deck.v - 1.1,
        lip: deck.v + 1.1,
        inner: w / 2,
        tiers: [],
        seats: [],
        stands: [],
        gate: d / 2,
        crew: 0,
      },
      house: { u: 0, v: deck.v - 1.1, w: deck.w, d: 0.12 },
      benches: grid([...us.map((u) => -u).reverse(), ...us], line(deck.v + 2.5, d / 2 - 0.45, 0.9)),
    };
  }
  const house: Box = { u: 0, v: -d / 2 + EDGE + 1.4, w: w - 2 * EDGE, d: 2.8 },
    front = house.v + 1.4,
    inner = w / 2 - EDGE,
    deck: Box = { u: 0, v: front + 1.1, w: round ? 6 + (w - ROUND[0]) * 0.35 : 2 * inner - 2.4, d: 2.2 },
    lip = front + 2.2,
    end = d / 2 - 1.5,
    us = line(1.4, inner - 1.5, 1.9),
    tiers = round ? tiersIn(w, d, lip) : [];
  return {
    ...{ open, house, front, inner, deck, lip, tiers },
    /** on the grass, and around the stage */
    benches: round ? [] : grid([...us.map((u) => -u).reverse(), ...us], line(lip + 1.3, d / 2 - 1.4, 1.35)),
    seats: tiers.flatMap((o) =>
      along(o, lip, 0.85).map(({ at, out }) => ({ at: at(0.22), by: at(-0.3), out, high: o.high })),
    ),
    /** where there is room to stand */
    stands: round ? [] : grid([-inner + 0.4, inner - 0.4], line(lip + 0.9, end - 0.4, 1.8)),
    gate: d / 2 - 0.6,
    crew: round ? 3 + most(Math.max(0, w - 12) / 2, 3) : 2,
  };
}
/** A theatre so small that it is only a stage */
export const openAir = (f: Pick<Fun, 'k' | 'g' | 'w' | 'd'>) =>
  f.k === THEATRE && theatreIn(...sizeIn(PLAYHOUSE, f)).open;

const FIT: Record<number, Fit> = {
  [TANNERY](w, d) {
    const { at, front, pits, frames, crew } = tanIn(w, d),
      door: Pt = [at[0], front + 0.4];
    return {
      walls: [box(...at, TANHOUSE[0] + 0.1, TANHOUSE[1] + 0.1)],
      discs: pits.map((p) => disc(p, PIT)),
      posts: rows(frames),
      door,
      bare: [
        path(door, 2.6),
        // trodden and wet between the pits
        box((at[0] + TANHOUSE[0] / 2 + w / 2) / 2, 0, w / 2 - at[0] - TANHOUSE[0] / 2 - 0.3, d - 0.6),
        ...frames.map(([u, v]) => box(u, v + 0.6, 1.8, 0.9)),
      ],
      crew,
      much: 1 + (crew - 3) / 2,
      tall: [5, 1.8, ...at],
    };
  },
  [SHOEMAKER](w, d) {
    const o = bootIn(w, d);
    return { ...yard(o, BOOT, 2, LEG.u), tall: [5.2, 1.5, o.at[0] + LEG.u, o.at[1]] };
  },
  [TAILOR](w, d) {
    const o = sewIn(w, d);
    return { ...yard(o, ATELIER, 2), tall: [5.4, 1.7, ...o.at] };
  },
  [CHANDLER](w, d) {
    const o = waxIn(w, d);
    return { ...yard(o, WAXWORKS, 2, LEANTO.u), tall: [5.2, 1.4, o.at[0] + CANDLE.u, o.at[1]] };
  },
  [GLASSWORKS](w, d) {
    const o = glassIn(w, d),
      [u, v] = o.at,
      cone: Pt = [u + CONE.u, v];
    return {
      ...yard(o, FURNACE, 3, SALES.u),
      walls: [box(u + SALES.u, v + SALES.v, SALES.w + 0.1, SALES.d + 0.1)],
      discs: [disc(cone, CONE.r + 0.1)],
      tall: [6.8, 2, ...cone],
      smoke: [[cone[0], 7, cone[1]]],
    };
  },
  [THEATRE](w, d) {
    const { open, house, front, inner, deck, tiers, seats, lip, benches, stands, gate, crew } = theatreIn(w, d),
      sees: Pt = [0, deck.v],
      door: Pt = [-inner + 0.6, front + 0.4];
    if (open)
      return {
        // up the steps at the sides, and not through the curtain
        ...{ walls: [solid(house, 0)], posts: [], door: undefined, crew, much: 0.5, tall: [2.7, 1.9, 0, deck.v] },
        bare: [box(0, deck.v, deck.w, deck.d), box(0, (deck.v + 1.1 + d / 2) / 2, w - 1, d / 2 - deck.v - 1.4)],
        places: [
          ...[-0.75, 0.75].map((u): Place => ({
            what: 'perform',
            at: [u, deck.v + 0.35],
            by: [Math.sign(u) * (deck.w / 2 + 0.55), deck.v],
            face: [u * 0.6, 9],
            who: 'grown',
          })),
          ...benches.flatMap(([u, v]) =>
            [-0.38, 0.38].map((e): Place => ({
              what: 'sit',
              at: [u + e, v],
              by: [u + e, v + 0.45],
              face: [(u + e) * 0.3, deck.v],
            })),
          ),
        ],
      };
    return {
      walls: [solid(house), deck],
      posts: [
        [-1.6, gate],
        [1.6, gate],
        // the wall behind the last row
        ...tiers.slice(-1).flatMap((o) => along(o, lip, 0.42, 1.5).map(({ at }) => at(0.62))),
      ],
      door,
      bare: [box(0, (deck.v + d / 2) / 2 + 0.4, 2 * inner - 0.4, d / 2 - deck.v - 1)],
      crew,
      tall: [6.6, 1.8, 0, house.v],
      places: [
        ...benches.flatMap(([u, v]) =>
          [-0.35, 0.35].map((e): Place => ({
            what: 'sit',
            at: [u + e, v],
            by: [u + e, v - 0.55],
            face: [(u + e) * 0.6, deck.v],
          })),
        ),
        ...seats.map((o): Place => ({ what: 'sit', at: o.at, by: o.by, face: [o.at[0] * 0.3, deck.v], high: o.high })),
        ...stands.map((p, i) => busy(i % 3 ? 'stand' : 'clap', p, sees, { time: 13 })),
      ],
    };
  },
};
const LURES: Record<number, Trade['lure']> = { [THEATRE]: [0.6, 1.5, 0] };
const SPANS: Record<number, Span> = {
  [TANNERY]: TANNING,
  [SHOEMAKER]: COBBLING,
  [TAILOR]: SEWING,
  [CHANDLER]: DIPPING,
  [GLASSWORKS]: BLOWING,
  [THEATRE]: PLAYHOUSE,
};
export const FITTED = FIT,
  MAKERS = asTrades(SPANS, FIT, LURES);
