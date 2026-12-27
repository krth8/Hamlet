import * as T from 'three/webgpu';
import { TILES, middle, tilesNear } from '../core/grid';
import { around, mark } from '../core/marks';
import { hash, noise, rng, ss as ramp } from '../core/math';
import { GREAT, type Rock, rocksOf } from '../core/rocks';
import { fine, whenFine } from '../quality';
import { touch } from '../state';
import { grassC, vn } from './glsl';
import { Flocks } from './herd';
import { gloss, patch } from './patch';
import { cam, gpu, scene } from './stage';
import {
  mix,
  normalGeometry,
  normalWorldGeometry,
  place,
  positionGeometry,
  positionWorld,
  spot,
  shared,
  ss,
  vec2,
  vec3,
} from './tsl';

/** A boulder hewn flat on many sides */
function boulder(seed: number, detail: number) {
  const g = new T.IcosahedronGeometry(0.5, detail),
    p = g.attributes.position as T.BufferAttribute,
    r = rng(seed),
    v = new T.Vector3(),
    cuts = Array.from({ length: 9 }, () => new T.Vector3(r() - 0.5, r() * 0.9 - 0.3, r() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(0.92 + 0.4 * noise(v.x * 4 + seed * 9, v.z * 4 + v.y * 5));
    for (const [k, c] of cuts.entries()) {
      const over = v.dot(c) - 0.25 - 0.1 * hash(k, seed);
      if (over > 0) v.addScaledVector(c, -over);
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // every side is a flat one
  g.computeVertexNormals();
  return g;
}
/** A block out of a mountainside: flat on some sides, worn round between them, and parted by a seam or two */
function block(seed: number, detail: number) {
  const g = new T.IcosahedronGeometry(0.5, detail),
    p = g.attributes.position as T.BufferAttribute,
    n = g.attributes.normal as T.BufferAttribute,
    r = rng(seed),
    SOFT = 0.045,
    // roughly a box that leans, with some corners off
    cuts = [
      ...[
        [1, 0.1, 0],
        [-1, 0.15, 0.1],
        [0, 1, 0.15],
        [0.1, 0.12, 1],
        [0, 0.1, -1],
      ],
      ...Array.from({ length: 5 }, () => [r() * 2 - 1, r() * 1.2 - 0.2, r() * 2 - 1]),
    ].map(([x, y, z], k) => ({
      c: new T.Vector3(x! + (r() - 0.5) * 0.35, y! + (r() - 0.5) * 0.3, z! + (r() - 0.5) * 0.35).normalize(),
      at: (k < 5 ? 0.3 : 0.37) + r() * 0.05,
    })),
    shape = (v: T.Vector3) => {
      const up = v.y;
      v.multiplyScalar(1 + 0.16 * noise(v.x * 3 + seed * 9, v.z * 3 + v.y * 4));
      // the harder it is pressed against a side the flatter, with no edge where that begins
      for (const { c, at } of cuts)
        v.addScaledVector(c, -SOFT * Math.log1p(Math.exp(Math.min(30, (v.dot(c) - at) / SOFT))));
      // seams between the layers
      for (const [h, deep] of [
        [0.13, 0.05],
        [-0.12, 0.035],
      ] as const) {
        const k = 1 - deep * Math.exp(-(((up + 0.06 * v.x - h) / 0.028) ** 2));
        v.x *= k;
        v.z *= k;
      }
      return v;
    },
    [v, a, b, u, w] = Array.from({ length: 5 }, () => new T.Vector3()) as [
      T.Vector3,
      T.Vector3,
      T.Vector3,
      T.Vector3,
      T.Vector3,
    ];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // its own way up, from two points close by, so that it is round however few sides it has
    u.set(-v.z, 0, v.x);
    if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
    u.normalize();
    w.crossVectors(v, u).normalize();
    const e = 0.03;
    a.copy(v).addScaledVector(u, e).setLength(0.5);
    b.copy(v).addScaledVector(w, e).setLength(0.5);
    const out = v.clone();
    shape(v);
    shape(a).sub(v);
    shape(b).sub(v);
    a.cross(b).normalize();
    if (a.dot(out) < 0) a.negate();
    p.setXYZ(i, v.x, v.y, v.z);
    n.setXYZ(i, a.x, a.y, a.z);
  }
  return g;
}
/**
 * A bundle of pillars that a cliff is made of: one unit wide and high, from 0 down to -1, the lower ones in front. Their
 * edges are worn, and a few seams go across.
 */
function pillars(seed: number, simple: boolean) {
  const r = rng(seed),
    at: number[] = [],
    index: number[] = [];
  for (const [x, z, wide, top] of [
    [-0.2, -0.14, 0.7, 0],
    [0.27, -0.16, 0.6, -0.07],
    [0.04, 0.2, 0.52, -0.2],
    [0.38, 0.2, 0.36, -0.4],
    [-0.36, 0.2, 0.4, -0.31],
  ].slice(0, simple ? 3 : 5) as [number, number, number, number][]) {
    const SIDES = r() < 0.45 ? 4 : 5,
      turn = r() * 6.283,
      corners = Array.from({ length: SIDES }, (_, k) => {
        const a = turn + ((k + (r() - 0.5) * 0.5) / SIDES) * 6.283,
          d = (wide / 2) * (0.92 + r() * 0.26);
        return [Math.cos(a) * d, Math.sin(a) * d] as const;
      }),
      // two points at each corner, a little to either side of it, so that it is not sharp
      round = corners.flatMap(([a, b], k) => {
        if (simple) return [[a, b] as const];
        const [p, q] = [corners[(k + SIDES - 1) % SIDES]!, corners[(k + 1) % SIDES]!];
        return [p, q].map((o) => [a + (o[0] - a) * 0.11, b + (o[1] - b) * 0.11] as const);
      }),
      // the tops slope, mostly outwards
      tilt = [(r() - 0.5) * 0.5, -(0.08 + r() * 0.42)] as const,
      long = 1 + top,
      /** down along it: how far, how wide it is there, and how far to the side */
      rows: [down: number, wide: number, dx: number, dz: number][] = [
        [0, 0.72, 0, 0],
        [0.022, 0.93, 0, 0],
        [0.05, 1, 0, 0],
      ];
    if (simple) rows.splice(1, 1);
    else
      for (const s of [0.2 + r() * 0.18, 0.55 + r() * 0.2]) {
        const [dx, dz] = [(r() - 0.5) * 0.14, (r() - 0.5) * 0.14],
          [, , ax, az] = rows.at(-1)!;
        // each piece bulges or draws in a little differently from the one above it
        const [end, next] = [0.9 + r() * 0.2, 0.92 + r() * 0.24];
        rows.push([s - 0.012, end, ax, az], [s, Math.min(end, next) * 0.89, ax, az]);
        rows.push([s + 0.012, next, ax + dx, az + dz]);
      }
    rows.push([1, 1.05 + r() * 0.2, rows.at(-1)![2], rows.at(-1)![3]]);
    const from = at.length / 3,
      n = round.length;
    at.push(x, top + 0.006, z);
    // a corner that wanders in and out on the way down, and seams that are not level
    const wander = corners.map(() => [r() * 6.283, 0.05 + r() * 0.07, (r() - 0.5) * 0.07] as const);
    for (const [k, [down, w0, dx, dz]] of rows.entries())
      for (const [e, [a, b]] of round.entries()) {
        const [turn, much, skew] = wander[simple ? e : e >> 1]!,
          w = w0 * (1 + Math.sin(down * 7 + turn) * much),
          slant = k > 2 && k < rows.length - 1 ? skew : 0;
        at.push(
          x + a * w + dx,
          top - down * long + slant + (a * tilt[0] + b * tilt[1]) * Math.max(0, 1 - down * 2.5) * w,
          z + b * w + dz,
        );
      }
    for (let i = 0; i < n; i++) {
      const o = (i + 1) % n;
      index.push(from, from + 1 + o, from + 1 + i);
      for (let k = 0; k < rows.length - 1; k++) {
        const [p, q] = [from + 1 + k * n, from + 1 + (k + 1) * n];
        index.push(p + i, p + o, q + i, p + o, q + o, q + i);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  // the large sides count for far the most, which leaves them flat and only the edges between them round
  const n = new Float32Array(at.length),
    [a, b, c] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  for (let i = 0; i < index.length; i += 3) {
    const three = [index[i]!, index[i + 1]!, index[i + 2]!];
    a.fromArray(at, three[0]! * 3);
    b.fromArray(at, three[1]! * 3).sub(a);
    c.fromArray(at, three[2]! * 3).sub(a);
    b.cross(c);
    b.multiplyScalar(b.length());
    for (const k of three) for (let e = 0; e < 3; e++) n[k * 3 + e]! += b.getComponent(e);
  }
  for (let k = 0; k < n.length; k += 3) a.fromArray(n, k).normalize().toArray(n, k);
  g.setAttribute('normal', new T.BufferAttribute(n, 3));
  return g;
}
const near = boulder(3, 1),
  far = boulder(3, 0),
  blockNear = block(5, 5),
  blockFar = block(5, 1);
const material = patch({
  tinted: true,
  at: () => place(positionGeometry, spot(), normalGeometry),
  gloss: [0.12, 16],
  color() {
    const p = positionWorld,
      up = normalWorldGeometry.y,
      q = vn(p.xz.mul(1.7).add(p.y)).toVar(),
      wob = q.sub(0.5),
      // thin layers up close, and broad ones that a whole mountainside shares
      band = vn(vec2(p.y.mul(3.4).add(q.mul(1.4)), p.x.add(p.z).mul(0.4)))
        .mul(0.6)
        .add(vn(vec2(p.y.mul(0.55).add(q.mul(0.5)), p.x.sub(p.z).mul(0.06))).mul(0.4)),
      // moss and grass settle on top, and snow high up
      top = ss(0.62, 0.86, up.add(wob.mul(0.35))).toVar(),
      rock = mix(vec3(0.27, 0.25, 0.225), vec3(0.53, 0.49, 0.42), band.mul(0.55).add(q.mul(0.35)));
    gloss.mulAssign(top.oneMinus());
    return mix(
      mix(rock, grassC(p.xz).mul(1.05), top.mul(0.8).mul(ss(52, 30, p.y))),
      vec3(0.86, 0.89, 0.93),
      ss(0.35, 0.6, up.add(wob.mul(0.3))).mul(ss(50, 60, p.y)),
    );
  },
});

const stale = new Set<number>(),
  laid = new Set<number>(),
  REACH = touch ? 230 : 290,
  detail = shared(1),
  /** a great block is seen from further away */
  wide = shared(1);
whenFine(() => {
  detail.value = fine.rocks;
  wide.value = fine.rocks * 1.15;
});
/** One sort of them. With all in one herd the GPU chooses what to show, and otherwise each tile has a mesh. */
const sort = (cap: number, near: T.BufferGeometry, simple: T.BufferGeometry, far: typeof detail) => ({
  near,
  simple,
  far,
  all: gpu ? new Flocks(cap, { material, near, simple, far, shadow: true }) : null,
  fields: Array(TILES) as (T.InstancedMesh | undefined)[],
});
const small = sort(touch ? 30000 : 60000, near, far, detail),
  great = sort(touch ? 14000 : 24000, blockNear, blockFar, wide),
  /** two kinds of bundles, so that one does not see the same again */
  cliffs = [9, 23].map((seed) => sort(touch ? 10000 : 16000, pillars(seed, false), pillars(seed, true), wide)),
  sorts = [small, great, ...cliffs];
const M = new T.Matrix4(),
  Q = new T.Quaternion(),
  L = new T.Quaternion(),
  E = new T.Euler(),
  V = new T.Vector3(),
  Z = new T.Vector3(),
  UP = new T.Vector3(0, 1, 0),
  tint = new T.Color();
function lay(t: number) {
  const list = rocksOf(t),
    big = list.filter((k) => k.size > GREAT || k.tall);
  put(
    small,
    t,
    list.filter((k) => k.size <= GREAT && !k.tall),
  );
  put(
    great,
    t,
    big.filter((k) => !k.tall),
  );
  cliffs.forEach((one, e) =>
    put(
      one,
      t,
      big.filter((k, i) => k.tall && i % 2 === e),
    ),
  );
  laid.add(t);
  crags.set(t, big);
}
function put({ all, fields, simple }: typeof small, t: number, list: Rock[]) {
  let m = fields[t],
    to = all?.make(t, list.length);
  if (!to && (!m || m.instanceMatrix.count < list.length)) {
    if (m) {
      scene.remove(m);
      m.dispose();
    }
    m = fields[t] = new T.InstancedMesh(simple, material, Math.ceil(list.length * 1.4) + 24);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  to ??= m!.instanceMatrix.array as Float32Array;
  list.forEach((k, i) => {
    const a = hash(i, t),
      b = hash(t, i + 9),
      huge = k.size > GREAT;
    if ((i + 1) * 16 > to.length) return;
    tint.setRGB(1 + (a - 0.5) * 0.12, 1, 1 - (a - 0.5) * 0.12).multiplyScalar(0.88 + b * 0.3);
    if (k.tall) {
      // upright, and with the lower ones out from the cliff
      Q.setFromEuler(
        E.set(
          k.tuck ?? (0.03 - a * 0.17) / Math.max(1, k.slope),
          k.fall + (b - 0.5) * 1.3,
          (hash(i + 3, t) - 0.5) * 0.26,
          'YXZ',
        ),
      );
      E.order = 'XYZ';
      Z.set(k.size * (0.95 + b * 0.3), k.tall, k.size);
      mark(to, i, M.compose(V.set(k.x, k.y, k.z), Q, Z), tint);
      return;
    }
    // leans out from the slope, half buried
    V.set(Math.sin(k.fall), 0, Math.cos(k.fall)).multiplyScalar(Math.min(k.slope, huge ? 0.5 : 1.5) * 0.6);
    L.setFromUnitVectors(UP, V.add(UP).normalize());
    // the great ones lie along the mountainside, and show one of two faces
    E.set((a - 0.5) * 0.5, huge ? k.fall + (b - 0.5) * 0.7 + (a < 0.5 ? Math.PI : 0) : a * 40, (b - 0.5) * 0.5);
    Q.setFromEuler(E).premultiply(L);
    if (huge) Z.set(k.size * (1.25 + b * 0.7), k.size * (0.8 + a * 0.6), k.size * (0.95 + b * 0.25));
    else Z.set(k.size * (1 + b * 0.5), k.size * (0.75 + a * 0.55), k.size * (0.85 + b * 0.3));
    // in a wall they sit deep, so that none hang in the air
    const deep = k.size * (huge ? 0.24 : 0.32) * ramp(0.9, 2.5, k.slope);
    V.set(k.x - Math.sin(k.fall) * deep, k.y + k.size * 0.08, k.z - Math.cos(k.fall) * deep);
    M.compose(V, Q, Z);
    mark(to, i, M, tint);
  });
  if (all) return all.done(t);
  if (!m) return;
  m.count = list.length;
  m.instanceMatrix.needsUpdate = true;
  m.boundingSphere = around(to, list.length, 0.75, m.boundingSphere ?? new T.Sphere());
}
/** The great ones in each tile that is laid out */
const crags = new Map<number, Rock[]>();
/** How high the top of a great rock stands at a place, for the camera to stay out of it */
export function crestAt(x: number, z: number): number {
  let top = -Infinity;
  tilesNear(x, z, 12, (t) => {
    for (const k of crags.get(t) ?? []) {
      const d = Math.hypot(k.x - x, k.z - z) / (k.size * 0.8);
      if (d < 1) top = Math.max(top, k.y + (k.tall ? 0 : k.size * 0.75) * Math.sqrt(1 - d * d));
    }
  });
  return top;
}
/** The same as something to glide over: it begins well before the rock, and has no edge. `y` is the ground there. */
export function hummockAt(x: number, z: number, y: number): number {
  let top = y;
  tilesNear(x, z, 26, (t) => {
    for (const k of crags.get(t) ?? []) {
      const high = k.y + (k.tall ? 0 : k.size * 0.75) - y,
        d = Math.hypot(k.x - x, k.z - z) / (k.size * 0.8);
      if (d < 2.6 && high > 0) top = Math.max(top, y + high * ramp(2.6, 0, d));
    }
  });
  return top;
}
/** The ground in these tiles changed. They are redone one a frame, so that it goes smoothly while land is shaped. */
export function tendRocks(changed: Iterable<number>) {
  for (const t of changed) stale.add(t);
}
/** None of them lie where they did */
export function forgetRocks() {
  for (const { fields, all } of sorts) {
    for (const m of fields) if (m) m.count = 0;
    all?.clear();
  }
  for (let t = 0; t < TILES; t++) stale.add(t);
  laid.clear();
  crags.clear();
}
/** Show the rocks around the camera. Tiles are worked out as they come near, at most one a frame. */
export function detailRocks() {
  let next = -1,
    best = REACH;
  for (let t = 0; t < TILES; t++) {
    const [x, z] = middle(t),
      d = Math.hypot(Math.hypot(x - cam.position.x, z - cam.position.z) * 0.9, cam.position.y * 0.6) - 28;
    if (d < best && (!laid.has(t) || stale.has(t))) {
      best = d;
      next = t;
    }
    for (const { fields, near, simple, far } of sorts) {
      const m = fields[t];
      if (!m) continue;
      m.visible = d < REACH && m.count > 0;
      m.geometry = d < far.value ? near : simple;
    }
  }
  if (next < 0) return;
  lay(next);
  stale.delete(next);
}
