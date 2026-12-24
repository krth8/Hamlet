import * as T from 'three/webgpu';
import { TILE } from '../core/grid';
import { touch } from '../state';
import { askew, fb, grassC, landAt, vn } from './glsl';
import { R3, U, balance, cam, redrawShadows, scene, sun } from './stage';
import {
  type Bit,
  Fn,
  If,
  Loop,
  abs,
  acesFilmicToneMapping,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  floor,
  fract,
  int,
  ivec2,
  length,
  log,
  max,
  min,
  mix,
  normalize,
  pow,
  sRGBTransferOETF,
  screenCoordinate,
  screenUV,
  select,
  shared,
  sign,
  sin,
  smoothstep,
  sqrt,
  ss,
  step,
  texture,
  textureLoad,
  vec2,
  vec3,
  vec4,
} from './tsl';

export const FX = { ao: 0.7, dof: 0.55, glow: 0.5, mist: 0.5, lens: 0.25, ink: 1, line: 0.5 };
try {
  Object.assign(FX, JSON.parse(localStorage.getItem('lysningen-fx') ?? '{}'));
} catch {}
const rt = (o: T.RenderTargetOptions = {}) =>
  new T.RenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...o });
const rS = rt({ depthBuffer: true, samples: 4 }),
  rA = rt(),
  rA2 = rt(),
  rC = rt(),
  rD = rt(),
  /** light that falls through the sky past what stands in front of the sun, at a quarter of the size */
  rH = rt(),
  down = [0, 1, 2, 3, 4].map(() => rt()),
  up = [0, 1, 2, 3].map(() => rt()),
  // What the middle of the screen shows is in focus. One pixel holds that distance and eases to each new one.
  focus = [0, 1].map(() => rt({ minFilter: T.NearestFilter, magFilter: T.NearestFilter }));
rS.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
focus.forEach((t) => t.setSize(1, 1));

const depth: Bit = texture(rS.depthTexture),
  /** size of the picture, and of one of its points */
  whole = shared(new T.Vector2(4, 4)),
  px = vec2(1).div(whole),
  /** half the picture at a distance of 1 */
  vw = shared(new T.Vector2()),
  ao = shared(0),
  dof = shared(0),
  bloom = shared(0),
  mist = shared(0),
  lens = shared(0),
  line = shared(0),
  ease = shared(1),
  cm = shared(new T.Matrix4());
/** Distance along the view at a place in the picture. 0.5 and 1500 are the reach of the camera. */
const lin = (q: Bit): Bit => float(750).div(float(1500).sub(depthAt(q).mul(1499.5)));
const depthAt = (q: Bit): Bit => textureLoad(depth, ivec2(clamp(q, 0, 0.99999).mul(whole))).r;
/** The place itself, as the camera sees it. Pictures count their rows from the top. */
const vp = (q: Bit, d: Bit = lin(q).toVar()): Bit =>
  vec3(q.x.mul(2).sub(1).mul(vw.x).mul(d), q.y.mul(-2).add(1).mul(vw.y).mul(d), d.negate());
const ign = (p: Bit): Bit => fract(fract(dot(p, vec2(0.06711056, 0.00583715))).mul(52.9829189));
const around = () => ign(screenCoordinate.xy).mul(6.283).toVar();

