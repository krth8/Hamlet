import type { Act, Kit, Look } from '../life/being';
import type { Box, Place } from './fun';
import type { Span } from './size';
import type { Pt } from './types';

/** What is known of a place where people work or come to, and small tools to lay one out with. See core/trades. */

/** A circle, or a box, how far ahead the middle of it is and how far to the side */
export type Land = [r: number] | [w: number, d: number, ahead: number, side?: number];
/** Middle and radius */
export type Disc = readonly [u: number, v: number, r: number];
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

export const box = (u: number, v: number, w: number, d: number): Box => ({ u, v, w, d }),
  ring = (n: number, r: number, start = 0) =>
    Array.from({ length: n }, (_, i): Pt => {
      const a = start + (i / n) * Math.PI * 2;
      return [Math.sin(a) * r, Math.cos(a) * r];
    });
export interface More {
  by?: Pt;
  who?: Place['who'];
  kit?: Kit;
  time?: number;
  high?: number;
  look?: Look;
}
/** Busy with something on the spot */
export const busy = (act: Act, at: Pt, face: Pt, more: More = {}): Place => ({
    what: 'do',
    act,
    at,
    by: at,
    face,
    ...more,
  }),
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

/** Points from one to another, close enough that nobody slips through */
export const along = ([a, b]: Pt, [c, d]: Pt, by = 0.5): Pt[] => {
  const n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / by));
  return Array.from({ length: n + 1 }, (_, i): Pt => [a + ((c - a) * i) / n, b + ((d - b) * i) / n]);
};
/** The same so much further to the side and ahead */
export function moved([a, b]: Pt, t: Partial<Trade>): Partial<Trade> {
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
