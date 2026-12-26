import { FISHERY, LOGGING, QUARRY } from './fun';
import { HOLDINGS } from './holdings';
import { MAKERS } from './makers';
import * as T from './trades';
import type { Fun } from './types';

/**
 * What the walls of a place are made of, in Fun.m: the materials of houses, in the order of STYLES, counted from one.
 * Left out it is what each was drawn with. Its roof and its shape stay what they are, for that is what one knows it by.
 */
export const FRAME = 1,
  STONE = 2,
  LOG = 3;
/** Those with walls to choose for. A kiln or a furnace has to stand the fire, and the rest is not houses at all. */
export const WALLED: ReadonlySet<number> = new Set([
  ...[FISHERY, LOGGING, QUARRY],
  ...[T.WINDMILL, T.WATERMILL, T.STOREHOUSE, T.HUNTER, T.BREWERY, T.HERBS, T.DOCTOR, T.HOSPITAL, T.SCHOOL, T.LIBRARY],
  ...[T.BARRACKS, T.HARBOUR, T.BOATYARD, T.CARTWRIGHT, T.BATH],
  ...Object.keys({ ...HOLDINGS, ...MAKERS }).map(Number),
]);
export const madeOf = (f: Pick<Fun, 'k' | 'm'>) => (WALLED.has(f.k ?? 0) ? (f.m ?? 0) : 0);
