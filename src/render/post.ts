import * as T from 'three/webgpu';
import { S, TILE } from '../core/grid';
import { fine } from '../quality';
import { touch } from '../state';
import { EDGES, smoothed } from './edges';
import { askew, fb, grassC, vn } from './glsl';
import { LIE } from './lie';
import { type Hours, R3, TUNE, U, balance, byHour, cam, redrawShadows, scene } from './stage';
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
  textureSize,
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
/**
 * How edges are made smooth. Four samples of everything are the sharpest, and cost 3 ms a frame more on the tablet than
 * one sample with its edges smoothed in the finished picture (`edges.ts`), so there it is the latter. Chosen as the page
 * opens, since pictures with one and four samples are read in different ways.
 */
const FOUR = 'lysningen-samples',
  four = !!Number(localStorage.getItem(FOUR) ?? !touch);
// only what the four samples come to is used, so a tablet need not write each of them to memory
const rS = rt({ depthBuffer: true, samples: four ? 4 : 1, storeMultisampledColorBuffer: false }),
  rA = rt(),
  rA2 = rt(),
  rC = rt(),
  rD = rt(),
  /** light that falls through the sky past what stands in front of the sun, at a quarter of the size */
  rH = rt(),
  /** clouds that lie among the hills, at a quarter of the size: their light, how thick, and how far off the land is */
  rL = rt(),
  rL2 = rt(),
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
  radius: shared(2.2),
  strength: shared(7.5),
  taps: shared(touch ? 7 : 12),
  /** how much a surface must rise before it shades, per metre away from the camera */
  bias: shared(0.0025),
  /** none further away than this */
  far: shared(150),
  /** the largest share of the picture it looks across */
  reach: shared(0.12),
  /** how hard the dark is: added to the amount in the settings */
  power: shared(1.5),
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
 * Shafts of light against the sun or moon. Only the sun or moon itself and the sky close around it give them, drawn out
 * in streaks away from it, and all that stands in front cuts dark ones between them. Nothing the light falls on gives
 * any, so they are only there while the light is in the picture. Worked out at a quarter of the size, and the steps are
 * jittered so they blur into one.
 */
export const SHAFT = {
  /** how bright the shafts are */
  amount: shared(2),
  taps: shared(touch ? 24 : 48),
  /** how far from the light they reach, in heights of the picture */
  span: shared(1),
  /** how close around the sun or moon the sky gives shafts: higher is closer, and 1500 is about the sun or moon itself */
  halo: shared(400),
  /** how much less they show over what is lit itself */
  shade: shared(0.7),
  /** how bright, against the light itself, a point must be to count as lit when the shafts are laid over it */
  bright: shared(0.35),
  /** in metres: what is nearer has less air in front of it to light */
  near: shared(25),
  /** how much brighter the moon's shafts are than its light would give */
  moon: shared(2),
  /** how much more they are seen right against the light: higher is only then */
  forward: shared(3),
};
export const shaftKnobs = knobs(SHAFT, [
  ['amount', 0, 12, 0.05],
  ['taps', 2, 96, 1],
  ['span', 0.05, 2, 0.01],
  ['halo', 10, 3000, 10],
  ['shade', 0, 1, 0.01],
  ['bright', 0, 2, 0.01],
  ['near', 1, 200, 1],
  ['moon', 0, 12, 0.1],
  ['forward', 0, 16, 0.25],
] as const);
/** Mist that lies low, and the haze that takes the colour out of what is far off */
const FOG = {
  /** metres up to where the mist is a third as thick, and how high the ground it lies on is */
  height: shared(2),
  level: shared(0),
  /** it gets no thicker further off than this, and never hides more than so much */
  reach: shared(130),
  most: shared(0.8),
  /** where the haze begins, and how strong it is */
  start: shared(45),
  far: shared(1),
};
/** How thick the mist is */
const MIST: Hours = [0.09, 0.16, 0.17];
const HOURS = ['day', 'evening', 'night'] as const;
/** A knob each for day, evening and night */
const hourly = (of: Hours, names: readonly string[], max: number, step = 0.01) =>
  names.map((name, i) => ({ name, min: 0, max, step, get: () => of[i]!, set: (v: number) => void (of[i] = v) }));
