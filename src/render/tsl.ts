import * as N from 'three/tsl';
import * as T from 'three/webgpu';

/** A piece of shader. Three's own types for these are deep enough to slow the checker down, so they are left loose. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Bit = any;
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
  instanceIndex,
  int,
  ivec2,
  length,
  log,
  mat3,
  max,
  min,
  mix,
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
  transformNormal,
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

const matrix: Bit = N.nodeObject(new (T as Bit).ReferenceAttributeNode('instanceMatrix', 'mat4'));
/** Where the instance being drawn stands */
export const spot = (): Bit => matrix.toVar();
/** Moves a corner, and its normal, from a part to the world */
export function place(at: Bit, I: Bit = spot(), normal: Bit = null): Bit {
  if (normal) normalLocal.assign(transformNormal(normal, I));
  return I.mul(vec4(at, 1)).xyz;
}
