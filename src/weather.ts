import { run } from './state';

/** The seasons and the weather, in the order of the buttons. `auto` goes through all of them by itself. */
export const YEARMODES = ['auto', 'summer', 'autumn', 'winter'] as const;
export type YearMode = (typeof YEARMODES)[number];
export type Season = Exclude<YearMode, 'auto'>;
export const SKYMODES = ['auto', 'fair', 'rain'] as const;
export type SkyMode = (typeof SKYMODES)[number];
export type Sky = Exclude<SkyMode, 'auto'>;
/** Seconds: from one shower to the next, about one in a day, and how long each season is */
const BETWEEN = 1300,
  LONG: Record<Season, number> = { summer: 2700, autumn: 1800, winter: 1800 },
  r = Math.random;
let year: YearMode = 'auto',
  sky: SkyMode = 'auto',
  /** until a shower comes or goes, and until the season turns */
  shower = 0,
  left = 0;

export const yearMode = () => year;
export const skyMode = () => sky;
export const season = (): Season => (run.winter ? 'winter' : run.autumn ? 'autumn' : 'summer');
/** What it is just now. In the winter what falls is snow. */
export const skyNow = (): Sky => (run.falls ? 'rain' : 'fair');
function become(s: Season, falls = run.falls) {
  run.winter = s === 'winter';
  run.autumn = s === 'autumn';
  // most of them are light ones
  if (falls && !run.falls) run.pour = sky === 'rain' ? 1 : 0.35 + 0.65 * r() ** 1.5;
  run.falls = falls;
  // people mind the rain, but not the snow
  run.rain = falls && !run.winter;
}
const lasts = (s: Season) => LONG[s] * (0.85 + r() * 0.3),
  wait = () => (run.falls ? 50 + r() * 50 : BETWEEN * (0.6 + r()) * (run.autumn || run.winter ? 0.6 : 1));
/** The player chooses: one season for good, or one after the other */
export function turnYear(to: YearMode) {
  year = to;
  if (to !== 'auto') become(to);
  left = lasts(season());
}
export function turnSky(to: SkyMode) {
  sky = to;
  if (to !== 'auto') become(season(), to === 'rain');
  if (to === 'rain') run.pour = 1;
  shower = wait();
}
export const packSky = () => [YEARMODES.indexOf(year), YEARMODES.indexOf(season()), SKYMODES.indexOf(sky)] as const;
/** `old` is what was chosen when snow was a kind of weather: 0 auto, 1 fair, 2 rain, 3 snow */
export function unpackSky(saved?: readonly number[], winter = false, old = winter ? 3 : 0) {
  const [y, s, k] = saved ?? [old === 3 ? 3 : 0, winter ? 3 : 1, old === 3 ? 0 : old];
  become((YEARMODES[s!] ?? 'summer') as Season, false);
  turnYear(YEARMODES[y!] ?? 'auto');
  turnSky(SKYMODES[k!] ?? 'auto');
}
/** True when any of it has just changed by itself */
export function stepWeather(dt: number): boolean {
  let turned = false;
  if (year === 'auto' && (left -= dt) <= 0) {
    const s = YEARMODES[(YEARMODES.indexOf(season()) % 3) + 1] as Season;
    become(s);
    left = lasts(s);
    turned = true;
  }
  if (sky === 'auto' && (shower -= dt) <= 0) {
    become(season(), !run.falls);
    shower = wait();
    turned = true;
  }
  return turned;
}
unpackSky();
