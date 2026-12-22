import * as T from 'three/webgpu';
import { noise } from '../core/math';
import { changedFrom } from '../generators/build';
import { batches, partNames, type PartName } from '../generators/parts';
import { dress, patch, type Gloss, type Look } from './patch';
import { U, glassMat, glow, scene } from './stage';
import {
  type Bit,
  abs,
  atan,
  attribute,
  cameraPosition,
  cameraViewMatrix,
  clamp,
  cos,
  cross,
  dFdx,
  dFdy,
  dot,
  float,
  floor,
  fract,
  fwidth,
  length,
  max,
  min,
  mix,
  normalGeometry,
  normalize,
  place,
  positionGeometry,
  positionWorld,
  pow,
  reflect,
  select,
  sign,
  sin,
  spot,
  ss,
  varyingProperty,
  vec2,
  vec3,
  vec4,
} from './tsl';
function blob(detail = 2) {
  const g = new T.IcosahedronGeometry(0.5, detail),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k = 0.88 + 0.3 * noise(x * 7 + y * 5 + 20, z * 7 - y * 4 + 20);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    const v = new T.Vector3(p.getX(i), p.getY(i), p.getZ(i));
    const l = v.length();
    v.normalize().multiplyScalar(1);
    n.setXYZ(i, v.x + (l - 0.5) * 3, v.y, v.z + (l - 0.5) * 3);
  }
  return g;
}
const gable = new T.BufferGeometry().setFromPoints(
  [
    [-0.5, 0, -0.5],
    [-0.5, 0, 0.5],
    [-0.5, 1, 0],
    [0.5, 0, 0.5],
    [0.5, 0, -0.5],
    [0.5, 1, 0],
    [-0.5, 0, 0.5],
    [0.5, 0, 0.5],
    [0.5, 1, 0],
    [-0.5, 0, 0.5],
    [0.5, 1, 0],
    [-0.5, 1, 0],
    [0.5, 0, -0.5],
    [-0.5, 0, -0.5],
    [-0.5, 1, 0],
    [0.5, 0, -0.5],
    [-0.5, 1, 0],
    [0.5, 1, 0],
  ].map((a) => new T.Vector3(a[0], a[1], a[2])),
);
gable.computeVertexNormals();
const part: Bit = varyingProperty('vec3', 'vPart'),
  face: Bit = varyingProperty('vec3', 'vFace'),
  size: Bit = varyingProperty('vec3', 'vSize'),
  axes: Bit[] = [0, 1, 2].map((i) => varyingProperty('vec3', 'vAxis' + i)),
  shadeOf: Bit = varyingProperty('float', 'vShade');

/** New parts pop up: from nothing to a little too big, and back */
function grown(p: Bit) {
  const k = clamp(U.t.sub(attribute('aB', 'float')).div(0.45), 0, 1)
    .sub(1)
    .toVar();
  return p.mul(max(0, k.mul(k).mul(k).mul(2.7).add(k.mul(k).mul(1.7)).add(1)));
}
/** Places a part. `move` may bend it, turn its normal, and return how light it is. */
const stand =
  (move: (p: Bit, I: Bit, n: Bit) => Bit = () => 1, faces = false) =>
  () => {
    const I = spot(),
      p = grown(positionGeometry).toVar(),
      n = vec3(normalGeometry).toVar();
    shadeOf.assign(move(p, I, n));
    if (faces) {
      part.assign(positionGeometry);
      face.assign(normalGeometry);
      const long = vec3(length(I.element(0).xyz), length(I.element(1).xyz), length(I.element(2).xyz)).toVar();
      size.assign(long);
      [long.x, long.y, long.z].forEach((l, i) =>
        axes[i].assign(cameraViewMatrix.mul(vec4(I.element(i).xyz.div(l), 0)).xyz),
      );
    }
    return place(p, I, n);
  };
/** From the space of the part to that of the camera */
const seen = (n: Bit): Bit => normalize(axes[0].mul(n.x).add(axes[1].mul(n.y)).add(axes[2].mul(n.z)));
const rims = (wide: number): Bit =>
  ss(0, wide, float(0.5).sub(abs(part)).mul(size))
    .oneMinus()
    .mul(abs(face).oneMinus());

