import * as T from 'three';
import { H, samp } from '../core/grid';
import { scene } from '../render/stage';

const STEPS = 72;
const pos = new T.BufferAttribute(new Float32Array(STEPS * 3), 3);
const geometry = new T.BufferGeometry().setAttribute('position', pos);
/** Brush outline that follows the ground */
export const ring = new T.LineLoop(
  geometry,
  new T.LineBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.9, depthTest: false, fog: false }),
);
ring.frustumCulled = false;
ring.renderOrder = 9;
ring.visible = false;
scene.add(ring);

export function showRing(x: number, z: number, radius: number) {
  ring.visible = radius > 0;
  for (let i = 0; i < STEPS; i++) {
    const a = (i / STEPS) * Math.PI * 2,
      px = x + Math.cos(a) * radius,
      pz = z + Math.sin(a) * radius;
    pos.setXYZ(i, px, Math.max(0, samp(H, px, pz)) + 0.08, pz);
  }
  pos.needsUpdate = true;
}