/** A picture worked out from others, point by point. `u` runs from 0 to 1. */
function pass(out: T.RenderTarget | null, f: (u: Bit) => Bit) {
  const m = new T.NodeMaterial();
  Object.assign(m, { depthTest: false, depthWrite: false, fog: false, lights: false });
  m.fragmentNode = Fn(() => f(screenUV.toVar()))();
  const q = new T.QuadMesh(m);
  return () => {
    R3.setRenderTarget(out);
    q.render(R3);
  };
}
const see = (t: T.RenderTarget, q: Bit): Bit => texture(t.texture, q).level(0);
const TAPS = touch ? 16 : 40;
/** Ambient occlusion, every number of it, so it can be tried by hand (see `ui/dev.ts`) */
export const AO = {
  /** how far around a point is looked at, in metres */
  radius: shared(1.3),
  strength: shared(3.6),
  taps: shared(touch ? 7 : 12),
  /** how much a surface must rise before it shades, per metre away from the camera */
  bias: shared(0.0025),
  /** none further away than this */
  far: shared(150),
  /** the largest share of the picture it looks across */
  reach: shared(0.12),
  /** how hard the dark is: added to the amount in the settings */
  power: shared(1),
  /** the colour of the dark */
  tint: shared(new T.Color(0.1, 0.09, 0.15)),
  /** how much it is laid on, times the amount in the settings */
  cover: shared(1.4),
  /** how much the blur keeps to one surface. 0 blurs across edges. */
  edge: shared(1.2),
};
/** Knobs for the dev panel, each for one number among `of` */
const knobs = <K extends string>(of: Record<K, Bit>, list: readonly (readonly [K, number, number, number])[]) =>
  list.map(([name, min, max, step]) => ({
    name,
    min,
    max,
    step,
    get: () => of[name].value as number,
    set: (v: number) => void (of[name].value = v),
  }));
/** The same, as knobs for the dev panel */
export const aoKnobs = [
  { name: 'amount', min: 0, max: 1, step: 0.01, get: () => FX.ao, set: (v: number) => void (FX.ao = v) },
  ...knobs(AO, [
    ['radius', 0.2, 5, 0.05],
    ['strength', 0, 12, 0.1],
    ['taps', 1, 32, 1],
    ['bias', 0, 0.012, 0.0005],
    ['far', 10, 600, 10],
    ['reach', 0.01, 0.4, 0.01],
    ['power', 0, 4, 0.05],
    ['cover', 0, 3, 0.05],
    ['edge', 0, 6, 0.1],
  ] as const),
  ...(['r', 'g', 'b'] as const).map((c) => ({
    name: 'tint ' + c,
    min: 0,
    max: 1,
    step: 0.01,
    get: () => (AO.tint.value as T.Color)[c],
    set: (v: number) => void ((AO.tint.value as T.Color)[c] = v),
  })),
];

/**
 * Shafts of light against the sun or moon. Where the light falls in the picture, found through the shadow map, and the
 * sky are drawn out in streaks towards where the light is, even when that is outside the picture, so what stands in the
 * light cuts dark ones between them. Lamps and windows give none. Worked out at a quarter of the size, and the steps are
 * jittered so they blur into one.
 */
export const SHAFT = {
  /** how bright the shafts are */
  amount: shared(0.5),
  taps: shared(touch ? 16 : 32),
  /** how far towards the light each point looks, as a share of the picture */
  span: shared(0.5),
  /** how much each step further on counts less */
  decay: shared(0.96),
  /** how much less they show over what is lit itself */
  shade: shared(0.7),
  /** how close around the sun or moon the sky gives shafts: higher is closer, and 1500 is about the sun or moon itself */
  halo: shared(1500),
  /** how much further away than a point what is lit may be and still give shafts over it */
  behind: shared(1.2),
  /** how much the lit ground gives shafts, against what stands on it */
  ground: shared(1),
  /** in metres: what is nearer has less air in front of it to light */
  near: shared(25),
  /** how bright, against the light itself, a point must be to count as lit when the shafts are laid over it */
  bright: shared(0.35),
  /** how much brighter the moon's shafts are than its light would give */
  moon: shared(2),
  /** how much more they are seen right against the light: higher is only then */
  forward: shared(3),
};
export const shaftKnobs = knobs(SHAFT, [
  ['amount', 0, 4, 0.01],
  ['taps', 2, 64, 1],
  ['span', 0.05, 1.5, 0.01],
  ['decay', 0.8, 1, 0.002],
  ['shade', 0, 1, 0.01],
  ['bright', 0, 2, 0.01],
  ['near', 1, 200, 1],
  ['ground', 0, 1, 0.01],
  ['behind', 1, 4, 0.01],
  ['halo', 0, 5000, 10],
  ['moon', 0, 12, 0.1],
  ['forward', 0, 16, 0.25],
] as const);
/** how strong they are now, where the light is in the picture, and from the world to the shadow map */
const shaftK = shared(0),
  sunAt = shared(new T.Vector2()),
  toMap = shared(new T.Matrix4()),
  bias = shared(0),
  none = new T.DepthTexture(1, 1);
