export type Pt = [x: number, z: number];
export type Rand = () => number;

/** A rectangular house, or a round tower when `r` is set. */
export interface House {
  x: number;
  z: number;
  a: number;
  w: number;
  d: number;
  r?: number;
  /** floors */ n: number;
  /** seed */ s: number;
  /** roof colour */ c: number;
  /** painted anew this many times since it was built */ q?: number;
  /** building style, an index in STYLES */ k?: number;
  /** what the player wants it used for, see core/uses. Missing: `t` */ u?: number;
  /** how it is put together, an index in SHAPES, if the player chose. Missing: left to its seed.
   * For the parts of a castle see core/uses. */ f?: number;
  /** what it came to be used for by itself. 0: a home, or a barn if it looks like one */ t?: number;
  /** ground level, set when the terrain is rebuilt */ y: number;
  /** clock time it was built, drives the pop-in animation */ born?: number;
}
export interface Stroke {
  p: Pt[];
  s: number;
  /** kind, an index in KINDS. Missing or 0: whatever suits the place */ k?: number;
  /** for a path: the kind of bridge it makes over water */
  b?: number;
  /** how wide it is, and how high a bridge arches, where 1 is the ordinary */
  w?: number;
  h?: number;
  /** how wide a path is, where 1 is the ordinary. Its bridges follow, unless they have a width of their own. */
  wide?: number;
  /** a wall that was turned to face the other way */
  flip?: boolean;
  born?: number;
}
/** A fence, or land that is grown on. Its kind is an index in KINDS.farm */
export interface Yard extends Stroke {
  /** who lives within a fence, see HERDS in core/yards. Missing: sheep if there is a barn, and else flowers */
  f?: number;
}
/** x, z, scale, kind (0-1, or above 1 for trees in blossom), born */
export type Tree = [number, number, number, number, number?];
export interface Lamp {
  x: number;
  z: number;
  s: number;
  /** kind, an index in KINDS */ k?: number;
  /** which way it was turned by hand. Left out it looks to the path or whatever is near, see core/facing. */
  a?: number;
  born?: number;
}
/** Somewhere to spend an idle hour. Its kind is in core/fun, and an index in KINDS.fun */
export interface Fun {
  x: number;
  z: number;
  /** which way it faces */ a: number;
  s: number;
  k?: number;
  /** what is one thing grows in two steps */ g?: number;
  /** what has room in it is as wide and deep as it was pulled, see core/size */ w?: number;
  d?: number;
  /** what its walls are made of, see core/made */ m?: number;
  born?: number;
}
export interface Village {
  houses: House[];
  streams: Stroke[];
  paths: Stroke[];
  bridges: Stroke[];
  yards: Yard[];
  /** walls around castles. Their kind is in core/walls */
  walls: Stroke[];
  trees: Tree[];
  lamps: Lamp[];
  fun: Fun[];
  /** wild trees that were felled */
  cut: number[];
}
export interface Saved {
  /** sculpted tiles: number and packed heights */
  t?: [number, string][];
  /** before version 3: heights of the only tile there was */
  b?: number[];
  s: Village;
  /** landscape and its number, if not the first there was */
  w?: [number, number];
  l?: number;
  /** snow lies on it */
  n?: boolean;
  /** what the player chose for the weather, see weather.ts */
  k?: number;
  /** time of day, see clock.ts, and seasons and weather, see weather.ts. Before these there were only `n` and `k`. */
  c?: { day: readonly number[]; sky: readonly number[] };
  /** 3: tiles. 2: one tile in a wide landscape. Before that, an island. */
  v?: number;
}
