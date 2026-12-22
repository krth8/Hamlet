import * as T from 'three';
import { TILES, middle } from '../core/grid';
import { hash, noise, rng } from '../core/math';
import { rocksOf } from '../core/rocks';
import { touch } from '../state';
import { NOISE } from './glsl';
import { patch } from './patch';
import { cam, scene } from './stage';

/** A boulder with a few sides knocked flat */
function boulder(seed: number, detail: number) {
  const g = new T.IcosahedronGeometry(0.5, detail),
    p = g.attributes.position as T.BufferAttribute,
    r = rng(seed),
    v = new T.Vector3(),
    cuts = Array.from({ length: 7 }, () => new T.Vector3(r() - 0.5, r() * 0.9 - 0.3, r() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(0.92 + 0.35 * noise(v.x * 4 + seed * 9, v.z * 4 + v.y * 5));
    for (const [k, c] of cuts.entries()) {
      const over = v.dot(c) - 0.3 - 0.09 * hash(k, seed);
      if (over > 0) v.addScaledVector(c, -over);
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // facets, but soft ones
  const n = g.attributes.normal as T.BufferAttribute,
    w = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    w.fromBufferAttribute(n, i).addScaledVector(v, 0.7).normalize();
    n.setXYZ(i, w.x, w.y, w.z);
  }
  return g;
}
const near = boulder(3, 1),
  far = boulder(3, 0);
const material = patch(
  new T.MeshLambertMaterial(),
  (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP,vU;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvP=(instanceMatrix*vec4(transformed,1.)).xyz;vU=normalize(mat3(instanceMatrix)*objectNormal);',
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP,vU;\n' + NOISE)
      .replace(
        '#include <color_fragment>',
        `float q=vn(vP.xz*1.7+vP.y),band=vn(vec2(vP.y*3.4+q*1.4,(vP.x+vP.z)*.4));
  vec3 rock=mix(vec3(.27,.25,.225),vec3(.53,.49,.42),band*.55+q*.35);
  // moss and grass settle on top, and snow high up
  float top=smoothstep(.62,.86,normalize(vU).y+(q-.5)*.35);
  rock=mix(rock,sqrt(grassC(vP.xz))*sqrt(grassC(vP.xz))*1.05,top*.8*smoothstep(44.,24.,vP.y));
  rock=mix(rock,vec3(.86,.89,.93),smoothstep(.35,.6,normalize(vU).y+(q-.5)*.3)*smoothstep(40.,50.,vP.y));
  diffuseColor.rgb=rock;gloss*=1.-top;
#include <color_fragment>`,
      );
  },
  [0.12, 16],
);

const fields: (T.InstancedMesh | undefined)[] = Array(TILES),
  stale = new Set<number>(),
  REACH = touch ? 130 : 190,
  DETAIL = touch ? 35 : 60;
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
  let m = fields[t];
  if (!m || m.instanceMatrix.count < list.length) {
    if (m) {
      scene.remove(m);
      m.dispose();
    }
    m = fields[t] = new T.InstancedMesh(far, material, Math.ceil(list.length * 1.4) + 24);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  list.forEach((k, i) => {
    const a = hash(i, t),
      b = hash(t, i + 9);
    // leans out from the slope, half buried
    V.set(Math.sin(k.fall), 0, Math.cos(k.fall)).multiplyScalar(Math.min(k.slope, 1.5) * 0.6);
    L.setFromUnitVectors(UP, V.add(UP).normalize());
    Q.setFromEuler(E.set((a - 0.5) * 0.5, a * 40, (b - 0.5) * 0.5)).premultiply(L);
    Z.set(k.size * (1 + b * 0.5), k.size * (0.75 + a * 0.55), k.size * (0.85 + b * 0.3));
    m.setMatrixAt(i, M.compose(V.set(k.x, k.y + k.size * 0.08, k.z), Q, Z));
    m.setColorAt(i, tint.setRGB(1 + (a - 0.5) * 0.12, 1, 1 - (a - 0.5) * 0.12).multiplyScalar(0.88 + b * 0.3));
  });
  m.count = list.length;
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  if (list.length) m.computeBoundingSphere();
}
/** The ground in these tiles changed. Those already in view are redone at once. */
export function tendRocks(changed: Iterable<number>) {
  for (const t of changed)
    if (fields[t]?.visible) lay(t);
    else stale.add(t);
}
/** Show the rocks around the camera. Tiles are worked out as they come near, at most one a frame. */
export function detailRocks() {
  let next = -1,
    best = REACH;
  for (let t = 0; t < TILES; t++) {
    const [x, z] = middle(t),
      d = Math.hypot(Math.hypot(x - cam.position.x, z - cam.position.z) * 0.9, cam.position.y * 0.6) - 28,
      m = fields[t];
    if (d < best && (!m || stale.has(t))) {
      best = d;
      next = t;
    }
    if (!m) continue;
    m.visible = d < REACH && m.count > 0;
    m.geometry = d < DETAIL ? near : far;
  }
  if (next < 0) return;
  lay(next);
  stale.delete(next);
}
