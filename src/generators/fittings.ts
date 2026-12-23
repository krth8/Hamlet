/**
 * Where some parts of the houses are, for those who live there to use. Noted down as each house is built, and never
 * saved.
 */
export interface Pane {
  x: number;
  /** the middle of the window */
  y: number;
  z: number;
  /** straight out from the wall */
  nx: number;
  nz: number;
}
/** Windows above the ground floor, by the seed of the house */
export const panes = new Map<number, Pane[]>();
/** Where the bell of a chapel hangs from, which way it swings and how wide it is */
export const bells = new Map<number, { x: number; y: number; z: number; a: number; w: number }>();
