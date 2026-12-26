import { clamp } from './math';
import type { Fun, House, Pt } from './types';

/**
 * How everything with room in it is made larger, houses and places alike: each side is pulled by itself while the one
 * across from it stands still, in steps of ten centimetres, and what is inside follows from the room there is. A place
 * says how small and how large it can be with a Span. What is one single thing, like a fountain, has steps instead.
 */
export interface Span {
  /** as it is when nothing else is said, the least and the most */
  w: [usual: number, least: number, most: number];
  d: [usual: number, least: number, most: number];
  /** as large as it is put down, when that is not the usual */
  first?: Pt;
  /** how far ahead of where it stands the middle of it is, however large */
  ahead?: number;
  /** what the two steps were that it had before, in villages from then, and where the middle of them was */
  was: [w: number, d: number, side?: number, ahead?: number][];
}
type Sized = Pick<Fun, 'g' | 'w' | 'd'>;
export const sizeIn = (s: Span, f: Sized): [w: number, d: number] =>
  f.w && f.d
    ? [clamp(f.w, s.w[1], s.w[2]), clamp(f.d, s.d[1], s.d[2])]
    : ((s.was[(f.g ?? 0) - 1]?.slice(0, 2) as Pt | undefined) ?? [s.w[0], s.d[0]]);
/** One that has just come begins as large as this, and is pulled larger from there */
export const begun = (s?: Span): Pick<Fun, 'w' | 'd'> => (s?.first ? { w: s.first[0], d: s.first[1] } : {});
/** One from when it grew in steps is as wide and deep as it was then, on the same land */
export function measured(f: Fun, s: Span): Fun {
  const [w, d, side = 0, ahead = s.ahead ?? 0] = s.was[(f.g ?? 0) - 1] ?? [];
  if (!w || !d || f.w) return f;
  const { g: _, ...rest } = f,
    [c, q, v] = [Math.cos(f.a), Math.sin(f.a), ahead - (s.ahead ?? 0)];
  return { ...rest, x: f.x + c * side + q * v, z: f.z - q * side + c * v, w, d };
}
/** Larger than it was put down */
export const altered = (f: Sized) => !!(f.g || f.w);
/** All that decides what a place looks like and where, for those who keep something until it changes */
export const formOf = (f: Fun) => [f.x, f.z, f.a, f.k, f.g, f.w, f.d];

/** The way out of each side: ahead, to the right, behind and to the left */
export const SIDES: Pt[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
type Box = Pick<House, 'x' | 'z' | 'a' | 'w' | 'd'>;
export const across = (o: Box, side: number) => (side % 2 ? o.w : o.d);
/** The same box with one side moved to so far from the middle, while the others stand */
export function pulled<T extends Box>(o: T, side: number, to: number, least: number, most: number): T {
  const old = across(o, side),
    now = clamp(Math.round((old / 2 + to) * 10) / 10, least, most),
    [u, v] = SIDES[side]!.map((e) => (e * (now - old)) / 2) as Pt,
    [c, s] = [Math.cos(o.a), Math.sin(o.a)];
  return { ...o, x: o.x + c * u + s * v, z: o.z - s * u + c * v, ...(side % 2 ? { w: now } : { d: now }) };
}
