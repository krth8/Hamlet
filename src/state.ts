/** Per-session flags shared by input, rebuild and render. Nothing here is saved. */
export const run = {
  /** something changed and the village must be rebuilt this frame */
  dirty: true,
  /** some buildings came nearer or went further away, and their parts must be made in another detail */
  detail: false,
  /** seconds left of shadow-map refreshes */
  shadow: 9,
  /** 0: day, 1: evening, 2: night. Set in clock.ts. */
  light: 0,
  /** all of these are set in weather.ts: the season, and what comes down just now, which is snow in the winter */
  winter: false,
  autumn: false,
  spring: false,
  /** how far the year has come: 0 as spring begins, 1 summer, 2 autumn, 3 winter, and up to 4 */
  year: 1.5,
  falls: false,
  /** how hard, from 0 to 1 */
  pour: 1,
  /** it rains */
  rain: false,
  /** seconds, the same as the shaders have */
  time: 0,
  /** milliseconds the last rebuild took */
  cost: 0,
};
export const calm = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)').matches ?? false;
export const touch = globalThis.matchMedia?.('(pointer:coarse)').matches ?? false;
