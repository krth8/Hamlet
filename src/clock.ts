import { run } from './state';

/** What the time of day can be, in the order of the buttons. `auto` goes around by itself. */
export const DAYMODES = ['auto', 'day', 'evening', 'night'] as const;
export type DayMode = (typeof DAYMODES)[number];
/** Seconds for a whole day: long enough that nobody sees the shadows move in steps */
export const DAY = 1800;
export const HOUR = DAY / 24;
/** The hour each of the three is held at. The light of these is the best there is, see LIGHTS in stage.ts. */
export const HOURS = [15.5, 19, 22.5] as const;
const START = 9.5;
let mode: DayMode = 'auto';
export const clock = { hour: START as number };

export const dayMode = () => mode;
/** 0: day, 1: evening, 2: night. Life goes by this. */
const part = (h: number) => (h < 5.6 || h >= 20.4 ? 2 : h >= 17.8 ? 1 : 0);
function read() {
  const light = part(clock.hour);
  if (light === run.light) return false;
  run.light = light;
  return true;
}
/** The player chooses: time stands still at one of the three, or goes on from where it is */
export function turnDay(to: DayMode) {
  mode = to;
  if (to !== 'auto') clock.hour = HOURS[DAYMODES.indexOf(to) - 1]!;
  read();
}
export const packDay = () => [DAYMODES.indexOf(mode), Math.round(clock.hour * 100) / 100] as const;
/** Villages from before time went by itself begin at the light they were left in */
export function unpackDay(saved?: readonly number[], light?: number) {
  mode = DAYMODES[saved?.[0] ?? 0] ?? 'auto';
  clock.hour = saved?.[1] ?? (light === undefined ? START : HOURS[light]) ?? START;
  read();
}
/** True when day has just become evening, and so on */
export function stepDay(dt: number): boolean {
  if (mode !== 'auto') return false;
  clock.hour = (clock.hour + (dt * 24) / DAY) % 24;
  return read();
}