const named = (what: string) => HOURS.map((h) => `${what} ${h}`);
export const lightKnobs = [
  ...hourly(TUNE.sun, ['sun day', 'sun evening', 'moon'], 3),
  ...hourly(TUNE.sky, named('sky'), 3),
  ...hourly(TUNE.shade, named('shadow'), 1),
];
export const fogKnobs = [
  { name: 'amount', min: 0, max: 1, step: 0.01, get: () => FX.mist, set: (v: number) => void (FX.mist = v) },
  ...hourly(MIST, HOURS, 1, 0.005),
  ...knobs(FOG, [
    ['height', 0.2, 30, 0.1],
    ['level', -5, 30, 0.1],
    ['reach', 10, 1000, 10],
    ['most', 0, 1, 0.01],
    ['start', 0, 500, 5],
    ['far', 0, 4, 0.05],
  ]),
];
/** how strong they are now, and where the light is in the picture */
const shaftK = shared(0),
  sunAt = shared(new T.Vector2());
const pShaft = pass(rH, (u) => {
  const to = sunAt.sub(u).toVar(),
    long = length(to.mul(vec2(vw.x.div(vw.y), 1))),
    n = SHAFT.taps.max(1).toVar(),
    by = to.div(n).toVar(),
    q = u.add(by.mul(ign(screenCoordinate.xy))).toVar(),
    eye = cm.element(3).xyz.toVar(),
    toward = normalize(U.sun).toVar(),
    s = float(0).toVar();
  Loop({ start: int(0), end: int(n), type: 'int', condition: '<' }, () => {
    const at = clamp(q, 0, 1).toVar(),
      ray = normalize(cm.mul(vec4(vp(at), 1)).xyz.sub(eye)),
      sky = ss(0.99995, 0.99999, depthAt(at)).mul(pow(max(dot(ray, toward), 0), SHAFT.halo)),
      inside = step(0, q.x).mul(step(q.x, 1)).mul(step(0, q.y)).mul(step(q.y, 1));
    s.addAssign(sky.mul(inside));
    q.addAssign(by);
  });
  // weaker further from the light
  const fall = max(long.div(SHAFT.span).oneMinus(), 0);
  return vec4(s.div(n).mul(fall), 0, 0, 1);
});

/**
 * Clouds that come in low when it rains or snows: heaps scattered over the land, each at a height of its own above what
 * lies under it (`LIE`), so that some hang about the hills and others over the tops. They drift with the wind. In front of
 * what one looks at from close by they are thin, so that the village is never lost in them.
 */
export const CLOUDS = {
  /** how thick they are, in all and per metre */
  amount: shared(1),
  dense: shared(0.18),
  /** metres over the land the lowest of them are, and how much further up others can be */
  low: shared(5),
  vary: shared(22),
  /** metres from the foot to the top of a large one */
  tall: shared(6),
  /** how much of the land lies under them, and how large they are, in metres */
  cover: shared(0.42),
  size: shared(48),
  /** how much of them is left in front of what one looks at from close by. From far away none are taken from. */
  front: shared(0.25),
  /** none further away than this. It is beyond the land: they go on in front of the sky, out to where it meets them. */
  far: shared(3000),
};
export const cloudKnobs = knobs(CLOUDS, [
  ['amount', 0, 3, 0.05],
  ['dense', 0.005, 0.3, 0.005],
  ['low', -5, 60, 1],
  ['vary', 0, 100, 1],
  ['tall', 2, 60, 1],
  ['cover', 0, 1, 0.01],
  ['size', 10, 200, 2],
  ['front', 0, 1, 0.01],
  ['far', 100, 5000, 50],
] as const);
/** how much of them there is now */
const cloudK = shared(0),
  cloudN = shared(8);
const drift = (p: Bit): Bit => p.add(vec2(U.t.mul(0.9), U.t.mul(0.35)));
/** How high up the foot of a cloud is that is over this place */
const foot = (p: Bit): Bit =>
  LIE.map
    .sample(p.div(LIE.size).add(0.5))
    .level(0)
    .r.add(CLOUDS.low)
    .add(ss(0.2, 0.8, vn(askew(drift(p), 1).div(CLOUDS.size.mul(4)))).mul(CLOUDS.vary));
