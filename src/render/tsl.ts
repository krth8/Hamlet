import * as N from 'three/tsl';
import * as T from 'three/webgpu';

/** A piece of shader. Three's own types for these are deep enough to slow the checker down, so they are left loose. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Bit = any;
/** Those only needed where the GPU works things out by itself, see herd.ts */
export const tsl = N as Bit;
export const {
  Break,
  Discard,
  Fn,
  Loop,
  abs,
  acesFilmicToneMapping,
  array,
  atan,
  attribute,
  bool,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  cos,
  cross,
  dFdx,
  dFdy,
  diffuseColor,
  dot,
  exp,
  float,
  floor,
  fract,
  fwidth,
  mrt,
  instanceIndex,
  int,
  ivec2,
  length,
  log,
  mat3,
  max,
  min,
  mix,
  modelViewProjection,
  normalLocal,
  normalGeometry,
  normalView,
  normalViewGeometry,
  normalWorld,
  normalWorldGeometry,
  normalize,
  output,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  property,
  reflect,
  renderGroup,
  sRGBTransferOETF,
  screenCoordinate,
  screenUV,
  select,
  sign,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  textureLoad,
  textureSize,
  transformNormal,
  uint,
  uvec2,
  uniform,
  varying,
  varyingProperty,
  vec2,
  vec3,
  vec4,
} = N as Bit;

interface Else {
  ElseIf(when: Bit, then: () => unknown): Else;
  Else(then: () => unknown): Else;
}
/** What the branches return is of no use, and would be taken for a return from the shader */
const branch = (made: Bit): Else => ({
  ElseIf: (when, then) => branch(made.ElseIf(when, () => void then())),
  Else: (then) => branch(made.Else(() => void then())),
});
export const If = (when: Bit, then: () => unknown): Else => branch((N as Bit).If(when, () => void then()));

/** Smooth step between two plain numbers, which may also fall */
export const ss = (a: number, b: number, x: Bit): Bit => (a < b ? smoothstep(a, b, x) : smoothstep(b, a, x).oneMinus());
/** A uniform with the same value for all that is drawn in a frame */
export const shared = (v: unknown): Bit => uniform(v).setGroup(renderGroup);
/** A real shader function, kept as one instead of written out at each call */
export const func = (name: string, type: string, inputs: Record<string, string>, f: (...a: Bit[]) => Bit): Bit =>
  Fn((a: Bit[]) => f(...a)).setLayout({
    name,
    type,
    inputs: Object.entries(inputs).map(([name, type]) => ({ name, type })),
  });

/**
 * The 16 numbers of the instance being drawn: a matrix, whose last row is not needed and so holds its colour and when it
 * was made. They come with the mesh in WebGL, and from the list of those picked by the GPU in a herd.
 */
class Spot extends (T as Bit).Node {
  static get type() {
    return 'Spot';
  }
  constructor() {
    super('mat4');
  }
  setup({ object }: Bit) {
    const marks = object.userData.marks;
    if (!marks) return new (T as Bit).ReferenceAttributeNode('instanceMatrix', 'mat4');
    return (N as Bit)
      .storage(marks, 'mat4', marks.count)
      .toReadOnly()
      .onObjectUpdate((f: Bit) => f.object.userData.marks)
      .element(attribute('iV', 'uint'));
  }
}
const matrix: Bit = N.nodeObject(new (Spot as Bit)());
/** Where the instance being drawn stands. Only the first three rows are of use as a matrix. */
export const spot = (): Bit => matrix.toVar();
/** The colour of the instance being drawn, for looks that are `tinted` */
export const tint = (): Bit => varying(vec3(matrix.element(0).w, matrix.element(1).w, matrix.element(2).w));
/** Where the part itself is */
export const seat = (): Bit => varying(matrix.element(3).xyz);
/** Moves a corner, and its normal, from a part to the world */
export function place(at: Bit, I: Bit = spot(), normal: Bit = null): Bit {
  if (normal) normalLocal.assign(transformNormal(normal, I));
  return I.mul(vec4(at, 1)).xyz;
}
