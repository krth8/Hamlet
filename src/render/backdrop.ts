import { felledWild } from '../world/felled';
import * as T from 'three/webgpu';
import { type WildTree, grow, ringOf, woodsOf, colorOf } from '../core/forest';
import { standing } from '../world/nature';
import { H, HOME, S, TILE, TILES, W, middle, opened, pathAt, samp } from '../core/grid';
import { outside } from '../core/terrain';
import { st } from '../core/village';
import { around, mark } from '../core/marks';
import { COARSE, NEAR, wild, wildGrid } from '../core/wild';
import { fine, whenFine } from '../quality';
import { touch } from '../state';
import { groundMaterial } from './ground';
import { Flocks } from './herd';
import { patch } from './patch';
import { followLand } from './lie';
import { U, cam, gpu, scene } from './stage';
import { normalGeometry, place, positionGeometry, shared, spot } from './tsl';

/**
 * Pregenerated land for everything that is not open for building: small tiles in the area that can be, with less detail
 * away from the middle, and eight large ones around it all. Tiles are skipped when out of view.
 */
const shapes: Record<string, T.BufferGeometry> = {};

function tile(cx: number, cz: number, size: number, CELLS: number): T.BufferGeometry {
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
  [ball(2), 0, 1.95, 0, 1.9, 1.7, '#fff'],
  [ball(2), 0.6, 1.7, 0.2, 1.3, 1.1, '#fff'],
  [ball(2), -0.5, 1.75, -0.4, 1.3, 1.2, '#fff'],
]);
shapes.pineFar = tree([
  [cone(8), 0, 1.1, 0, 1.8, 1.9, '#fff'],
  [cone(8), 0, 2.2, 0, 1.2, 1.7, '#fff'],
]);
// still a tree and not a ball: with a stem, and a crown that is not quite round
shapes.leafFar = tree([
  [new T.CylinderGeometry(0.4, 0.5, 1, 3, 1, true), 0, 0.6, 0, 0.3, 1.5, WOOD],
  [ball(touch ? 1 : 2), -0.12, 1.95, -0.05, 2, 1.75, '#fff'],
  [ball(1), 0.55, 1.7, 0.25, 1.45, 1.2, '#fff'],
]);

const bark = (pine: boolean) =>
    patch({
      turns: !pine,
      vertexColors: true,
      tinted: true,
      gloss: [0.1, 12, 1],
      snow: [0.1, 0.62],
      at: () => place(positionGeometry, spot(), normalGeometry),
    }),
  needles = bark(true),
  leaves = bark(false);
/** Every mesh with trees in it */
const trees: T.InstancedMesh[] = [];
/** Woods that swap to detailed trees when the camera comes close */
interface Wood {
  near: T.InstancedMesh;
  far: T.InstancedMesh;
}
const woods: Wood[] = [],
  planted: { pine: Wood; leaf: Wood }[] = [];
const simpler = shared(1);
whenFine(() => (simpler.value = fine.trees * 1.3));
/** All trees of a kind are one herd where the GPU can choose among them, tree by tree. Flocks are tiles, and after those the land around. */
const herds = gpu
  ? (['pine', 'leaf'] as const).map(
      (k) =>
        new Flocks(k === 'pine' ? 20000 : 9000, {
          material: bark(k === 'pine'),
          near: shapes[k + 'Near']!,
          simple: shapes[k + 'Far']!,
          far: simpler,
          shadow: true,
          order: -1,
        }),
    )
  : null;
const herdOf = (pine: boolean) => herds![pine ? 0 : 1]!;
function settle(key: number, pine: boolean, list: WildTree[]) {
  write(herdOf(pine).make(key, list.length), list);
  herdOf(pine).done(key);
}
export function detailWoods() {
  for (const { near, far } of woods) {
    const b = far.boundingSphere!;
    near.visible = b.center.distanceTo(cam.position) - b.radius < fine.trees;
    far.visible = !near.visible;
  }
}

const M = new T.Matrix4(),
  Q = new T.Quaternion(),
  UP = new T.Vector3(0, 1, 0),
  V = new T.Vector3(),
  Z = new T.Vector3(),
  tint = new T.Color();
