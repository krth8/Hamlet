import { Color, Euler, Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { mark } from '../core/marks';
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
  | 'spar'
  | 'door'
  | 'grille'
  | 'turf'
  | 'sward'
  | 'dome'
  | 'onion'
  | 'draw'
  | 'sling';
/** A flat array of one kind of building part. The renderer draws it directly; generators only fill it. */
export class Batch {
  count = 0;
  /** 16 numbers for each, see `mark` */
  readonly matrix: Float32Array;
  constructor(readonly cap: number) {
    this.matrix = new Float32Array(cap * 16);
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
  // all that swings with a door, and the grille of a gate, which hangs from its top. See life/doors
  door: new Batch(6000),
  grille: new Batch(120),
  // earth with grass on top, and a patch of tufts to stand on it, one wide and deep. Both have the colours of the ground
  turf: new Batch(3000),
  sward: new Batch(12000),
  // round roofs with tiles painted on: seen from afar, and what lies under the tiles up close
  dome: new Batch(300),
  onion: new Batch(300),
  // drawbridges and their chains, see generators/leaf
  draw: new Batch(900),
  // planks and ropes that hang, and sway a little
  sling: new Batch(6000),
};
/** Round roofs from their foot to their top: how far out, where 0.5 is the wall under them, and how high */
export const BULBS: Record<'dome' | 'onion', [out: number, up: number][]> = {
  dome: Array.from({ length: 13 }, (_, i) => [
    Math.cos((i / 12) * (Math.PI / 2)) * 0.5,
    Math.sin((i / 12) * (Math.PI / 2)),
  ]),
  onion: [
    [0.44, 0],
    [0.53, 0.06],
    [0.58, 0.15],
    [0.57, 0.27],
    [0.49, 0.39],
    [0.36, 0.5],
    [0.23, 0.6],
    [0.13, 0.71],
    [0.06, 0.84],
    [0, 1],
  ],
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
/** Parts smaller than this are left out, for what is seen from afar. Call it with 0 afterwards. */
let least = 0;
export const setLeast = (size: number) => void (least = size);
export const frame = (x: number, y: number, z: number, ry: number) =>
  F.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), Sc.set(1, 1, 1));

/** Gives back what is left of a part once a building is cut open: nothing, the part itself, or other parts in its place */
export type Knife = (t: PartName, m: Matrix4) => [PartName, Matrix4][];
let knife: Knife | null = null;
export const setKnife = (k: Knife | null) => void (knife = k);

/** How bright glass is, against what it is when somebody is in */
let dim = 1;
export const setDim = (k: number) => void (dim = k);

/** Brightness of glass with a flame behind it */
export const BURNS = 2;
/** and of an open fire, which glows by day as well */
export const EMBERS = 3;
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
  if (a < least && b < least && c < least) return;
  M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), Sc.set(a, b, c)).premultiply(F);
  if (!knife) return lay(t, M, color, delay, shade);
  for (const [t2, m] of knife(t, M)) lay(t2, m, color, delay, shade);
}
function lay(t: PartName, at: Matrix4, color: string | number, delay: number, shade: number) {
  const m = batches[t],
    k = m.count;
  if (k >= m.cap) return;
  m.count++;
  // glass has the colour of the hour, so only its brightness is its own
  col.set(t === 'glass' ? 0xffffff : color).multiplyScalar(t === 'glass' ? shade * dim : shade);
  mark(m.matrix, k, at, col, calm ? -99 : born + delay + Math.max(0, at.elements[13]! - foot) * climb);
}
