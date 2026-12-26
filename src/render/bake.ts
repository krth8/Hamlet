import * as T from 'three/webgpu';
import { groundAt } from '../core/grid';
import { touch } from '../state';
import { landAt } from './glsl';
import { pickFor } from './herd';
import { R3, scene } from './stage';
import {
  type Bit,
  Fn,
  If,
  clamp,
  float,
  floor,
  ivec2,
  max,
  min,
  mix,
  normalize,
  pow,
  screenUV,
  shared,
  ss,
  texture,
  textureLoad,
  tsl,
  vec2,
  vec4,
} from './tsl';

/**
 * Shade in corners and under eaves, worked out once after something was built rather than every frame. Above the land
 * around the camera lies a block of small cells that follow the ground up and down. For each cell, the village is drawn
 * as seen from many places in the sky, and the cell counts how many of them something close by hides it from. Any
 * surface then only looks up the cells just in front of it.
 */
/** metres across, cells across, layers up and how high each is */
const A = 128,
  NX = touch ? 256 : 384,
  NY = 40,
  DZ = 0.5,
  CELL = A / NX,
  /** the layers lie side by side in one picture */
  COLS = 8,
  ROWS = NY / COLS,
  W = COLS * NX,
  H = ROWS * NX,
  /** places in the sky, how many are done in a frame, and how sharp the village is from each */
  N = touch ? 48 : 96,
  EACH = touch ? 1 : 4,
  MAP = touch ? 1024 : 2048;

/** Every number of it, so it can be tried by hand (see `ui/dev.ts`) */
export const BAKE = {
  amount: shared(1),
  /** how hard the dark is */
  power: shared(2),
  /** how far away something still shades, in metres. It takes a new bake to see a change. */
  reach: shared(5),
  /** how far in front of a surface it is looked up, in metres */
  off: shared(0.35),
};
export const bakeKnobs = (
  [
    ['amount', 0, 1.5, 0.01],
    ['power', 0.2, 4, 0.05],
    ['reach', 1, 16, 0.25],
    ['off', 0.05, 1.5, 0.01],
  ] as const
).map(([name, min, max, step]) => ({
  name,
  min,
  max,
  step,
  get: () => BAKE[name].value as number,
  set(v: number) {
    BAKE[name].value = v;
    if (name === 'reach') aoChanged();
    // the painted ground has it in its colours
    else baked++;
  },
}));

const sheet = () => {
  const t = new T.RenderTarget(W, H, { type: T.HalfFloatType, format: T.RedFormat, depthBuffer: false });
  t.texture.minFilter = t.texture.magFilter = T.LinearFilter;
  return t;
};
/** the cells being worked out, and those that are shown */
const work = sheet(),
  shown = sheet(),
  view = new T.RenderTarget(MAP, MAP, { type: T.UnsignedByteType, format: T.RedFormat });
view.depthTexture = new T.DepthTexture(MAP, MAP, T.FloatType);
view.depthTexture.minFilter = view.depthTexture.magFilter = T.NearestFilter;

/** the corner of the block that is worked out, and of the one shown */
const corner = shared(new T.Vector2()),
  seen = shared(new T.Vector2(1e6, 1e6)),
  toView = shared(new T.Matrix4()),
  deep = shared(1);

/** The ground and what is built and grows on it, but nothing that moves about or is only light */
const plain = new T.NodeMaterial();
Object.assign(plain, { side: T.DoubleSide, fog: false, lights: false, blending: T.NoBlending });
const eye = new T.OrthographicCamera();
eye.layers.enable(1);