none.compareFunction = T.LessEqualCompare;
/** the node that reads the shadow map, once it has been made, so it can be given the map that is drawn */
let map: Bit | null = null;
const pShaft = pass(rH, (u) => {
  // made anew each time the shader is
  map = null;
  const wide = vec2(vw.x.div(vw.y), 1),
    to = sunAt.sub(u).toVar(),
    long = length(to.mul(wide)).toVar(),
    n = SHAFT.taps.max(1).toVar(),
    // never further than `span` of the picture, so a light far outside it still gives shafts that are nearly straight
    by = to
      .mul(min(long, SHAFT.span).div(long.max(1e-4)))
      .div(n)
      .toVar(),
    q = u.add(by.mul(ign(screenCoordinate.xy))).toVar(),
    here = lin(u).toVar(),
    eye = cm.element(3).xyz.toVar(),
    toward = normalize(U.sun).toVar(),
    w = float(1).toVar(),
    s = float(0).toVar(),
    all = float(0).toVar();
  Loop({ start: int(0), end: int(n), type: 'int', condition: '<' }, () => {
    const at = clamp(q, 0, 1).toVar(),
      d = depthAt(at).toVar(),
      p = cm.mul(vec4(vp(at), 1)).xyz.toVar(),
      // the sky gives light only close around the sun or moon, not over every hill against it
      sky = ss(0.99995, 0.99999, d).mul(pow(max(dot(normalize(p.sub(eye)), toward), 0), SHAFT.halo)),
      m = toMap.mul(vec4(p, 1)).toVar(),
      mq = vec2(m.x, m.y.oneMinus()).toVar(),
      out = max(max(mq.x.sub(1), mq.x.negate()), max(mq.y.sub(1), mq.y.negate())).greaterThan(0);
    map ??= texture(none, clamp(mq, 0, 1));
    // the ground itself counts only as much as `ground`, so the shafts come from what stands on it
    const land = ss(0.25, 0.6, p.y.sub(landAt(p.xz))).oneMinus(),
      // what lies far behind this point lights air that this point hides: so a hill does not lay shafts over the valley
      before = ss(here.mul(SHAFT.behind), here.mul(SHAFT.behind).add(here.mul(0.3)).add(2), lin(at)).oneMinus(),
      lit = max(
        select(out, float(0), map.compare(m.z.add(bias)))
          .mul(mix(1, SHAFT.ground, land))
          .mul(before),
        sky,
      ),
      inside = step(0, q.x).mul(step(q.x, 1)).mul(step(0, q.y)).mul(step(q.y, 1));
    s.addAssign(lit.mul(inside).mul(w));
    all.addAssign(w);
    w.mulAssign(SHAFT.decay);
    q.addAssign(by);
  });
  return vec4(s.div(all), 0, 0, 1);
});

