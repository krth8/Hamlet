import * as T from 'three/webgpu';
import { H, samp } from '../core/grid';
import { clamp, hash } from '../core/math';
import { fire, fires, from } from '../core/fun';
import { FOUNTAIN, tradeOf } from '../core/trades';
import { falls } from '../core/terrain';
import { plans } from '../generators/build';
import { dark } from '../generators/fittings';
import { body, world } from '../generators/plan';
import { st } from '../core/village';
import { glow } from '../life/lights';
import { touch } from '../state';
import { roofsChanged } from './snow';
import { U, scene } from './stage';
import {
  type Bit,
  Fn,
  abs,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cos,
  cross,
  float,
  fract,
  instanceIndex,
  length,
  mix,
  normalize,
  positionGeometry,
  pow,
  shared,
  sin,
  ss,
  step,
  varyingProperty,
  vec2,
  vec3,
  vec4,
} from './tsl';
/**
 * Soft round spots that always face the camera. `size` is in metres. With `way` they are streaks, and lie that way in the
 * land instead of straight up on the screen.
 */
export function spots(
  n: number,
  extra: Record<string, number>,
  corner: (at: Bit) => { at: Bit; size: Bit; pass: Bit },
  color: (pass: Bit, uv: Bit) => Bit,
  way?: T.Vector3,
) {
  const g = Object.assign(new T.InstancedBufferGeometry(), { instanceCount: n }),
    add = (name: string, size: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(n * size), size);
      g.setAttribute(name, a);
      return a;
    };
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  const at = add('aAt', 3),
    rest = Object.fromEntries(Object.entries(extra).map(([k, size]) => [k, add(k, size)])),
    m = new T.NodeMaterial(),
    pass: Bit = varyingProperty('float', 'vPass');
  Object.assign(m, { transparent: true, depthWrite: false, fog: false, lights: false });
  m.vertexNode = Fn(() => {
    const c = corner(attribute('aAt', 'vec3'));
    pass.assign(c.pass);
    const v = cameraViewMatrix.mul(vec4(c.at, 1)).toVar();
    if (way) {
      const long = cameraViewMatrix.mul(vec4(way.x, way.y, way.z, 0)).xyz.toVar(),
        wide = normalize(cross(v.xyz, long)),
        by = positionGeometry.xy.mul(c.size).mul(0.5).toVar();
      return cameraProjectionMatrix.mul(vec4(v.xyz.add(wide.mul(by.x)).add(long.mul(by.y)), 1));
    }
    return cameraProjectionMatrix.mul(vec4(v.xy.add(positionGeometry.xy.mul(c.size).mul(0.5)), v.zw));
  })();
  m.fragmentNode = Fn(() => color(pass, positionGeometry.xy))();
  const mesh = new T.Mesh(g, m);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh, geometry: g, at, rest };
}
const seeds = (a: T.BufferAttribute) => {
  for (let i = 0; i < a.count; i++) a.setX(i, hash(i, 7));
};
/** How far away a fire is seen. Its smoke is gone before that. */
export const FIRES = 400;
const PUFF = 16,
  smoke = spots(
    60 * PUFF,
    { aS: 1 },
    (p) => {
      const s = attribute('aS', 'float'),
        a = fract(
          U.t
            .mul(0.11)
            .add(s)
            .add(float(instanceIndex.mod(16)).div(16)),
        ).toVar();
      return {
        at: p.add(
          vec3(
            a
              .mul(a)
              .mul(1.5)
              .add(
                sin(a.mul(9).add(s.mul(30)))
                  .mul(a)
                  .mul(0.18),
              ),
            a.mul(2.6),
            a.mul(a).mul(0.6),
          ),
        ),
        size: a.mul(1.25).add(0.3),
        pass: ss(0, 0.12, a)
          .mul(a.oneMinus())
          .mul(a.oneMinus())
          .mul(0.42)
          .mul(ss(FIRES - 20, FIRES - 120, length(p.sub(cameraPosition)))),
      };
    },
    (a, q) =>
      vec4(
        mix(U.hor, vec3(0.9), 0.35)
          .mul(mix(0.95, 0.5, U.night.mul(U.night)))
          .add(U.sunC.mul(0.1)),
        a.mul(ss(1, 0.1, length(q))),
      ),
  ),
  flies = spots(
    70,
    { aS: 1 },
    (p) => {
      const s = attribute('aS', 'float'),
        t = U.t;
      return {
        at: p.add(
          vec3(sin(t.mul(0.5).add(s.mul(40))), sin(t.mul(0.8).add(s.mul(90))).mul(0.4), cos(t.mul(0.4).add(s.mul(70)))),
        ),
        // out of sight by day
        size: step(0.5, U.night).mul(0.16),
        pass: ss(0.5, 1, U.night).mul(
          pow(
            sin(t.mul(2).add(s.mul(200)))
              .mul(0.5)
              .add(0.5)
              .max(1e-4),
            3,
          ),
        ),
      };
    },
    (a, q) => vec4(3.2, 2.6, 0.7, a.mul(ss(1, 0, length(q)))),
  );