const quad = (out: T.RenderTarget, f: (u: Bit) => Bit, add = false) => {
  const m = new T.NodeMaterial();
  Object.assign(m, { depthTest: false, depthWrite: false, fog: false, lights: false });
  // the pictures have no alpha, so this adds without it
  if (add)
    Object.assign(m, {
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.OneFactor,
      blendDstAlpha: T.OneFactor,
    });
  m.fragmentNode = Fn(() => f(screenUV.toVar()))();
  const q = new T.QuadMesh(m);
  return () => {
    R3.setRenderTarget(out);
    q.render(R3);
  };
};
/** How much of the sky from this place hides each cell, added up */
const gather = quad(
  work,
  (u) => {
    const c = floor(u.mul(vec2(W, H))).toVar(),
      cr = floor(c.div(NX)).toVar(),
      k = cr.y.mul(COLS).add(cr.x),
      i = c.sub(cr.mul(NX)),
      xz = corner.add(i.add(0.5).mul(CELL)).toVar(),
      y = landAt(xz).add(k.add(0.5).mul(DZ)),
      s = toView.mul(vec4(xz.x, y, xz.y, 1)).toVar(),
      q = vec2(s.x, s.y.oneMinus()).mul(MAP).toVar(),
      R = BAKE.reach,
      hid = float(0).toVar();
    for (const [x, z] of [
      [-0.5, -0.5],
      [0.5, -0.5],
      [-0.5, 0.5],
      [0.5, 0.5],
    ] as const) {
      const d = textureLoad(view.depthTexture, ivec2(clamp(q.add(vec2(x, z)), 0, MAP - 1))).r,
        gap = s.z.sub(d).mul(deep).toVar();
      hid.addAssign(ss(0.03, 0.12, gap).mul(ss(R, R.mul(0.5), gap)));
    }
    const inside = ss(0, 1, q.x)
      .mul(ss(MAP, MAP - 1, q.x))
      .mul(ss(0, 1, q.y))
      .mul(ss(MAP, MAP - 1, q.y));
    return vec4(hid.mul(inside).div(4 * N), 0, 0, 1);
  },
  true,
);
const keep = quad(shown, (u) => vec4(texture(work.texture, u).level(0).r, 0, 0, 1));

/** How open a place is: 1 under the open sky, less in corners, under eaves and close beside walls */
export const aoAt = (p: Bit, n0: Bit): Bit => {
  const n = normalize(n0).toVar(),
    q = p.add(n.mul(BAKE.off)).toVar(),
    at = q.xz.sub(seen).div(CELL).toVar(),
    edge = min(min(at.x, float(NX).sub(at.x)), min(at.y, float(NX).sub(at.y)))
      .mul(CELL)
      .toVar(),
    out = float(1).toVar();
  // nothing is baked outside the block, and half the land in the picture is
  If(edge.greaterThan(0), () => {
    const h = q.y.sub(landAt(q.xz)).div(DZ).sub(0.5).toVar(),
      k = floor(clamp(h, 0, NY - 1.001)).toVar(),
      f = clamp(h.sub(k), 0, 1),
      i = clamp(at, 0.5, NX - 0.5),
      layer = (l: Bit) => {
        const cr = vec2(l.mod(COLS), floor(l.div(COLS)));
        return texture(shown.texture, cr.mul(NX).add(i).div(vec2(W, H))).level(0).r;
      },
      hid = mix(layer(k), layer(min(k.add(1), NY - 1)), f),
      // what a plane facing this way would not see of the sky anyway, as the cells count it
      open = max(float(1).sub(tsl.acos(clamp(n.y, -1, 1)).div(Math.PI)), 0.15),
      ao = clamp(float(1).sub(hid).div(open), 0, 1),
      near = ss(0, 6, edge).mul(ss(NY * DZ, NY * DZ - 3, h.mul(DZ)));
    out.assign(mix(1, pow(ao, BAKE.power), near.mul(BAKE.amount)));
  });
  return out;
};

/** Counts the bakes that were finished, so what is painted once can be painted anew */
export let baked = 0;
let dirty = true,
  /** what was built is still popping up until then */
  due = 0,
  turn = -1,
  done = new T.Vector2(1e6, 1e6),
  next = new T.Vector2();
/** Something was built, changed or taken away */
export const aoChanged = () => {
  dirty = true;
  due = performance.now() + 700;
};

const box = Array.from({ length: 8 }, () => new T.Vector3()),
  ahead = new T.Vector3();
