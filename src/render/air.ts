import * as T from 'three/webgpu';
import { H, samp } from '../core/grid';
import { hash } from '../core/math';
import { fire, fires } from '../core/fun';
import { falls } from '../core/terrain';
import { plans } from '../generators/build';
import { world } from '../generators/plan';
import { st } from '../core/village';
import { U, scene } from './stage';
import {
  type Bit,
  Fn,
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cos,
  float,
  fract,
  instanceIndex,
  length,
  mix,
  positionGeometry,
  pow,
  sin,
  ss,
  step,
  varyingProperty,
  vec3,
  vec4,
} from './tsl';
/** Soft round spots that always face the camera. `size` is in metres. */
export function spots(
  n: number,
  extra: Record<string, number>,
  corner: (at: Bit) => { at: Bit; size: Bit; pass: Bit },
  color: (pass: Bit, uv: Bit) => Bit,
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
        pass: ss(0, 0.12, a).mul(a.oneMinus()).mul(a.oneMinus()).mul(0.42),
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
for (const p of [smoke, flies, spray]) {
  seeds(p.rest.aS!);
  p.mesh.renderOrder = 3;
}

export function air() {
  const a = smoke.at;
  let n = 0;
  for (const h of st.houses) {
    const top = plans.get(h.s)?.chimney;
    if (!top || n >= 60) continue;
    const [x, z] = world(h, top[0], top[1]);
    for (let i = 0; i < PUFF; i++) a.setXYZ(n * PUFF + i, x, h.y + top[2] + 0.45, z);
    n++;
  }
  for (const f of fires()) {
    if (n >= 60) break;
    const [x, y, z] = fire(f);
    for (let i = 0; i < PUFF; i++) a.setXYZ(n * PUFF + i, x, y + 0.55, z);
    n++;
  }
  smoke.geometry.instanceCount = n * PUFF;
  smoke.mesh.visible = n > 0;
  a.needsUpdate = true;
  const most = Math.min(24, falls.length);
  for (let k = 0; k < most * DROPS; k++) {
    const w = falls[Math.floor(k / DROPS)]!;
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
