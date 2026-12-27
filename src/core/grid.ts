import { clamp, mix, ss } from './math';
import { wild, wildGrid } from './wild';
/**
 * All land that can be built on is one fine height grid, N x N nodes over S x S units, split into SIDE x SIDE tiles.
 * A tile is closed until someone builds in it or looks closely; until then it is simply the wild landscape and its part
 * of the arrays is never touched, so it costs no memory.
 */
export const TILE = 56,
  CELLS = 191,
  SIDE = 9,
  TILES = SIDE * SIDE,
  S = TILE * SIDE,
  N = CELLS * SIDE + 1,
  C = TILE / CELLS,
  /** cells of the map of what is cleared of snow: so many a tile, and all of them */
  LANE = 76,
  LANES = LANE * SIDE;
const NN = N * N;
/** How far from the middle things can be placed */
export const EDGE = 244;
/** The tile in the middle, where the first village stands */
export const HOME = (TILES - 1) / 2;
/** B: ground as sculpted. H: B with streams and house pads applied. W: water level. Keeping B apart is what makes everything movable. */
export const B = new Float32Array(NN),
  H = new Float32Array(NN),
  W = new Float32Array(NN),
  /** the untouched landscape */
  WILD = new Float32Array(NN);
export const flow = new Float32Array(NN * 2);
/** r: path, g: near house, b: wet, a: 0 where a stream replaces the sea surface */
export const mask = new Uint8Array(NN * 4);

/** Wear from paths alone. The mask also has land that is dug up. */
export const way = new Uint8Array(NN);

export const opened = new Uint8Array(TILES),
  /** the player has sculpted here, so it must be saved */
  edited = new Uint8Array(TILES),
  /** a new number each time the ground in the tile changes */
  version = new Uint32Array(TILES);
let stamp = 0;
export const touched = (t: number) => void (version[t] = ++stamp);

export const gx = (x: number) => (x + S / 2) / C;
export const at = (i: number) => i * C - S / 2;
/** Column or row of nodes to column or row of tiles */
export const band = new Uint8Array(N).map((_, i) => Math.min(SIDE - 1, Math.floor(i / CELLS)));
export const tileOf = (cell: number) => band[Math.floor(cell / N)]! * SIDE + band[cell % N]!;
/** The ground is redone in blocks, `PARTS` x `PARTS` to a tile, so that a small change costs little */
export const PARTS = 8,
  WIDE = Math.ceil(CELLS / PARTS),
  BLOCKS = SIDE * PARTS;
const blockBand = new Uint8Array(N).map(
  (_, i) => band[i]! * PARTS + Math.min(PARTS - 1, Math.floor((i - band[i]! * CELLS) / WIDE)),
);
export const blockOf = (cell: number) => blockBand[Math.floor(cell / N)]! * BLOCKS + blockBand[cell % N]!;
export const tileOfBlock = (b: number) =>
  Math.floor(Math.floor(b / BLOCKS) / PARTS) * SIDE + Math.floor((b % BLOCKS) / PARTS);
/** Blocks that a rectangle reaches */
export function blocksIn(x0: number, z0: number, x1: number, z1: number, add: (b: number) => void) {
  const c = (v: number) => blockBand[clamp(Math.round(v), 0, N - 1)]!,
    [i0, j0, i1, j1] = [c(gx(x0) - 1), c(gx(z0) - 1), c(gx(x1) + 1), c(gx(z1) + 1)];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) add(j * BLOCKS + i);
}
export const blocksNear = (x: number, z: number, r: number, add: (b: number) => void) =>
  blocksIn(x - r, z - r, x + r, z + r, add);
/** Middle of a tile */
export const middle = (t: number) =>
  [((t % SIDE) - (SIDE - 1) / 2) * TILE, (Math.floor(t / SIDE) - (SIDE - 1) / 2) * TILE] as const;

/** Tiles that a square of half-width `r` around a point reaches */
export function tilesNear(x: number, z: number, r: number, add: (t: number) => void) {
  const c = (v: number) => clamp(Math.floor((v + S / 2) / TILE), 0, SIDE - 1);
  for (let j = c(z - r); j <= c(z + r); j++) for (let i = c(x - r); i <= c(x + r); i++) add(j * SIDE + i);
}

/** Bring a tile to life. `ground` is its wild landscape if that was worked out beforehand. */
export function openTile(t: number, ground?: Float32Array) {
  if (opened[t]) return;
  ground ??= wildGrid(...middle(t), TILE, CELLS);
  const i0 = (t % SIDE) * CELLS,
    j0 = Math.floor(t / SIDE) * CELLS;
  // one row and column more than its own, so its last cells have corners even while the next tile is closed
  for (let j = 0; j <= CELLS; j++)
    for (let i = 0; i <= CELLS; i++) {
      const c = (j0 + j) * N + i0 + i;
      if (opened[tileOf(c)]) continue;
      WILD[c] = B[c] = H[c] = ground[j * (CELLS + 1) + i]!;
      W[c] = way[c] = 0;
      mask.fill(0, c * 4, c * 4 + 3);
      mask[c * 4 + 3] = 255;
    }
  opened[t] = 1;
  touched(t);
}
export function closeTile(t: number) {
  opened[t] = edited[t] = 0;
  touched(t);
}

export function samp(A: Float32Array, x: number, z: number) {
  const u = clamp(gx(x), 0, N - 1.001),
    v = clamp(gx(z), 0, N - 1.001),
    i = u | 0,
    j = v | 0;
  if (!opened[band[j]! * SIDE + band[i]!]) return A === W ? 0 : wild(x, z);
  const f = u - i,
    g = v - j,
    k = j * N + i;
  return mix(mix(A[k]!, A[k + 1]!, f), mix(A[k + N]!, A[k + N + 1]!, f), g);
}
function cellAt(x: number, z: number) {
  const i = Math.round(gx(x)),
    j = Math.round(gx(z));
  if (i < 0 || j < 0 || i >= N || j >= N || !opened[band[j]! * SIDE + band[i]!]) return -1;
  return j * N + i;
}
/** Bare ground at a point, from a path or a field, 0 to 255 */
export const pathAt = (x: number, z: number) => mask[cellAt(x, z) * 4] ?? 0;
/** Path wear at a point, 0 to 255 */
export const trodden = (x: number, z: number) => way[cellAt(x, z)] ?? 0;
/** Ground height anywhere, also beyond the land that can be built on */
export const groundAt = (x: number, z: number) =>
  Math.max(Math.abs(x), Math.abs(z)) < S / 2 ? samp(H, x, z) : wild(x, z);

/** 0 inside the first tile, 1 at its border, where the starting hills must have faded out */
export const rim = (x: number, z: number) => ss(24, 27.6, Math.max(Math.abs(x), Math.abs(z)));
