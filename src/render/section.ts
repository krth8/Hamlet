import * as T from 'three/webgpu';
import type { House } from '../core/types';
import { st } from '../core/village';
import { plans } from '../generators/build';
import { ghosts, section, sidesBy } from '../generators/section';
import { body } from '../generators/plan';
import { FH } from '../generators/style';
import { run } from '../state';
import { U, scene } from './stage';

/** Look into a house, or close the one that is open */
export function openHouse(h: House | null, yaw = 0) {
  if (section.h === h) return;
  Object.assign(section, { h, since: U.t.value, sides: h ? sidesBy(yaw, h) : [] });
  section.front = section.sides[0] ?? 0;
  run.dirty = true;
  run.shadow = 1;
}
export const opened = () => section.h;

/** What was taken off is still there as a breath of ink: the edges of its larger parts, and a hint of its walls */
const MOST = 900,
  EDGES = [0, 1, 1, 3, 3, 2, 2, 0, 4, 5, 5, 7, 7, 6, 6, 4, 0, 4, 1, 5, 2, 6, 3, 7],
  at = new T.BufferAttribute(new Float32Array(MOST * 24 * 3), 3),
  lines = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicNodeMaterial({ color: '#4a3526', transparent: true, opacity: 0, depthWrite: false, fog: false }),
  );
lines.geometry.setAttribute('position', at);
lines.frustumCulled = lines.visible = false;
lines.renderOrder = 5;
scene.add(lines);
let drawn: T.Matrix4[] | null = null,
  shown = 0;
const V = new T.Vector3();
function trace() {
  drawn = ghosts;
  let n = 0;
  for (const m of ghosts.slice(0, MOST))
    for (const c of EDGES) {
      V.set((c & 1) - 0.5, ((c >> 1) & 1) - 0.5, (c >> 2) - 0.5).applyMatrix4(m);
      at.setXYZ(n++, V.x, V.y, V.z);
    }
  lines.geometry.setDrawRange(0, n);
  at.needsUpdate = true;
}

/** Turn the cut towards the camera, and light the rooms */
export function stepSection(yaw: number, dt: number) {
  let h = section.h;
  if (h && !st.houses.includes(h)) {
    // undone or torn down
    openHouse(null);
    h = null;
  }
  shown = Math.min(1, Math.max(0, shown + (h ? dt : -dt) * 2.5));
  if (h) {
    const sides = sidesBy(yaw, h),
      p = plans.get(h.s);
    if (sides.join() !== section.sides.join()) {
      section.sides = sides;
      run.dirty = true;
      run.shadow = Math.max(run.shadow, 0.3);
    }
    if (p) {
      const b = body(h, p);
      U.in0.value.set(b.x, b.y + 0.03, b.z, b.a);
      U.in1.value.set(p.w / 2 + 0.2, p.n * FH + p.rise, p.d / 2 + 0.2, 0);
    }
  }
  U.in1.value.w = shown * (U.night.value * 0.35 + 0.72);
  if (drawn !== ghosts) trace();
  lines.visible = !!h && shown > 0;
  lines.material.opacity = shown * 0.17;
}
