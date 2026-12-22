import * as T from 'three';
import { groundAt } from '../core/grid';
import { ACTS, type Look } from '../life/being';
import { beings } from '../life/life';
import { touch } from '../state';
import { patch } from './patch';
import { cam, scene } from './stage';

/** Which part of the body something belongs to, and so how it moves. Known to the shader below. */
const BODY = 0,
  LEG = 1,
  OTHER = 2,
  HEAD = 3;
interface Bit {
  g: T.BufferGeometry;
  color: string;
  /** 1 or 2: coloured by the tints of the one it belongs to instead */
  tint?: 1 | 2;
  limb?: number;
  /** what a limb turns about */
  y?: number;
  z?: number;
}
const ball = (x: number, y: number, z: number, w: number, h: number, d: number, detail = 2) =>
  new T.IcosahedronGeometry(0.5, detail).scale(w, h, d).translate(x, y, z);
const leg = (x: number, z: number, y: number, w: number) =>
  new T.CylinderGeometry(w * 0.55, w * 0.45, y, 7).translate(x, y / 2, z);

/** One shape out of many bits, with everything the shader needs to move them */
function assemble(bits: Bit[]) {
  const data: Record<string, number[]> = { position: [], normal: [], aColor: [], aTint: [], aLimb: [] },
    c = new T.Color();
  for (const b of bits) {
    const g = b.g.index ? b.g.toNonIndexed() : b.g,
      n = g.attributes.position!.count;
    c.set(b.color);
    data.position!.push(...g.attributes.position!.array);
    data.normal!.push(...g.attributes.normal!.array);
    for (let i = 0; i < n; i++) {
      data.aColor!.push(c.r, c.g, c.b);
      data.aTint!.push(b.tint ?? 0);
      data.aLimb!.push(b.y ?? 0, b.z ?? 0, b.limb ?? BODY);
    }
  }
  const out = new T.BufferGeometry();
  for (const [k, v] of Object.entries(data))
    out.setAttribute(k, new T.Float32BufferAttribute(v, k === 'aTint' ? 1 : 3));
  return out;
}
const SHAPES: Record<Look, () => T.BufferGeometry> = {
  sheep() {
    const wool: Bit[] = [
      ball(0, 0.46, -0.02, 0.5, 0.46, 0.7),
      ball(0.1, 0.52, 0.14, 0.34, 0.36, 0.36, 1),
      ball(-0.1, 0.53, 0.02, 0.36, 0.36, 0.36, 1),
      ball(0.09, 0.52, -0.16, 0.36, 0.36, 0.36, 1),
      ball(-0.09, 0.5, -0.24, 0.3, 0.32, 0.28, 1),
      ball(0, 0.47, -0.39, 0.14, 0.17, 0.14, 1),
    ].map((g) => ({ g, color: '#fff', tint: 1 }));
    const head = { limb: HEAD, y: 0.56, z: 0.26 };
    return assemble([
      ...wool,
      { g: ball(0, 0.6, 0.42, 0.21, 0.24, 0.3), color: '#fff', tint: 2, ...head },
      { g: ball(0, 0.7, 0.34, 0.24, 0.17, 0.22, 1), color: '#fff', tint: 1, ...head },
      ...[-1, 1].flatMap((e): Bit[] => [
        {
          g: ball(0, 0, 0, 0.15, 0.05, 0.08, 1)
            .rotateZ(e * -0.35)
            .translate(e * 0.15, 0.64, 0.35),
          color: '#fff',
          tint: 2,
          ...head,
        },
        { g: ball(e * 0.085, 0.64, 0.51, 0.035, 0.05, 0.035, 1), color: '#2b2118', ...head },
        { g: leg(e * 0.13, 0.19, 0.32, 0.085), color: '#fff', tint: 2, limb: e > 0 ? LEG : OTHER, y: 0.32, z: 0.19 },
        { g: leg(e * 0.13, -0.24, 0.32, 0.085), color: '#fff', tint: 2, limb: e > 0 ? OTHER : LEG, y: 0.32, z: -0.24 },
      ]),
    ]);
  },
};