/** The place at the middle of the nearest point. Depth is only known there, and this is worked out at half the size. */
const at = (q: Bit, d?: Bit): Bit => vp(floor(q.mul(whole)).add(0.5).mul(px).toVar(), d);
const pAO = pass(rA, (u) => {
  const d = lin(u).toVar(),
    dark = float(1).toVar();
  If(d.lessThan(AO.far), () => {
    const p = at(u, d).toVar(),
      r = at(u.add(vec2(px.x.mul(2), 0))).toVar(),
      l = at(u.sub(vec2(px.x.mul(2), 0))).toVar(),
      t = at(u.sub(vec2(0, px.y.mul(2)))).toVar(),
      b = at(u.add(vec2(0, px.y.mul(2)))).toVar(),
      dx = select(abs(r.z.sub(p.z)).lessThan(abs(p.z.sub(l.z))), r.sub(p), p.sub(l)),
      dy = select(abs(t.z.sub(p.z)).lessThan(abs(p.z.sub(b.z))), t.sub(p), p.sub(b)),
      n = normalize(cross(dx, dy)).toVar(),
      R = AO.radius,
      n0 = AO.taps.max(1).toVar(),
      a0 = around(),
      o = float(0).toVar(),
      reach = min(R.div(d.mul(vw.y).mul(2)), AO.reach).toVar();
    Loop({ start: int(0), end: int(n0), type: 'int', condition: '<' }, ({ i }: Bit) => {
      const k = float(i).add(0.5).div(n0),
        a = a0.add(float(i).mul(2.4)).toVar(),
        v = at(u.add(vec2(cos(a).mul(vw.y).div(vw.x), sin(a)).mul(reach).mul(k)))
          .sub(p)
          .toVar(),
        vv = dot(v, v).toVar(),
        f = max(vv.div(R.mul(R)).oneMinus(), 0).toVar();
      o.addAssign(
        f
          .mul(f)
          .mul(max(dot(v, n).sub(d.mul(AO.bias)), 0))
          .div(sqrt(vv.add(0.01))),
      );
    });
    dark.assign(clamp(o.mul(AO.strength.negate().div(n0)).add(1), 0, 1));
  });
  return vec4(dark, d, 0, 1);
});
const pSoft = pass(rA2, (u) => {
  const c = see(rA, u).toVar(),
    s = float(0).toVar(),
    w = float(0).toVar();
  for (let y = -2; y < 2; y++)
    for (let x = -2; x < 2; x++) {
      // the picture is half as large as the whole
      const q = see(
          rA,
          u.add(
            vec2(x + 0.5, y + 0.5)
              .mul(px)
              .mul(2),
          ),
        ).toVar(),
        k = max(0, abs(q.g.sub(c.g)).mul(AO.edge.negate()).add(1))
          .add(0.001)
          .toVar();
      s.addAssign(q.r.mul(k));
      w.addAssign(k);
    }
  return vec4(s.div(w), c.g, 0, 1);
});
/** How far off the lens is, in points: negative is nearer than what is in focus */
const near = texture(focus[0]!.texture);

/**
 * Where to draw ink. 1/depth is linear across a flat surface, so its second difference is zero there and jumps at folds and
 * outlines. The line is drawn on the near side of an edge only, so it is one step wide; inner corners get a faint one.
 */
