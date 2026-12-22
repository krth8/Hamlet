import * as T from 'three';
import { H, N, S, gx, mask } from '../core/grid';
import { clamp, noise, rng, ss } from '../core/math';
import { touch } from '../state';
import { gG } from './ground';
import { ONE, patch } from './patch';
import { U, scene } from './stage';
let grass: T.Mesh<T.InstancedBufferGeometry>,
  blades = 0;
export const quality = { grass: 1 };
const GN = touch ? 30000 : 60000,
  gO = new Float32Array(GN * 4),
  gA = new Float32Array(GN * 4),
  gB = new Float32Array(GN * 3),
  gWide = { value: 1 };
{
  const g = new T.InstancedBufferGeometry(),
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
    const x = (r() - 0.5) * S,
      z = (r() - 0.5) * S,
      o = r();
    gO.set([x, z, o, (0.55 + 0.9 * o) * (0.6 + 0.8 * noise(x * 0.5, z * 0.5))], i * 4);
  }
  g.setAttribute('aA', new T.InstancedBufferAttribute(gA, 4));
  g.setAttribute('aN', new T.InstancedBufferAttribute(gB, 3));
  const m = new T.Mesh(
    g,
    patch(new T.MeshLambertMaterial({ side: T.DoubleSide }), (s) => {
      s.uniforms.uWide = gWide;
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nattribute vec4 aA;attribute vec3 aN;varying vec3 vG;uniform float uT,uWide;uniform sampler2D uG;`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          'vec3 objectNormal=vec3(aN.x,sqrt(max(.01,1.-aN.x*aN.x-aN.y*aN.y)),aN.y);',
        )
        .replace(
          '#include <begin_vertex>',
          `float a=aN.z*40.,ca=cos(a),sa=sin(a);vec3 q=position*aA.w;q.xz*=mix(1.,uWide,step(position.y,.01));q.xz=mat2(ca,sa,-sa,ca)*q.xz;
   float ws=.5+.25*sin(aA.x*.5+uT*1.1)+.25*sin(aA.z*.6-aA.x*.25+uT*.7);q.xz+=vec2(.8,.35)*(ws-.4)*q.y*.9;
   vec3 gc=texture2D(uG,aA.xz/${S}.+.5).rgb;vG=gc*gc*(position.y>.01?1.55:.95);if(aN.z>.993&&position.y>.01)vG=vec3(.62,.6,.3);vec3 transformed=q+aA.xyz;`,
        );
      s.fragmentShader =
        ONE +
        s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vG;')
          .replace('#include <color_fragment>', 'diffuseColor.rgb=vG;')
          .replace(
            '#include <normal_fragment_begin>',
            'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;',
          );
    }),
  );
  m.frustumCulled = false;
  m.receiveShadow = true;
  m.renderOrder = 0.5;
  scene.add(m);
  grass = m;
}

export function growGrass() {
  const nr = gG.attributes.normal!.array;
  let n = 0;
  for (let i = 0; i < GN; i++) {
    const x = gO[i * 4],
      z = gO[i * 4 + 1],
      u = gx(x),
      v = gx(z),
      a = u | 0,
      b = v | 0,
      f = u - a,
      g = v - b,
      k = b * N + a,
      w0 = (1 - f) * (1 - g),
      w1 = f * (1 - g),
      w2 = (1 - f) * g,
      w3 = f * g,
      h = H[k] * w0 + H[k + 1] * w1 + H[k + N] * w2 + H[k + N + 1] * w3;
    if (h < 0.46) continue;
    const m = (q: number) =>
      mask[k * 4 + q] * w0 + mask[k * 4 + 4 + q] * w1 + mask[(k + N) * 4 + q] * w2 + mask[(k + N) * 4 + 4 + q] * w3;
    if (m(0) > 76 || m(1) > 115 || m(2) > 153) continue;
    const c = (g > 0.5 ? k + N : k) + (f > 0.5 ? 1 : 0),
      ny = nr[c * 3 + 1];
    if (ny < 0.77) continue;
    const s =
      gO[i * 4 + 3] * ss(0.45, 0.75, h) * ss(0.76, 0.86, ny) * (1 - ss(20, 28, Math.max(Math.abs(x), Math.abs(z))));
    if (s < 0.08) continue;
    gA[n * 4] = x;
    gA[n * 4 + 1] = h - 0.02;
    gA[n * 4 + 2] = z;
    gA[n * 4 + 3] = s;
    gB[n * 3] = nr[c * 3];
    gB[n * 3 + 1] = nr[c * 3 + 2];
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
  const f = clamp(44 / dist, touch ? 0.4 : 0.7, 1) * quality.grass * (1 - 0.86 * U.ink.value);
  grass.geometry.instanceCount = (blades * f) | 0;
  // drawn tufts are brush marks, not outlined shapes, so they stay out of the depth the ink lines are found in
  (grass.material as T.Material).depthWrite = U.ink.value < 0.5;
  gWide.value = Math.min(1.7, 1 / Math.sqrt(f));
}
