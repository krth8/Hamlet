import { aoAt } from './bake';
import * as T from 'three/webgpu';
import './fields';
import { lamps } from './lamps';
import { vn } from './glsl';
import { SNOW, bare } from './snow';
import { turn } from './fall';
import { U } from './stage';
import {
  type Bit,
  Fn,
  If,
  abs,
  cos,
  dFdx,
  dFdy,
  diffuseColor,
  dot,
  fract,
  length,
  max,
  mix,
  normalView,
  normalWorld,
  normalWorldGeometry,
  normalize,
  output,
  positionViewDirection,
  positionWorld,
  seat,
  pow,
  property,
  sin,
  ss,
  tint,
  vec2,
  vec3,
  vec4,
} from './tsl';

/** How much a material glints in sun and moonlight, how narrow the glint is, and how much of its own colour it has */
export type Gloss = [strength: number, shine: number, own?: number];
/** The same for a single pixel, and how far its glints are tilted. The colour of a material may change them. */
export const gloss: Bit = property('float', 'gloss'),
  shine: Bit = property('float', 'shine'),
  own: Bit = property('float', 'own'),
  tilt: Bit = property('vec3', 'tilt');
const GREY = vec3(0.21, 0.72, 0.07);

/** Sunlight falls in soft steps instead of a smooth ramp, like two washes of paint */
class Paint extends (T as Bit).PhongLightingModel {
  constructor() {
    super(false);
  }
  direct({ lightDirection: l, lightColor, reflectedLight: r }: Bit) {
    const flat = dot(normalView, l).clamp().toVar(),
      steps = ss(0.1, 0.2, flat)
        .mul(0.62)
        .add(ss(0.5, 0.62, flat).mul(0.3));
    r.directDiffuse.addAssign(
      lightColor
        .mul(mix(flat, steps, U.ink))
        .mul(diffuseColor.rgb)
        .mul(1 / Math.PI),
    );
    // met here first, or it would be a stranger outside the branch below
    r.directSpecular.addAssign(vec3(0));
    // Where the surface turns much from one pixel to the next a narrow glint would flicker as the camera moves, so it is
    // spread out and gets weaker by as much
    const dx = dFdx(normalView),
      dy = dFdy(normalView),
      uneven = dot(dx, dx).add(dot(dy, dy)).mul(1.5).min(0.5).toVar();
    // sun and moon glint. The light already has the shadow in it, so nothing shines in the shade.
    If(gloss.greaterThan(0), () => {
      const v = positionViewDirection,
        h = normalize(l.add(v)).toVar(),
        broad = shine.div(shine.mul(uneven).add(1)).toVar(),
        s = pow(
          dot(normalize(normalView.add(tilt)), h)
            .clamp()
            .max(1e-4),
          broad,
        ).toVar(),
        f = pow(dot(v, h).clamp().oneMinus().max(1e-4), 4);
      s.assign(mix(s, s.mul(0.45).add(ss(0.3, 0.62, s).mul(0.55)), U.ink));
      r.directSpecular.addAssign(
        lightColor
          .mul(mix(vec3(1), diffuseColor.rgb.mul(2.2), own))
          .mul(s)
          .mul(gloss)
          .mul(broad.div(shine))
          // against the moon the whole land would shine
          .mul(f.mul(mix(1.6, 0.35, U.night)).add(mix(0.75, 0.6, U.night)))
          .mul(ss(0, 0.15, dot(normalView, l))),
      );
    });
  }
  /** Comes after sun and sky: drain the colour from moonlight, then add the warm lamps. */
  indirect(b: Bit) {
    super.indirect(b);
    const r = b.context.reflectedLight;
    If(U.night.greaterThan(0.3), () => {
      const moon = ss(0.6, 1, U.night).mul(0.7).toVar(),
        blue = vec3(0.24, 0.48, 1.3);
      for (const l of [r.directDiffuse, r.indirectDiffuse]) l.assign(mix(l, dot(l, GREY).mul(blue), moon));
      r.directDiffuse.addAssign(
        lamps(positionWorld, normalWorld)
          .mul(diffuseColor.rgb)
          .mul(3.25 / Math.PI)
          .mul(ss(0.3, 0.9, U.night)),
      );
    });
    // a lamp hangs on every floor of a house that is cut open
    If(U.in1.w.greaterThan(0), () => {
      const q = positionWorld.sub(U.in0.xyz).toVar(),
        c = cos(U.in0.w),
        s = sin(U.in0.w),
        x = abs(vec2(q.x.mul(c).sub(q.z.mul(s)), q.x.mul(s).add(q.z.mul(c)))).toVar(),
        within = ss(0.05, -0.1, max(x.x.sub(U.in1.x), x.y.sub(U.in1.z)))
          .mul(ss(-0.1, 0.05, q.y))
          .mul(ss(0.3, 0, q.y.sub(U.in1.y))),
        up = fract(q.y.div(1.95).max(0.001)).mul(1.95).sub(1.45),
        d = length(vec3(x.x, up, x.y)),
        n = normalWorld;
      r.directDiffuse.addAssign(
        diffuseColor.rgb
          .mul(vec3(1, 0.74, 0.46))
          .mul(within)
          .mul(U.in1.w)
          .mul(d.mul(-0.17).add(1).max(0.35))
          .mul(n.y.mul(0.2).add(abs(n.x).mul(0.1)).add(0.75)),
      );
    });
    // the moon is bright so that its light carries; its glints need less
    r.directDiffuse.addAssign(r.directSpecular.mul(mix(1.35, 0.75, U.night)));
    r.directSpecular.assign(vec3(0));
  }
}
class Lambert extends T.MeshLambertNodeMaterial {
  override setupLightingModel() {
    return new Paint() as Bit;
  }
}
export interface Look {
  gloss?: Gloss;
  /** colour, on top of that of the instance. May set `gloss` and the like. */
  color?: () => Bit;
  /** has instances that carry a colour along with their place, see `mark` in core/marks.ts */
  tinted?: boolean;
  /** place of a corner in the world. Has to do the instancing itself, see `place` in tsl.ts */
  at?: () => Bit;
  /** normal as the camera sees it */
  normal?: () => Bit;
  /** light of its own */
  shines?: () => Bit;
  /** takes no corner shadow. Alpha tells how much of it a surface takes; thin things look dirty with it. */
  thin?: boolean;
  side?: T.Side;
  /** how level it has to be for snow to begin to lie on it, and to hide it. False: snow never does. */
  snow?: [begins: number, full: number] | false;
  vertexColors?: boolean;
  /** what is green on it turns yellow and brown in autumn */
  turns?: boolean | 'leaves';
}
/** 1 in the rooms of the house that is cut open */
const within = (p: Bit): Bit => {
  const q = p.sub(U.in0.xyz).toVar(),
    c = cos(U.in0.w),
    s = sin(U.in0.w),
    x = abs(vec2(q.x.mul(c).sub(q.z.mul(s)), q.x.mul(s).add(q.z.mul(c)))).toVar();
  return ss(0.05, -0.1, max(x.x.sub(U.in1.x), x.y.sub(U.in1.z)))
    .mul(ss(0.3, 0, q.y.sub(U.in1.y)))
    .mul(ss(0, 0.2, U.in1.w));
};
/** Give a material its looks */
export function dress<M extends T.NodeMaterial>(m: M, o: Look): M {
  const [strength, narrow, tinted = 0] = o.gloss ?? [0, 20];
  const [some, full] = o.snow || [0.35, 0.6];
  m.colorNode = Fn(() => {
    gloss.assign(strength);
    shine.assign(narrow);
    own.assign(tinted);
    tilt.assign(vec3(0));
    const c = vec3(o.color ? o.color() : 1).toVar();
    if (o.tinted) c.mulAssign(tint());
    // all of a crown in one colour, or the middle of it would be where one colour ends
    if (o.turns) turn(c, o.tinted ? seat() : positionWorld, o.turns !== 'leaves');
    // in corners, under eaves and beside walls, as baked after the last thing was built
    // blades and tufts take it as the ground under them does
    if (m instanceof Lambert) c.mulAssign(aoAt(positionWorld, o.thin ? vec3(0, 1, 0) : normalWorldGeometry));
    // the material has no light of its own to give in the case of window panes, and no snow either
    if (o.snow !== false && m instanceof Lambert)
      If(U.snow.greaterThan(0), () => {
        // never quite even
        const luck = vn(positionWorld.xz.mul(2.3).add(positionWorld.y.mul(2.9))).toVar(),
          lies = ss(some, full, normalWorldGeometry.y.add(luck.sub(0.5).mul(0.42)))
            // and the last of it lies in patches
            .mul(ss(0, 0.3, U.snow.mul(1.3).sub(luck)))
            .mul(bare(positionWorld))
            .mul(within(positionWorld).oneMinus())
            .toVar();
        c.assign(mix(c, SNOW, lies));
        gloss.assign(mix(gloss, 0.05, lies));
        own.mulAssign(lies.oneMinus());
      });
    // rain makes everything darker, and what it falls on shines
    if (o.snow !== false && m instanceof Lambert)
      If(U.wet.greaterThan(0), () => {
        const up = ss(0.05, 0.6, normalWorldGeometry.y)
          .mul(bare(positionWorld))
          .mul(within(positionWorld).oneMinus())
          .mul(U.wet)
          .toVar();
        c.mulAssign(mix(1, 0.72, up));
        gloss.assign(max(gloss, up.mul(mix(0.26, 0.09, U.night))));
        shine.assign(mix(shine, max(shine, 22), up));
        own.mulAssign(up.mul(-0.6).add(1));
      });
    return vec4(c, 1);
  })();
  if (o.at) m.positionNode = Fn(o.at)();
  if (o.normal) m.normalNode = Fn(o.normal)();
  if (o.shines) (m as Bit).emissiveNode = Fn(o.shines)();
  if (o.thin) m.outputNode = vec4(output.rgb, 0);
  if (o.side !== undefined) m.side = o.side;
  m.vertexColors = !!o.vertexColors;
  return m;
}
export const patch = (o: Look) => dress(new Lambert(), o);
