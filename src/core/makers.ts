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
import type { Span } from './size';
import type { Pt } from './types';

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
export const PLAYHOUSE = span([12, 11.4, 18], [11, 10.6, 15]);
/** How high the boards are, and how deep the galleries to both sides */
export const BOARDS = 0.75,
  GALLERY = 1.9;
/** A house for the actors behind the stage, benches before it, and a roof over those who stand along the sides */
export function theatreIn(w: number, d: number) {
  const house: Box = { u: 0, v: -d / 2 + EDGE + 1.4, w: w - 2 * EDGE, d: 2.8 },
    front = house.v + 1.4,
    /** from the middle to where the galleries begin */
    inner = w / 2 - EDGE - GALLERY,
    deck: Box = { u: 0, v: front + 1.1, w: 2 * inner - 2.4, d: 2.2 },
    lip = front + 2.2,
    end = d / 2 - 1.5,
    us = line(1.4, inner - 1.5, 1.9);
  return {
    house,
    front,
    inner,
    deck,
    lip,
    wings: [-1, 1].map((e): Box => ({
      u: e * (inner + GALLERY / 2),
      v: (front + end) / 2,
      w: GALLERY,
      d: end - front,
    })),
    benches: grid([...us.map((u) => -u).reverse(), ...us], line(lip + 1.5, d / 2 - 1.7, 1.35)),
    /** where there is room to stand */
    stands: grid([-inner + 0.4, inner - 0.4], line(lip + 0.9, end - 0.4, 1.8)),
    gate: d / 2 - 0.6,
    crew: 3 + most((w - 12) / 2, 3),
  };
}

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
    const { house, front, inner, deck, wings, benches, stands, gate, crew } = theatreIn(w, d),
      sees: Pt = [0, deck.v],
      door: Pt = [-inner + 0.6, front + 0.4];
    return {
      walls: [solid(house), deck, ...wings.map((o) => solid(o))],
      posts: [
        [-1.6, gate],
        [1.6, gate],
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
