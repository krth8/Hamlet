import { calm, run } from './state';

/** The seasons, as they are saved. `auto` goes through all of them by itself. */
export const YEARMODES = ['auto', 'summer', 'autumn', 'winter', 'spring'] as const;
export type YearMode = (typeof YEARMODES)[number];
export type Season = Exclude<YearMode, 'auto'>;
/** In the order they come */
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const satisfies readonly Season[];
export const SKYMODES = ['auto', 'fair', 'rain'] as const;
export type SkyMode = (typeof SKYMODES)[number];
export type Sky = Exclude<SkyMode, 'auto'>;
/** Seconds: from one shower to the next, about one in a day, and how long each season is */
const BETWEEN = 1300,
  LONG: Record<Season, number> = { spring: 1800, summer: 2700, autumn: 1800, winter: 1800 },
  /** how far a season has come when it is there for good: there is most to see then */
  STILL: Record<Season, number> = { spring: 0.36, summer: 0.5, autumn: 0.45, winter: 0.5 },
  r = Math.random;
let year: YearMode = 'auto',
  sky: SkyMode = 'auto',
  /** until a shower comes or goes, and until the season turns */
  shower = 0,
  left = 0,
  long = 1;

export const yearMode = () => year;
export const skyMode = () => sky;
export const season = (): Season => (run.winter ? 'winter' : run.autumn ? 'autumn' : run.spring ? 'spring' : 'summer');
/** What it is just now. In the winter what falls is snow. */
export const skyNow = (): Sky => (run.falls ? 'rain' : 'fair');
function become(s: Season, falls = run.falls) {
  run.winter = s === 'winter';
  run.autumn = s === 'autumn';
  run.spring = s === 'spring';
  // most of them are light ones
  if (falls && !run.falls) run.pour = sky === 'rain' ? 1 : 0.35 + 0.65 * r() ** 1.5;
  run.falls = falls;
  // people mind the rain, but not the snow
  run.rain = falls && !run.winter;
}
/** Where in the year it is, or is on its way to */
const date = () => SEASONS.indexOf(season()) + (year === 'auto' ? Math.max(0, 1 - left / long) : STILL[season()]);
/** A season begins, or goes on from where it had come */
function begin(from = 0) {
  long = LONG[season()] * (0.85 + r() * 0.3);
  left = long * (1 - from);
}
const wait = () => (run.falls ? 50 + r() * 50 : BETWEEN * (0.6 + r()) * (run.autumn || run.winter ? 0.6 : 1));
/** The player chooses: one season for good, or one after the other */
export function turnYear(to: YearMode) {
  // from where it is now, when it is to go on by itself
  const from = Math.floor(run.year) === SEASONS.indexOf(season()) ? run.year % 1 : 0;
  year = to;
  if (to !== 'auto') become(to);
  begin(from);
}
export function turnSky(to: SkyMode) {
  sky = to;
  if (to !== 'auto') become(season(), to === 'rain');
  if (to === 'rain') run.pour = 1;
  shower = wait();
}
export const packSky = () =>
  [
    YEARMODES.indexOf(year),
    YEARMODES.indexOf(season()),
    SKYMODES.indexOf(sky),
    Math.round((date() % 1) * 100) / 100,
  ] as const;
/** `old` is what was chosen when snow was a kind of weather: 0 auto, 1 fair, 2 rain, 3 snow */
export function unpackSky(saved?: readonly number[], winter = false, old = winter ? 3 : 0) {
  const [y, s, k, far = 0] = saved ?? [old === 3 ? 3 : 0, winter ? 3 : 1, old === 3 ? 0 : old];
  become((YEARMODES[s!] ?? 'summer') as Season, false);
  year = YEARMODES[y!] ?? 'auto';
  begin(far);
  run.year = date();
  turnSky(SKYMODES[k!] ?? 'auto');
}
/** True when any of it has just changed by itself */
export function stepWeather(dt: number): boolean {
  let turned = false;
  if (year === 'auto' && (left -= dt) <= 0) {
    become(SEASONS[(SEASONS.indexOf(season()) + 1) % 4]!);
    begin();
    turned = true;
  }
  // when the player turns the year it goes there quickly, but never backwards
  const off = (date() - run.year + 4) % 4;
  run.year = off > 0.02 && off < 3.98 && !calm ? (run.year + Math.min(off, dt * 0.4)) % 4 : date();
  if (sky === 'auto' && (shower -= dt) <= 0) {
    become(season(), !run.falls);
    shower = wait();
    turned = true;
  }
  return turned;
}
unpackSky();
