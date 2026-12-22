import { clamp, mix } from './math';
/** The island is an N x N height grid covering S x S units. */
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
