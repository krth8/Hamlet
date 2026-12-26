import { clock as sun, dayMode, HOUR } from '../clock';
import { idOf } from '../core/catalog';
import { CAMP } from '../core/fun';
import { clamp, hash, mix } from '../core/math';
import { BATH, FOUNTAIN, LIBRARY, MARKET, SCHOOL, THEATRE } from '../core/trades';
import { BAKERY, FLORIST, INN, isPub, PUB, SHOP } from '../core/uses';
import { run } from '../state';

/**
 * When people do what. Everybody who has work goes there in the morning, has a break in the middle of the day, and is
 * done in the afternoon. Nobody is quite as early as anybody else. This only says when: life/people says what.
 */
export type Work = 'counter' | 'land' | 'helper' | 'school' | 'watch';
/**
 * Which one of how many somebody is. Two take turns: the first until the middle of the day, and the second from then on.
 * More than that are there when it is busy, so a large place is open longer than one with nobody to take over.
 */
export type Turn = { n: number; of: number };
export type Job = readonly [work: Work, use?: number, turn?: Turn];
type Hours = readonly [from: number, to: number][];
const COMMON: Hours = [
    [7.6, 11.9],
    [13.2, 16.4],
  ],
  LAND: Hours = [
    [6.4, 11.6],
    [13.1, 17],
  ],
  /** those who look out over the village while it sleeps */
  WATCH: Hours = [
    [19.6, 24],
    [0, 5.4],
  ],
  /** those who are on the boards in the evening rehearse before noon */
  PLAYS: Hours = [
    [10, 12.4],
    [15.4, 20.7],
  ],
  LESSONS: Hours = [[8.3, 12.6]],
  /** one alone, two who take turns with one there a little before the other goes, and those who come on top of that */
  COUNTER = {
    alone: COMMON,
    turns: [[[7.4, 12.6]], [[12, 17.2]]] as Hours[],
    more: [COMMON, [[9.5, 17.8]]] as Hours[],
  },
  /** bread is made before anybody else is up */
  OVEN: typeof COUNTER = {
    alone: [[4.2, 12.4]],
    turns: [[[4.2, 9.6]], [[9, 14.6]]],
    more: [[[5.4, 12]], [[7, 14]]],
  },
  /** and the evening is what counts for a pub: with only one there, it opens for that */
  BAR: typeof COUNTER = {
    alone: [[15.6, 23.2]],
    turns: [[[11.4, 17.6]], [[17, 23.2]]],
    more: [
      [[16.6, 22.6]],
      [
        [11.6, 14.2],
        [17.2, 21],
      ],
      [[17, 23.4]],
      [[16, 21.6]],
    ],
  };
/** When each of those at a place of trade is there. While the light stands still at day, a pub is open by day too. */
function shifts(use: number | undefined, { n, of }: Turn = { n: 0, of: 1 }): Hours {
  if (use === idOf(THEATRE)) return PLAYS;
  const l =
    use === undefined || (isPub(use) && dayMode() === 'day')
      ? COUNTER
      : isPub(use)
        ? BAR
        : use === BAKERY
          ? OVEN
          : COUNTER;
  return of < 2 ? l.alone : n < 2 ? l.turns[n]! : l.more[(n - 2) % l.more.length]!;
}
/** Whether anybody is there to open the door, with so many who work there */
export const isOpen = (use: number, of: number) =>
  of > 0 &&
  (dayMode() === 'day' ||
    [...Array(of).keys()].some((n) => shifts(use, { n, of }).some(([a, b]) => sun.hour >= a && sun.hour < b)));
/** The next hour that somebody comes to open */
export function opensAt(use: number, of: number): number {
  const all = [...Array(of).keys()].flatMap((n) => shifts(use, { n, of }).map(([a]) => a)).sort((a, b) => a - b);
  return Math.round(all.find((a) => a > sun.hour) ?? all[0] ?? 0);
}
/** how much earlier or later one can be than another */
const APART = 0.7,
  /** when the light stands still at day, everybody still has a day of their own, somewhere between these */
  FIRST = 7.4,
  LAST = 17.6;

/** What time it is for somebody */
export function hourOf(s: number): number {
  if (dayMode() === 'day') return FIRST + ((run.time / HOUR + hash(s, 41) * (LAST - FIRST)) % (LAST - FIRST));
  return sun.hour + (dayMode() === 'auto' ? (hash(s, 41) - 0.5) * APART : 0);
}
const hoursOf = ([work, use, turn]: Job): Hours =>
  work === 'school' ? LESSONS : work === 'watch' ? WATCH : work === 'land' ? LAND : shifts(use, turn);
