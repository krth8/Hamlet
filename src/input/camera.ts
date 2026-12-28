import { view } from '../view';
import { groundAt } from '../core/grid';
import { crestAt, hummockAt } from '../render/rocks';
import { rise, swell } from './lift';
import { clamp, mix, ss } from '../core/math';
import { aimAt, eyeOf, headAt } from '../film/rig';
import { hover, nearby, settle } from './pivot';
import { building } from './hand';
import { NEAR } from '../core/wild';
import { sizePost } from '../render/post';
import { R3, cam } from '../render/stage';
/** `ct` is where the camera is going, `cs` where it is now, and `y` how high up it is that they look at. */
export const cs = { x: 0, y: 0, z: 1, yaw: 0.55, pit: 0.62, d: 46 },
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

/** The land as it is looked at: not every bump of it, and less the further away */
function top(x: number, z: number) {
  const r = clamp(ct.d * 0.05, 0.4, 3);
  let y = 0;
  for (const [u, v] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] as const) y += Math.max(0, groundAt(x + u, z + v)) / 5; // prettier-ignore
  return y + headAt(ct.d);
}
/** How far away the player chose to be, and what the camera made of that by itself */
let want = ct.d,
  made = ct.d,
  /** how far over the land it looks, which is under its top where that is the side of a cliff */
  over = 0,
  /** something that was chosen is looked at from its own height, until one goes somewhere else */
  pin: { x: number; z: number } | null = null,
  /** the land is not followed while it is being pulled up */
  worked = false,
  /** where it was left the last time, and how it was turned */
  put = { ...ct };
function left() {
  made = ct.d;
  put = { ...ct };
  over = ct.y - top(ct.x, ct.z);
}
/** After it was moved by hand */
function land(mx: number, mz: number) {
  const gone = Math.hypot(mx, mz);
  want *= ct.d / made;
  hover(ct, mx, mz, top);
  // little by little on the way it is as far off as the player chose
  ct.d += (want - ct.d) * (1 - Math.exp((-1.5 * gone) / want));
  left();
}
/** Every frame, for what else moves it than a hand: closer in, another village, or land that was changed */
function follow() {
  if (building()) return void (worked = true);
  if (pin && (pin.x !== ct.x || pin.z !== ct.z)) pin = null;
  const still = ct.x === put.x && ct.z === put.z,
    turned = ct.yaw !== put.yaw || ct.pit !== put.pit || ct.d !== put.d;
  if (!pin) {
    if (!still) over = 0;
    if (worked || (still && turned && Math.abs(over) > 1)) {
      want *= ct.d / made;
      made = ct.d;
      if (settle(ct, want, top, FAR)) {
        // from far away that is how far off it is from now on, so that it does not creep back while one moves about
        want = mix(ct.d, want, nearby(want));
        left();
      } else if (worked) over = 0;
    }
    ct.y = top(ct.x, ct.z) + over;
  }
  put = { ...ct };
  worked = false;
}
/** Look at this, so high up, with it so far from the middle of the screen */
export function lookAt(x: number, y: number, z: number, dx = 0, dy = 0) {
  Object.assign(ct, { x, y, z });
  shift(dx, dy);
  want = made = ct.d;
  pin = { x: ct.x, z: ct.z };
}

/** Height of what is looked at. While filming it does not follow every bump in the ground. */
let high = 0,
  filmed = false,
  /** how far it has been lifted over what is in the way */
  lift = 0,
  was = [0, 0];
/** `held`: something else moves the camera now, and this is how quickly it goes up and down with the ground */
export function camera(dt: number, held = 0) {
  const k = 1 - Math.exp(-dt * 11);
  follow();
  // it goes on from where the film left it
  if (filmed) cs.y = high;
  filmed = held > 0;
  if (!held) for (const q of Object.keys(cs) as (keyof typeof cs)[]) cs[q] += (ct[q] - cs[q]) * k;
  // it is not to jump with every bump, unless it is somewhere else altogether
  const far = Math.hypot(cs.x - was[0]!, cs.z - was[1]!) > 40,
    y = held ? (far ? aimAt(cs) : mix(high, aimAt(cs), 1 - Math.exp(-dt * held))) : far ? ct.y : cs.y;
  cs.y = high = y;
  was = [cs.x, cs.z];
  cam.position.set(...eyeOf(cs, y));
  const { x, y: up, z } = cam.position,
    low = Math.max(0, swell(groundAt, x, z));
  lift = rise(lift, up, hummockAt(x, z, low) + 0.7, far ? 1 : dt, held ? 0.3 : 1.6);
  // whatever happens it never looks out from inside of something
  cam.position.y = Math.max(up + lift, Math.max(0, groundAt(x, z), crestAt(x, z)) + 0.3);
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

/** Drag the land along with a finger */
export function pan(dx: number, dy: number) {
  if (!dx && !dy) return;
  const { x, z } = ct;
  shift(dx, dy);
  land(ct.x - x, ct.z - z);
  lim();
}
function shift(dx: number, dy: number) {
  const k = (ct.d * 2 * Math.tan((cam.fov * Math.PI) / 360)) / view.h,
    s = Math.sin(ct.yaw),
    c = Math.cos(ct.yaw);
  dy /= Math.max(0.35, Math.sin(ct.pit));
  ct.x -= (dx * c + dy * s) * k;
  ct.z -= (-dx * s + dy * c) * k;
  lim();
}
