import { Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { calm } from '../state';

export type PartName =
  | 'stone'
  | 'box'
  | 'tile'
  | 'glass'
  | 'gable'
  | 'cyl'
  | 'cone'
  | 'trunk'
  | 'leaf'
  | 'bud'
  | 'wall'
  | 'slab'
  | 'drum'
  | 'spire';
/** Flat arrays of one kind of building part. The renderer draws them directly; generators only fill them. */
export class Batch {
  count = 0;
  readonly matrix: Float32Array;
  readonly color: Float32Array;
  readonly birth: Float32Array;
  constructor(readonly cap: number) {
    this.matrix = new Float32Array(cap * 16);
    this.color = new Float32Array(cap * 3).fill(1);
    this.birth = new Float32Array(cap);
  }
  get arrays() {
    return [
      [this.matrix, 16],
      [this.color, 3],
      [this.birth, 1],
    ] as const;
  }
}
export const batches: Record<PartName, Batch> = {
  stone: new Batch(40000),
  box: new Batch(24000),
  tile: new Batch(26000),
  glass: new Batch(2500),
  gable: new Batch(200),
  cyl: new Batch(200),
  cone: new Batch(9000),
  trunk: new Batch(3000),
  leaf: new Batch(12000),
  bud: new Batch(12000),
  // whole surfaces with bricks or tiles painted on, for buildings seen from afar
  wall: new Batch(400),
  slab: new Batch(400),
  drum: new Batch(200),
  spire: new Batch(200),
};
export const partNames = Object.keys(batches) as PartName[];

/** Current local frame. Everything `put` places is relative to it. */
export const F = new Matrix4();
export const A4 = new Matrix4();
const M = new Matrix4(),
  Q = new Quaternion(),
  E = new Euler(),
  V = new Vector3(),
  Sc = new Vector3(),
  col = new Color();
let born = -99;
export const setBorn = (t?: number) => void (born = t ?? -99);
export const frame = (x: number, y: number, z: number, ry: number) =>
  F.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), Sc.set(1, 1, 1));

/** Place one part: position, size, colour, pop-in delay, rotation and brightness. */
export function put(
  t: PartName,
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  c: number,
  color: string | number,
  delay = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  shade = 1,
) {
  const m = batches[t],
    k = m.count;
  if (k >= m.cap) return;
  m.count++;
  M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), Sc.set(a, b, c))
    .premultiply(F)
    .toArray(m.matrix, k * 16);
  if (t !== 'glass')
    col
      .set(color)
      .multiplyScalar(shade)
      .toArray(m.color, k * 3);
  m.birth[k] = calm ? -99 : born + delay;
}