function edge(at: Bit, r: Bit): Bit {
  // exact points, otherwise the difference picks up rounding noise
  const q = floor(at.div(px)).add(0.5).mul(px).toVar(),
    iv = (x: number, y: number) => float(1).div(lin(q.add(vec2(x, y).mul(r).mul(px)))),
    w = iv(0, 0).mul(2).toVar(),
    bend = (x: number, y: number) => w.sub(iv(x, y)).sub(iv(-x, -y)).toVar(),
    [a, b, c, f] = [bend(1, 0), bend(0, 1), bend(1, 1), bend(1, -1)];
  return max(max(max(a, b), max(c, f).mul(0.7)), min(min(a, b), min(c, f).mul(0.7)).mul(-0.2))
    .div(w)
    .mul(2);
}
const pAir = pass(rC, (u) => {
  const q = see(rS, u).toVar(),
    c = q.rgb.toVar(),
    d = lin(u).toVar(),
    v = vp(u, d),
    w = cm.mul(vec4(v, 1)).xyz.toVar(),
    o = cm.element(3).xyz.toVar(),
    ray = normalize(w.sub(o)).toVar(),
    { sun, sunC, hor, top, ink, night: ng, t } = U;
  If(d.lessThan(1200), () => {
    const a = pow(see(rA2, u).r.max(1e-4), ao.add(AO.power));
    c.mulAssign(mix(vec3(1), mix(AO.tint, vec3(1), a), min(1, ao.mul(AO.cover)).mul(clamp(q.a, 0, 1))));
    // shadows of clouds
    const cl = ss(
      0.4,
      0.66,
      vn(w.xz.mul(0.05).add(vec2(t.mul(0.016), t.mul(0.007))))
        .mul(0.7)
        .add(vn(askew(w.xz, 0.13).add(vec2(t.mul(0.03), 4))).mul(0.3)),
    );
    c.mulAssign(cl.mul(ng.mul(ng).oneMinus()).mul(-0.3).add(1));
    // mist lies low
    const B = 0.5,
      dy = o.y.sub(w.y).toVar(),
      high = exp(max(o.y, 0).mul(-B)).toVar(),
      m = select(abs(dy).lessThan(0.05), high, exp(max(w.y, 0).mul(-B)).sub(high).div(dy.mul(B)))
        .mul(min(length(w.sub(o)), 130))
        .mul(
          vn(w.xz.mul(0.11).add(vec2(t.mul(0.05), 0)))
            .mul(1.1)
            .add(0.45),
        )
        .mul(mist)
        .mul(mix(0.09, 0.17, min(1, ng.mul(1.6))))
        .toVar();
    const sn = max(dot(ray, sun), 1e-4).toVar();
    If(ink.greaterThan(0.01), () => {
      const wash = vn(w.xz.mul(1.1).add(w.y.mul(0.9)))
        .mul(0.6)
        .add(vn(askew(w.xz, 3.7).sub(w.y.mul(2))).mul(0.4));
      c.mulAssign(mix(1, wash.mul(0.28).add(0.86), ink));
    });
    If(ink.mul(line).greaterThan(0.01), () => {
      const R = max(1, floor(line.mul(0.0014).div(px.y).add(0.5))).toVar(),
        pa = vw.y.mul(2).mul(px.y).mul(R),
        paper = u
          .mul(vec2(vw.x.div(vw.y), 1))
          .mul(70)
          .toVar(),
        wob = vec2(vn(paper), vn(paper.add(9)))
          .sub(0.5)
          .mul(px)
          .mul(R),
        t0 = pa.mul(1.3).add(0.0011).toVar(),
        l = smoothstep(t0, t0.mul(2.6), edge(u.add(wob), R)).mul(ss(25, 140, d).mul(-0.75).add(1));
      c.assign(
        mix(
          c,
          c.mul(vec3(0.2, 0.13, 0.09)).add(vec3(0.012, 0.007, 0.004)),
          l.mul(ink).mul(min(0.92, line.mul(0.6).add(0.45))),
        ),
      );
    });
    // aerial perspective: far things lose their red light least and gain blue sky light, warmer towards the sun
    const air = max(0, d.sub(45).sub(U.fog.x.sub(350).mul(0.85))).toVar(),
      left = exp(air.negate().mul(vec3(0.0011, 0.0017, 0.0027))).toVar(),
      veil = mix(
        mix(hor, top, 0.6)
          .mul(0.95)
          .add(sunC.mul(pow(sn, 4)).mul(0.22)),
        hor,
        ss(350, 900, air),
      );
    c.assign(c.mul(left).add(veil.mul(left.oneMinus())));
    c.assign(mix(c, hor.mul(1.05).add(sunC.mul(pow(sn, 5).mul(0.5).add(0.06))), min(0.8, exp(m.negate()).oneMinus())));
  });
  // shafts against the light, over all of it, a little blurred
  If(shaftK.greaterThan(0), () => {
    const h = px.mul(2),
      air = see(rH, u.add(h))
        .r.add(see(rH, u.sub(h)).r)
        .add(see(rH, u.add(vec2(h.x, h.y.negate()))).r)
        .add(see(rH, u.add(vec2(h.x.negate(), h.y))).r)
        .mul(0.25);
    // over what is lit itself they would only wash it out: they are seen most in the shade between
    const strong = dot(sunC, vec3(0.21, 0.72, 0.07)).max(1e-3),
      own = ss(SHAFT.bright, SHAFT.bright.mul(2), dot(c, vec3(0.21, 0.72, 0.07)).div(strong));
    // and there is little air in front of what is near
    const deep = exp(d.div(SHAFT.near).negate()).oneMinus();
    c.addAssign(sunC.mul(air.mul(shaftK).mul(own.mul(SHAFT.shade).oneMinus()).mul(deep)));
  });
  const sharp = textureLoad(near, ivec2(0)).r.toVar(),
    off = d.sub(sharp).div(d).toVar(),
    k = sign(off).mul(max(abs(off).sub(0.08), 0)),
    most = dof.mul(0.016).add(0.0001).toVar();
  return vec4(
    min(c, vec3(12)),
    clamp(
      k
        .mul(0.055)
        .mul(mix(0.3, 1, ss(5, 28, sharp)))
        .mul(dof),
      most.negate(),
      most,
    ).div(px.y),
  );
});
// alpha is how unsharp a point is, signed, in points of the whole picture: negative is nearer than the focus
const pDof = pass(rD, (u) => {
  const c = see(rC, u).toVar(),
    R = dof.mul(0.016).div(px.y).toVar(),
    cs = abs(c.a).toVar(),
    e = px.mul(R).mul(0.7).toVar(),
    beside = min(
      min(see(rC, u.add(e)).a, see(rC, u.sub(e)).a),
      min(see(rC, u.add(vec2(e.x, e.y.negate()))).a, see(rC, u.add(vec2(e.x.negate(), e.y))).a),
    ),
    col = c.rgb.toVar(),
    t = float(1).toVar(),
    most = cs.toVar();
  If(cs.greaterThanEqual(0.6).or(beside.lessThanEqual(-1)), () => {
    const a0 = around();
    Loop(TAPS, ({ i }: Bit) => {
      const k = sqrt(float(i).add(1).div(TAPS)).mul(R).toVar(),
        a = a0.add(float(i).add(1).mul(2.39996)).toVar(),
        q = see(rC, u.add(vec2(cos(a), sin(a)).mul(k).mul(px))).toVar(),
        z = abs(q.a).toVar();
      z.assign(select(q.a.greaterThan(c.a), min(z, cs.mul(2)), z));
      const m = smoothstep(k.sub(1), k.add(1), z).toVar();
      col.addAssign(mix(col.div(t), q.rgb, m));
      most.assign(select(q.a.lessThan(-1), max(most, z.mul(m)), most));
      t.addAssign(1);
    });
  }).Else(() => most.assign(0));
  return vec4(col.div(t), most);
});
/** Points of a smaller picture */
const point = (t: T.RenderTarget) => {
  const p = shared(new T.Vector2());
  points.push([p, t]);
  return p;
};
const points: [Bit, T.RenderTarget][] = [];
const pDown = down.map((out, i) => {
  const from = i ? down[i - 1]! : rC,
    p = i ? point(from) : px.mul(2);
  return pass(out, (u) => {
    const c = vec3(0).toVar();
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      const q = see(from, u.add(vec2(x, y).mul(p).mul(0.5))).rgb.toVar();
      if (!i) {
        // only what is bright glows
        const l = max(q.r, max(q.g, q.b)).toVar();
        q.assign(min(q.mul(ss(0.75, 1.7, l)), vec3(6)).div(l.mul(0.15).add(1)));
        // flames have a halo in the dark
        q.mulAssign(ss(2, 4, l).mul(U.night).mul(2.5).add(1));
      }
      c.addAssign(q);
    }
    return vec4(c.mul(0.25), 1);
  });
});
const pUp = up
  .map((out, i) => {
    const from = up[i + 1] ?? down[4]!,
      p = point(from);
    return pass(out, (u) => {
      const c = vec3(0).toVar();
      for (let y = -1; y < 2; y++)
        for (let x = -1; x < 2; x++)
          c.addAssign(see(from, u.add(vec2(x, y).mul(p))).rgb.mul((2 - x * x) * (2 - y * y)));
      return vec4(c.div(16).add(see(down[i]!, u).rgb), 1);
    });
  })
  .reverse();