/** How much of a cloud there is over a place, from 0 to 1 */
const heap = (p: Bit): Bit => {
  const q = drift(p).div(CLOUDS.size).toVar(),
    // pushed aside a little, so that they never stand in rows
    w = q.add(vec2(vn(q.mul(0.43).add(17)), vn(askew(q, 0.47).add(5))).mul(0.7)).toVar(),
    n = vn(w)
      .mul(0.5)
      .add(vn(askew(w, 2.3).add(U.t.mul(0.012))).mul(0.28))
      .add(vn(askew(w, 6.1).sub(U.t.mul(0.03))).mul(0.22)),
    // here there are many, and there hardly any
    edge = CLOUDS.cover
      .oneMinus()
      .mul(0.7)
      .add(0.17)
      .add(vn(askew(q, 0.21).add(40)).sub(0.5).mul(0.34));
  return ss(edge, edge.add(0.34), n);
};
/** From 0 to 1, another for each of the 4 by 4 points of a square, and the same in all squares */
const sixteenth = (): Bit => {
  const c = ivec2(screenCoordinate.xy).toVar(),
    bits = (k: number) => {
      const x = c.x.shiftRight(int(k)).bitAnd(int(1)),
        y = c.y.shiftRight(int(k)).bitAnd(int(1));
      return float(x.bitXor(y)).mul(2).add(float(y));
    };
  return bits(0).mul(4).add(bits(1)).add(0.5).div(16);
};
const pCloud = pass(rL, (u) => {
  const d = lin(u).toVar(),
    eye = cm.element(3).xyz.toVar(),
    v = vp(u, d),
    way = cm.mul(vec4(v, 1)).xyz.sub(eye).toVar(),
    size = length(way).toVar(),
    // nothing stands in their way where there is only sky
    long = select(d.greaterThan(1200), float(1e5), size).toVar(),
    ray = way.div(size).toVar(),
    // the part of the ray that is between their lowest and their highest
    ry = select(abs(ray.y).lessThan(1e-4), float(1e-4), ray.y).toVar(),
    t0 = LIE.lowest.add(CLOUDS.low).sub(eye.y).div(ry).toVar(),
    t1 = LIE.highest.add(CLOUDS.low).add(CLOUDS.vary).add(CLOUDS.tall).sub(eye.y).div(ry).toVar(),
    from = max(min(t0, t1), 0).toVar(),
    to = min(max(t0, t1), min(long, CLOUDS.far)).toVar(),
    light = float(0).toVar(),
    clear = float(1).toVar();
  If(to.greaterThan(from), () => {
    const jit = sixteenth().toVar(),
      side = U.sun.xz.mul(9).toVar(),
      thin = mix(CLOUDS.front, 1, ss(55, 120, U.near)).toVar(),
      was = from.toVar();
    Loop({ start: int(0), end: int(cloudN), type: 'int', condition: '<' }, ({ i }: Bit) => {
      // shorter steps close by
      // the steps begin elsewhere for each point, so that no edge between two of them is seen
      const next = mix(from, to, pow(min(float(i).add(jit).div(cloudN.sub(1)), 1), 1.4)).toVar(),
        s = mix(was, next, 0.5).toVar(),
        up = foot(eye.xz.add(ray.xz.mul(s))).toVar(),
        // they are low and wide: go to the middle of the part of the step that is at their height
        meet = () => {
          const a = clamp(up.sub(eye.y).div(ry), was, next),
            b = clamp(up.add(CLOUDS.tall).sub(eye.y).div(ry), was, next);
          return mix(a, b, 0.5);
        };
      s.assign(meet());
      up.assign(foot(eye.xz.add(ray.xz.mul(s))));
      s.assign(meet());
      const y0 = eye.y.add(ry.mul(was)).sub(up).toVar(),
        dy = ry.mul(next.sub(was)).toVar(),
        y1 = y0.add(select(abs(dy).lessThan(0.05), float(0.05), dy)).toVar();
      If(
        max(y0, y1)
          .greaterThan(-6)
          .and(min(y0, y1).lessThan(CLOUDS.tall.add(6))),
        () => {
          const p = eye.xz.add(ray.xz.mul(s)).toVar(),
            n = heap(p).toVar();
          If(n.greaterThan(0.004), () => {
            const top = CLOUDS.tall.mul(sqrt(n)).toVar(),
              soft = CLOUDS.tall.mul(CLOUDS.tall).mul(0.05),
              // How much of a cloud is below a height, soft at the foot and on top. What a step goes through is the difference
              // between its ends, so it comes to the same however the ray is divided.
              ramp = (y: Bit) => y.add(sqrt(y.mul(y).add(soft))).mul(0.5),
              below = (y: Bit) => ramp(y).sub(ramp(y.sub(top))),
              part = below(y1).sub(below(y0)).div(y1.sub(y0)),
              seen = mix(thin, 1, ss(U.near.mul(0.85), U.near.mul(1.3).add(35), s)).mul(
                // and one never looks out from inside of one
                ss(CLOUDS.far, CLOUDS.far.mul(0.4), s).mul(ss(15, 120, s)),
              ),
              pass = exp(n.mul(part).mul(seen).mul(cloudK).mul(CLOUDS.dense).mul(next.sub(was)).negate()).toVar(),
              // lit where there is less of it towards the light, and on top
              l = clamp(
                n
                  .sub(heap(p.add(side)))
                  .mul(0.7)
                  .add(0.4)
                  .add(ss(0.1, -0.5, ry).mul(n).mul(0.4)),
                0,
                1,
              );
            light.addAssign(l.mul(clear).mul(pass.oneMinus()));
            clear.mulAssign(pass);
          });
        },
      );
      was.assign(next);
    });
  });
  return vec4(light, clear.oneMinus(), d, 1);
});
/** The mean of 4 by 4 points has each of the sixteenths once, so nothing is left of them. What is further off or nearer is kept out. */
const pCalm = pass(rL2, (u) => {
  const all = ivec2(textureSize(texture(rL.texture))).toVar(),
    last = all.sub(1).toVar(),
    c = ivec2(clamp(u, 0, 0.99999).mul(vec2(all))).toVar(),
    d = textureLoad(rL.texture, c).b.toVar(),
    s = vec3(0).toVar();
  for (let y = -1; y <= 2; y++)
    for (let x = -1; x <= 2; x++) {
      const q = textureLoad(rL.texture, clamp(c.add(ivec2(x, y)), ivec2(0), last)).toVar();
      s.addAssign(vec3(q.rg, 1).mul(max(abs(q.b.sub(d)).div(d).mul(-3).add(1), 0.002)));
    }
  return vec4(s.xy.div(s.z), d, 1);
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
    const B = float(1).div(FOG.height).toVar(),
      dy = o.y.sub(w.y).toVar(),
      over = (y: Bit) => exp(max(y.sub(FOG.level), 0).mul(B).negate()),
      high = over(o.y).toVar(),
      m = select(abs(dy).lessThan(0.05), high, over(w.y).sub(high).div(dy.mul(B)))
        .mul(min(length(w.sub(o)), FOG.reach))
        .mul(
          vn(w.xz.mul(0.11).add(vec2(t.mul(0.05), 0)))
            .mul(1.1)
            .add(0.45),
        )
        .mul(mist)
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
    const air = max(0, d.sub(FOG.start).sub(U.fog.x.sub(350).mul(0.85))).toVar(),
      left = exp(air.negate().mul(vec3(0.0011, 0.0017, 0.0027).mul(FOG.far))).toVar(),
      veil = mix(
        mix(hor, top, 0.6)
          .mul(0.95)
          .add(sunC.mul(pow(sn, 4)).mul(0.22)),
        hor,
        ss(350, 900, air),
      );
    c.assign(c.mul(left).add(veil.mul(left.oneMinus())));
    c.assign(
      mix(c, hor.mul(1.05).add(sunC.mul(pow(sn, 5).mul(0.5).add(0.06))), min(FOG.most, exp(m.negate()).oneMinus())),
    );
  });
  If(cloudK.greaterThan(0), () => {
    // the places around it that are as far off, so that nothing near gets a rim of cloud
    const s = vec3(0).toVar();
    for (const [x, y] of [
      [-1.5, -0.5],
      [0.5, -1.5],
      [1.5, 0.5],
      [-0.5, 1.5],
      [0, 0],
    ] as const) {
      const q = see(rL2, u.add(vec2(x, y).mul(px).mul(4))).toVar();
      s.addAssign(vec3(q.rg, 1).mul(max(abs(q.b.sub(d)).div(d).mul(-6).add(1), 0.002)));
    }
    s.divAssign(s.z);
    // painted in what light there is: the sky's from all around, and the sun's or the moon's from its side
    const white = mix(hor, vec3(dot(hor, vec3(0.21, 0.72, 0.07))), 0.35).toVar(),
      shady = white.mul(0.72),
      bright = white
        .mul(1.3)
        .add(sunC.mul(0.16))
        .add(mix(0.05, 0.012, ng));
    c.assign(
      c
        .mul(s.y.oneMinus())
        .add(shady.mul(s.y.sub(s.x).max(0)))
        .add(bright.mul(s.x)),
    );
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
/** the finished picture, before its edges are smoothed */
const rF = rt({ type: T.UnsignedByteType });
const grain = (): Bit =>
  ign(screenCoordinate.xy.add(U.t.mul(60).mod(64).mul(5.6)))
    .sub(0.5)
    .mul(0.018);
export const edgeKnobs = [
  {
    // it shows once the page has opened again
    name: '4 samples 0-1',
    min: 0,
    max: 1,
    step: 1,
    get: () => Number(four),
    set: (to: number) => localStorage.setItem(FOUR, String(to)),
  },
  ...knobs(EDGES, [
    ['soft', 0, 1, 0.05],
    ['least', 0.02, 0.4, 0.01],
  ] as const),
];
/** The picture with its colours, as it is seen */
const drawLast = (u: Bit) => {
  const g = (q: Bit) => {
      const a = see(rC, q).toVar(),
        b = see(rD, q).toVar();
      return select(dof.lessThan(0.01), a.rgb, mix(a.rgb, b.rgb, ss(0.6, 2.2, max(abs(a.a), b.a))));
    },
    { ink, night: ng } = U,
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
  return e;
};
const pLast = four
  ? pass(null, (u) => vec4(drawLast(u).add(grain()), 1))
  : pass(rF, (u) => {
      const e = drawLast(u);
      return vec4(e, dot(e, vec3(0.3, 0.59, 0.11)));
    });
const pEdges = pass(null, (u) => vec4(smoothed(rF.texture, u, px).rgb.add(grain()), 1));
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
  if (!four) z(rF, 1);
  z(rC, 1);
  z(rA, 2);
  z(rA2, 2);
  z(rD, 2);
  z(rH, 4);
  z(rL, 4);
  z(rL2, 4);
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
/** how much of the shade in corners there is now */
let shade = fine.shade,
  /** how much of the low clouds has come */
  cloudy = 0;
export function draw(dt: number) {
  const t = Math.tan((cam.fov * Math.PI) / 360);
  vw.value.set(t * cam.aspect, t);
  // a drawing has little lens to it: less blur, haze and glow the more ink there is
  const k = (U.ink.value = FX.ink);
  balance();
  // it fades when the device turns out to be too slow for it, instead of being gone at once
  shade += T.MathUtils.clamp(fine.shade - shade, -dt, dt);
  ao.value = FX.ao * (1 - 0.1 * k) * shade;
  dof.value = Math.min(1, FX.dof * (1 - 0.35 * k) * (1 + 0.6 * opening.close));
  bloom.value = FX.glow * (1 - 0.55 * k);
  mist.value = FX.mist * (1 - 0.6 * k) * byHour(MIST);
  lens.value = FX.lens * (1 - k);
  line.value = FX.line;
  cm.value.copy(cam.matrixWorld);
  ease.value = 1 - Math.exp(-dt * 5);
  R3.setRenderTarget(rS);
  R3.render(scene, cam);
  turn = 1 - turn;
  pFocus[turn]!();
  near.value = focus[turn]!.texture;
  if (ao.value > 0.01) {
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
  // and only while it is in the picture, or just outside
  if (Math.max(Math.abs(ahead.x), Math.abs(ahead.y)) > 1.5) shaftK.value = 0;
  if (shaftK.value > 0.002) pShaft();
  else shaftK.value = 0;
  // they gather with the rain, and are the last of it to go
  const thick = U.rain.value > 0 ? 0.45 + 0.55 * U.rain.value : 0;
  cloudy += T.MathUtils.clamp(thick - cloudy, -dt / 30, dt / 9);
  cloudK.value = cloudy * (CLOUDS.amount.value as number);
  if (cloudK.value > 0.002) {
    cloudN.value = fine.clouds;
    pCloud();
    pCalm();
  } else cloudK.value = 0;
  pAir();
  if (FX.dof > 0.01) pDof();
  if (FX.glow > 0.01) for (const p of [...pDown, ...pUp]) p();
  pLast();
  if (!four) pEdges();
}

const painting = new T.RenderTarget(touch ? 768 : 1024, touch ? 768 : 1024, { depthBuffer: false }),
  pGrass = pass(painting, (u) => {
    const p = u.sub(0.5).mul(TILE).add(U.gc).toVar();
    return vec4(sqrt(grassC(p)), fb(p.mul(1.3)));
  });
/** All land: a quarter of a metre to the pixel on a tablet, which is about what one is on the screen where it is used */
let wide: T.RenderTarget | undefined;
/** Paint the grass colours around the camera once, so each frame only has to look them up. */
export function paintGrass() {
  if (!wide) {
    wide = new T.RenderTarget(touch ? 2048 : 4096, touch ? 2048 : 4096, { depthBuffer: false });
    pass(wide, (u) => {
      const p = u.sub(0.5).mul(S).toVar();
      return vec4(sqrt(grassC(p)), fb(p.mul(1.3)));
    })();
    U.Gw.value = wide.texture;
  }
  pGrass();
  R3.setRenderTarget(null);
  U.G.value = painting.texture;
}
