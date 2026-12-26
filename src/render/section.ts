import * as T from 'three/webgpu';
import type { Fun, House } from '../core/types';
import { built } from '../core/castle';
import { st } from '../core/village';
import { plans } from '../generators/build';
import { body } from '../generators/plan';
import { boundOf, hasRooms } from '../generators/rooms';
import { ghosts, section, sidesBy } from '../generators/section';
import { FH } from '../generators/style';
import { run } from '../state';
import { U, scene } from './stage';

/** Look into a house, or close the one that is open */
export function openHouse(h: House | null, yaw = 0) {
  if (section.h !== h || section.f) open(h, null, yaw);
}
/** The same for a place with rooms. What has none stays as it is. */
export function openPlace(f: Fun, yaw: number) {
  if (section.f !== f && hasRooms(f)) open(null, f, yaw);
}
function open(h: House | null, f: Fun | null, yaw: number) {
  const it = h ?? f;
  Object.assign(section, { h, f, yaw, since: U.t.value, sides: it ? sidesBy(yaw, it, false) : [] });
  section.front = section.sides[0] ?? 0;
  run.dirty = true;
  run.shadow = 1;
}
export const opened = () => section.h ?? section.f ?? null;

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
  // undone or torn down
  if ((section.h && !built().includes(section.h)) || (section.f && !st.fun.includes(section.f))) openHouse(null);
  const { h, f } = section,
    it = h ?? (f && hasRooms(f) ? f : null);
  shown = Math.min(1, Math.max(0, shown + (it ? dt : -dt) * 2.5));
  if (it) {
    const sides = sidesBy(yaw, it, true),
      p = h && plans.get(h.s);
    if (sides.join() !== section.sides.join()) {
      section.sides = sides;
      run.dirty = true;
      run.shadow = Math.max(run.shadow, 0.3);
    }
    if (f) {
      const b = boundOf(f);
      U.in0.value.set(b.x, b.y + 0.03, b.z, b.a);
      U.in1.value.set(b.w / 2 + 0.2, b.high, b.d / 2 + 0.2, 0);
    }
    if (h && p) {
      const b = body(h, p);
      U.in0.value.set(b.x, b.y + 0.03, b.z, b.a);
      U.in1.value.set(p.w / 2 + 0.2, p.n * FH + p.rise, p.d / 2 + 0.2, 0);
    }
  }
  U.in1.value.w = shown * (U.night.value * 0.35 + 0.72);
  if (drawn !== ghosts) trace();
  lines.visible = !!it && shown > 0;
  lines.material.opacity = shown * 0.17;
}