const pLast = pass(null, (u) => {
  const g = (q: Bit) => {
      const a = see(rC, q).toVar(),
        b = see(rD, q).toVar();
      return select(dof.lessThan(0.01), a.rgb, mix(a.rgb, b.rgb, ss(0.6, 2.2, max(abs(a.a), b.a))));
    },
    { ink, night: ng, t } = U,
    q = u.sub(0.5).toVar(),
    r = dot(q, q).toVar(),
    c = g(u).toVar();
  If(lens.greaterThan(0.01), () => {
    const o = q.mul(r).mul(0.022).mul(lens).toVar();
    c.r.assign(g(u.add(o)).r);
    c.b.assign(g(u.sub(o)).b);
  });
  c.addAssign(see(up[0]!, u).rgb.mul(bloom).mul(0.55));
  const l = dot(c, vec3(0.21, 0.72, 0.07)).toVar();
  // calm colours, like old plant dyes
  c.assign(mix(vec3(l), c, 0.86));
  c.mulAssign(mix(vec3(0.96, 0.98, 1.07), vec3(1.05, 1, 0.94), ss(0.05, 0.7, l)));
  c.mulAssign(r.mul(-0.75).add(1).mul(1.1));
  const e = sRGBTransferOETF(acesFilmicToneMapping(max(c, 0), 1))
    .clamp()
    .toVar();
  e.assign(mix(e, e.mul(e).mul(e.mul(-2).add(3)), 0.22));
  If(ink.greaterThan(0.01), () => {
    // warm paper
    const f = screenCoordinate.xy.mul(px.y).mul(900).toVar(),
      k = mix(vec3(dot(e, vec3(0.3, 0.59, 0.11))), e, 0.9).toVar();
    k.assign(mix(k, pow(k.max(1e-4), vec3(0.9)), 0.8));
    k.assign(k.mul(vec3(1, 0.965, 0.86)).add(vec3(0.03, 0.024, 0.018)));
    k.mulAssign(
      vn(f.mul(0.55))
        .mul(0.05)
        .add(vn(f.mul(0.13)).mul(0.03))
        .add(0.965),
    );
    e.assign(mix(e, mix(k, e.mul(vec3(1.05, 1, 0.95)), ng.mul(ng).mul(0.6)), ink));
  });
  const grain = ign(screenCoordinate.xy.add(t.mul(60).mod(64).mul(5.6)))
    .sub(0.5)
    .mul(0.018);
  return vec4(e.add(grain), 1);
});
const pFocus = [0, 1].map((i) =>
  pass(focus[i]!, () => {
    const s = float(0).toVar();
    for (let y = -1; y < 2; y++)
      for (let x = -1; x < 2; x++) s.addAssign(float(1).div(lin(vec2(0.5 + x * 0.012, 0.5 + y * 0.012))));
    const to = float(9).div(s).toVar(),
      was = textureLoad(focus[1 - i]!.texture, ivec2(0)).r.toVar();
    return vec4(select(was.greaterThan(0.4), exp(mix(log(was.max(0.01)), log(to), ease)), to), 0, 0, 1);
  }),
);
let turn = 0;
export let PW = 4,
  PH = 4;
