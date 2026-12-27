import * as T from 'three/webgpu';
import { noise } from '../core/math';
import { changedFrom } from '../generators/build';
import { BULBS, batches, partNames, type PartName } from '../generators/parts';
import { moved } from '../generators/leaf';
import { FLAT, UNIT } from '../generators/masonry';
import { ajar, gates } from '../life/doors';
import { fine, whenFine } from '../quality';
import { run, touch } from '../state';
import { wither } from './fall';
import { lawn, vn } from './glsl';
import { grain as strokes } from './grain';
import { Herd } from './herd';
import { SNOW } from './snow';
import { dress, gloss, patch, type Gloss, type Look } from './patch';
import { U, glassMat, glow, gpu, scene } from './stage';
import {
  type Bit,
  If,
  abs,
  atan,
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
  normalLocal,
  normalize,
  place,
  positionGeometry,
  positionWorld,
  property,
  normalViewGeometry,
  step,
  tint,
  pow,
  reflect,
  select,
  sign,
  sin,
  spot,
  ss,
  varyingProperty,
  shared,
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
  shadeOf: Bit = varyingProperty('float', 'vShade'),
  /** a number that belongs to this part alone */
  own: Bit = varyingProperty('float', 'vOwn'),
  /** the colour of a blade of grass, and 1 at its tip */
  tone: Bit = varyingProperty('vec3', 'vBlade'),
  ending: Bit = varyingProperty('float', 'vEnding'),
  /** how the brush went over a pixel of turf */
  stroke: Bit = property('vec4', 'stroke');

/** New parts pop up: from nothing to a little too big, and back */
function grown(p: Bit, I: Bit) {
  const k = clamp(U.t.sub(I.element(3).w).div(0.45), 0, 1)
    .sub(1)
    .toVar();
  return p.mul(max(0, k.mul(k).mul(k).mul(2.7).add(k.mul(k).mul(1.7)).add(1)));
}
/** Places a part. `move` may bend it, turn its normal, and return how light it is. */
const stand =
  (move: (p: Bit, I: Bit, n: Bit) => Bit = () => 1, faces = false) =>
  () => {
    const I = spot(),
      p = grown(positionGeometry, I).toVar(),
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
/** Pulls every corner a little out of place, by `far` at most, another way for each part. Call it from `stand`. */
const uneven = (far: Bit) => (p: Bit, I: Bit) => {
  const at = I.element(3).xyz,
    side = sign(positionGeometry).toVar();
  own.assign(fract(dot(at, vec3(3.17, 5.71, 4.43))));
  const k = side.x.mul(1.7).add(side.y.mul(3.1)).add(side.z.mul(5.3)).add(own.mul(61)).toVar(),
    long = vec3(length(I.element(0).xyz), length(I.element(1).xyz), length(I.element(2).xyz));
  p.addAssign(
    fract(sin(k.mul(vec3(12.99, 78.23, 37.72))).mul(4375.85))
      .sub(0.5)
      .mul(2)
      .mul(min(vec3(far), long.mul(0.12)))
      .div(long.max(1e-3)),
  );
  return 1;
};
/** Noise at `q`, which gives way to its mean where it is finer than a pixel: there it only flickers, and costs as much */
const faint = (q: Bit, noise: () => Bit): Bit => {
  const f = fwidth(q).toVar(),
    foot = max(f.x, max(f.y, f.z)).toVar(),
    out = vec2(0.5).toVar();
  If(foot.lessThan(2), () => out.assign(mix(vec2(noise()), vec2(0.5), ss(1, 2, foot))));
  return out;
};
const thread = (p: Bit): Bit => {
  const q = vec3(p, 0).toVar();
  return faint(q, () => vn(q.xy)).x;
};
/** Two takes of noise over the surface of a part, `fine` grains to the metre */
const grain = (fine: number): Bit => {
  const q = part.mul(size).mul(fine).add(own.mul(90)).toVar();
  return faint(q, () => vec2(vn(q.xy.add(q.z.mul(0.7))), vn(q.zy.add(q.x.mul(0.7)).add(31))));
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
/** What hangs in ropes moves with the wind, and what lies side by side moves as one */
const sling: Look = {
  ...bevel,
  at() {
    const w = bevel.at!().toVar(),
      along = w.x.add(w.z).mul(0.32).toVar();
    w.x.addAssign(sin(U.t.mul(1.15).add(along)).mul(0.035));
    w.z.addAssign(sin(U.t.mul(1.15).add(along)).mul(0.035));
    w.y.addAssign(sin(U.t.mul(1.9).add(along.mul(1.7))).mul(0.02));
    return w;
  },
};
/** Hewn stone: round at the edges, with dents and lighter chips */
const hewn: Look = {
  at: stand(uneven(0.028), true),
  normal() {
    const g = grain(7).sub(0.5).toVar(),
      round = rims(0.075);
    return seen(face.add(sign(part).mul(round).mul(0.7)).add(vec3(g.x, g.y, g.x.sub(g.y)).mul(0.38)));
  },
  color() {
    const g = grain(4.5).toVar(),
      e = rims(0.03).toVar(),
      pit = ss(0.7, 0.86, grain(19).x);
    return shadeOf
      .mul(g.x.mul(0.2).add(g.y.mul(0.1)).add(0.86))
      .mul(max(e.x, max(e.y, e.z)).mul(-0.16).add(1))
      .mul(pit.mul(-0.13).add(1));
  },
};
/** A roof tile, square with its corners worn off at the foot (+z). The underside and the hidden end are left out. */
function shingle() {
  const line: [number, number][] = [
      [0.5, -0.5],
      [0.5, 0.44],
      [0.42, 0.5],
      [-0.42, 0.5],
      [-0.5, 0.44],
      [-0.5, -0.5],
    ],
    p: number[] = [],
    n: number[] = [];
  for (let i = 1; i < line.length - 1; i++)
    for (const [x, z] of [line[0]!, line[i + 1]!, line[i]!]) {
      p.push(x, 0.5, z);
      n.push(0, 1, 0);
    }
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = line[i]!,
      [c, d] = line[i + 1]!,
      l = Math.hypot(d - b, a - c);
    for (const [x, y, z] of [
      [a, -0.5, b],
      [a, 0.5, b],
      [c, 0.5, d],
      [a, -0.5, b],
      [c, 0.5, d],
      [c, -0.5, d],
    ] as const) {
      p.push(x, y, z);
      n.push((d - b) / l, 0, (a - c) / l);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  return g;
}
/** Soft and a little domed, like baked clay, with an edge that catches the light */
const clay: Look = {
  at: stand(uneven(0.03), true),
  // the course above shades the top of the tile
  color() {
    const e = rims(0.02).toVar(),
      g = grain(6).toVar();
    return shadeOf
      .mul(mix(0.78, 1.04, ss(-0.45, 0.25, part.z)))
      .mul(max(e.x, e.z).mul(face.y).mul(-0.18).add(1))
      .mul(g.x.mul(0.16).add(0.92));
  },
  normal() {
    const g = grain(6).sub(0.5).toVar(),
      edge = sign(part).mul(rims(0.05)).mul(0.8);
    return seen(
      face
        .add(vec3(part.x.mul(0.36), 0, part.z.max(0).mul(0.3)).mul(face.y))
        .add(vec3(edge.x, 0, edge.z))
        .add(vec3(g.x, 0, g.y).mul(0.4)),
    );
  },
};
/** A flat bundle of straw, thinner towards the ridge, whose foot at +z is cut unevenly */
function bundle() {
  const g = new T.BoxGeometry(1, 1, 1, 30, 1, 1),
    p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      foot = p.getZ(i) > 0;
    if (foot)
      p.setZ(
        i,
        0.5 -
          0.13 * Math.abs(Math.sin(x * 97 + 1.3) * Math.cos(x * 31)) -
          (p.getY(i) < 0 ? 0.1 : 0) -
          Math.abs(x) * 0.05,
      );
    else p.setY(i, p.getY(i) * 0.5);
  }
  // the coats melt into one another
  const flat = g.toNonIndexed(),
    n = flat.attributes.normal!;
  for (let i = 0; i < n.count; i++) if (n.getZ(i) > 0.5) n.setXYZ(i, 0, 0.75, 0.66);
  return flat;
}
const straws: Look = {
  at: stand(uneven(0.015), true),
  color() {
    const q = part.mul(size).toVar(),
      // straws lie down the roof, side by side, in tufts that bend a little
      x = q.x.add(vn(vec2(q.x.mul(3), q.z.mul(4).add(own.mul(50)))).mul(0.07)).toVar(),
      a = thread(vec2(x.mul(85).add(own.mul(70)), q.z.mul(3.2))).toVar(),
      b = thread(vec2(x.mul(24).add(own.mul(30)), q.z.mul(2.1).add(9))).toVar(),
      wear = vn(vec2(q.x.mul(2.2).add(own.mul(20)), q.z.mul(2.6)));
    return shadeOf
      .mul(a.mul(0.42).add(b.mul(0.34)).add(wear.mul(0.16)).add(0.56))
      .mul(ss(0.5, -0.4, part.y).mul(abs(face.z)).mul(-0.3).add(1));
  },
  normal() {
    const q = part.mul(size).toVar();
    return seen(
      face.add(
        vec3(
          thread(vec2(q.x.mul(30).add(own.mul(70)), q.z.mul(2)))
            .sub(0.5)
            .mul(0.55),
          0,
          0,
        ),
      ),
    );
  },
};
const leaf: Look = {
  snow: [0.05, 0.6],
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
  /** Earth with the same grass on it as the ground has, so a roof of it looks like a piece of the meadow */
  sod: Look = {
    at: stand(undefined, true),
    color() {
      const p = positionWorld.xz.toVar(),
        c = vec3(mix(vec3(0.075, 0.045, 0.024), vec3(0.13, 0.082, 0.045), vn(part.mul(size).xy.mul(9)))).toVar();
      stroke.assign(vec4(0));
      If(face.y.greaterThan(0.5), () => {
        const g = lawn(p).toVar();
        stroke.assign(
          strokes(p.mul(0.41)).add(
            strokes(vec2(p.x.mul(0.6).sub(p.y.mul(0.8)), p.x.mul(0.8).add(p.y.mul(0.6))).mul(0.173)).mul(0.75),
          ),
        );
        const { z, w } = stroke;
        c.assign(wither(g.rgb.mul(g.rgb)).mul(z.mul(0.72).add(w.mul(0.1)).add(1.04).max(0.35)));
        // what still shows of it in the winter has withered, as on the ground
        c.assign(mix(c, mix(vec3(0.2, 0.185, 0.1), vec3(0.36, 0.32, 0.18), g.a), U.snow.mul(0.8)));
      }).Else(() => gloss.assign(0));
      return c;
    },
    normal: () =>
      normalize(
        seen(face).add(
          cameraViewMatrix.mul(vec4(stroke.x, 0, stroke.y, 0).mul(0.85).mul(U.night.mul(-0.6).add(1))).xyz,
        ),
      ),
  },
  /** The tufts of the ground, some to a patch. Their roots lie on the turf and they grow straight up from it. */
  blades: Look = {
    thin: true,
    snow: false,
    side: T.DoubleSide,
    at() {
      const I = spot(),
        p = positionGeometry,
        up = step(0.01, p.y).toVar(),
        at = place(vec3(p.x, 0, p.z), I, vec3(0, 1, 0)).toVar(),
        c = lawn(at.xz).rgb.toVar(),
        petal = tint().toVar(),
        // one of the tufts is in flower, where the patch has a colour of its own
        blooms = up.mul(step(0.5, normalGeometry.x)).mul(step(petal.z, 0.95)),
        wind = sin(at.x.mul(0.5).add(U.t.mul(1.1)))
          .mul(0.25)
          .add(
            sin(at.z.mul(0.6).sub(at.x.mul(0.25)).add(U.t.mul(0.7)))
              .mul(0.25)
              .add(0.1),
          ),
        high = p.y
          .mul(length(I.element(1).xyz))
          .mul(clamp(U.t.sub(I.element(3).w).div(0.45), 0, 1))
          .toVar();
      tone.assign(wither(c.mul(c).mul(mix(0.95, 1.55, up))));
      tone.assign(mix(tone, mix(SNOW, vec3(0.5, 0.47, 0.34), up), U.snow));
      tone.assign(mix(tone, petal, blooms.mul(U.fall.max(U.snow).oneMinus())));
      tone.mulAssign(U.wet.mul(-0.2).add(1));
      ending.assign(up);
      at.addAssign(vec3(wind.mul(high).mul(0.72), high, wind.mul(high).mul(0.32)));
      return at;
    },
    color() {
      gloss.mulAssign(ending.mul(ending));
      return tone;
    },
    normal: () => normalViewGeometry,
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
/** Some tufts of three blades each, spread over a square of one by one. A number tells which is the one in flower. */
function meadow() {
  const p: number[] = [],
    n: number[] = [],
    MANY = 9;
  for (let i = 0; i < MANY; i++) {
    const x = (((i % 3) + 0.5 + (fraction(i * 0.618) - 0.5) * 0.9) / 3 - 0.5) * 1,
      z = ((Math.floor(i / 3) + 0.5 + (fraction(i * 0.755 + 0.3) - 0.5) * 0.9) / 3 - 0.5) * 1,
      s = 0.7 + fraction(i * 0.41) * 0.65;
    for (let b = 0; b < 3; b++) {
      const a = b * 2.1 + i * 1.7,
        [c, d] = [Math.cos(a) * s, Math.sin(a) * s];
      p.push(x + c * 0.05 - d * 0.035, 0, z + d * 0.05 + c * 0.035);
      p.push(x + c * 0.05 + d * 0.035, 0, z + d * 0.05 - c * 0.035);
      p.push(x + c * 0.16, (0.3 + b * 0.05) * s, z + d * 0.16);
      for (let k = 0; k < 3; k++) n.push(i === 4 ? 1 : 0, 0, 0);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  return g;
}
const fraction = (x: number) => x - Math.floor(x);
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
/** A door turns about its hinge when somebody goes through, see life/doors */
const leafOf: Look = {
  color: () => shadeOf,
  at: () => {
    const I = spot(),
      at = I.element(3).xyz.toVar(),
      w = stand()().toVar(),
      turn = float(0).toVar(),
      by = vec2(0).toVar();
    for (const e of U.ajar)
      If(
        abs(e.w)
          .sub(2.5)
          .abs()
          .lessThan(2.499)
          .and(length(at.xz.sub(e.xz)).lessThan(0.86))
          .and(abs(at.y.sub(e.y)).lessThan(1)),
        () => {
          turn.assign(e.w);
          by.assign(e.xz);
        },
      );
    const [c, s] = [cos(turn).toVar(), sin(turn).toVar()],
      spun = (v: Bit): Bit => vec2(v.x.mul(c).add(v.y.mul(s)), v.y.mul(c).sub(v.x.mul(s)));
    w.xz.assign(spun(w.xz.sub(by)).add(by));
    normalLocal.xz.assign(spun(normalLocal.xz.toVar()));
    return w;
  },
};
/** The grille of a gate hangs from its top, and goes up into the wall */
const drawn: Look = {
  color: () => shadeOf,
  at: stand((p, I) => {
    const up = float(U.gates).toVar(),
      at = I.element(3).xyz.toVar();
    for (const e of U.ajar)
      If(e.w.greaterThan(9.5).and(length(at.sub(e.xyz)).lessThan(1.6)), () => up.assign(max(up, e.w.sub(10))));
    // what has come up into the wall is not seen
    p.y.assign(min(p.y.add(up.mul(0.86)), 0));
    return 1;
  }),
};
/** One wide and one high, from its top down */
function grille() {
  const parts: T.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const x = i / 6 - 0.5;
    parts.push(new T.BoxGeometry(0.035, 0.94, 0.07).translate(x * 0.96, -0.47, 0));
    parts.push(new T.ConeGeometry(0.03, 0.06, 4).rotateX(Math.PI).translate(x * 0.96, -0.97, 0));
  }
  for (let i = 0; i < 6; i++) parts.push(new T.BoxGeometry(1, 0.03, 0.05).translate(0, -0.06 - i * 0.165, 0));
  return join(parts);
}
/** Window panes mirror a little sky, and flash when the sun or moon stands right */
const pane: Look = {
  at: stand((_, I) => {
    part.assign(positionGeometry);
    // its brightness, which `tinted` multiplies the colour with
    return I.element(0).w;
  }),
  color() {
    // what burns in a lantern is far brighter than a window, whitest in the middle, and never quite still
    const p = positionWorld,
      burns = ss(1.5, 2, shadeOf).mul(U.night).toVar(),
      core = part.y.add(0.08).abs().mul(2.4).oneMinus().clamp().toVar(),
      flicker = sin(U.t.mul(7).add(p.x.mul(3)))
        .mul(sin(U.t.mul(4.3).add(p.z.mul(3))))
        .mul(0.1)
        .add(1);
    // There is a room behind the glass: large soft patches of light that lie some way in, so that they move against the
    // frame as one goes past, with something dark standing in front of them
    const room = vec3(glow).toVar();
    If(U.night.greaterThan(0.05), () => {
      const v = normalize(p.sub(cameraPosition)).toVar(),
        at = (deep: Bit, wide: number): Bit => {
          const q = p.add(v.mul(deep));
          return vec2(q.x.add(q.z), q.y.mul(0.85).add(q.x.sub(q.z).mul(0.21))).mul(wide);
        },
        back = vn(at(float(1.5), 1.25).add(U.t.mul(0.012))).toVar(),
        front = vn(at(float(0.55), 2.7).add(17)).toVar(),
        lit = ss(0.18, 0.78, back.mul(0.8).add(vn(at(float(0.9), 0.42)).mul(0.35)))
          .mul(ss(0.75, 0.5, front).mul(0.5).add(0.5))
          .toVar();
      // near a lamp it is almost white, and in the corners the last of it is red
      room.assign(
        mix(room, room.mul(mix(vec3(0.42, 0.24, 0.13), vec3(1.4, 1.42, 1.5), lit)), U.night.mul(burns.oneMinus())),
      );
    });
    const fire = mix(vec3(0.1, 0.035, 0.02), vec3(1.5, 0.42, 0.08), ss(0.45, -0.5, part.y).mul(flicker));
    return mix(
      mix(room, fire, ss(2.4, 2.9, shadeOf)).div(max(shadeOf, 1)),
      mix(vec3(3.6, 1.25, 0.16), vec3(6.5, 3.2, 0.7), core.mul(core))
        .mul(flicker)
        .div(max(shadeOf, 1)),
      burns,
    );
  },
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
/** Stones and tiles painted on one flat surface. The kind says how the pattern wraps. */
const clad = (kind: 'wall' | 'slab' | 'drum' | 'spire'): Look => ({
  at: stand(undefined, true),
  color() {
    const up = part.y.add(0.5).mul(size.y),
      turn = atan(part.x, part.z),
      own2 = (v: Bit): Bit => fract(sin(dot(v, vec2(12.99, 78.23))).mul(43758.5));
    if (kind === 'wall' || kind === 'drum') {
      // the same large and small squares as up close
      const q = (
          kind === 'wall'
            ? vec2(select(abs(face.x).greaterThan(0.5), part.z.mul(size.z), part.x.mul(size.x)), up).div(
                vec2(UNIT, UNIT * FLAT),
              )
            : vec2(
                turn
                  .div(2 * Math.PI)
                  .mul(floor(size.x.mul(Math.PI / UNIT / 5).add(0.5)).max(1))
                  .mul(5),
                up.div(UNIT * FLAT),
              )
        ).toVar(),
        cell = floor(q).toVar(),
        k = floor(cell.x.add(cell.y.mul(3)).mod(5).add(0.5)).toVar(),
        small = k.equal(2),
        // which quarter of a large square this is
        corner = select(
          small,
          vec2(0),
          vec2(select(k.equal(1).or(k.equal(4)), 1, 0), select(k.greaterThan(2.5), 1, 0)),
        ),
        from = cell.sub(corner).toVar(),
        wide = select(small, 1, 2),
        at = q.sub(from).toVar(),
        f = min(at, vec2(wide).sub(at))
          .mul(vec2(UNIT, UNIT * FLAT))
          .toVar(),
        far = ss(0.25, 0.9, fwidth(q.y)),
        joint = ss(0.02, 0.045, min(f.x, f.y)).oneMinus();
      return shadeOf.mul(mix(mix(own2(from).mul(0.3).add(0.82), 1.16, joint), 0.99, far));
    }
    const [zx, zy] = kind === 'slab' ? [0.31, 0.33] : [0.33, 0.3];
    let q: Bit;
    if (kind === 'slab') q = vec2(part.x.mul(size.x), part.z.mul(size.z).add(9));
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
    // no seam is quite where it should be
    q.x.addAssign(sin(q.x.mul(2.4).add(floor(q.y).mul(5.1))).mul(0.16));
    const f = float(0.5)
        .sub(abs(fract(q).sub(0.5)))
        .toVar(),
      gap = ss(0.02, 0.05, min(f.x.mul(zx), f.y.mul(zy))).oneMinus();
    return shadeOf.mul(mix(own2(floor(q)).mul(0.3).add(0.84).mul(gap.mul(-0.38).add(1)), 0.92, far));
  },
});
const box = () => new T.BoxGeometry(1, 1, 1);
/** A round roof, one high around its middle */
const bulb = (k: keyof typeof BULBS) =>
  new T.LatheGeometry(
    BULBS[k].map(([x, y]) => new T.Vector2(Math.max(0.001, x), y - 0.5)),
    20,
  );
/** Shape, shader and how it glints */
const shapes: Record<PartName, [T.BufferGeometry, Look, Gloss?]> = {
  stone: [box(), bevel, [0.1, 18]],
  block: [box(), hewn, [0.09, 14]],
  thatch: [bundle(), straws, [0.08, 10, 1]],
  tile: [shingle(), clay, [0.13, 18]],
  box: [box(), pop, [0.08, 16]],
  glass: [box(), pane],
  gable: [gable, pop],
  cyl: [new T.CylinderGeometry(0.5, 0.5, 1, 24), pop, [0.12, 20]],
  cone: [new T.ConeGeometry(0.5, 1, 18), { ...pop, snow: [0.1, 0.6] }, [0.1, 12, 1]],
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
  door: [box(), leafOf, [0.08, 16]],
  grille: [grille(), drawn, [0.14, 18]],
  turf: [box(), sod, [0.2, 14, 0.8]],
  sward: [meadow(), blades, [0.2, 14, 1]],
  dome: [bulb('dome'), clad('spire'), [0.26, 24]],
  onion: [bulb('onion'), clad('spire'), [0.26, 24]],
  draw: [box(), bevel, [0.1, 18]],
  sling: [box(), sling, [0.08, 16]],
};
/** Tree crowns are the heaviest shapes, so from afar they use rounder numbers. */
const crown = shapes.leaf[0],
  crownFar = blob(2),
  crownAt = shared(1);
whenFine(() => (crownAt.value = fine.crowns));
/** Houses hide the most of all, so they are drawn first and less is worked out behind them */
const FIRST = -3;
const sent = {} as Record<PartName, (from: number, n: number) => void>;
let crowns: T.InstancedMesh | undefined;
for (const k of partNames) {
  const { matrix } = batches[k],
    [g, f, shines] = shapes[k],
    lit = k !== 'glass',
    material: T.Material = lit
      ? patch({ ...f, gloss: shines, tinted: k !== 'turf' && k !== 'sward', turns: k === 'leaf' })
      : dress(glassMat, { ...f, tinted: true }),
    // corn is brush marks, like grass
    corny = k === 'straw' || k === 'sward';
  if (corny) material.depthWrite = false;
  if (gpu) {
    const herd = new Herd(matrix, {
      material,
      near: g,
      ...(k === 'leaf' && { simple: crownFar, far: crownAt }),
      shadow: lit && !corny,
      receive: lit,
      order: corny ? 0.6 : FIRST,
    });
    sent[k] = (from, n) => {
      herd.count = n;
      herd.send(from, n - from);
    };
    continue;
  }
  const m = new T.InstancedMesh(g, material, 0),
    marks = (m.instanceMatrix = new T.InstancedBufferAttribute(matrix, 16));
  m.frustumCulled = false;
  m.receiveShadow = lit;
  m.castShadow = lit && !corny;
  m.renderOrder = corny ? 0.6 : FIRST;
  scene.add(m);
  if (k === 'leaf') crowns = m;
  sent[k] = (from, n) => {
    m.count = n;
    if (from >= n) return;
    marks.addUpdateRange(from * 16, (n - from) * 16);
    marks.needsUpdate = true;
  };
}
/** Where the GPU does not choose by itself, all crowns change at once */
export const farCrowns = (dist: number) => {
  if (crowns) crowns.geometry = dist > fine.crowns ? crownFar : crown;
};

/** Once a frame: how far the doors and gates have come */
export function swing() {
  U.gates.value = gates.up;
  if (moved()) {
    sent.draw(0, batches.draw.count);
    run.shadow = Math.max(run.shadow, 0.1);
  }
  U.ajar.forEach((u, i) => {
    const q = ajar[i];
    (u.value as T.Vector4).set(...(q ?? ([0, 0, 0, 0] as const)));
  });
}
/** Send changed instances to the GPU. */
export function uploadParts() {
  for (const k of partNames) sent[k](changedFrom[k], batches[k].count);
}
