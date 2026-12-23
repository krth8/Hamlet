import * as T from 'three/webgpu';
import { C, H, N, SIDE, TILE, band, gx, mask, opened } from '../core/grid';
import { clamp, noise, rng, ss } from '../core/math';
import { touch } from '../state';
import { wither } from './fall';
import { drop, hAt, inTile, mAt, open, painted, vn } from './glsl';
import { Order, assign, player, stir } from './herd';
import { gloss, patch } from './patch';
import { SNOW } from './snow';
import { U, gpu, scene } from './stage';
import {
  type Bit,
  Fn,
  If,
  Loop,
  abs,
  attribute,
  cos,
  float,
  floor,
  instanceIndex,
  max,
  mix,
  normalLocal,
  normalViewGeometry,
  positionGeometry,
  select,
  shared,
  sin,
  sqrt,
  ss as fade,
  step,
  tsl,
  uint,
  uvec2,
  varyingProperty,
  vec3,
  vec4,
} from './tsl';
let grass: T.Mesh<T.InstancedBufferGeometry>,
  blades = 0;

export const quality = { grass: 1 };
const GN = (touch ? 30000 : 60000) * (gpu ? 1.5 : 1),
  gO = new Float32Array(GN * 4),
  gA = new Float32Array(GN * 4),
  gB = new Float32Array(GN * 3),
  gWide = shared(1),
  /** how many of the places are in use */
  gMany = shared(1);