/** Looks down at the block from place `i` of `N` in the sky, spread evenly over all of it above the horizon */
function aim(i: number) {
  const y = 1 - ((i + 0.5) / N) * 0.92,
    r = Math.sqrt(1 - y * y),
    a = i * 2.39996;
  ahead.set(Math.cos(a) * r, y, Math.sin(a) * r);
  const mid = new T.Vector3(next.x + A / 2, 0, next.y + A / 2);
  let low = Infinity,
    high = -Infinity;
  for (let z = 0; z <= 8; z++)
    for (let x = 0; x <= 8; x++) {
      const g = groundAt(next.x + (x * A) / 8, next.y + (z * A) / 8);
      low = Math.min(low, g);
      high = Math.max(high, g);
    }
  mid.y = (low + high) / 2;
  eye.position.copy(mid).addScaledVector(ahead, 400);
  eye.up.set(0, 1, 0);
  if (y > 0.98) eye.up.set(0, 0, 1);
  eye.lookAt(mid);
  eye.updateMatrixWorld();
  box.forEach((b, k) =>
    b
      .set(next.x + (k & 1 ? A : 0), k & 2 ? high + NY * DZ + 2 : low - 1, next.y + (k & 4 ? A : 0))
      .applyMatrix4(eye.matrixWorldInverse),
  );
  const xs = box.map((b) => b.x),
    ys = box.map((b) => b.y),
    zs = box.map((b) => -b.z);
  // a little more on every side, for what stands just outside and shades into it
  const m = 6;
  Object.assign(eye, {
    left: Math.min(...xs) - m,
    right: Math.max(...xs) + m,
    bottom: Math.min(...ys) - m,
    top: Math.max(...ys) + m,
    near: Math.max(0.1, Math.min(...zs) - 40),
    far: Math.max(...zs) + 2,
  });
  eye.coordinateSystem = R3.coordinateSystem;
  eye.updateProjectionMatrix();
  const bias =
    R3.coordinateSystem === T.WebGPUCoordinateSystem
      ? new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1)
      : new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  toView.value.copy(bias).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
  deep.value = eye.far - eye.near;
}

/** Hide all that does not stand still, draw the rest from `eye`, and show it all again */
function look() {
  const away: T.Object3D[] = [];
  const casts = (o: T.Object3D): boolean => o.castShadow || o.children.some(casts);
  const sort = (o: T.Object3D) => {
    for (const c of o.children) {
      if (!c.visible || (c as T.Light).isLight) continue;
      if (c.castShadow) continue;
      if (casts(c)) sort(c);
      else {
        c.visible = false;
        away.push(c);
      }
    }
  };
  sort(scene);
  pickFor(eye);
  const was = scene.overrideMaterial,
    fog = scene.fog;
  scene.overrideMaterial = plain;
  scene.fog = null;
  R3.setRenderTarget(view);
  R3.render(scene, eye);
  scene.overrideMaterial = was;
  scene.fog = fog;
  for (const o of away) o.visible = true;
}

/** where the camera looked last, and when it last went by quickly */
const passed = new T.Vector2();
let then = 0,
  rushed = -Infinity;
/** Bake a little of it in each frame, around `x`, `z` */
export function bakeAO(x: number, z: number) {
  const now = performance.now();
  // a tablet has enough to do while the camera moves, and what is baked is left behind before it is done
  if (touch && Math.hypot(x - passed.x, z - passed.y) > (4 * Math.min(now - then, 100)) / 1000) rushed = now;
  passed.set(x, z);
  then = now;
  if (now - rushed < 300) return;
  if (turn >= 0 && Math.max(Math.abs(x - next.x - A / 2), Math.abs(z - next.y - A / 2)) > A / 4) {
    turn = -1;
    dirty = true;
  }
  if (turn < 0) {
    const far = Math.max(Math.abs(x - done.x - A / 2), Math.abs(z - done.y - A / 2)) > A / 4;
    if ((!dirty || now < due) && !far) return;
    // moving about while something still pops up is no reason to forget it
    if (now >= due) dirty = false;
    turn = 0;
    next.set(Math.round((x - A / 2) / 4) * 4, Math.round((z - A / 2) / 4) * 4);
    corner.value.copy(next);
    const was = R3.getClearColor(new T.Color()),
      alpha = R3.getClearAlpha();
    R3.setRenderTarget(work);
    R3.setClearColor(0x000000, 1);
    R3.clear();
    R3.setClearColor(was, alpha);
  }
  const was = R3.getRenderTarget(),
    clear = R3.autoClear;
  for (let k = 0; k < EACH && turn < N; k++, turn++) {
    aim(turn);
    R3.autoClear = true;
    look();
    R3.autoClear = false;
    gather();
  }
  if (turn >= N) {
    keep();
    seen.value.copy(next);
    done.copy(next);
    turn = -1;
    baked++;
  }
  R3.autoClear = clear;
  R3.setRenderTarget(was);
}
