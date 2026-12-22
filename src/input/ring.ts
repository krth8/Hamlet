import * as T from 'three/webgpu';
import { H, samp } from '../core/grid';
import type { House } from '../core/types';
import { world } from '../generators/plan';
import { scene } from '../render/stage';

const STEPS = 72;
const pos = new T.BufferAttribute(new Float32Array((STEPS + 1) * 3), 3);
const geometry = new T.BufferGeometry().setAttribute('position', pos);
/** Brush outline that follows the ground */
export const ring = new T.Line(
  geometry,
  new T.LineBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.9, depthTest: false, fog: false }),
);
ring.frustumCulled = false;
ring.renderOrder = 9;
ring.visible = false;
scene.add(ring);

const outlinePos = new T.BufferAttribute(new Float32Array((STEPS + 1) * 3), 3);
/** The footprint of the chosen house */
export const outline = new T.Line(new T.BufferGeometry().setAttribute('position', outlinePos), ring.material);
outline.frustumCulled = false;
outline.renderOrder = 9;
outline.visible = false;
scene.add(outline);
export function showOutline(h: House | null) {
  outline.visible = !!h;
  if (!h) return;
  const w = h.w / 2 + 0.45,
    d = h.d / 2 + 0.45,
    r = (h.r ?? 0) + 0.45;
  for (let i = 0; i <= STEPS; i++) {
    const a = (i / STEPS) * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      // a rounded box
      k = h.r ? r : Math.min(w / Math.abs(c || 1e-6), d / Math.abs(s || 1e-6)),
      u = h.r ? c * k : Math.max(-w, Math.min(w, c * k)),
      v = h.r ? s * k : Math.max(-d, Math.min(d, s * k)),
      [x, z] = world(h, u, v);
    outlinePos.setXYZ(i, x, Math.max(0, samp(H, x, z)) + 0.1, z);
  }
  outlinePos.needsUpdate = true;
}

export function showRing(x: number, z: number, radius: number) {
  ring.visible = radius > 0;
  for (let i = 0; i <= STEPS; i++) {
    const a = (i / STEPS) * Math.PI * 2,
      px = x + Math.cos(a) * radius,
      pz = z + Math.sin(a) * radius;
    pos.setXYZ(i, px, Math.max(0, samp(H, px, pz)) + 0.08, pz);
  }
  pos.needsUpdate = true;
}
