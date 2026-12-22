import * as T from 'three';
import { C, H, N, NN, S, W } from '../core/grid';
import { NOISE } from './glsl';
import { patch } from './patch';
import { scene } from './stage';
const idx = new Uint32Array((N - 1) * (N - 1) * 6);
for (let j = 0, k = 0; j < N - 1; j++)
  for (let i = 0; i < N - 1; i++) {
    const a = j * N + i;
    idx.set([a, a + N, a + 1, a + 1, a + N, a + N + 1], k);
    k += 6;
  }

export function grid() {
  const g = new T.BufferGeometry(),
    p = new Float32Array(NN * 3);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      p[(j * N + i) * 3] = i * C - S / 2;
      p[(j * N + i) * 3 + 2] = j * C - S / 2;
    }
  g.setAttribute('position', new T.BufferAttribute(p, 3));
  g.setIndex(new T.BufferAttribute(idx, 1));
  return g;
}

export const gG = grid();
gG.setAttribute('normal', new T.BufferAttribute(new Float32Array(NN * 3), 3));
/**
 * One painted ground for all land. `start` reads paths and wear from the village, `wild` works out its colours per pixel
 * and `far` per corner, which is enough at a distance.
 */
export function groundMaterial(kind: 'start' | 'wild' | 'far') {
  const m = new T.MeshLambertMaterial();
  m.defines = { [kind.toUpperCase()]: 1 };
  return patch(m, (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW,vN;varying vec4 vC;\n' + NOISE)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvW=position;vN=normal;\n#ifdef FAR\nvC=vec4(sqrt(grassC(position.xz)),vn(position.xz*.6));\n#endif\n',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vW,vN;varying vec4 vC;\n' +
          NOISE +
          `
  vec3 cob(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),o=vec2(h21(i+g),h21(i+g+31.))*.8+.1;float d=length(g+o-f);if(d<a){b=a;a=d;id=h21(i+g+5.);}else if(d<b)b=d;}return vec3(a,b-a,id);}`,
      )
      .replace(
        '#include <color_fragment>',
        `
  vec2 p=vW.xz;vec3 n=normalize(vN);
  #ifdef START
  vec4 m=mAt(p),bk=texture2D(uG,p/56.+.5);
  #else
  vec4 m=vec4(0.);
  #ifdef FAR
  vec4 bk=vC;
  #else
  vec4 bk=vec4(sqrt(grassC(p)),fb(p*1.3));
  #endif
  #endif
  float q=bk.a,fine=vn(p*9.);
  vec3 col=bk.rgb*bk.rgb;
  float fl=step(.965,h21(floor(p*4.5)))*smoothstep(.16,.08,length(fract(p*4.5)-.5))*smoothstep(.45,.6,vn(p*.35+60.));
  col=mix(col,h21(floor(p*4.5)+9.)>.5?vec3(.9,.85,.7):vec3(.85,.4,.35),fl);
  float rk=smoothstep(.80,.68,n.y+(q-.5)*.18);if(rk>.01){float strata=vn(vec2(vW.y*3.2+q*1.6,(p.x+p.y)*.25));
  vec3 rock=mix(vec3(.2,.185,.165),vec3(.46,.42,.36),strata*.65+fine*.25);
  rock=mix(rock,vec3(.17,.23,.07),smoothstep(.55,.75,fb(p*.9+4.))*.6);
  col=mix(col,rock,rk);}
  #ifndef START
  float hi=smoothstep(24.,40.,vW.y+(q-.5)*14.);col=mix(col,mix(vec3(.30,.29,.25),vec3(.44,.42,.37),q),hi*.85);
  col=mix(col,vec3(.86,.89,.93),smoothstep(44.,54.,vW.y+(vn(p*.11)-.5)*16.)*smoothstep(.45,.7,n.y));
  #endif
  vec3 sand=mix(vec3(.52,.42,.26),vec3(.68,.58,.39),fine*.5+q*.5);
  col=mix(col,sand,smoothstep(.55,.2,vW.y+(q-.5)*.5));
  col=mix(col,mix(vec3(.17,.14,.09),vec3(.33,.29,.2),fine),smoothstep(.55,.9,m.b+(q-.5)*.4));
  float pa=smoothstep(.35,.6,m.r+(q-.5)*.45);vec3 cb=pa>.01?cob(p*2.7):vec3(0.);
  vec3 dirt=mix(vec3(.3,.22,.13),vec3(.45,.35,.21),q);
  col=mix(col,mix(dirt,vec3(.5,.45,.37)*(.75+.5*cb.z),smoothstep(.05,.16,cb.y)*step(.3,cb.z)),pa);
  col*=1.-.45*m.g; col*=mix(1.,.45,smoothstep(0.,-1.6,vW.y));
  diffuseColor.rgb=col;`,
      );
  });
}
const ground = new T.Mesh(gG, groundMaterial('start'));
ground.receiveShadow = ground.castShadow = true;
ground.frustumCulled = false;
scene.add(ground);
/** Copy the height grid into the mesh and work out normals. */
export function shapeGround(water: Float32Array) {
  const p = gG.attributes.position!.array as Float32Array,
    n = gG.attributes.normal!.array as Float32Array;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      p[k * 3 + 1] = H[k]!;
      water[k * 3 + 1] = W[k]!;
      const a = H[i ? k - 1 : k]! - H[i < N - 1 ? k + 1 : k]!,
        b = H[j ? k - N : k]! - H[j < N - 1 ? k + N : k]!,
        c = 2 * C,
        l = 1 / Math.hypot(a, b, c);
      n[k * 3] = a * l;
      n[k * 3 + 1] = c * l;
      n[k * 3 + 2] = b * l;
    }
  gG.attributes.position!.needsUpdate = gG.attributes.normal!.needsUpdate = true;
}