/** Has the GPU find out where grass grows, in each frame and only where the player looks. The same rules as in `growGrass`. */
function sow(shape: T.BufferGeometry) {
  const places: Bit = tsl.storage(new T.StorageBufferAttribute(gO, 4), 'vec4', GN).toReadOnly(),
    a = new T.StorageInstancedBufferAttribute(new Float32Array(GN * 4), 4),
    n = new T.StorageInstancedBufferAttribute(new Float32Array(GN * 4), 4),
    [toA, toN]: Bit[] = [a, n].map((b) => tsl.storage(b, 'vec4', GN)),
    order = new Order(shape),
    /**
     * Tufts are painted over one another, so they must always come in the same order. The GPU looks at many at a time and
     * is never done with them in the same order twice. So it notes down which there are, 32 to a word, and then counts
     * how many come before each.
     */
    WORDS = Math.ceil(GN / 32),
    [asA, asN]: Bit[] = [0, 1].map(() =>
      tsl.storage(new T.StorageBufferAttribute(new Float32Array(GN * 4), 4), 'vec4', GN),
    ),
    noted: Bit = tsl.storage(new T.StorageBufferAttribute(new Uint32Array(WORDS), 1), 'uint', WORDS).toAtomic(),
    before: Bit = tsl.storage(new T.StorageBufferAttribute(new Uint32Array(WORDS * 2), 2), 'uvec2', WORDS),
    count = Fn(() => {
      const sum = uint(0).toVar();
      Loop(WORDS, ({ i }: Bit) => {
        const w = tsl.atomicLoad(noted.element(i)).toVar();
        tsl.atomicStore(noted.element(i), uint(0));
        before.element(i).assign(uvec2(w, sum));
        sum.addAssign(tsl.countOneBits(w));
      });
      order.fill(sum);
    })().compute(1, [1]),
    gather = Fn(() => {
      const at = before.element(instanceIndex.shiftRight(uint(5))).toVar(),
        bit = uint(1)
          .shiftLeft(instanceIndex.bitAnd(uint(31)))
          .toVar();
      If(at.x.bitAnd(bit).notEqual(uint(0)), () => {
        const k = at.y.add(tsl.countOneBits(at.x.bitAnd(bit.sub(uint(1))))).toVar();
        toA.element(k).assign(asA.element(instanceIndex));
        toN.element(k).assign(asN.element(instanceIndex));
      });
    })().compute(GN, [64]),
    look = Fn(() => {
      const o = places.element(instanceIndex).toVar(),
        from = U.gc.sub(TILE / 2),
        // fixed places that repeat from square to square, so tufts stay put as the square moves
        w = o.xy
          .sub(from)
          .sub(floor(o.xy.sub(from).div(TILE)).mul(TILE))
          .add(from)
          .toVar(),
        off = abs(w.sub(U.gc)).toVar(),
        size = o.w.mul(fade(28, 20, max(off.x, off.y))).toVar();
      If(float(instanceIndex).lessThan(gMany).and(size.greaterThan(0.08)).and(open(w)), () => {
        const h = hAt(w).toVar(),
          at = vec3(w.x, h.sub(0.02), w.y).toVar();
        If(h.greaterThan(0.46).and(player.sees(at, 0.8)), () => {
          const m = mAt(w).toVar();
          If(
            m.r
              .lessThan(vn(w.mul(2.6)).mul(0.36).add(0.12))
              .and(m.g.lessThan(0.45))
              .and(m.b.lessThan(0.6)),
            () => {
              const [t, u] = inTile(w),
                s = drop(t, floor(u.add(0.5))).toVar(),
                ny = float(2 * C)
                  .div(sqrt(s.dot(s).add(4 * C * C)))
                  .toVar();
              size.mulAssign(fade(0.45, 0.75, h).mul(fade(0.76, 0.86, ny)));
              If(size.greaterThan(0.08), () => {
                tsl.atomicOr(
                  noted.element(instanceIndex.shiftRight(uint(5))),
                  uint(1).shiftLeft(instanceIndex.bitAnd(uint(31))),
                );
                asA.element(instanceIndex).assign(vec4(at, size));
                asN.element(instanceIndex).assign(vec4(s.mul(ny).div(2 * C), o.z, 0));
              });
            },
          );
        });
      });
    })().compute(GN, [64]);
  assign('player', { run: [look, count, gather], orders: [order], on: () => U.gc.value.x < 1e5 });
  return order.drawn({ aA: a, aN: n });
}
{
  const g = Object.assign(new T.InstancedBufferGeometry(), { instanceCount: 0 }),
    p: number[] = [];
  for (let b = 0; b < 3; b++) {
    const a = b * 2.1,
      c = Math.cos(a),
      s = Math.sin(a),
      o = 0.05;
    p.push(
      c * o - s * 0.035,
      0,
      s * o + c * 0.035,
      c * o + s * 0.035,
      0,
      s * o - c * 0.035,
      c * 0.16,
      0.3 + b * 0.05,
      s * 0.16,
    );
  }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      p.map((_, i) => (i % 3 == 1 ? 1 : 0)),
      3,
    ),
  );
  const r = rng(4);
  for (let i = 0; i < GN; i++) {
    const x = (r() - 0.5) * TILE,
      z = (r() - 0.5) * TILE,
      o = r();
    gO.set([x, z, o, (0.55 + 0.9 * o) * (0.6 + 0.8 * noise(x * 0.5, z * 0.5))], i * 4);
  }
  let drawn: T.InstancedBufferGeometry = g;
  if (gpu) drawn = sow(g);
  else {
    g.setAttribute('aA', new T.InstancedBufferAttribute(gA, 4));
    g.setAttribute('aN', new T.InstancedBufferAttribute(gB, 3));
  }
  const tone: Bit = varyingProperty('vec3', 'vTone'),
    tip: Bit = varyingProperty('float', 'vTip');
  const m = new T.Mesh(
    drawn,
    patch({
      gloss: [0.2, 14, 1],
      side: T.DoubleSide,
      thin: true,
      snow: false,
      at() {
        const foot = attribute('aA', 'vec4'),
          lie = attribute('aN', 'vec3'),
          p = positionGeometry,
          a = lie.z.mul(40).toVar(),
          up = step(0.01, p.y).toVar();
        tip.assign(up);
        const q = p.mul(foot.w).toVar(),
          b = q.xz.mul(mix(gWide, 1, up)).toVar(),
          [c, s] = [cos(a).toVar(), sin(a).toVar()],
          wind = sin(foot.x.mul(0.5).add(U.t.mul(1.1)))
            .mul(0.25)
            .add(
              sin(foot.z.mul(0.6).sub(foot.x.mul(0.25)).add(U.t.mul(0.7)))
                .mul(0.25)
                .add(0.5),
            )
            .sub(0.4),
          lean = wind.mul(q.y).mul(0.9).toVar(),
          root = painted(foot.xz).rgb;
        tone.assign(
          select(
            lie.z.greaterThan(0.993).and(up.greaterThan(0.5)),
            vec3(0.62, 0.6, 0.3),
            root.mul(root).mul(mix(0.95, 1.55, up)),
          ),
        );
        tone.assign(wither(tone));
        // dry straws come up through the snow
        tone.assign(mix(tone, mix(SNOW, vec3(0.5, 0.47, 0.34), up), U.snow));
        tone.mulAssign(U.wet.mul(-0.2).add(1));
        normalLocal.assign(vec3(lie.x, sqrt(max(0.01, lie.xy.dot(lie.xy).oneMinus())), lie.y));
        return vec3(
          b.x.mul(c).sub(b.y.mul(s)).add(lean.mul(0.8)),
          q.y,
          b.x.mul(s).add(b.y.mul(c)).add(lean.mul(0.35)),
        ).add(foot.xyz);
      },
      color() {
        gloss.mulAssign(tip.mul(tip));
        return tone;
      },
      normal: () => normalViewGeometry,
    }),
  );
  // tufts are brush marks: they stay out of the depth that ink lines and corner shadows are found in
  m.material.depthWrite = false;
  m.frustumCulled = false;
  m.receiveShadow = true;
  m.renderOrder = 0.5;
  scene.add(m);
  grass = m;
}