const MOVE = `
attribute vec3 aColor,aLimb,iTa,iTb;attribute float aTint;attribute vec4 iM;varying vec3 vTone;
// iM: stride, how fast, how settled, what they are busy with
float bend(){float swing=sin(iM.x)*min(iM.y*.55,.75),busy=iM.z;int act=int(iM.w+.5),limb=int(aLimb.z+.5);
 if(limb==1||limb==2)return (limb==1?swing:-swing)*(1.);
 if(limb==3)return act==1?busy*(1.05+.12*sin(uT*7.+iM.x)):act==2?busy*.45:.06*sin(iM.x*2.)*min(iM.y,1.);
 return 0.;}
vec2 turned(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
`;
const LAY = `if(int(iM.w+.5)==2){float k=iM.z;bool l=aLimb.z>.5&&aLimb.z<2.5;if(l)transformed.y*=1.-.8*k;else transformed.y-=.22*k;}`;

const CAP = touch ? 90 : 240;
interface Crowd {
  mesh: T.InstancedMesh;
  move: T.InstancedBufferAttribute;
  tints: T.InstancedBufferAttribute[];
}
function crowd(look: Look): Crowd {
  const g = SHAPES[look](),
    attribute = (name: string, n: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(CAP * n), n);
      a.setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    },
    move = attribute('iM', 4),
    tints = [attribute('iTa', 3), attribute('iTb', 3)];
  const m = patch(
    new T.MeshLambertMaterial(),
    (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT;' + MOVE)
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\nfloat be=bend();objectNormal.zy=turned(objectNormal.zy,-be);',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vTone=aTint>1.5?iTb:aTint>.5?iTa:aColor;vTone*=.8+.3*smoothstep(0.,.75,position.y);
transformed.zy=turned(position.zy-aLimb.yx,-be)+aLimb.yx;
transformed.y+=abs(sin(iM.x))*.035*min(iM.y,1.5);${LAY}`,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTone;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=vTone;');
    },
    [0.1, 12, 1],
  );
  const mesh = new T.InstancedMesh(g, m, CAP);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, move, tints };
}
const crowds = {} as Partial<Record<Look, Crowd>>;

/** The real shadows are only redrawn when the village changes, so those who move have a soft one of their own */
const shade = new T.InstancedMesh(
  new T.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2),
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    vertexShader:
      'varying vec2 vP;void main(){vP=position.xz*2.;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 vP;void main(){gl_FragColor=vec4(.06,.07,.05,.42*smoothstep(1.,.25,length(vP)));}',
  }),
  CAP * 2,
);
shade.frustumCulled = false;
shade.renderOrder = 1;
scene.add(shade);

const M = new T.Matrix4(),
  Q = new T.Quaternion(),
  L = new T.Quaternion(),
  E = new T.Euler(),
  V = new T.Vector3(),
  U = new T.Vector3(),
  Z = new T.Vector3(),
  UP = new T.Vector3(0, 1, 0),
  col = new T.Color();
const FAR = touch ? 70 : 110;

/** Show everyone who is near enough to be seen */
export function drawCreatures() {
  const n: Partial<Record<Look, number>> = {};
  let shadows = 0;
  for (const b of beings) {
    const y = groundAt(b.x, b.z);
    if (V.set(b.x, y, b.z).distanceToSquared(cam.position) > FAR * FAR) continue;
    const c = (crowds[b.look] ??= crowd(b.look)),
      i = n[b.look] ?? 0;
    if (i >= CAP) continue;
    n[b.look] = i + 1;
    const e = 0.25,
      // pops up a little too big before it settles, like the buildings do
      q = b.here - 1,
      size = b.size * Math.max(0.001, 1 + 2.7 * q * q * q + 1.7 * q * q);
    U.set(
      groundAt(b.x - e, b.z) - groundAt(b.x + e, b.z),
      2 * e,
      groundAt(b.x, b.z - e) - groundAt(b.x, b.z + e),
    ).normalize();
    L.setFromUnitVectors(UP, U);
    M.compose(V, Q.setFromEuler(E.set(0, b.a, 0)).premultiply(L), Z.setScalar(size));
    c.mesh.setMatrixAt(i, M);
    c.move.setXYZW(i, b.step, b.v / b.size, b.settled, ACTS.indexOf(b.act));
    b.tints.forEach((t, k) => col.set(t).toArray(c.tints[k]!.array, i * 3));
    M.compose(V.addScaledVector(U, 0.03), Q, Z.set(size * 0.72, size, size * 1.05));
    shade.setMatrixAt(shadows++, M);
  }
  shade.count = shadows;
  if (shadows) shade.instanceMatrix.needsUpdate = true;
  for (const [k, c] of Object.entries(crowds) as [Look, Crowd][]) {
    c.mesh.count = n[k] ?? 0;
    if (c.mesh.count) for (const a of [c.mesh.instanceMatrix, c.move, ...c.tints]) a.needsUpdate = true;
  }
}
