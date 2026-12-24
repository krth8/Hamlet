import { view } from '../view';
import { groundAt } from '../core/grid';
import { crestAt } from '../render/rocks';
import { clamp, mix, ss } from '../core/math';
import { aimAt, eyeOf } from '../film/rig';
import { NEAR } from '../core/wild';
import { sizePost } from '../render/post';
import { R3, cam } from '../render/stage';
/** `ct` is where the camera is going, `cs` where it is now. Close up it settles at eye height. */
export const cs = { x: 0, z: 1, yaw: 0.55, pit: 0.62, d: 46 },
  ct = { ...cs };

/** A 28 mm lens, measured from corner to corner: a little wide, and the same lens when a phone is turned on its side */
const LENS = Math.hypot(36, 24) / 2 / 28;
export function fit() {
  const w = view.w,
    h = view.h;
  R3.setSize(w, h, false);
  cam.aspect = w / h;
  cam.fov = (Math.atan(LENS / Math.hypot(1, cam.aspect)) * 360) / Math.PI;
  cam.updateProjectionMatrix();
  sizePost();
}
addEventListener('resize', fit);

/** Height of what is looked at. While filming it does not follow every bump in the ground. */
let high = 0;
/** `held`: something else moves the camera now, and this is how quickly it goes up and down with the ground */
export function camera(dt: number, held = 0) {
  const k = 1 - Math.exp(-dt * 11);
  if (!held) for (const q of Object.keys(cs) as (keyof typeof cs)[]) cs[q] += (ct[q] - cs[q]) * k;
  const y = held ? mix(high, aimAt(cs), 1 - Math.exp(-dt * held)) : aimAt(cs);
  high = y;
  cam.position.set(...eyeOf(cs, y));
  cam.position.y = Math.max(
    cam.position.y,
    Math.max(0, groundAt(cam.position.x, cam.position.z), crestAt(cam.position.x, cam.position.z)) + 0.7,
  );
  cam.lookAt(cs.x, y, cs.z);
  cam.updateMatrixWorld();
}

/** How far the camera may travel: as far as the middle ring of the landscape, where the ground still has detail */
const REACH = NEAR * 2.8,
  FAR = 420;
export const lim = () => {
  ct.d = clamp(ct.d, 3.5, FAR);
  // from far away, look down enough to see over the mountains
  ct.pit = clamp(ct.pit, mix(0.02, 0.35, ss(80, 260, ct.d)), 1.45);
  ct.x = clamp(ct.x, -REACH, REACH);
  ct.z = clamp(ct.z, -REACH, REACH);
};

export function pan(dx: number, dy: number) {
  const k = (ct.d * 2 * Math.tan((cam.fov * Math.PI) / 360)) / view.h,
    s = Math.sin(ct.yaw),
    c = Math.cos(ct.yaw);
  dy /= Math.max(0.35, Math.sin(ct.pit));
  ct.x -= (dx * c + dy * s) * k;
  ct.z -= (-dx * s + dy * c) * k;
  lim();
}
