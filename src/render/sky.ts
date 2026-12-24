import * as T from 'three/webgpu';
import { h21, vn } from './glsl';
import { U, scene } from './stage';
import {
  type Bit,
  Fn,
  If,
  abs,
  atan,
  dot,
  floor,
  float,
  length,
  max,
  mix,
  normalize,
  positionGeometry,
  pow,
  sign,
  smoothstep,
  ss,
  step,
  vec2,
  vec3,
  vec4,
} from './tsl';

/** Round heaps of cloud, in three sizes */
const puff = Fn(([p]: Bit[]) => {
  const a = float(0).toVar(),
    lump = vn(p.mul(0.7).add(3)).mul(0.55).toVar();
  for (let i = 0; i < 3; i++) {
    const q = p
        .mul(2 ** i)
        .add(i * 7)
        .toVar(),
      g = floor(q).toVar();
    for (let y = -1; y < 2; y++)
      for (let x = -1; x < 2; x++) {
        const e = g.add(vec2(x, y)).toVar(),
          o = vec2(h21(e), h21(e.add(9)))
            .mul(0.7)
            .add(0.15),
          d = length(q.sub(e).sub(o)).toVar();
        a.assign(
          max(
            a,
            d
              .div(h21(e.add(4)).mul(0.4).add(0.55))
              .oneMinus()
              .div(1 + i * 0.7)
              .add(lump.mul(step(d, 1))),
          ),
        );
      }
  }
  return a;
});
/** The drawn sky around the horizon at `az`, from -π to π, and up at `n.y` */
const paint = (az: Bit, n: Bit, h: Bit, t: Bit, ng: Bit, day: Bit): Bit => {
  const p = mix(h, vec3(1, 0.93, 0.76), day.mul(0.35)).toVar();
  p.assign(mix(p, mix(t, vec3(0.55, 0.75, 0.82), day.mul(0.35)), ss(0.04, 0.42, n.y)));
  const q = vec2(az.mul(3.1).add(U.t.mul(0.004)), n.y.mul(7.5)).toVar(),
    band = ss(0.04, 0.13, n.y)
      .mul(ss(0.6, 0.34, n.y))
      .mul(ss(0.2, 0.48, vn(vec2(az.mul(1.6).add(2), n.y.mul(3)))))
      .toVar();
  If(band.greaterThan(0), () => {
    const a = puff(q).mul(band).toVar(),
      b = puff(q.add(vec2(-0.1, 0.22))).mul(band),
      cl = mix(
        mix(h, vec3(0.78, 0.74, 0.8), 0.4).mul(0.92),
        mix(vec3(1, 0.96, 0.86), h, ng.mul(0.8)),
        ss(-0.1, 0.16, a.sub(b).add(0.03)),
      );
    p.assign(mix(p, cl, ss(0.34, 0.385, a).mul(0.93)));
  });
  for (let i = 0; i < 4; i++) {
    const z = vn(vec2(az.mul(3 + i * 2.2).add(i * 11), i))
        .mul(0.7)
        .add(vn(vec2(az.mul(9 + i * 5).add(i * 5), i)).mul(0.3)),
      y = z
        .mul(0.05 - 0.006 * i)
        .add(0.062 - 0.0165 * i)
        .toVar(),
      g = mix(mix(vec3(0.42, 0.56, 0.62), vec3(0.36, 0.46, 0.17), i / 3), h, 0.55 - 0.13 * i)
        .mul(mix(1, 0.45, ng.mul(ng)))
        .mul(
          vn(vec2(az.mul(60), n.y.mul(190)))
            .mul(0.14)
            .add(0.93),
        );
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
    // the noise does not go round, so where -π meets π both sides are blended, or a seam shows
    const az = atan(n.x, n.z).toVar(),
      w = ss(Math.PI - 0.35, Math.PI, abs(az)).mul(0.5),
      p = paint(az, n, h, t, ng, day).toVar();
    If(w.greaterThan(0), () => {
      p.assign(mix(p, paint(az.sub(sign(az).mul(Math.PI * 2)), n, h, t, ng, day), w));
    });
    k.assign(mix(k, p, U.ink));
  });
  return vec4(k, 1);
});
const m = new T.NodeMaterial();
Object.assign(m, { side: T.BackSide, depthWrite: false, fog: false, lights: false, fragmentNode: look() });
const sky = new T.Mesh(new T.SphereGeometry(1300, 32, 24), m);
sky.frustumCulled = false;
sky.renderOrder = -1;
sky.onBeforeRender = (_r, _s, camera) => {
  sky.position.copy(camera.position).setY(0);
  sky.updateMatrixWorld();
};
scene.add(sky);
