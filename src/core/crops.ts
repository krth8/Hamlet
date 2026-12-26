import { clamp, hash } from './math';

/** What grows in a field, by its seed. In a garden every row is something else. */
export const CROPS = ['wheat', 'cabbage', 'wheat', 'pumpkin', 'sunflower'] as const;
export type Crop = (typeof CROPS)[number];
export const cropOf = (s: number): Crop => CROPS[s % CROPS.length]!;

/** How far the work on a piece of land has come, each from 0 to 1. It goes from the first row to the last. */
export interface Growth {
  tilled: number;
  sown: number;
  /** how tall it is */
  grown: number;
  ripe: number;
  reaped: number;
  /** and brought in */
  carried: number;
  /** in an orchard */
  bloom: number;
  fruit: number;
  picked: number;
}
/** Rises from 0 to 1 between two times of the year */
const from = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
/** In how many steps a season is seen to pass on the land */
const STEPS = 24;
/** The time of the year as it is on one piece of land, in steps. Some are a little earlier than others. */
export function stageOf(s: number, year: number) {
  const t = (year - (hash(s, 71) - 0.5) * 0.12 + 4) % 4;
  // nothing happens in the winter
  return t >= 3 ? 3 : Math.floor(t * STEPS) / STEPS;
}
/** `t` is a time of the year: 0 as spring begins, 1 summer, 2 autumn and 3 winter */
export const growthAt = (t: number): Growth => ({
  tilled: from(t, 0.02, 0.5),
  sown: from(t, 0.2, 0.62),
  grown: from(t, 0.45, 1.55),
  ripe: from(t, 1.35, 2.05),
  reaped: from(t, 2.12, 2.72),
  carried: from(t, 2.4, 2.92),
  bloom: Math.min(from(t, 0.06, 0.26), 1 - from(t, 0.62, 0.9)),
  fruit: from(t, 1, 2),
  picked: from(t, 2.1, 2.75),
});
export const growthOf = (s: number, year: number) => growthAt(stageOf(s, year));

/** The hay in the summer: how much is cut, how much of that is in stacks, and how much is eaten when winter is over */
export const hayAt = (t: number) => ({
  cut: from(t, 1.1, 1.62),
  stacked: from(t, 1.3, 1.78),
  eaten: from(t, 3.1, 3.9),
});

/** Times of the year when animals come and go: storks, the young of the herds, the young of the storks, and off again */
export const TIMES = { storks: 0.1, young: [0.15, 0.22, 0.3], chicks: 0.3, fledged: 1.7, gone: 2.6 } as const;
/** When the Christmas tree stands there and lights hang over the streets */
export const YULE = [3.1, 3.87] as const;
export const yule = (year: number) => year >= YULE[0] && year < YULE[1];
const PASSES = [...YULE, TIMES.storks, ...TIMES.young, TIMES.fledged, TIMES.gone];
/** A number that changes when any of them has passed */
export const passed = (year: number) => PASSES.filter((t) => year >= t).length;
