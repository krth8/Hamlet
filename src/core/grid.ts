import { clamp, mix, ss } from './math';
import { wild } from './wild';
/** The start area is an N x N height grid covering S x S units, in the middle of the wild landscape. */
export const N = 192,
  S = 56,
  C = S / (N - 1),
  NN = N * N;
/** B: ground as sculpted. H: B with streams and house pads applied. W: water level. Keeping B apart is what makes everything movable. */
export const B = new Float32Array(NN),
  H = new Float32Array(NN),
  W = new Float32Array(NN);
export const flow = new Float32Array(NN * 2);
/** r: path, g: near house, b: wet, a: 0 where a stream replaces the sea surface */
export const mask = new Uint8Array(NN * 4);
export const gx = (x: number) => (x + S / 2) / C;
export function samp(A: Float32Array, x: number, z: number) {
  const u = clamp(gx(x), 0, N - 1.001),
    v = clamp(gx(z), 0, N - 1.001),
    i = u | 0,
    j = v | 0,
    f = u - i,
    g = v - j,
    k = j * N + i;
  return mix(mix(A[k], A[k + 1], f), mix(A[k + N], A[k + N + 1], f), g);
}

/** 0 inside the start area, 1 at its border, where the ground must meet the wild landscape */
export const rim = (x: number, z: number) => ss(24, 27.6, Math.max(Math.abs(x), Math.abs(z)));
/** The untouched landscape on the same grid */
export const WILD = new Float32Array(NN);
for (let k = 0; k < NN; k++) {
  const i = k % N,
    j = Math.floor(k / N),
    x = i * C - S / 2,
    z = j * C - S / 2;
  // along the border, follow the straight edges of the coarser neighbour so the two meet exactly
  if (i === 0 || i === N - 1) WILD[k] = mix(wild(x, Math.floor(z)), wild(x, Math.floor(z) + 1), z - Math.floor(z));
  else if (j === 0 || j === N - 1) WILD[k] = mix(wild(Math.floor(x), z), wild(Math.floor(x) + 1, z), x - Math.floor(x));
  else WILD[k] = wild(x, z);
}
/** Ground height anywhere, inside the start area or out in the wild */
export const groundAt = (x: number, z: number) =>
  Math.max(Math.abs(x), Math.abs(z)) < S / 2 ? samp(H, x, z) : wild(x, z);
