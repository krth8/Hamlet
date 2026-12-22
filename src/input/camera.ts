import { H, groundAt, samp } from '../core/grid';
import { clamp, mix, ss } from '../core/math';
import { sizePost } from '../render/post';
import { R3, cam } from '../render/stage';
/** `ct` is where the camera is going, `cs` where it is now. Close up it settles at eye height. */
export const cs = { x: 0, z: 1, yaw: 0.55, pit: 0.62, d: 46 },
  ct = { ...cs };

export function fit() {
  const w = innerWidth,
    h = innerHeight;
  R3.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  sizePost();
}
addEventListener('resize', fit);

export function camera(dt: number) {
  const k = 1 - Math.exp(-dt * 11);
  for (const q of Object.keys(cs) as (keyof typeof cs)[]) cs[q] += (ct[q] - cs[q]) * k;
  const near = 1 - ss(10, 26, cs.d),
    y = Math.max(0, samp(H, cs.x, cs.z)) * mix(0.6, 1, near) + 1.3 * near,
    c = Math.cos(cs.pit);
  cam.position.set(cs.x + Math.sin(cs.yaw) * c * cs.d, y + Math.sin(cs.pit) * cs.d, cs.z + Math.cos(cs.yaw) * c * cs.d);
  cam.position.y = Math.max(cam.position.y, Math.max(0, groundAt(cam.position.x, cam.position.z)) + 0.7);
  cam.lookAt(cs.x, y, cs.z);
  cam.updateMatrixWorld();
}

export const lim = () => {
  ct.pit = clamp(ct.pit, 0.02, 1.45);
  ct.d = clamp(ct.d, 3.5, 95);
  ct.x = clamp(ct.x, -24, 24);
  ct.z = clamp(ct.z, -24, 24);
};

export function pan(dx: number, dy: number) {
  const k = (ct.d * 2 * Math.tan((cam.fov * Math.PI) / 360)) / innerHeight,
    s = Math.sin(ct.yaw),
    c = Math.cos(ct.yaw);
  dy /= Math.max(0.35, Math.sin(ct.pit));
  ct.x -= (dx * c + dy * s) * k;
  ct.z -= (-dx * s + dy * c) * k;
  lim();
}
