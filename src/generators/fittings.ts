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
  /** which floor it is on, how high the window is, and whether there is a box of flowers under it */
  f: number;
  h: number;
  flowers: boolean;
}
/** Houses where nobody lives now: no light in the windows, and no fire */
export const dark = new Set<number>();
/** Windows, by the seed of the house */
export const panes = new Map<number, Pane[]>();
/** Where the bell of a chapel hangs from, which way it swings and how wide it is */
export const bells = new Map<number, { x: number; y: number; z: number; a: number; w: number }>();
/** The way up a roof: from the eaves to where one can reach the chimney */
export interface Climb {
  path: [x: number, y: number, z: number][];
  /** straight out from the wall under it */
  nx: number;
  nz: number;
  /** the mouth of the chimney */
  top: [x: number, y: number, z: number];
}
export const climbs = new Map<number, Climb>();
/** The end of the ridge that is furthest from the smoke, where a bird can nest */
export const perches = new Map<number, { x: number; y: number; z: number }>();
