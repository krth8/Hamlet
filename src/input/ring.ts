import * as T from 'three/webgpu';
import { isAloft } from '../core/castle';
import { H, samp } from '../core/grid';
import type { House, Pt } from '../core/types';
import { world } from '../generators/plan';
import { floorAt } from '../world/roads';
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

/** the most points a line can be drawn with: a long road is as round as a short one */
const MOST = 1600;
const outlinePos = new T.BufferAttribute(new Float32Array(MOST * 3), 3);
/** The footprint of the chosen house */
export const outline = new T.Line(new T.BufferGeometry().setAttribute('position', outlinePos), ring.material);
outline.frustumCulled = false;
outline.renderOrder = 9;
outline.visible = false;
scene.add(outline);
export function showOutline(h: House | null) {
  outline.visible = !!h;
  if (!h) return;
  const up = isAloft(h),
    w = h.w / 2 + 0.45,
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
    // up in the air it goes around its floor
    outlinePos.setXYZ(i, x, up ? h.y + 0.05 : Math.max(0, samp(H, x, z)) + 0.1, z);
  }
  outline.geometry.setDrawRange(0, STEPS + 1);
  outlinePos.needsUpdate = true;
}

/** The place on a castle that something new would grow out of */
const patch = new T.Mesh(
  new T.PlaneGeometry(1, 1),
  new T.MeshBasicMaterial({
    color: 0xf0a63a,
    transparent: true,
    opacity: 0.6,
    side: T.DoubleSide,
    depthWrite: false,
    fog: false,
  }),
);
patch.renderOrder = 8;
patch.visible = false;
scene.add(patch);
export function showPatch(
  p: { x: number; y: number; z: number; a: number; w: number; h: number; flat: boolean } | null,
) {
  patch.visible = !!p;
  if (!p) return;
  patch.position.set(p.x, p.y, p.z);
  patch.rotation.set(p.flat ? -Math.PI / 2 : 0, p.a, 0, 'YXZ');
  patch.scale.set(p.w, p.h, 1);
}

/** A line along or around something else that is chosen */
export function showMark(p: Pt[] | null) {
  outline.visible = !!p;
  if (!p?.length) return;
  const steps = Math.min(MOST - 1, Math.max(STEPS, (p.length - 1) * 2));
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps) * (p.length - 1),
      k = Math.min(p.length - 2, Math.floor(u)),
      [a, b] = [p[Math.max(0, k)]!, p[Math.max(0, k) + 1] ?? p[0]!],
      x = a[0] + (b[0] - a[0]) * (u - k),
      z = a[1] + (b[1] - a[1]) * (u - k);
    outlinePos.setXYZ(i, x, floorAt(x, z) + 0.12, z);
  }
  outline.geometry.setDrawRange(0, steps + 1);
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