function write(to: Float32Array, list: WildTree[]) {
  list.forEach((t, i) => {
    if ((i + 1) * 16 > to.length) return;
    M.compose(V.set(t.x, t.y - 0.15, t.z), Q.setFromAxisAngle(UP, t.x * 2.4), Z.setScalar(t.size));
    mark(to, i, M, tint.set(colorOf(t)).multiplyScalar(t.shade));
  });
}
function fill(m: T.InstancedMesh, list: WildTree[]) {
  write(m.instanceMatrix.array as Float32Array, list);
  m.count = list.length;
  m.instanceMatrix.needsUpdate = true;
}
function forest(shape: string, list: WildTree[]) {
  const m = new T.InstancedMesh(shapes[shape]!, shape.startsWith('pine') ? needles : leaves, list.length);
  fill(m, list);
  // a tree is up to three and a half of its own sizes high
  m.boundingSphere = around(m.instanceMatrix.array as Float32Array, list.length, 3.5, new T.Sphere());
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  trees.push(m);
  return m;
}
function plant(t: number) {
  if (herds) {
    const list = woodsOf(t);
    for (const pine of [true, false])
      settle(
        t,
        pine,
        list.filter((w) => w.pine === pine),
      );
    return;
  }
  const pair = (pine: boolean): Wood => {
    const list = woodsOf(t).filter((w) => w.pine === pine),
      kind = pine ? 'pine' : 'leaf',
      far = forest(kind + (ringOf(t) > 1 ? 'Far' : 'Near'), list),
      near = new T.InstancedMesh(shapes[kind + 'Near']!, pine ? needles : leaves, 0);
    near.instanceMatrix = far.instanceMatrix;
    near.count = list.length;
    near.boundingSphere = far.boundingSphere;
    // sculpting may lift trees, so allow some room
    far.boundingSphere!.radius += 6;
    near.castShadow = near.receiveShadow = true;
    scene.add(near);
    trees.push(near);
    const wood = { near, far };
    if (list.length) woods.push(wood);
    else near.visible = far.visible = false;
    return wood;
  };
  planted[t] = { pine: pair(true), leaf: pair(false) };
}

let felled = new Set<number>();
/** Wild trees follow the ground and make way for whatever is built, in the tiles that changed. */
export function tendWoods(changed: Iterable<number>) {
  const cut = new Set([...st.cut, ...felledWild()]),
    todo = new Set(changed);
  for (const id of cut) if (!felled.has(id)) todo.add(Math.floor(id / 1000));
  for (const id of felled) if (!cut.has(id)) todo.add(Math.floor(id / 1000));
  felled = cut;
  for (const t of todo) {
    if (still[t]) still[t]!.visible = !opened[t];
    if ((!herds && !planted[t]) || t === HOME) continue;
    const list = standing(t).map(([, w]) => w);
    for (const pine of [true, false]) {
      if (herds) {
        settle(
          t,
          pine,
          list.filter((w) => w.pine === pine),
        );
        continue;
      }
      const { near, far } = planted[t]![pine ? 'pine' : 'leaf'];
      fill(
        far,
        list.filter((w) => w.pine === pine),
      );
      near.count = far.count;
    }
  }
}

const still: (T.Mesh | undefined)[] = [],
  far: T.Mesh[] = [],
  heights = new T.DataTexture();
/** Another landscape: make it all again */
export function renewBackdrop() {
  for (const m of far) {
    scene.remove(m);
    m.geometry.dispose();
  }
  for (const h of herds ?? []) h.clear();
  for (const m of trees) {
    scene.remove(m);
    m.dispose();
  }
  still.length = far.length = trees.length = woods.length = planted.length = 0;
  felled = new Set();
  buildBackdrop();
}
const wildLand = groundMaterial('wild'),
  farLand = groundMaterial('far');
export function buildBackdrop() {
  performance.mark('backdrop');
  const land = (x: number, z: number, size: number, cells: number, m: T.Material) => {
    const mesh = new T.Mesh(tile(x, z, size, cells), m);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    far.push(mesh);
    return mesh;
  };
  for (let t = 0; t < TILES; t++) {
    if (t === HOME) continue;
    const near = ringOf(t) === 1;
    still[t] = land(...middle(t), TILE, near ? 56 : 18, near ? wildLand : farLand);
    plant(t);
  }
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      if (!i && !j) continue;
      land(i * S, j * S, S, 56, farLand);
      const list = grow(i * S, j * S, S, 11, 2.2);
      for (const pine of [true, false]) {
        const some = list.filter((w) => w.pine === pine);
        if (herds) settle(TILES + (j + 1) * 3 + i + 1, pine, some);
        else if (some.length) forest(pine ? 'pineFar' : 'leafFar', some);
      }
    }
  // ground heights for all the land, so water knows how deep it is and draws its shore
  const n = NEAR * 2 + 1,
    h = new Float32Array(n * n * 3);
  [1, COARSE, 9].forEach((step, k) => h.set(wildGrid(0, 0, NEAR * 2 * step, NEAR * 2), k * n * n));
  heights.image = { data: h, width: n, height: n * 3 };
  heights.format = T.RedFormat;
  heights.type = T.FloatType;
  heights.needsUpdate = true;
  U.W.value = heights;
  followLand();
  performance.measure('backdrop', 'backdrop');
}
