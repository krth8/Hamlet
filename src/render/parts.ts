import * as T from 'three';
import { noise } from '../core/math';
import { changedFrom } from '../generators/build';
import { batches, partNames, type PartName } from '../generators/parts';
import { ONE, patch, type Gloss } from './patch';
import { U, glassMat, scene } from './stage';
type Shader = T.WebGLProgramParametersWithUniforms;
function blob(detail = 2) {
  const g = new T.IcosahedronGeometry(0.5, detail),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k = 0.88 + 0.3 * noise(x * 7 + y * 5 + 20, z * 7 - y * 4 + 20);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    const v = new T.Vector3(p.getX(i), p.getY(i), p.getZ(i));
    const l = v.length();
    v.normalize().multiplyScalar(1);
    n.setXYZ(i, v.x + (l - 0.5) * 3, v.y, v.z + (l - 0.5) * 3);
  }
  return g;
}
const gable = new T.BufferGeometry().setFromPoints(
  [
    [-0.5, 0, -0.5],
    [-0.5, 0, 0.5],
    [-0.5, 1, 0],
    [0.5, 0, 0.5],
    [0.5, 0, -0.5],
    [0.5, 1, 0],
    [-0.5, 0, 0.5],
    [0.5, 0, 0.5],
    [0.5, 1, 0],
    [-0.5, 0, 0.5],
    [0.5, 1, 0],
    [-0.5, 1, 0],
    [0.5, 0, -0.5],
    [-0.5, 0, -0.5],
    [-0.5, 1, 0],
    [0.5, 0, -0.5],
    [-0.5, 1, 0],
    [0.5, 1, 0],
  ].map((a) => new T.Vector3(a[0], a[1], a[2])),
);
gable.computeVertexNormals();
// Bricks and tiles are plain 12-triangle boxes; the rounded edge is shaded per pixel instead of modelled.
function bevel(s: Shader) {
  pop(s);
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vL,vO;flat varying vec3 vZ;flat varying mat3 vB;')
    .replace(
      '/*sway*/',
      'vL=position;vO=normal;mat3 iB=mat3(instanceMatrix);vZ=vec3(length(iB[0]),length(iB[1]),length(iB[2]));vB=normalMatrix*mat3(iB[0]/vZ.x,iB[1]/vZ.y,iB[2]/vZ.z);',
    );
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vL,vO;flat varying vec3 vZ;flat varying mat3 vB;')
    .replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nvec3 be=(1.-smoothstep(vec3(0.),vec3(.045),(.5-abs(vL))*vZ))*(1.-abs(vO));normal=normalize(vB*(vO+sign(vL)*be*.9));',
    )
    .replace(
      '#include <color_fragment>',
      '#include <color_fragment>\nvec3 ed=(1.-smoothstep(vec3(0.),vec3(.022),(.5-abs(vL))*vZ))*(1.-abs(vO));diffuseColor.rgb*=1.-.3*max(ed.x,max(ed.y,ed.z));',
    );
}
/** Where the straight sides of a tile end and its rounded foot begins, and how long the foot is */
const FOOT = 0.18,
  TOE = 0.5 - FOOT;
