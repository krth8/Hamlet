import * as T from 'three/webgpu';
import { TILES, middle, tilesNear } from '../core/grid';
import { around, mark } from '../core/marks';
import { hash, noise, rng, ss as ramp } from '../core/math';
import { type Rock, rocksOf } from '../core/rocks';
import { fine, whenFine } from '../quality';
import { touch } from '../state';
import { grassC, vn } from './glsl';
import { Flocks } from './herd';
import { gloss, patch } from './patch';
import { cam, gpu, scene } from './stage';
import {
  mix,
  normalGeometry,
  normalWorldGeometry,
  place,
  positionGeometry,
  positionWorld,
  spot,
  shared,
  ss,
  vec2,
  vec3,
} from './tsl';

/** A boulder hewn flat on many sides */
function boulder(seed: number, detail: number) {
  const g = new T.IcosahedronGeometry(0.5, detail),
    p = g.attributes.position as T.BufferAttribute,
    r = rng(seed),
    v = new T.Vector3(),
    cuts = Array.from({ length: 9 }, () => new T.Vector3(r() - 0.5, r() * 0.9 - 0.3, r() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(0.92 + 0.4 * noise(v.x * 4 + seed * 9, v.z * 4 + v.y * 5));
    for (const [k, c] of cuts.entries()) {
      const over = v.dot(c) - 0.25 - 0.1 * hash(k, seed);
      if (over > 0) v.addScaledVector(c, -over);
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // every side is a flat one
  g.computeVertexNormals();
  return g;
}
const near = boulder(3, 1),
  far = boulder(3, 0);
const material = patch({
  tinted: true,
  at: () => place(positionGeometry, spot(), normalGeometry),
  gloss: [0.12, 16],
  color() {
    const p = positionWorld,
      up = normalWorldGeometry.y,
      q = vn(p.xz.mul(1.7).add(p.y)).toVar(),
      wob = q.sub(0.5),
      // thin layers up close, and broad ones that a whole mountainside shares
      band = vn(vec2(p.y.mul(3.4).add(q.mul(1.4)), p.x.add(p.z).mul(0.4)))
        .mul(0.6)
        .add(vn(vec2(p.y.mul(0.55).add(q.mul(0.5)), p.x.sub(p.z).mul(0.06))).mul(0.4)),
      // moss and grass settle on top, and snow high up
      top = ss(0.62, 0.86, up.add(wob.mul(0.35))).toVar(),
      rock = mix(vec3(0.27, 0.25, 0.225), vec3(0.53, 0.49, 0.42), band.mul(0.55).add(q.mul(0.35)));
    gloss.mulAssign(top.oneMinus());
    return mix(
      mix(rock, grassC(p.xz).mul(1.05), top.mul(0.8).mul(ss(44, 24, p.y))),
      vec3(0.86, 0.89, 0.93),
      ss(0.35, 0.6, up.add(wob.mul(0.3))).mul(ss(40, 50, p.y)),
    );
  },
});

const fields: (T.InstancedMesh | undefined)[] = Array(TILES),
  stale = new Set<number>(),
  REACH = touch ? 230 : 290,
  detail = shared(1);
whenFine(() => (detail.value = fine.rocks));
/** With all of them in one herd, the GPU chooses what to show */
const all = gpu ? new Flocks(touch ? 30000 : 60000, { material, near, simple: far, far: detail, shadow: true }) : null,
  laid = new Set<number>();
const M = new T.Matrix4(),
  Q = new T.Quaternion(),
  L = new T.Quaternion(),
  E = new T.Euler(),
  V = new T.Vector3(),
  Z = new T.Vector3(),
  UP = new T.Vector3(0, 1, 0),
  tint = new T.Color();
function lay(t: number) {
  const list = rocksOf(t);
  let m = fields[t],
    to = all?.make(t, list.length);
  if (!to && (!m || m.instanceMatrix.count < list.length)) {
    if (m) {
      scene.remove(m);
      m.dispose();
    }
    m = fields[t] = new T.InstancedMesh(far, material, Math.ceil(list.length * 1.4) + 24);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  to ??= m!.instanceMatrix.array as Float32Array;
  list.forEach((k, i) => {
    const a = hash(i, t),
      b = hash(t, i + 9);
    // leans out from the slope, half buried
    V.set(Math.sin(k.fall), 0, Math.cos(k.fall)).multiplyScalar(Math.min(k.slope, k.size > 2.5 ? 0.8 : 1.5) * 0.6);
    L.setFromUnitVectors(UP, V.add(UP).normalize());
    Q.setFromEuler(E.set((a - 0.5) * 0.5, a * 40, (b - 0.5) * 0.5)).premultiply(L);
    Z.set(k.size * (1 + b * 0.5), k.size * (0.75 + a * 0.55), k.size * (0.85 + b * 0.3));
    if ((i + 1) * 16 > to.length) return;
    // in a wall they sit deep, so that none hang in the air
    const deep = k.size * 0.32 * ramp(0.9, 2.5, k.slope);
    V.set(k.x - Math.sin(k.fall) * deep, k.y + k.size * 0.08, k.z - Math.cos(k.fall) * deep);
    M.compose(V, Q, Z);
    mark(to, i, M, tint.setRGB(1 + (a - 0.5) * 0.12, 1, 1 - (a - 0.5) * 0.12).multiplyScalar(0.88 + b * 0.3));
  });
  laid.add(t);
  crags.set(
    t,
    list.filter((k) => k.size > 2.5),
  );
  if (all) return all.done(t);
  if (!m) return;
  m.count = list.length;
  m.instanceMatrix.needsUpdate = true;
  m.boundingSphere = around(to, list.length, 0.75, m.boundingSphere ?? new T.Sphere());
}
/** The great ones in each tile that is laid out */
const crags = new Map<number, Rock[]>();
/** How high the top of a great rock stands at a place, for the camera to stay out of it */
export function crestAt(x: number, z: number): number {
  let top = -Infinity;
  tilesNear(x, z, 12, (t) => {
    for (const k of crags.get(t) ?? []) {
      const d = Math.hypot(k.x - x, k.z - z) / (k.size * 0.8);
      if (d < 1) top = Math.max(top, k.y + k.size * 0.75 * Math.sqrt(1 - d * d));
    }
  });
  return top;
}
/** The same as something to glide over: it begins well before the rock, and has no edge. `y` is the ground there. */
export function hummockAt(x: number, z: number, y: number): number {
  let top = y;
  tilesNear(x, z, 26, (t) => {
    for (const k of crags.get(t) ?? []) {
      const high = k.y + k.size * 0.75 - y,
        d = Math.hypot(k.x - x, k.z - z) / (k.size * 0.8);
      if (d < 2.6 && high > 0) top = Math.max(top, y + high * ramp(2.6, 0, d));
    }
  });
  return top;
}
/** The ground in these tiles changed. Those already in view are redone at once. */
export function tendRocks(changed: Iterable<number>) {
  for (const t of changed)
    if (all ? laid.has(t) : fields[t]?.visible) lay(t);
    else stale.add(t);
}
/** None of them lie where they did */
export function forgetRocks() {
  fields.forEach((m, t) => {
    if (m) m.count = 0;
    stale.add(t);
  });
  all?.clear();
  laid.clear();
  crags.clear();
}
/** Show the rocks around the camera. Tiles are worked out as they come near, at most one a frame. */
export function detailRocks() {
  let next = -1,
    best = REACH;
  for (let t = 0; t < TILES; t++) {
    const [x, z] = middle(t),
      d = Math.hypot(Math.hypot(x - cam.position.x, z - cam.position.z) * 0.9, cam.position.y * 0.6) - 28,
      m = fields[t];
    if (d < best && (!laid.has(t) || stale.has(t))) {
      best = d;
      next = t;
    }
    if (!m) continue;
    m.visible = d < REACH && m.count > 0;
    m.geometry = d < fine.rocks ? near : far;
  }
  if (next < 0) return;
  lay(next);
  stale.delete(next);
}
