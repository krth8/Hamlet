import { run } from './state';

/** What the weather can be, in the order of the buttons. `auto` goes through all of it by itself. */
export const SKYMODES = ['auto', 'fair', 'rain', 'snow'] as const;
export type SkyMode = (typeof SKYMODES)[number];
export type Sky = Exclude<SkyMode, 'auto'>;
/** Seconds: from one shower to the next, and how long there is no snow and then snow */
const BETWEEN = 200,
  SUMMER = 660,
  WINTER = 330,
  r = Math.random;
let mode: SkyMode = 'auto',
  /** until a shower comes or goes, and until the season turns */
  shower = 0,
  season = 0;

export const sky = (): Sky => (run.winter ? 'snow' : run.rain ? 'rain' : 'fair');
export const skyMode = () => mode;
function begin() {
  shower = BETWEEN * (0.6 + r());
  season = (run.winter ? WINTER : SUMMER) * (0.8 + r() * 0.4);
}
/** The player chooses: one kind of weather for good, or whatever comes */
export function turnSky(to: SkyMode) {
  mode = to;
  if (to !== 'auto') {
    run.winter = to === 'snow';
    run.rain = to === 'rain';
  }
  begin();
}
/** As it is saved. Villages from before this was a choice keep the snow they had. */
export const packSky = () => SKYMODES.indexOf(mode);
export function unpackSky(winter: boolean, saved = winter ? 3 : 0) {
  turnSky(SKYMODES[saved] ?? 'auto');
  if (mode === 'auto') {
    run.winter = winter;
    run.rain = false;
    begin();
  }
}
/** True when the weather has just changed by itself */
export function stepWeather(dt: number): boolean {
  if (mode !== 'auto') return false;
  if ((season -= dt) <= 0) {
    run.winter = !run.winter;
    run.rain = false;
    begin();
    return true;
  }
  if (run.winter || (shower -= dt) > 0) return false;
  run.rain = !run.rain;
  shower = run.rain ? 45 + r() * 40 : BETWEEN * (0.7 + r());
  return true;
}
begin();