/** Mist where a waterfall lands */
const DROPS = 26,
  spray = spots(
    24 * DROPS,
    { aS: 1, aF: 4 },
    (p) => {
      const s = attribute('aS', 'float'),
        // width, height, and the way it goes
        f = attribute('aF', 'vec4'),
        a = fract(U.t.mul(0.55).add(s)).toVar(),
        side = fract(s.mul(17)).sub(0.5).mul(f.x).mul(2.2),
        out = a.mul(fract(s.mul(31)).mul(1.1).add(0.3));
      return {
        at: p.add(
          vec3(
            f.w.mul(side).add(f.z.mul(out)),
            sin(a.mul(3.1))
              .mul(fract(s.mul(53)).mul(0.5).add(0.25))
              .mul(f.y),
            f.z.negate().mul(side).add(f.w.mul(out)),
          ),
        ),
        size: a.mul(0.9).add(0.35).mul(f.y),
        pass: ss(0, 0.15, a).mul(a.oneMinus()).mul(0.4),
      };
    },
    (a, q) =>
      vec4(mix(vec3(0.9, 0.95, 0.95), vec3(0.13, 0.22, 0.36), U.night.mul(U.night)), a.mul(ss(1, 0.1, length(q)))),
  );
/** Snow that falls around where the camera looks, over more land and in larger flakes from further out */
const sky = shared(new T.Vector3()),
  flakes = spots(
    touch ? 260 : 480,
    { aS: 1 },
    (p) => {
      const s = attribute('aS', 'float'),
        wide = sky.z.mul(1.3).toVar(),
        t = U.t.mul(fract(s.mul(23)).mul(0.5).add(0.75)).toVar(),
        // each keeps its place over the land while the camera moves
        q = p.xz.add(vec2(t.mul(0.035).add(sin(t.mul(0.9).add(s.mul(60))).mul(0.012)), t.mul(0.012))).toVar();
      q.assign(fract(q.sub(sky.xy.div(wide))).sub(0.5));
      const fall = fract(p.y.sub(t.mul(0.09))).toVar();
      return {
        at: vec3(q.x.mul(wide).add(sky.x), fall.mul(wide.mul(0.45)), q.y.mul(wide).add(sky.y)),
        size: sky.z.mul(fract(s.mul(41)).mul(0.0045).add(0.0035)),
        pass: ss(0, 0.1, fall)
          .mul(ss(1, 0.85, fall))
          .mul(ss(0.5, 0.35, length(q)))
          .mul(U.snow)
          // the more it snows the more of them there are
          .mul(ss(s.sub(0.15), s, U.rain))
          .mul(0.85),
      };
    },
    (a, q) =>
      vec4(mix(vec3(0.97, 0.98, 1), vec3(0.45, 0.55, 0.8), U.night.mul(U.night)), a.mul(ss(1, 0.35, length(q)))),
  );