const pop: Look = { at: stand(), color: () => shadeOf },
  /** Bricks are plain 12-triangle boxes; the rounded edge is shaded per pixel instead of modelled. */
  bevel: Look = {
    at: stand(undefined, true),
    normal: () => seen(face.add(sign(part).mul(rims(0.045)).mul(0.9))),
    color() {
      const e = rims(0.022).toVar();
      return shadeOf.mul(max(e.x, max(e.y, e.z)).mul(-0.3).add(1));
    },
  };
/** Where the straight sides of a tile end and its rounded foot begins, and how long the foot is */
const FOOT = 0.18,
  TOE = 0.5 - FOOT;
/** A roof tile with a rounded foot at +z. The underside and the hidden end are left out. */
function shingle() {
  const line: [number, number][] = [[0.5, -0.5]];
  for (let i = 0; i <= 6; i++) line.push([Math.cos((i / 6) * Math.PI) * 0.5, FOOT + Math.sin((i / 6) * Math.PI) * TOE]);
  line.push([-0.5, -0.5]);
  const p: number[] = [],
    n: number[] = [];
  for (let i = 1; i < line.length - 1; i++)
    for (const [x, z] of [line[0]!, line[i + 1]!, line[i]!]) {
      p.push(x, 0.5, z);
      n.push(0, 1, 0);
    }
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = line[i]!,
      [c, d] = line[i + 1]!;
    for (const [x, y, z] of [
      [a, -0.5, b],
      [a, 0.5, b],
      [c, 0.5, d],
      [a, -0.5, b],
      [c, 0.5, d],
      [c, -0.5, d],
    ] as const) {
      p.push(x, y, z);
      const l = Math.hypot(d - b, a - c);
      n.push((d - b) / l, 0, (a - c) / l);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  return g;
}
/** Soft and a little domed, like baked clay, with an edge that catches the light */
const clay: Look = (() => {
  const foot = () => {
    const low = max(0, part.z.sub(FOOT)).div(TOE).toVar(),
      side = part.x.mul(2).toVar(),
      v = vec2(side, low).toVar();
    return { low, side, v, rim: max(0, length(v).oneMinus()).mul(size.x).mul(0.5) };
  };
  return {
    at: stand(undefined, true),
    // the course above shades the top of the tile
    color: () =>
      shadeOf
        .mul(mix(0.78, 1.04, ss(-0.45, 0.25, part.z)))
        .mul(ss(0, 0.02, foot().rim).oneMinus().mul(face.y).mul(-0.2).add(1)),
    normal() {
      const { low, side, v, rim } = foot(),
        out = normalize(v.add(vec2(1e-4, 0))).mul(ss(0, 0.05, rim).oneMinus().mul(0.8));
      return seen(face.add(vec3(side.mul(0.22).add(out.x), 0, low.mul(0.2).add(out.y)).mul(face.y)));
    },
  };
})();
const leaf: Look = {
  color: () => shadeOf,
  at: stand((p, I) => {
    const y = positionGeometry.y;
    p.xz.addAssign(sin(U.t.mul(1.3).add(I.element(3).x).add(y.mul(4))).mul(0.03));
    return ss(-0.5, 0.5, y).mul(0.75).add(0.62);
  }),
};
/** A tuft of thin blades, each ending in an ear */
function tuft() {
  const p: number[] = [],
    n: number[] = [];
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4,
      foot = 0.12 + 0.03 * (k % 3),
      lean = 0.14 + 0.05 * (k % 4),
      high = 0.8 + 0.2 * ((k * 0.37) % 1),
      [x, z] = [Math.cos(a), Math.sin(a)],
      // across the blade
      [u, v] = [Math.cos(a + 1.1), Math.sin(a + 1.1)],
      at = (t: number, w: number): [number, number, number] => [
        x * (foot + lean * t * t) + u * w,
        high * t,
        z * (foot + lean * t * t) + v * w,
      ],
      line = [at(0, 0.02), at(0.62, 0.024), at(0.8, 0.06), at(1, 0)],
      back = [at(0, -0.02), at(0.62, -0.024), at(0.8, -0.06), at(1, 0)];
    for (let i = 0; i < 3; i++)
      for (const t of [
        [line[i]!, back[i]!, line[i + 1]!],
        [back[i]!, back[i + 1]!, line[i + 1]!],
      ])
        for (const [side, q] of [t, [...t].reverse()].entries())
          for (const c of q) {
            p.push(...c);
            n.push(v * (side ? 0.4 : -0.4), 0.9, u * (side ? -0.4 : 0.4));
          }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  return g;
}
/** Waves of wind go over the corn. Brush marks, like the tufts of grass: no ink and no corner shadow. */
const corn: Look = {
    thin: true,
    color: () => shadeOf,
    at: stand((p, I) => {
      const o = I.element(3).xyz.toVar(),
        y = positionGeometry.y,
        gust = sin(U.t.mul(1.2).add(o.x.mul(0.5)).add(o.z.mul(0.3))).mul(0.09),
        flutter = sin(U.t.mul(2.9).add(o.x.mul(3))).mul(0.03);
      p.xz.addAssign(gust.add(flutter).add(0.05).mul(y).mul(y));
      return mix(0.62, 1.2, ss(0, 0.8, y));
    }),
  },
  /** Turns about its own axle */
  turning: Look = {
    color: () => shadeOf,
    at: stand((p, _, n) => {
      const a = U.t.mul(-0.7).toVar(),
        [c, s] = [cos(a).toVar(), sin(a).toVar()];
      for (const v of [p, n]) v.xy.assign(vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c))));
      return 1;
    }),
  };
