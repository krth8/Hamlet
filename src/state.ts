/** Per-session flags shared by input, rebuild and render. Nothing here is saved. */
export const run = {
  /** something changed and the village must be rebuilt this frame */
  dirty: true,
  /** the sculpted ground changed */
  shaped: true,
  /** seconds left of shadow-map refreshes */
  shadow: 9,
  light: 0,
  /** milliseconds the last rebuild took */
  cost: 0,
};
export const calm = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)').matches ?? false;
export const touch = globalThis.matchMedia?.('(pointer:coarse)').matches ?? false;
