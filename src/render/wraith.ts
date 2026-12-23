import * as T from 'three/webgpu';
import type { PartName } from '../generators/parts';
import { dim, wraith } from '../input/wraith';
import { floorAt } from '../world/roads';
import { scene } from './stage';

const MOST = 1500,
  RED = '#c93a2b',
  GREEN = '#6fae3f',
  STEPS = 64;
const shell = new T.MeshBasicNodeMaterial({ color: RED, transparent: true, opacity: 0, fog: false }),
  inked = new T.LineBasicNodeMaterial({
    color: '#7d1d14',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  }),
  way = new T.LineBasicNodeMaterial({ color: GREEN, transparent: true, opacity: 0, depthTest: false, fog: false });
const ROUND = new Set<PartName>(['trunk', 'cyl', 'drum', 'leaf', 'bud', 'wheel']),
  POINTED = new Set<PartName>(['cone', 'spire', 'straw']);
const solid = (g: T.BufferGeometry) => {
    const m = new T.InstancedMesh(g, shell, MOST);
    m.count = 0;
    m.frustumCulled = m.visible = false;
    m.renderOrder = 6;
    scene.add(m);
    return m;
  },
  shapes = [
    solid(new T.BoxGeometry(1, 1, 1)),
    solid(new T.CylinderGeometry(0.5, 0.5, 1, 8)),
    solid(new T.ConeGeometry(0.5, 1, 8)),
  ];
const EDGES = [0, 1, 1, 3, 3, 2, 2, 0, 4, 5, 5, 7, 7, 6, 6, 4, 0, 4, 1, 5, 2, 6, 3, 7],
  corners = new T.BufferAttribute(new Float32Array(MOST * 24 * 3), 3),
  edges = new T.LineSegments(new T.BufferGeometry().setAttribute('position', corners), inked),
  around = new T.BufferAttribute(new Float32Array((STEPS + 1) * 3), 3),
  // three lines close together, to be seen from afar
  marks = [0, 0.09, 0.18].map((up) => {
    const l = new T.Line(new T.BufferGeometry().setAttribute('position', around), way);
    l.position.y = up;
    return l;
  });
for (const l of [edges, ...marks]) {
  l.frustumCulled = l.visible = false;
  l.renderOrder = 8;
  scene.add(l);
}
const V = new T.Vector3();
let drawn = 0;
function trace() {
  const w = wraith!;
  drawn = w.n;
  let n = 0;
  for (const m of shapes) m.count = 0;
  for (const [t, at] of w.parts.slice(0, MOST)) {
    const m = shapes[ROUND.has(t) ? 1 : POINTED.has(t) ? 2 : 0]!;
    m.setMatrixAt(m.count++, at);
    if (m !== shapes[0]) continue;
    for (const c of EDGES) {
      V.set((c & 1) - 0.5, ((c >> 1) & 1) - 0.5, (c >> 2) - 0.5).applyMatrix4(at);
      corners.setXYZ(n++, V.x, V.y, V.z);
    }
  }
  for (const m of shapes) m.instanceMatrix.needsUpdate = true;
  edges.geometry.setDrawRange(0, n);
  corners.needsUpdate = true;
  const p = w.there;
  if (!p) return;
  for (let i = 0; i <= STEPS; i++) {
    const u = (i / STEPS) * (p.length - 1),
      k = Math.min(p.length - 2, Math.floor(u)),
      x = p[k]![0] + (p[k + 1]![0] - p[k]![0]) * (u - k),
      z = p[k]![1] + (p[k + 1]![1] - p[k]![1]) * (u - k);
    around.setXYZ(i, x, floorAt(x, z) + 0.12, z);
  }
  around.needsUpdate = true;
}
/** Every frame: show what cannot be where it is held */
export function drawWraith(time: number) {
  const much = dim();
  if (wraith && wraith.n !== drawn) trace();
  const seen = !!wraith && much > 0,
    beat = 0.5 + 0.5 * Math.sin(time * 5);
  for (const m of shapes) m.visible = seen && m.count > 0;
  edges.visible = seen;
  for (const l of marks) l.visible = seen && !!wraith?.there;
  shell.opacity = much * (0.42 + 0.1 * beat);
  inked.opacity = much * 0.5;
  way.opacity = much * (0.55 + 0.45 * beat);
}