/** Seconds until they are done for now, or zero when they are not at work */
export function shiftLeft(s: number, ...job: Job): number {
  const h = hourOf(s),
    now = hoursOf(job).find(([a, b]) => h >= a && h < b);
  return now ? (now[1] - h) * HOUR : 0;
}
/** Between the two halves of the day, or done for today just as it is time to eat */
export function atBreak(s: number, ...job: Job): boolean {
  const h = hourOf(s),
    [a, b] = hoursOf(job);
  return !!a && h >= a[1] && h < (b ? Math.min(b[0], a[1] + 1.4) : a[1] < 13.5 ? a[1] + 1 : 0);
}
/** Before work, for those who are not needed until later */
export const before = (s: number, ...job: Job) => hourOf(s) < hoursOf(job)[0]![0];

/**
 * How many come to a place at each hour, as a share of when it is at its fullest. The hours between are found along the
 * line. What is not here is as full at any time as its light lets it be, see `lureOf`.
 */
type Curve = readonly [hour: number, share: number][];
const DRINKS: Curve = [
    [0, 0.2],
    [1, 0],
    [11, 0],
    [12, 0.35],
    [13.5, 0.35],
    [14.5, 0.15],
    [16, 0.3],
    [18, 0.9],
    [19.5, 1],
    [21, 0.85],
    [22.5, 0.4],
    [24, 0.2],
  ],
  WARES: Curve = [
    [7, 0],
    [8.5, 0.4],
    [10.5, 0.8],
    [12, 0.6],
    [14, 0.5],
    [16.5, 1],
    [17.8, 0.6],
    [18.8, 0],
  ],
  CURVES = new Map<number, Curve>([
    [PUB, DRINKS],
    [INN, DRINKS],
    [SHOP, WARES],
    [FLORIST, WARES],
    [
      BAKERY,
      [
        [5, 0],
        [6.5, 0.8],
        [8, 1],
        [10, 0.6],
        [12, 0.7],
        [14, 0.2],
        [15, 0],
      ],
    ],
    [
      idOf(MARKET),
      [
        [6.5, 0],
        [8.5, 0.7],
        [10.5, 1],
        [13, 0.8],
        [16, 0.6],
        [18.5, 0.15],
        [20, 0],
      ],
    ],
    [
      idOf(SCHOOL),
      [
        [7, 0],
        [8, 1],
        [12.8, 1],
        [13.5, 0.4],
        [17, 0.2],
        [18, 0],
      ],
    ],
    [
      idOf(LIBRARY),
      [
        [8, 0],
        [10, 0.4],
        [13, 0.5],
        [17, 1],
        [19, 0.7],
        [21, 0],
      ],
    ],
    [
      idOf(BATH),
      [
        [7, 0.2],
        [12, 0.4],
        [17, 1],
        [20, 0.9],
        [22, 0.2],
      ],
    ],
    [
      idOf(THEATRE),
      [
        [8, 0.25],
        [11, 0.4],
        [13, 0.2],
        [15.5, 0.4],
        [18, 1],
        [20.4, 1],
        [21, 0],
      ],
    ],
    [
      idOf(FOUNTAIN),
      [
        [6, 0.3],
        [12, 1],
        [14, 0.6],
        [18, 1],
        [21, 0.3],
      ],
    ],
    [
      idOf(CAMP),
      [
        [9, 0.2],
        [12.5, 0.6],
        [15, 0.3],
        [18, 0.9],
        [21, 1],
        [23, 0.5],
        [24, 0.3],
      ],
    ],
  ]),
  /** what a place is like while the light stands still at day: neither empty nor full */
  STILL = 0.6;
/** Whether more come at some hours than at others */
export const hasHours = (id: number) => CURVES.has(id);
/** How busy it is somewhere right now, from 0 to 1, by what it is in the catalog */
export function busy(id: number): number {
  const c = CURVES.get(id);
  if (!c) return 1;
  if (dayMode() === 'day') return STILL;
  const h = sun.hour,
    i = c.findIndex(([a]) => a > h);
  // before the first it is as at the first, and after the last as at the last
  if (i <= 0) return c[i < 0 ? c.length - 1 : 0]![1];
  const [a, u] = c[i - 1]!,
    [b, v] = c[i]!;
  return mix(u, v, clamp((h - a) / (b - a), 0, 1));
}
/** How many of the seats somewhere are for now: a couple at a slow hour, and none when nobody comes */
export const seatsNow = (id: number, all: number, of = 1) =>
  !hasPosts(id) || isOpen(id, of) ? Math.ceil(Math.max(0, all * busy(id) - 0.05)) : 0;
/** The places of core/trades have hours of their own, and nobody behind a counter */
const hasPosts = (id: number) => id < idOf(0);
/** When somebody goes to bed. Most when it gets dark, and a few not until the pub empties. */
export const upLate = (s: number) => dayMode() === 'auto' && sun.hour > 12 && sun.hour < 20.4 + 3 * hash(s, 47) ** 2;
/** Up, but not yet about */
export const early = (s: number) => dayMode() === 'auto' && hourOf(s) < 7.2 && run.light === 0;