/** Leaves on the wind in the same way, a few at a time and now and then */
const leaves = spots(
  touch ? 40 : 70,
  { aS: 1 },
  (p) => {
    const s = attribute('aS', 'float'),
      wide = sky.z.mul(1.2).toVar(),
      t = U.t.mul(fract(s.mul(23)).mul(0.4).add(0.8)).toVar(),
      q = p.xz.add(vec2(t.mul(0.05).add(sin(t.mul(1.7).add(s.mul(60))).mul(0.02)), t.mul(0.02))).toVar();
    q.assign(fract(q.sub(sky.xy.div(wide))).sub(0.5));
    const fall = fract(p.y.sub(t.mul(0.045))).toVar(),
      // turning over as they come down
      flat = abs(sin(t.mul(3.1).add(s.mul(90))))
        .mul(0.75)
        .add(0.25);
    return {
      at: vec3(q.x.mul(wide).add(sky.x), fall.mul(wide.mul(0.3)), q.y.mul(wide).add(sky.y)),
      size: vec2(1, flat)
        .mul(sky.z)
        .mul(fract(s.mul(41)).mul(0.003).add(0.0065)),
      pass: ss(0, 0.1, fall)
        .mul(ss(1, 0.85, fall))
        .mul(ss(0.5, 0.35, length(q)))
        .mul(ss(0.6, 1, U.fall)),
    };
  },
  (a, q) =>
    vec4(
      mix(vec3(0.86, 0.55, 0.16), vec3(0.2, 0.19, 0.3), U.night.mul(U.night)),
      a.mul(ss(1, 0.7, length(vec2(q.x, q.y.mul(1.3))))),
    ),
);
for (let i = 0; i < leaves.at.count; i++) leaves.at.setXYZ(i, hash(i, 23), hash(i, 24), hash(i, 25));
/** Rain in the same way, only straight down, in streaks, and in a hurry */
const streaks = spots(
  touch ? 380 : 700,
  { aS: 1 },
  (p) => {
    const s = attribute('aS', 'float'),
      wide = sky.z.mul(1.25).toVar(),
      t = U.t.mul(fract(s.mul(23)).mul(0.25).add(0.95)).toVar(),
      fall = fract(p.y.sub(t.mul(float(26).div(wide.add(10))))).toVar(),
      // blown a little to the side on the way
      q = p.xz.add(vec2(fall.mul(-0.05), 0)).toVar();
    q.assign(fract(q.sub(sky.xy.div(wide))).sub(0.5));
    return {
      at: vec3(q.x.mul(wide).add(sky.x), fall.mul(wide.mul(0.5)), q.y.mul(wide).add(sky.y)),
      size: vec2(0.0019, fract(s.mul(41)).mul(0.028).add(0.032)).mul(sky.z),
      pass: ss(0, 0.06, fall)
        .mul(ss(0.5, 0.35, length(q)))
        // the heavier it rains the more of them there are
        .mul(ss(s.sub(0.15), s, U.rain))
        .mul(U.snow.oneMinus())
        .mul(0.34),
    };
  },
  (a, q) =>
    vec4(
      mix(vec3(0.86, 0.92, 0.95), vec3(0.3, 0.4, 0.62), U.night.mul(U.night)),
      a.mul(ss(1, 0.2, abs(q.x))).mul(ss(1, 0.1, abs(q.y))),
    ),
  // the way they are blown while they fall
  new T.Vector3(-0.1, 1, 0).normalize(),
);
for (let i = 0; i < streaks.at.count; i++) streaks.at.setXYZ(i, hash(i, 13), hash(i, 14), hash(i, 15));
for (let i = 0; i < flakes.at.count; i++) flakes.at.setXYZ(i, hash(i, 3), hash(i, 4), hash(i, 5));
export function fallout(x: number, z: number, dist: number) {
  flakes.mesh.visible = U.snow.value * U.rain.value > 0;
  streaks.mesh.visible = U.rain.value > 0 && U.snow.value < 1;
  leaves.mesh.visible = U.fall.value > 0.6;
  sky.value.set(x, z, clamp(dist, 14, 120));
}
for (const p of [smoke, flies, spray, flakes, streaks, leaves]) {
  seeds(p.rest.aS!);
  p.mesh.renderOrder = 3;
}

export function air() {
  roofsChanged();
  const a = smoke.at;
  let n = 0;
  for (const h of st.houses) {
    const p = plans.get(h.s),
      top = p?.chimney;
    if (!top || dark.has(h.s) || n >= 60) continue;
    const [x, z] = world(body(h, p!), top[0], top[1]);
    for (let i = 0; i < PUFF; i++) a.setXYZ(n * PUFF + i, x, h.y + top[2] + 0.45, z);
    n++;
  }
  for (const f of fires()) {
    if (n >= 60) break;
    const [x, y, z] = fire(f);
    for (let i = 0; i < PUFF; i++) a.setXYZ(n * PUFF + i, x, y + 0.55, z);
    n++;
  }
  for (const f of glow().filter((l) => l.fire)) {
    if (n >= 60) break;
    const [x, y, z] = f.at();
    for (let i = 0; i < PUFF; i++) a.setXYZ(n * PUFF + i, x, y + 1.3, z);
    n++;
  }
  for (const f of st.fun)
    for (const [u, y, v] of tradeOf(f)?.smoke ?? []) {
      if (n >= 60) break;
      const [x, z] = from(f, u, v),
        foot = samp(H, f.x, f.z);
      for (let i = 0; i < PUFF; i++) a.setXYZ(n * PUFF + i, x, foot + y, z);
      n++;
    }
  smoke.geometry.instanceCount = n * PUFF;
  smoke.mesh.visible = n > 0;
  a.needsUpdate = true;
  const all = [
    ...st.fun
      .filter((f) => f.k === FOUNTAIN)
      .map((f) => ({ x: f.x, y: samp(H, f.x, f.z) + 0.55, z: f.z, drop: 0.2, wide: 0.5, a: 0 })),
    ...falls,
  ];
  const most = Math.min(24, all.length);
  for (let k = 0; k < most * DROPS; k++) {
    const w = all[Math.floor(k / DROPS)]!;
    spray.at.setXYZ(k, w.x, w.y + 0.1, w.z);
    spray.rest.aF!.setXYZW(k, w.wide, Math.min(1.8, 0.55 + w.drop * 0.25), Math.sin(w.a), Math.cos(w.a));
  }
  spray.geometry.instanceCount = most * DROPS;
  spray.mesh.visible = most > 0;
  spray.at.needsUpdate = spray.rest.aF!.needsUpdate = true;
  const f = flies.at;
  for (let i = 0; i < 70; i++) {
    const x = U.gc.value.x + (hash(i, 1) - 0.5) * 34,
      z = U.gc.value.y + (hash(i, 2) - 0.5) * 34;
    f.setXYZ(i, x, Math.max(0, samp(H, x, z)) + 0.9, z);
  }
  f.needsUpdate = true;
}