/** A water wheel of radius 1 and width 1, facing z */
function wheel() {
  const parts: T.BufferGeometry[] = [],
    add = (w: number, h: number, d: number, out: number, a: number, z = 0) =>
      parts.push(new T.BoxGeometry(w, h, d).translate(0, out, z).rotateZ(a));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    add(0.05, 0.3, 0.9, 0.87, a);
    for (const z of [-0.45, 0.45]) {
      add(0.5, 0.1, 0.07, 0.8, a, z);
      if (i % 2) add(0.07, 0.8, 0.07, 0.4, a, z);
    }
  }
  add(0.16, 0.16, 1.5, 0, 0);
  return join(parts);
}
function join(parts: T.BufferGeometry[]) {
  const g = new T.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const all = parts.flatMap((p) => Array.from(p.toNonIndexed().attributes[name]!.array));
    g.setAttribute(name, new T.Float32BufferAttribute(all, 3));
  }
  return g;
}
/** The four sails of a mill, radius 1: their cloth, or the wood it is tied to */
function sails(cloth: boolean) {
  const parts: T.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4,
      add = (w: number, h: number, d: number, x: number, y: number, z: number) =>
        parts.push(new T.BoxGeometry(w, h, d).translate(x, y, z).rotateZ(a));
    if (cloth) add(0.21, 0.7, 0.025, 0.13, 0.62, 0.02);
    else {
      add(0.05, 1, 0.07, 0, 0.5, 0);
      add(0.02, 0.72, 0.045, 0.24, 0.62, 0.02);
      for (let k = 0; k < 6; k++) add(0.25, 0.018, 0.05, 0.12, 0.28 + k * 0.137, 0.025);
    }
  }
  return join(parts);
}
/** Window panes mirror a little sky, and flash when the sun or moon stands right */
const pane: Look = {
  at: stand(),
  color: () => glow.mul(shadeOf),
  shines() {
    const p = positionWorld,
      flat = normalize(cross(dFdx(p), dFdy(p))),
      // old glass is never quite flat
      n = normalize(flat.add(sin(p.yzx.mul(7).add(p.zxy.mul(4))).mul(0.05))).toVar(),
      v = normalize(cameraPosition.sub(p)).toVar(),
      r = reflect(v.negate(), n).toVar(),
      f = pow(dot(n, v).clamp().oneMinus().max(1e-4), 3),
      s = dot(r, U.sun).clamp().max(1e-4).toVar();
    return U.hor
      .mul(f.mul(0.5).add(0.06))
      .mul(ss(-0.1, 0.5, r.y))
      .add(U.sunC.mul(pow(s, 60).mul(1.4).add(pow(s, 8).mul(0.22))));
  },
};
/** Bricks and tiles painted on one flat surface. The kind says how the pattern wraps. */
const clad = (kind: 'wall' | 'slab' | 'drum' | 'spire'): Look => ({
  at: stand(undefined, true),
  color() {
    const up = part.y.add(0.5).mul(size.y),
      turn = atan(part.x, part.z),
      [zx, zy] = kind === 'slab' ? [0.31, 0.33] : kind === 'spire' ? [0.33, 0.3] : [0.47, 0.245];
    let q: Bit;
    if (kind === 'wall') q = vec2(select(abs(face.x).greaterThan(0.5), part.z.mul(size.z), part.x.mul(size.x)), up);
    else if (kind === 'drum') q = vec2(turn.mul(size.x).mul(0.5), up);
    else if (kind === 'slab') q = vec2(part.x.mul(size.x), part.z.mul(size.z).add(9));
    else {
      const down = size.y.sub(up).toVar();
      q = vec2(
        turn
          .mul(floor(down.div(zy)).add(0.5))
          .mul(zy)
          .mul(size.x)
          .mul(0.5)
          .div(size.y),
        down,
      );
    }
    q = q.div(vec2(zx, zy)).toVar();
    const far = ss(0.25, 0.9, fwidth(q.y)).toVar();
    q.x.addAssign(floor(q.y).mod(2).mul(0.5));
    const f = float(0.5)
      .sub(abs(fract(q).sub(0.5)))
      .toVar();
    // rounded feet, like the tiles seen up close
    if (kind === 'slab')
      f.y.assign(
        min(
          f.y,
          max(
            0,
            fract(q.y)
              .oneMinus()
              .sub(pow(abs(fract(q.x).mul(2).sub(1)).max(1e-4), 3).mul(0.4)),
          ),
        ),
      );
    const gap = ss(0.02, 0.05, min(f.x.mul(zx), f.y.mul(zy))).oneMinus(),
      own = fract(sin(dot(floor(q), vec2(12.99, 78.23))).mul(43758.5));
    return shadeOf.mul(mix(own.mul(0.3).add(0.84).mul(gap.mul(-0.38).add(1)), 0.92, far));
  },
});
const box = () => new T.BoxGeometry(1, 1, 1);
/** Shape, shader and how it glints */
const shapes: Record<PartName, [T.BufferGeometry, Look, Gloss?]> = {
  stone: [box(), bevel, [0.1, 18]],
  tile: [shingle(), clay, [0.2, 22]],
  box: [box(), pop, [0.08, 16]],
  glass: [box(), pane],
  gable: [gable, pop],
  cyl: [new T.CylinderGeometry(0.5, 0.5, 1, 24), pop, [0.12, 20]],
  cone: [new T.ConeGeometry(0.5, 1, 18), pop, [0.1, 12, 1]],
  trunk: [new T.CylinderGeometry(0.32, 0.5, 1, 7), pop],
  leaf: [blob(), leaf, [0.13, 12, 1]],
  bud: [blob(0), leaf, [0.13, 12, 1]],
  straw: [tuft(), corn, [0.12, 12, 1]],
  wall: [box(), clad('wall'), [0.12, 16]],
  slab: [box(), clad('slab'), [0.26, 24]],
  drum: [new T.CylinderGeometry(0.5, 0.5, 1, 16), clad('drum'), [0.12, 16]],
  spire: [new T.ConeGeometry(0.5, 1, 16), clad('spire'), [0.26, 24]],
  wheel: [wheel(), turning],
  sail: [sails(true), turning],
  spar: [sails(false), turning],
};
const meshes = {} as Record<PartName, T.InstancedMesh>;
for (const k of partNames) {
  const b = batches[k],
    [g, f, gloss] = shapes[k],
    lit = k !== 'glass';
  g.setAttribute('aB', new T.InstancedBufferAttribute(b.birth, 1));
  const material: T.Material = lit ? patch({ ...f, gloss }) : dress(glassMat, f),
    m = new T.InstancedMesh(g, material, 0);
  m.instanceMatrix = new T.InstancedBufferAttribute(b.matrix, 16);
  m.instanceColor = new T.InstancedBufferAttribute(b.color, 3);
  m.frustumCulled = false;
  m.castShadow = m.receiveShadow = lit;
  if (k === 'straw') {
    material.depthWrite = false;
    m.renderOrder = 0.6;
    m.castShadow = false;
  }
  scene.add(m);
  meshes[k] = m;
}
/** Tree crowns are the heaviest shapes, so from afar they use rounder numbers. */
const crown = shapes.leaf[0],
  crownFar = blob(1);
crownFar.setAttribute('aB', crown.attributes.aB!);
export const farCrowns = (far: boolean) => void (meshes.leaf.geometry = far ? crownFar : crown);

/** Send changed instances to the GPU. */
export function uploadParts() {
  for (const k of partNames) {
    const m = meshes[k],
      from = changedFrom[k],
      n = (m.count = batches[k].count);
    if (from >= n) continue;
    for (const a of [m.instanceMatrix, m.instanceColor!, m.geometry.attributes.aB as T.InstancedBufferAttribute]) {
      a.addUpdateRange(from * a.itemSize, (n - from) * a.itemSize);
      a.needsUpdate = true;
    }
  }
}