/** The square of grass follows the camera. Returns true when it moved and must be grown and painted again. */
export function moveGrass(x: number, z: number) {
  const step = 4,
    c = U.gc.value;
  x = Math.round(x / step) * step;
  z = Math.round(z / step) * step;
  if (c.x === x && c.y === z) return false;
  c.set(x, z);
  return true;
}
/** Tufts have fixed places that repeat from square to square, so they stay put as the square moves. */
const place = (v: number, c: number) => c + ((((v - c + TILE / 2) % TILE) + TILE) % TILE) - TILE / 2;
export function growGrass() {
  if (gpu) return stir();
  const { x: cx, y: cz } = U.gc.value;
  let n = 0;
  for (let i = 0; i < GN; i++) {
    const x = place(gO[i * 4]!, cx),
      z = place(gO[i * 4 + 1]!, cz),
      u = gx(x),
      v = gx(z),
      a = u | 0,
      b = v | 0,
      f = u - a,
      g = v - b,
      k = b * N + a;
    if (a < 1 || b < 1 || a > N - 3 || b > N - 3 || !opened[band[b]! * SIDE + band[a]!]) continue;
    const w0 = (1 - f) * (1 - g),
      w1 = f * (1 - g),
      w2 = (1 - f) * g,
      w3 = f * g,
      h = H[k] * w0 + H[k + 1] * w1 + H[k + N] * w2 + H[k + N + 1] * w3;
    if (h < 0.46) continue;
    const m = (q: number) =>
      mask[k * 4 + q] * w0 + mask[k * 4 + 4 + q] * w1 + mask[(k + N) * 4 + q] * w2 + mask[(k + N) * 4 + 4 + q] * w3;
    if (m(0) > 76 || m(1) > 115 || m(2) > 153) continue;
    const c = (g > 0.5 ? k + N : k) + (f > 0.5 ? 1 : 0),
      sx = H[c - 1]! - H[c + 1]!,
      sz = H[c - N]! - H[c + N]!,
      ny = (2 * C) / Math.hypot(sx, sz, 2 * C);
    if (ny < 0.77) continue;
    const s =
      gO[i * 4 + 3] *
      ss(0.45, 0.75, h) *
      ss(0.76, 0.86, ny) *
      (1 - ss(20, 28, Math.max(Math.abs(x - cx), Math.abs(z - cz))));
    if (s < 0.08) continue;
    gA[n * 4] = x;
    gA[n * 4 + 1] = h - 0.02;
    gA[n * 4 + 2] = z;
    gA[n * 4 + 3] = s;
    gB[n * 3] = (sx * ny) / (2 * C);
    gB[n * 3 + 1] = (sz * ny) / (2 * C);
    gB[n * 3 + 2] = gO[i * 4 + 2];
    n++;
  }
  blades = n;
  for (const k of ['aA', 'aN']) {
    const a = grass.geometry.attributes[k] as T.InstancedBufferAttribute;
    a.clearUpdateRanges();
    a.addUpdateRange(0, n * a.itemSize);
    a.needsUpdate = true;
  }
}
/** Fewer, wider blades when zoomed out */
export function thin(dist: number) {
  const f =
    clamp(44 / dist, touch ? 0.4 : 0.7, 1) * quality.grass * (1 - 0.86 * U.ink.value) * (1 - 0.7 * U.snow.value);
  gWide.value = Math.min(1.7, 1 / Math.sqrt(f)) * (1 - 0.35 * U.snow.value);
  if (gpu) {
    if (gMany.value !== GN * f) stir();
    gMany.value = GN * f;
    return;
  }
  grass.geometry.instanceCount = (blades * f) | 0;
}