/** A roof tile with a rounded foot at +z. The underside and the hidden end are left out. */
function shingle() {
  const line: [number, number][] = [[0.5, -0.5]];
  for (let i = 0; i <= 6; i++) line.push([Math.cos((i / 6) * Math.PI) * 0.5, FOOT + Math.sin((i / 6) * Math.PI) * TOE]);
  line.push([-0.5, -0.5]);
  const p: number[] = [],
    n: number[] = [];
  for (let i = 1; i < line.length - 1; i++)
    for (const [x, z] of [line[0]!, line[i + 1]!, line[i]!]) {
      p.push(x, 0.5, z);
      n.push(0, 1, 0);
    }
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = line[i]!,
      [c, d] = line[i + 1]!;
    for (const [x, y, z] of [
      [a, -0.5, b],
      [a, 0.5, b],
      [c, 0.5, d],
      [a, -0.5, b],
      [c, 0.5, d],
      [c, -0.5, d],
    ] as const) {
      p.push(x, y, z);
      const l = Math.hypot(d - b, a - c);
      n.push((d - b) / l, 0, (a - c) / l);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  return g;
}
/** Soft and a little domed, like baked clay, with an edge that catches the light */
function clay(s: Shader) {
  pop(s);
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vL,vO;flat varying vec3 vZ;flat varying mat3 vB;')
    .replace(
      '/*sway*/',
      'vL=position;vO=normal;mat3 iB=mat3(instanceMatrix);vZ=vec3(length(iB[0]),length(iB[1]),length(iB[2]));vB=normalMatrix*mat3(iB[0]/vZ.x,iB[1]/vZ.y,iB[2]/vZ.z);',
    );
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vL,vO;flat varying vec3 vZ;flat varying mat3 vB;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
 float low=max(0.,vL.z-${FOOT})/${TOE},side=vL.x*2.,rim=max(0.,1.-length(vec2(side,low)))*.5*vZ.x;
 vec2 out2=normalize(vec2(side,low)+vec2(1e-4,0.));
 // the course above shades the top of the tile
 diffuseColor.rgb*=mix(.78,1.04,smoothstep(-.45,.25,vL.z))*(1.-.2*(1.-smoothstep(0.,.02,rim))*vO.y);`,
    )
    .replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
 normal=normalize(vB*(vO+vO.y*vec3(side*.22+out2.x*.8*(1.-smoothstep(0.,.05,rim)),0.,low*.2+out2.y*.8*(1.-smoothstep(0.,.05,rim)))));`,
    );
}
function pop(s: Shader) {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aB;uniform float uT;varying float vS;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 vS=1.;float ag=clamp((uT-aB)/.45,0.,1.),bk=ag-1.;transformed*=max(0.,1.+2.7*bk*bk*bk+1.7*bk*bk);/*sway*/`,
    );
  s.fragmentShader =
    ONE +
    s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vS;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vS;');
}
function leaf(s: Shader) {
  pop(s);
  s.vertexShader = s.vertexShader.replace(
    '/*sway*/',
    'transformed.xz+=.03*sin(uT*1.3+instanceMatrix[3].x+position.y*4.);vS=.62+.75*smoothstep(-.5,.5,position.y);',
  );
}
/** A tuft of thin blades, each ending in an ear */
function tuft() {
  const p: number[] = [],
    n: number[] = [];
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4,
      foot = 0.12 + 0.03 * (k % 3),
      lean = 0.14 + 0.05 * (k % 4),
      high = 0.8 + 0.2 * ((k * 0.37) % 1),
      [x, z] = [Math.cos(a), Math.sin(a)],
      // across the blade
      [u, v] = [Math.cos(a + 1.1), Math.sin(a + 1.1)],
      at = (t: number, w: number): [number, number, number] => [
        x * (foot + lean * t * t) + u * w,
        high * t,
        z * (foot + lean * t * t) + v * w,
      ],
      line = [at(0, 0.02), at(0.62, 0.024), at(0.8, 0.06), at(1, 0)],
      back = [at(0, -0.02), at(0.62, -0.024), at(0.8, -0.06), at(1, 0)];
    for (let i = 0; i < 3; i++)
      for (const t of [
        [line[i]!, back[i]!, line[i + 1]!],
        [back[i]!, back[i + 1]!, line[i + 1]!],
      ])
        for (const [side, q] of [t, [...t].reverse()].entries())
          for (const c of q) {
            p.push(...c);
            n.push(v * (side ? 0.4 : -0.4), 0.9, u * (side ? -0.4 : 0.4));
          }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  return g;
}
/** Waves of wind go over the corn */
function corn(s: Shader) {
  pop(s);
  s.vertexShader = s.vertexShader.replace(
    '/*sway*/',
    `vec3 ip=instanceMatrix[3].xyz;transformed.xz+=(.05+.09*sin(uT*1.2+ip.x*.5+ip.z*.3)+.03*sin(uT*2.9+ip.x*3.))*position.y*position.y;vS=mix(.62,1.2,smoothstep(0.,.8,position.y));`,
  );
  // brush marks, like the tufts of grass: no ink and no corner shadow
  s.fragmentShader = s.fragmentShader.replace(
    '#include <opaque_fragment>',
    '#include <opaque_fragment>\ngl_FragColor.a=0.;',
  );
}
/** Turns about its own axle */
function turning(s: Shader) {
  pop(s);
  const turn = 'float tw=-uT*.7;mat2 tm=mat2(cos(tw),sin(tw),-sin(tw),cos(tw));';
  s.vertexShader = s.vertexShader
    .replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>\n${turn}objectNormal.xy=tm*objectNormal.xy;`,
    )
    .replace('/*sway*/', 'transformed.xy=tm*transformed.xy;');
}
/** A water wheel of radius 1 and width 1, facing z */
function wheel() {
  const parts: T.BufferGeometry[] = [],
    add = (w: number, h: number, d: number, out: number, a: number, z = 0) =>
      parts.push(new T.BoxGeometry(w, h, d).translate(0, out, z).rotateZ(a));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    add(0.05, 0.3, 0.9, 0.87, a);
    for (const z of [-0.45, 0.45]) {
      add(0.5, 0.1, 0.07, 0.8, a, z);
      if (i % 2) add(0.07, 0.8, 0.07, 0.4, a, z);
    }
  }
  add(0.16, 0.16, 1.5, 0, 0);
  return join(parts);
}
function join(parts: T.BufferGeometry[]) {
  const g = new T.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const all = parts.flatMap((p) => Array.from(p.toNonIndexed().attributes[name]!.array));
    g.setAttribute(name, new T.Float32BufferAttribute(all, 3));
  }
  return g;
}
/** The four sails of a mill, radius 1: their cloth, or the wood it is tied to */
function sails(cloth: boolean) {
  const parts: T.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4,
      add = (w: number, h: number, d: number, x: number, y: number, z: number) =>
        parts.push(new T.BoxGeometry(w, h, d).translate(x, y, z).rotateZ(a));
    if (cloth) add(0.21, 0.7, 0.025, 0.13, 0.62, 0.02);
    else {
      add(0.05, 1, 0.07, 0, 0.5, 0);
      add(0.02, 0.72, 0.045, 0.24, 0.62, 0.02);
      for (let k = 0; k < 6; k++) add(0.25, 0.018, 0.05, 0.12, 0.28 + k * 0.137, 0.025);
    }
  }
  return join(parts);
}
/** Window panes mirror a little sky, and flash when the sun or moon stands right */
function pane(s: Shader) {
  pop(s);
  Object.assign(s.uniforms, { uSun: U.sun, uSunC: U.sunC, uHor: U.hor });
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vP;')
    .replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;',
    );
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vP;uniform vec3 uSun,uSunC,uHor;')
    .replace(
      '#include <opaque_fragment>',
      `vec3 pn=normalize(cross(dFdx(vP),dFdy(vP))),pv=normalize(cameraPosition-vP);
 // old glass is never quite flat
 pn=normalize(pn+.05*sin(vP.yzx*7.+vP.zxy*4.));
 vec3 pr=reflect(-pv,pn);float pf=pow(1.-saturate(dot(pn,pv)),3.);
 outgoingLight+=uHor*(.06+.5*pf)*smoothstep(-.1,.5,pr.y)+uSunC*(1.4*pow(saturate(dot(pr,uSun)),60.)+.22*pow(saturate(dot(pr,uSun)),8.));
#include <opaque_fragment>`,
    );
}
/** Bricks and tiles painted on one flat surface. The define picks how the pattern wraps. */
function clad(s: Shader) {
  pop(s);
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vL,vO;flat varying vec3 vZ;')
    .replace(
      '/*sway*/',
      'vL=position;vO=normal;mat3 iB=mat3(instanceMatrix);vZ=vec3(length(iB[0]),length(iB[1]),length(iB[2]));',
    );
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vL,vO;flat varying vec3 vZ;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
 vec2 q,z=vec2(.47,.245);float up=(vL.y+.5)*vZ.y,turn=atan(vL.x,vL.z);
 #ifdef WALL
 q=vec2(abs(vO.x)>.5?vL.z*vZ.z:vL.x*vZ.x,up);
 #endif
 #ifdef DRUM
 q=vec2(turn*vZ.x*.5,up);
 #endif
 #ifdef SLAB
 z=vec2(.31,.33);q=vec2(vL.x*vZ.x,vL.z*vZ.z+9.);
 #endif
 #ifdef SPIRE
 z=vec2(.33,.3);q=vec2(turn*(floor((vZ.y-up)/z.y)+.5)*z.y*vZ.x*.5/vZ.y,vZ.y-up);
 #endif
 q/=z;q.x+=.5*mod(floor(q.y),2.);vec2 id=floor(q),f=.5-abs(fract(q)-.5);
 #ifdef SLAB
 // rounded feet, like the tiles seen up close
 f.y=min(f.y,max(0.,1.-fract(q.y)-.4*pow(abs(fract(q.x)*2.-1.),3.)));
 #endif
 float gap=1.-smoothstep(.02,.05,min(f.x*z.x,f.y*z.y)),far=smoothstep(.25,.9,fwidth(q.y));
 diffuseColor.rgb*=mix((.84+.3*fract(sin(dot(id,vec2(12.99,78.23)))*43758.5))*(1.-.38*gap),.92,far);`,
    );
}
const box = () => new T.BoxGeometry(1, 1, 1);
/** Shape, shader and how it glints */
const shapes: Record<PartName, [T.BufferGeometry, (s: Shader) => void, Gloss?]> = {
  stone: [box(), bevel, [0.1, 18]],
  tile: [shingle(), clay, [0.2, 22]],
  box: [box(), pop, [0.08, 16]],
  glass: [box(), pane],
  gable: [gable, pop],
  cyl: [new T.CylinderGeometry(0.5, 0.5, 1, 24), pop, [0.12, 20]],
  cone: [new T.ConeGeometry(0.5, 1, 18), pop, [0.1, 12, 1]],
  trunk: [new T.CylinderGeometry(0.32, 0.5, 1, 7), pop],
  leaf: [blob(), leaf, [0.13, 12, 1]],
  bud: [blob(0), leaf, [0.13, 12, 1]],
  straw: [tuft(), corn, [0.12, 12, 1]],
  wall: [box(), clad, [0.12, 16]],
  slab: [box(), clad, [0.26, 24]],
  drum: [new T.CylinderGeometry(0.5, 0.5, 1, 16), clad, [0.12, 16]],
  spire: [new T.ConeGeometry(0.5, 1, 16), clad, [0.26, 24]],
  wheel: [wheel(), turning],
  sail: [sails(true), turning],
  spar: [sails(false), turning],
};
const meshes = {} as Record<PartName, T.InstancedMesh>;
for (const k of partNames) {
  const b = batches[k],
    [g, f, gloss] = shapes[k],
    lit = k !== 'glass';
  g.setAttribute('aB', new T.InstancedBufferAttribute(b.birth, 1));
  const material = lit ? new T.MeshLambertMaterial() : glassMat;
  if (f === clad) material.defines = { [k.toUpperCase()]: 1 };
  const m = new T.InstancedMesh(g, patch<T.Material>(material, f, gloss), 0);
  m.instanceMatrix = new T.InstancedBufferAttribute(b.matrix, 16);
  m.instanceColor = new T.InstancedBufferAttribute(b.color, 3);
  m.frustumCulled = false;
  m.castShadow = m.receiveShadow = lit;
  if (k === 'straw') {
    material.depthWrite = false;
    m.renderOrder = 0.6;
    m.castShadow = false;
  }
  scene.add(m);
  meshes[k] = m;
}
/** Tree crowns are the heaviest shapes, so from afar they use rounder numbers. */
const crown = shapes.leaf[0],
  crownFar = blob(1);
crownFar.setAttribute('aB', crown.attributes.aB!);
export const farCrowns = (far: boolean) => void (meshes.leaf.geometry = far ? crownFar : crown);

/** Send changed instances to the GPU. */
export function uploadParts() {
  for (const k of partNames) {
    const m = meshes[k],
      from = changedFrom[k],
      n = (m.count = batches[k].count);
    if (from >= n) continue;
    for (const a of [m.instanceMatrix, m.instanceColor!, m.geometry.attributes.aB as T.InstancedBufferAttribute]) {
      a.addUpdateRange(from * a.itemSize, (n - from) * a.itemSize);
      a.needsUpdate = true;
    }
  }
}