export function sizePost() {
  const v = R3.getDrawingBufferSize(new T.Vector2());
  PW = v.x;
  PH = v.y;
  const z = (t: T.RenderTarget, k: number) => t.setSize(Math.max(2, Math.ceil(PW / k)), Math.max(2, Math.ceil(PH / k)));
  z(rS, 1);
  z(rC, 1);
  z(rA, 2);
  z(rA2, 2);
  z(rD, 2);
  z(rH, 4);
  down.forEach((t, i) => z(t, 4 << i));
  up.forEach((t, i) => z(t, 4 << i));
  whole.value.set(PW, PH);
  for (const [p, t] of points) p.value.set(1 / t.width, 1 / t.height);
  U.px.value = PH / (2 * Math.tan((cam.fov * Math.PI) / 360));
  redrawShadows();
}
/** Render one frame, `dt` seconds after the last. */
/** How much further the lens is opened than usual, from 0 to 1 */
export const opening = { close: 0 };
const toSun = new T.Vector3(),
  ahead = new T.Vector3();
export function draw(dt: number) {
  const t = Math.tan((cam.fov * Math.PI) / 360);
  vw.value.set(t * cam.aspect, t);
  // a drawing has little lens to it: less blur, haze and glow the more ink there is
  const k = (U.ink.value = FX.ink);
  balance();
  ao.value = FX.ao * (1 - 0.1 * k);
  dof.value = Math.min(1, FX.dof * (1 - 0.35 * k) * (1 + 0.6 * opening.close));
  bloom.value = FX.glow * (1 - 0.55 * k);
  mist.value = FX.mist * (1 - 0.6 * k);
  lens.value = FX.lens * (1 - k);
  line.value = FX.line;
  cm.value.copy(cam.matrixWorld);
  ease.value = 1 - Math.exp(-dt * 5);
  R3.setRenderTarget(rS);
  R3.render(scene, cam);
  turn = 1 - turn;
  pFocus[turn]!();
  near.value = focus[turn]!.texture;
  if (FX.ao > 0.01) {
    pAO();
    pSoft();
  }
  // shafts only against the light, while the sun or the moon is up
  const sn = toSun.copy(U.sun.value as T.Vector3).normalize(),
    facing = cam.getWorldDirection(ahead).dot(sn),
    ng = U.night.value as number;
  ahead.copy(cam.position).addScaledVector(sn, 1000).project(cam);
  sunAt.value.set(ahead.x * 0.5 + 0.5, 0.5 - ahead.y * 0.5);
  shaftK.value =
    (SHAFT.amount.value as number) *
    Math.pow(Math.max(0, facing), SHAFT.forward.value as number) *
    T.MathUtils.smoothstep(sn.y, -0.02, 0.08) *
    (1 + ((SHAFT.moon.value as number) - 1) * ng) *
    (1 - 0.5 * k);
  const map0 = sun.shadow.map?.depthTexture;
  if (map0) {
    if (map) map.value = map0;
    toMap.value.copy(sun.shadow.matrix);
    bias.value = sun.shadow.bias;
  } else shaftK.value = 0;
  if (shaftK.value > 0.002) pShaft();
  else shaftK.value = 0;
  pAir();
  if (FX.dof > 0.01) pDof();
  if (FX.glow > 0.01) for (const p of [...pDown, ...pUp]) p();
  pLast();
}

const painting = new T.RenderTarget(touch ? 768 : 1024, touch ? 768 : 1024, { depthBuffer: false }),
  pGrass = pass(painting, (u) => {
    const p = u.sub(0.5).mul(TILE).add(U.gc).toVar();
    return vec4(sqrt(grassC(p)), fb(p.mul(1.3)));
  });
/** Paint the grass colours around the camera once, so each frame only has to look them up. */
export function paintGrass() {
  pGrass();
  R3.setRenderTarget(null);
  U.G.value = painting.texture;
}
