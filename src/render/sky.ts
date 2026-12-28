import * as T from 'three/webgpu';
import { vn } from './glsl';
import { touch } from '../state';
import { U, scene } from './stage';
import {
  type Bit,
  Fn,
  If,
  dot,
  float,
  max,
  mix,
  modelViewProjection,
  normalize,
  positionGeometry,
  pow,
  smoothstep,
  ss,
  vec2,
  vec3,
  vec4,
} from './tsl';

/** Noise in layers, from 0 to 1: `o` of them, each twice as fine and half as strong */
const fbm = (p: Bit, o: number): Bit => {
  const s = float(0).toVar(),
    q = vec2(p).toVar();
  let w = 0.5,
    all = 0;
  for (let i = 0; i < o; i++) {
    s.addAssign(vn(q).mul(w));
    all += w;
    w *= 0.5;
    q.assign(q.mul(2.03).add(vec2(1.7, 9.2)));
  }
  return s.div(all);
};
/** how many layers the clouds have: fewer on tablets and phones */
const LAYERS = touch ? 4 : 5;

/**
 * Painted clouds on a layer high over the land, seen in perspective, so they need no angle round the horizon and have
 * no seam. Washes of white with a lit side towards the sun or moon, a little more pigment at the edges, and greyer
 * where they are thick.
 */
const clouds = (n: Bit, p: Bit, h: Bit, ng: Bit): Bit => {
  const c = n.xz
      .div(n.y.add(0.12))
      .mul(1.6)
      .add(vec2(U.t.mul(0.01), U.t.mul(0.004)))
      .toVar(),
    fade = ss(0.015, 0.14, n.y).toVar();
  If(fade.greaterThan(0), () => {
    const warp = vec2(fbm(c.mul(0.6), 3), fbm(c.mul(0.6).add(5.2), 3)).mul(1.2),
      at = c.mul(0.9).add(warp).toVar(),
      dens = fbm(at, LAYERS).toVar(),
      // clear patches between the heaps
      cover = mix(0.6, 0.47, vn(c.mul(0.12).add(3))).toVar(),
      shape = ss(cover, cover.add(0.05), dens).mul(fade).toVar();
    If(shape.greaterThan(0), () => {
      const to = normalize(U.sun.xz.add(vec2(1e-4, 0))),
        // the side that faces the light: going towards it, the cloud thins
        lit = dens
          .sub(fbm(at.add(to.mul(0.22)), LAYERS - 1))
          .mul(4)
          .add(0.5)
          .clamp(0, 1),
        thick = ss(cover.add(0.04), cover.add(0.28), dens),
        rim = ss(cover, cover.add(0.02), dens).sub(ss(cover.add(0.03), cover.add(0.1), dens)),
        white = mix(vec3(1, 0.965, 0.89), h.mul(1.05), ng.mul(0.75)).add(U.sunC.mul(0.1)),
        grey = mix(mix(h, vec3(0.68, 0.68, 0.79), 0.5).mul(0.9), h.mul(0.8), ng.mul(0.5)),
        near = pow(max(dot(n, U.sun), 0), 10),
        cl = mix(grey, white, lit.mul(thick.mul(-0.45).add(1)))
          .mul(rim.mul(-0.13).add(1))
          // bright edges where the light is right behind
          .add(U.sunC.mul(near.mul(thick.oneMinus()).mul(0.55)));
      p.assign(mix(p, cl, shape.mul(0.95)));
    });
  });
  return p;
};

/** The drawn sky, around the horizon `d` (x and z, of length 1) and up at `n.y` */
const paint = (n: Bit, h: Bit, t: Bit, ng: Bit, day: Bit): Bit => {
  const d = normalize(n.xz.add(vec2(0, 1e-5))).toVar(),
    p = mix(h, vec3(1, 0.93, 0.76), day.mul(0.35)).toVar();
  p.assign(mix(p, mix(t, vec3(0.55, 0.75, 0.82), day.mul(0.35)), ss(0.04, 0.42, n.y)));
  // the sun or the moon itself, behind the clouds
  p.assign(
    mix(
      p,
      mix(vec3(1.35, 1.2, 0.95), vec3(0.95, 0.97, 1.05), ng),
      ss(0.99955, 0.9998, dot(n, U.sun)).mul(ss(-0.03, 0.02, U.sun.y)),
    ),
  );
  clouds(n, p, h, ng);
  // layers of distant hills: noise along a circle, so it goes round with no seam
  for (let i = 0; i < 4; i++) {
    const z = vn(d.mul(3 + i * 2.2).add(vec2(i * 11, i * 5)))
        .mul(0.7)
        .add(vn(d.mul(9 + i * 5).add(vec2(i * 5, 30 + i))).mul(0.3)),
      y = z
        .mul(0.05 - 0.006 * i)
        .add(0.062 - 0.0165 * i)
        .toVar(),
      // they have the season and the light that the land in front of them has
      own = mix(
        mix(vec3(0.42, 0.56, 0.62), mix(vec3(0.36, 0.46, 0.17), vec3(0.5, 0.35, 0.14), U.fall.mul(0.6)), i / 3),
        vec3(0.8, 0.86, 0.96),
        U.snow.mul(0.85),
      ),
      g = mix(own.mul(U.land).mul(ng.mul(-0.6).add(1)), h, 0.55 - 0.13 * i)
        .mul(
          vn(d.mul(60).add(vec2(n.y.mul(190), 0)))
            .mul(0.14)
            .add(0.93),
        )
        .toVar();
    // the land fades into the haze before it ends, so their feet stand in it and only the tops are clear of it
    g.assign(mix(g, h, ss(0.05, -0.008, n.y).mul(0.92)));
    p.assign(mix(p, g, smoothstep(y.sub(0.0012), y.add(0.0012), n.y).oneMinus()));
  }
  return p;
};
/** Gradient sky. In the drawn style it also gets painted clouds and layers of distant hills. */
const look = Fn(() => {
  const n = normalize(positionGeometry).toVar(),
    { hor: h, top: t, night: ng } = U,
    day = ng.oneMinus(),
    k = mix(h, t, ss(0, 0.55, n.y)).toVar();
  k.addAssign(
    U.sunC
      .mul(pow(max(dot(n, U.sun), 1e-4), 24))
      .mul(U.ink.mul(-0.6).add(1))
      .mul(0.35),
  );
  If(U.ink.greaterThan(0.01), () => {
    k.assign(mix(k, paint(n, h, t, ng, day), U.ink));
  });
  return vec4(k, 1);
});
/** As far off as can be, so all else is in front of it */
const behind = Fn(() => {
  const p = modelViewProjection.toVar();
  return vec4(p.xy, p.w.mul(0.999999), p.w);
});
const m = new T.NodeMaterial();
Object.assign(m, {
  side: T.BackSide,
  depthWrite: false,
  fog: false,
  lights: false,
  fragmentNode: look(),
  vertexNode: behind(),
});
const sky = new T.Mesh(new T.SphereGeometry(1300, 32, 24), m);
sky.frustumCulled = false;
// last of all that hides what is behind it, so it is only worked out where it is seen
sky.renderOrder = 0.9;
sky.onBeforeRender = (_r, _s, camera) => {
  sky.position.copy(camera.position).setY(0);
  sky.updateMatrixWorld();
};
scene.add(sky);
