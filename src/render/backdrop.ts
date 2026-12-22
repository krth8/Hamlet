import * as T from 'three';
import { S } from '../core/grid';
import { hash, rng } from '../core/math';
import { NEAR, wild, wooded } from '../core/wild';
import { touch } from '../state';
import { groundMaterial } from './ground';
import { patch } from './patch';
import { U, cam, scene } from './stage';

/**
 * Pregenerated land around the start area, in three nested rings of eight tiles. Each ring has tiles three times
 * larger than the one inside it and the same number of triangles, so detail falls off with distance. Tiles are separate
 * meshes with their own bounds and are skipped when out of view.
 */
const CELLS = 56,
  RINGS = 3;
const shapes: Record<string, T.BufferGeometry> = {};

function tile(cx: number, cz: number, size: number): T.BufferGeometry {
  const n = CELLS + 1,
    step = size / CELLS,
    w = n + 2,
    h = new Float32Array(w * w);
  for (let j = 0; j < w; j++)
    for (let i = 0; i < w; i++) h[j * w + i] = wild(cx + (i - 1) * step - size / 2, cz + (j - 1) * step - size / 2);
  const pos: number[] = [],
    nor: number[] = [],
    idx: number[] = [];
  const add = (i: number, j: number, drop: number) => {
    const k = (j + 1) * w + i + 1,
      a = h[k - 1]! - h[k + 1]!,
      b = h[k - w]! - h[k + w]!,
      l = Math.hypot(a, b, 2 * step);
    pos.push(cx + i * step - size / 2, h[k]! - drop, cz + j * step - size / 2);
    nor.push(a / l, (2 * step) / l, b / l);
    return pos.length / 3 - 1;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) add(i, j, 0);
  for (let j = 0; j < CELLS; j++)
    for (let i = 0; i < CELLS; i++) {
      const a = j * n + i;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  // skirts hide the hairline gaps between tiles of different detail
  const sides = [
    (t: number) => [CELLS - t, 0],
    (t: number) => [t, CELLS],
    (t: number) => [0, t],
    (t: number) => [CELLS, CELLS - t],
  ] as const;
  for (const at of sides)
    for (let t = 0, last = -1; t < n; t++) {
      const [i, j] = at(t) as [number, number],
        low = add(i, j, step * 1.5),
        top = j * n + i;
      if (t) {
        const [pi, pj] = at(t - 1) as [number, number],
          before = pj * n + pi;
        idx.push(before, last, top, top, last, low);
      }
      last = low;
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Stacks a few simple solids into one tree with baked light and dark sides. */
function tree(parts: [T.BufferGeometry, number, number, number, number, number, string][]) {
  const pos: number[] = [],
    nor: number[] = [],
    col: number[] = [],
    c = new T.Color();
  for (const [shape, x, y, z, sx, sy, color] of parts) {
    const g = (shape.index ? shape.toNonIndexed() : shape).scale(sx, sy, sx).translate(x, y, z);
    const p = g.attributes.position!,
      n = g.attributes.normal!;
    c.set(color);
    for (let i = 0; i < p.count; i++) {
      const shade = 0.8 + 0.35 * T.MathUtils.clamp((p.getY(i) - y) / sy + 0.5, 0, 1);
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r * shade, c.g * shade, c.b * shade);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}
const cone = (n: number) => new T.ConeGeometry(0.5, 1, n, 1, true),
  ball = (d: number) => new T.IcosahedronGeometry(0.5, d);
const trunk = () => new T.CylinderGeometry(0.4, 0.5, 1, 5, 1, true);
const WOOD = '#6a4a33';
shapes.pineNear = tree([
  [trunk(), 0, 0.4, 0, 0.26, 1, WOOD],
  [cone(9), 0, 1.2, 0, 1.8, 1.3, '#fff'],
  [cone(9), 0, 1.95, 0, 1.35, 1.2, '#fff'],
  [cone(9), 0, 2.65, 0, 0.9, 1.1, '#fff'],
]);
shapes.leafNear = tree([
  [trunk(), 0, 0.6, 0, 0.3, 1.5, WOOD],
  [ball(1), 0, 1.95, 0, 1.9, 1.7, '#fff'],
  [ball(1), 0.6, 1.7, 0.2, 1.3, 1.1, '#fff'],
  [ball(1), -0.5, 1.75, -0.4, 1.3, 1.2, '#fff'],
]);
shapes.pineFar = tree([
  [cone(5), 0, 1.1, 0, 1.8, 1.9, '#fff'],
  [cone(5), 0, 2.2, 0, 1.2, 1.7, '#fff'],
]);
shapes.leafFar = tree([[ball(0), 0, 1.3, 0, 2.2, 2.3, '#fff']]);

const leaves = patch(new T.MeshLambertMaterial({ vertexColors: true }), () => {});
const PINE = ['#56753a', '#637f3e', '#4c6b3c'],
  LEAF = ['#7c9a3f', '#8aa648', '#6b8c42', '#94a94c'];

/** Woods that swap to detailed trees when the camera comes close */
const woods: { near: T.InstancedMesh; far: T.InstancedMesh }[] = [];
const DETAIL = touch ? 45 : 90;
export function detail() {
  for (const { near, far } of woods) {
    const b = far.boundingSphere!;
    near.visible = b.center.distanceTo(cam.position) - b.radius < DETAIL;
    far.visible = !near.visible;
  }
}

function forest(cx: number, cz: number, size: number, ring: number) {
  const r = rng((cx * 73 + cz * 179 + 5) | 0),
    gap = [2.8, 4.6, 11][ring]!,
    scale = [1.3, 1.45, 2.2][ring]!;
  const found: Record<string, [number, number, number, number, string][]> = { pine: [], leaf: [] },
    n = Math.floor(size / gap);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = cx - size / 2 + (i + r()) * gap,
        z = cz - size / 2 + (j + r()) * gap,
        chance = r(),
        s = scale * (0.75 + r() * 0.55),
        pick = r(),
        kind = r();
      if (chance > wooded(x, z) + 0.035) continue;
      const y = wild(x, z);
      if (y < 0.6 || y > 40 + hash(i, j) * 10) continue;
      if (Math.abs(wild(x + 1.5, z) - y) + Math.abs(wild(x, z + 1.5) - y) > 2) continue;
      const pine = kind < 0.35 + y * 0.035;
      found[pine ? 'pine' : 'leaf']!.push([
        x,
        y - 0.15,
        z,
        s,
        (pine ? PINE : LEAF)[Math.floor(pick * (pine ? 3 : 4))]!,
      ]);
    }
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    c = new T.Color();
  for (const [kind, list] of Object.entries(found)) {
    if (!list.length) continue;
    const mesh = new T.InstancedMesh(shapes[kind + (ring ? 'Far' : 'Near')]!, leaves, list.length);
    list.forEach(([x, y, z, s, color], i) => {
      mesh.setMatrixAt(i, m.compose(new T.Vector3(x, y, z), q.setFromAxisAngle(up, i * 2.4), new T.Vector3(s, s, s)));
      mesh.setColorAt(i, c.set(color).multiplyScalar(0.88 + 0.24 * hash(i, ring)));
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    if (ring !== 1) continue;
    const near = new T.InstancedMesh(shapes[kind + 'Near']!, leaves, 0);
    near.count = list.length;
    near.instanceMatrix = mesh.instanceMatrix;
    near.instanceColor = mesh.instanceColor;
    near.computeBoundingSphere();
    near.visible = false;
    near.castShadow = near.receiveShadow = true;
    scene.add(near);
    woods.push({ near, far: mesh });
  }
}

export function buildBackdrop() {
  performance.mark('backdrop');
  for (let ring = 0, size: number = S; ring < RINGS; ring++, size *= 3) {
    const material = groundMaterial(ring ? 'far' : 'wild');
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        if (!i && !j) continue;
        const land = new T.Mesh(tile(i * size, j * size, size), material);
        land.castShadow = land.receiveShadow = true;
        scene.add(land);
        const parts = ring === 1 ? 3 : 1,
          part = size / parts;
        for (let b = 0; b < parts; b++)
          for (let a = 0; a < parts; a++)
            forest(i * size + (a - (parts - 1) / 2) * part, j * size + (b - (parts - 1) / 2) * part, part, ring);
      }
  }
  // ground heights for all the land, so water knows how deep it is and draws its shore
  const n = NEAR * 2 + 1,
    h = new Float32Array(n * n * RINGS);
  for (let ring = 0, k = 0, step = 1; ring < RINGS; ring++, step *= 3)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[k++] = wild((i - NEAR) * step, (j - NEAR) * step);
  const t = new T.DataTexture(h, n, n * RINGS, T.RedFormat, T.FloatType);
  t.needsUpdate = true;
  U.W.value = t;
  performance.measure('backdrop', 'backdrop');
}
