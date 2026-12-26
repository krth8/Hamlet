import * as T from 'three/webgpu';
import { TILE } from '../core/grid';
import { mark } from '../core/marks';
import { clamp, noise } from '../core/math';
import { touch } from '../state';
import { SPROUTS, chartWoods, sproutsOf, type SproutKind } from '../world/nature';
import { Herd } from './herd';
import { wither } from './fall';
import { patch } from './patch';
import { U, gpu, scene } from './stage';
import {
  type Bit,
  attribute,
  cos,
  fract,
  mix,
  normalGeometry,
  normalViewGeometry,
  place,
  positionGeometry,
  sin,
  spot,
  ss,
  step,
  tint,
  varyingProperty,
  vec2,
  vec3,
} from './tsl';

/** Everything small and wild around the camera: reeds, water lilies, ferns, flowers, mushrooms and bushes */
type Piece = [g: T.BufferGeometry, color: string, own?: boolean];
/** Bits in one shape. `own` bits take the colour of the instance, the rest keep theirs. */
function shape(bits: Piece[]) {
  const data: Record<string, number[]> = { position: [], normal: [], aColor: [], aOwn: [] },
    c = new T.Color();
  for (const [b, color, own] of bits) {
    const g = b.index ? b.toNonIndexed() : b,
      n = g.attributes.position!.count;
    c.set(color);
    data.position!.push(...g.attributes.position!.array);
    data.normal!.push(...g.attributes.normal!.array);
    for (let i = 0; i < n; i++) {
      data.aColor!.push(c.r, c.g, c.b);
      data.aOwn!.push(own ? 1 : 0);
    }
  }
  const out = new T.BufferGeometry();
  for (const [k, v] of Object.entries(data)) out.setAttribute(k, new T.Float32BufferAttribute(v, k === 'aOwn' ? 1 : 3));
  return out;
}
/** A bent leaf from the middle outwards: three points along it, with a width at each but the last */
function blade(a: number, w: number, line: [out: number, y: number][]) {
  const p: number[] = [],
    c = Math.cos(a),
    s = Math.sin(a),
    at = ([o, y]: [number, number], side: number) => [c * o - s * side, y, s * o + c * side];
  for (let i = 0; i + 1 < line.length; i++) {
    const w0 = i ? w : w * 0.5,
      w1 = i + 2 === line.length ? 0 : w,
      q = [at(line[i]!, -w0), at(line[i]!, w0), at(line[i + 1]!, w1), at(line[i + 1]!, -w1)];
    p.push(...q[0]!, ...q[1]!, ...q[2]!, ...(w1 ? [...q[0]!, ...q[2]!, ...q[3]!] : []));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  // lit from above like the grass
  g.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      p.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  return g;
}
const around = <V>(n: number, f: (a: number, i: number) => V) =>
    Array.from({ length: n }, (_, i) => f((i / n) * 6.283, i)),
  ball = (x: number, y: number, z: number, w: number, h: number, d = w, detail = 1) =>
    new T.IcosahedronGeometry(0.5, detail).scale(w, h, d).translate(x, y, z),
  stem = (x: number, z: number, h: number, w: number) =>
    new T.CylinderGeometry(w * 0.7, w, h, 5).translate(x, h / 2, z);

const SHAPES: Record<SproutKind, () => T.BufferGeometry> = {
  reed: () =>
    shape([
      ...around(5, (a, i): Piece => [
        blade(a + i, 0.035, [
          [0.03, 0],
          [0.09, 0.5 + (i % 3) * 0.14],
          [0.26, 0.85 + (i % 3) * 0.2],
        ]),
        '#fff',
        true,
      ]),
      [stem(0.05, 0.03, 1.15, 0.014), '#8d9a58'],
      [new T.CapsuleGeometry(0.035, 0.17, 2, 6).translate(0.05, 1.12, 0.03), '#8a5f42'],
      [stem(-0.08, 0.06, 0.92, 0.013), '#8d9a58'],
      [new T.CapsuleGeometry(0.032, 0.14, 2, 6).translate(-0.08, 0.9, 0.06), '#96694a'],
    ]),
  lily: () =>
    shape([
      [new T.CircleGeometry(0.3, 13, 0.35, 5.6).rotateX(-Math.PI / 2), '#fff', true],
      [new T.CircleGeometry(0.19, 11, 2.2, 5.5).rotateX(-Math.PI / 2).translate(0.42, 0.004, 0.16), '#fff', true],
      ...around(6, (a): Piece => [
        ball(Math.cos(a) * 0.07 - 0.02, 0.07, Math.sin(a) * 0.07, 0.09, 0.1, 0.09, 0),
        '#f6dfe2',
      ]),
      [ball(-0.02, 0.09, 0, 0.08, 0.08), '#f2cf73'],
    ]),
  fern: () =>
    shape(
      around(8, (a, i): Piece => [
        blade(a + (i % 2) * 0.2, 0.085, [
          [0.02, 0.02],
          [0.2, 0.32 + (i % 2) * 0.1],
          [0.42, 0.34 + (i % 2) * 0.13],
          [0.62, 0.14 + (i % 2) * 0.12],
        ]),
        '#fff',
        true,
      ]),
    ),
  // there are many of these, so each is only a few triangles
  flower: () =>
    shape(
      [
        [0, 0, 0.36],
        [0.16, 0.1, 0.27],
        [-0.12, 0.14, 0.31],
      ].flatMap(([x, z, h], i): Piece[] => [
        [new T.PlaneGeometry(0.02, h).rotateY(i * 1.3).translate(x!, h! / 2, z!), '#9ab365'],
        ...around(5, (a): Piece => [
          new T.CircleGeometry(0.05, 4)
            .rotateX(-Math.PI / 2 + 0.3)
            .translate(0, h!, 0.052)
            .rotateY(a + i)
            .translate(x!, 0, z!),
          '#fff',
          true,
        ]),
        [new T.ConeGeometry(0.03, 0.035, 5, 1, true).translate(x!, h! + 0.022, z!), '#f2cb62'],
        [
          blade(i * 2.1, 0.03, [
            [0, 0],
            [0.09, 0.14],
            [0.17, 0.15],
          ]).translate(x!, 0, z!),
          '#8fab58',
        ],
      ]),
    ),
  shroom: () =>
    shape([
      [stem(0, 0, 0.17, 0.045), '#f1e6cf'],
      [new T.SphereGeometry(0.13, 10, 5, 0, 6.3, 0, 1.6).scale(1, 0.85, 1).translate(0, 0.14, 0), '#fff', true],
      ...around(3, (a): Piece => [
        ball(Math.cos(a) * 0.08, 0.215, Math.sin(a) * 0.08, 0.035, 0.02, 0.035, 0),
        '#fbf4e4',
      ]),
      [ball(0, 0.25, 0, 0.04, 0.02, 0.04, 0), '#fbf4e4'],
    ]),
  bush: () =>
    shape([
      [ball(0, 0.26, 0, 0.8, 0.62, 0.74, 1), '#fff', true],
      [ball(0.32, 0.18, 0.12, 0.52, 0.42, 0.5, 1), '#e9ecd8', true],
      [ball(-0.28, 0.2, -0.14, 0.56, 0.46, 0.52, 1), '#dfe6cc', true],
      ...around(6, (a, i): Piece => [
        ball(Math.cos(a) * 0.33, 0.3 + (i % 3) * 0.09, Math.sin(a) * 0.31, 0.08, 0.08, 0.08, 0),
        '#d9705f',
      ]),
    ]),
};
const TINTS: Record<SproutKind, string[]> = {
  reed: ['#93a65a', '#a5b164', '#84994f'],
  lily: ['#7fa863', '#92b56c', '#6f9a5c'],
  fern: ['#7ea04a', '#6b9145', '#8fae55'],
  flower: ['#f6efe0', '#f0b9a8', '#b9a6dc', '#f3d27c', '#9fbce0', '#e79db0'],
  shroom: ['#d9695a', '#d9695a', '#c89a68', '#e0a05f'],
  bush: ['#7a9a42', '#6b8f3b', '#88a54b'],
};
/** How far each sways, and how many there is room for */
const SWAY: Record<SproutKind, number> = { reed: 0.12, lily: 0, fern: 0.07, flower: 0.12, shroom: 0, bush: 0.015 },
  ROOM: Record<SproutKind, number> = { reed: 900, lily: 240, fern: 900, flower: 1400, shroom: 400, bush: 300 },
  SIZE = touch ? 44 : TILE;

if (touch) for (const k of SPROUTS) ROOM[k] = Math.round(ROOM[k] * 0.6);

/** What is gone in winter */
const SUMMER = new Set<SproutKind>(['lily', 'fern', 'flower', 'shroom']);
const tone: Bit = varyingProperty('vec3', 'vTone');
interface Bed {
  marks: Float32Array;
  count: number;
  meshes: T.Mesh[];
  send(): void;
}
const beds = Object.fromEntries(
  SPROUTS.map((kind): [SproutKind, Bed] => {
    const material = patch({
      gloss: [0.08, 14, 1],
      side: T.DoubleSide,
      // no corner shadow on thin leaves, like the grass
      thin: kind !== 'bush',
      turns: kind === 'bush' && 'leaves',
      snow: kind === 'bush' ? [0.05, 0.6] : false,
      color: () => tone,
      // leaves are seen from both sides but always lit from above
      normal: () => normalViewGeometry,
      at() {
        const I = spot(),
          p = vec3(positionGeometry).toVar(),
          o = I.element(3).xz.toVar();
        tone.assign(
          attribute('aColor', 'vec3')
            .mul(mix(vec3(1), tint(), attribute('aOwn', 'float')))
            .mul(ss(0, 0.45, p.y).mul(0.42).add(0.72)),
        );
        if (kind === 'fern' || kind === 'reed') tone.assign(wither(tone));
        // most flowers are over by autumn
        if (kind === 'flower') p.mulAssign(U.fall.mul(step(0.35, fract(o.x.mul(7.3).add(o.y.mul(3.1))))).oneMinus());
        // summer's own things sink into the snow, and reeds stand there like straw
        if (SUMMER.has(kind)) p.mulAssign(U.snow.oneMinus());
        if (kind === 'reed') tone.assign(mix(tone, vec3(0.5, 0.42, 0.27), U.snow.mul(0.8)));
        if (SWAY[kind])
          p.xz.addAssign(
            vec2(sin(U.t.mul(1.3).add(o.x.mul(0.6)).add(o.y.mul(0.3))), cos(U.t.mul(1.05).add(o.y.mul(0.7))))
              .mul(p.y.mul(p.y))
              .mul(1.5 * SWAY[kind]),
          );
        return place(p, I, normalGeometry);
      },
    });
    // and no ink around something as small as a flower
    material.depthWrite = kind !== 'flower';
    const g = SHAPES[kind](),
      marks = new Float32Array(ROOM[kind] * 16),
      order = kind === 'flower' ? 0.6 : 0;
    if (gpu) {
      const herd = new Herd(marks, { material, near: g, shadow: kind === 'bush', order }),
        bed: Bed = {
          marks,
          count: 0,
          meshes: herd.meshes,
          send() {
            herd.count = bed.count;
            herd.send(0, bed.count);
          },
        };
      return [kind, bed];
    }
    const m = new T.InstancedMesh(g, material, 0),
      own = (m.instanceMatrix = new T.InstancedBufferAttribute(marks, 16));
    m.frustumCulled = false;
    m.receiveShadow = true;
    m.castShadow = kind === 'bush';
    m.renderOrder = order;
    scene.add(m);
    const bed: Bed = {
      marks,
      count: 0,
      meshes: [m],
      send() {
        m.count = bed.count;
        own.clearUpdateRanges();
        own.addUpdateRange(0, bed.count * 16);
        own.needsUpdate = true;
      },
    };
    return [kind, bed];
  }),
) as unknown as Record<SproutKind, Bed>;

const M = new T.Matrix4(),
  Q = new T.Quaternion(),
  UP = new T.Vector3(0, 1, 0),
  V = new T.Vector3(),
  Z = new T.Vector3(),
  C = new T.Color();
/** `anew` when something was built or felled, rather than that the camera moved on */
export function growFlora(anew = true) {
  if (anew) chartWoods();
  const { x: cx, y: cz } = U.gc.value,
    n = Object.fromEntries(SPROUTS.map((k) => [k, 0])) as Record<SproutKind, number>;
  for (const s of sproutsOf(cx, cz, SIZE, anew)) {
    const i = n[s.kind];
    if (i >= ROOM[s.kind]) continue;
    // low at the edge of the square, so nothing pops up as it moves
    const edge = clamp((SIZE / 2 - Math.max(Math.abs(s.x - cx), Math.abs(s.z - cz))) / 5, 0, 1),
      size = s.size * edge;
    if (size < 0.1) continue;
    n[s.kind]++;
    M.compose(V.set(s.x, s.y - 0.01, s.z), Q.setFromAxisAngle(UP, s.tint * 40), Z.setScalar(size));
    const l = TINTS[s.kind],
      // flowers of a meadow keep to a few colours
      t = s.kind === 'flower' ? noise(s.x * 0.16 + 3, s.z * 0.16) * 1.6 + s.tint * 0.3 : s.tint;
    C.set(l[Math.floor((t % 1) * l.length)]!).multiplyScalar(0.9 + s.tint * 0.2);
    mark(beds[s.kind].marks, i, M, C);
  }
  for (const k of SPROUTS) {
    beds[k].count = n[k];
    beds[k].send();
  }
}
let frames = 0;
/** Too small to see from far away. All are there in the first frames, so nothing has to be made ready once in play. */
export function showFlora(dist: number) {
  const first = frames++ < 3;
  for (const k of SPROUTS)
    for (const m of beds[k].meshes)
      m.visible =
        first ||
        (beds[k].count > 0 && (U.snow.value < 1 || !SUMMER.has(k)) && dist < (k === 'bush' || k === 'reed' ? 110 : 75));
}
