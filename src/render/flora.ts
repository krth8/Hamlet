import * as T from 'three';
import { TILE } from '../core/grid';
import { clamp, noise } from '../core/math';
import { touch } from '../state';
import { SPROUTS, chartWoods, sprouts, type SproutKind } from '../world/nature';
import { patch } from './patch';
import { U, scene } from './stage';

/** Everything small and wild around the camera: reeds, water lilies, ferns, flowers, mushrooms and bushes */
type Bit = [g: T.BufferGeometry, color: string, own?: boolean];
/** Bits in one shape. `own` bits take the colour of the instance, the rest keep theirs. */
function shape(bits: Bit[]) {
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
      ...around(5, (a, i): Bit => [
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
      ...around(6, (a): Bit => [
        ball(Math.cos(a) * 0.07 - 0.02, 0.07, Math.sin(a) * 0.07, 0.09, 0.1, 0.09, 0),
        '#f6dfe2',
      ]),
      [ball(-0.02, 0.09, 0, 0.08, 0.08), '#f2cf73'],
    ]),
  fern: () =>
    shape(
      around(8, (a, i): Bit => [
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
      ].flatMap(([x, z, h], i): Bit[] => [
        [new T.CylinderGeometry(0.009, 0.012, h, 3, 1, true).translate(x!, h! / 2, z!), '#9ab365'],
        ...around(5, (a): Bit => [
          new T.CircleGeometry(0.046, 5)
            .rotateX(-Math.PI / 2 + 0.3)
            .translate(0, h!, 0.052)
            .rotateY(a + i)
            .translate(x!, 0, z!),
          '#fff',
          true,
        ]),
        [ball(x!, h! + 0.012, z!, 0.055, 0.05, 0.055, 0), '#f2cb62'],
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
      ...around(3, (a): Bit => [ball(Math.cos(a) * 0.08, 0.215, Math.sin(a) * 0.08, 0.035, 0.02, 0.035, 0), '#fbf4e4']),
      [ball(0, 0.25, 0, 0.04, 0.02, 0.04, 0), '#fbf4e4'],
    ]),
  bush: () =>
    shape([
      [ball(0, 0.26, 0, 0.8, 0.62, 0.74, 1), '#fff', true],
      [ball(0.32, 0.18, 0.12, 0.52, 0.42, 0.5, 1), '#e9ecd8', true],
      [ball(-0.28, 0.2, -0.14, 0.56, 0.46, 0.52, 1), '#dfe6cc', true],
      ...around(6, (a, i): Bit => [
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

const beds = Object.fromEntries(
  SPROUTS.map((kind) => {
    const material = patch(
      Object.assign(new T.MeshLambertMaterial({ side: T.DoubleSide }), { defines: { SWAY: SWAY[kind].toFixed(3) } }),
      (s) => {
        s.vertexShader = s.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nattribute vec3 aColor;attribute float aOwn;varying vec3 vTone;uniform float uT;',
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
vTone=aColor*mix(vec3(1.),instanceColor,aOwn)*(.72+.42*smoothstep(0.,.45,position.y));
vec2 o=instanceMatrix[3].xz;float lift=position.y*position.y*1.5;
transformed.xz+=SWAY*lift*vec2(sin(uT*1.3+o.x*.6+o.y*.3),cos(uT*1.05+o.y*.7));`,
          )
          .replace('#include <color_vertex>', '');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vTone;')
          .replace('#include <color_fragment>', 'diffuseColor.rgb=vTone;')
          // leaves are seen from both sides but always lit from above
          .replace(
            '#include <normal_fragment_begin>',
            'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;',
          );
        // no corner shadow on thin leaves, like the grass
        if (kind !== 'bush')
          s.fragmentShader = s.fragmentShader.replace(
            '#include <opaque_fragment>',
            '#include <opaque_fragment>\ngl_FragColor.a=0.;',
          );
      },
      [0.08, 14, 1],
    );
    // and no ink around something as small as a flower
    material.depthWrite = kind !== 'flower';
    // told apart here because the function above reads the same for all
    material.customProgramCacheKey = () => 'flora' + kind;
    const m = new T.InstancedMesh(SHAPES[kind](), material, ROOM[kind]);
    m.setColorAt(0, new T.Color());
    m.count = 0;
    m.frustumCulled = false;
    m.receiveShadow = true;
    m.castShadow = kind === 'bush';
    if (kind === 'flower') m.renderOrder = 0.6;
    scene.add(m);
    return [kind, m];
  }),
) as unknown as Record<SproutKind, T.InstancedMesh>;

const M = new T.Matrix4(),
  Q = new T.Quaternion(),
  UP = new T.Vector3(0, 1, 0),
  V = new T.Vector3(),
  Z = new T.Vector3(),
  C = new T.Color();
export function growFlora() {
  chartWoods();
  const { x: cx, y: cz } = U.gc.value,
    n = Object.fromEntries(SPROUTS.map((k) => [k, 0])) as Record<SproutKind, number>;
  for (const s of sprouts(cx, cz, SIZE)) {
    const i = n[s.kind],
      m = beds[s.kind];
    if (i >= ROOM[s.kind]) continue;
    // low at the edge of the square, so nothing pops up as it moves
    const edge = clamp((SIZE / 2 - Math.max(Math.abs(s.x - cx), Math.abs(s.z - cz))) / 5, 0, 1),
      size = s.size * edge;
    if (size < 0.1) continue;
    n[s.kind]++;
    m.setMatrixAt(i, M.compose(V.set(s.x, s.y - 0.01, s.z), Q.setFromAxisAngle(UP, s.tint * 40), Z.setScalar(size)));
    const l = TINTS[s.kind],
      // flowers of a meadow keep to a few colours
      t = s.kind === 'flower' ? noise(s.x * 0.16 + 3, s.z * 0.16) * 1.6 + s.tint * 0.3 : s.tint;
    m.setColorAt(i, C.set(l[Math.floor((t % 1) * l.length)]!).multiplyScalar(0.9 + s.tint * 0.2));
  }
  for (const k of SPROUTS) {
    beds[k].count = n[k];
    for (const a of [beds[k].instanceMatrix, beds[k].instanceColor!]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n[k] * a.itemSize);
      a.needsUpdate = true;
    }
  }
}
/** Too small to see from far away */
export function showFlora(dist: number) {
  for (const k of SPROUTS) beds[k].visible = beds[k].count > 0 && dist < (k === 'bush' || k === 'reed' ? 110 : 75);
}
