import { Color, Euler, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { calm } from '../state';

export type PartName =
  | 'stone'
  | 'block'
  | 'box'
  | 'tile'
  | 'thatch'
  | 'glass'
  | 'gable'
  | 'cyl'
  | 'cone'
  | 'trunk'
  | 'leaf'
  | 'bud'
  | 'straw'
  | 'wall'
  | 'slab'
  | 'drum'
  | 'spire'
  | 'wheel'
  | 'sail'
  | 'spar';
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
  // beams, boards and anything else with straight edges
  stone: new Batch(60000),
  // hewn stone: lumpy, and never quite square
  block: new Batch(70000),
  box: new Batch(40000),
  tile: new Batch(40000),
  // a bundle of straw on a roof, ragged at its foot
  thatch: new Batch(9000),
  glass: new Batch(7000),
  gable: new Batch(200),
  cyl: new Batch(4000),
  cone: new Batch(9000),
  trunk: new Batch(9000),
  leaf: new Batch(12000),
  bud: new Batch(26000),
  // a tuft of ripe corn or dry grass, standing on its foot
  straw: new Batch(9000),
  // whole surfaces with bricks or tiles painted on, for buildings seen from afar
  wall: new Batch(3000),
  slab: new Batch(4000),
  drum: new Batch(200),
  spire: new Batch(600),
  // a whole water wheel, turning about its own middle
  wheel: new Batch(60),
  // the cloth and the wood of the sails of a mill
  sail: new Batch(40),
  spar: new Batch(40),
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
let born = -99,
  foot = 0,
  climb = 0;
/** When the next parts pop in. With a ground level given, they do so from the ground up. */
export const setBorn = (t?: number, from?: number) => {
  born = t ?? -99;
  climb = from === undefined ? 0 : 0.16;
  foot = from ?? 0;
};
export const frame = (x: number, y: number, z: number, ry: number) =>
  F.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), Sc.set(1, 1, 1));

/** Gives back what is left of a part once a building is cut open: nothing, the part itself, or other parts in its place */
export type Knife = (t: PartName, m: Matrix4) => [PartName, Matrix4][];
let knife: Knife | null = null;
export const setKnife = (k: Knife | null) => void (knife = k);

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
  M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), Sc.set(a, b, c)).premultiply(F);
  if (!knife) return lay(t, M, color, delay, shade);
  for (const [t2, m] of knife(t, M)) lay(t2, m, color, delay, shade);
}
function lay(t: PartName, at: Matrix4, color: string | number, delay: number, shade: number) {
  const m = batches[t],
    k = m.count;
  if (k >= m.cap) return;
  m.count++;
  at.toArray(m.matrix, k * 16);
  // glass has the colour of the hour, so only its brightness is its own
  col
    .set(t === 'glass' ? 0xffffff : color)
    .multiplyScalar(shade)
    .toArray(m.color, k * 3);
  m.birth[k] = calm ? -99 : born + delay + Math.max(0, m.matrix[k * 16 + 13]! - foot) * climb;
}
