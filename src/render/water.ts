import * as T from 'three';
import { CELLS, N, SIDE, TILES, W, at, flow, opened } from '../core/grid';
import { NOISE } from './glsl';
import { LAND } from './patch';
import { U, scene } from './stage';
const wMat = new T.ShaderMaterial({
  transparent: true,
  uniforms: {
    ...LAND,
    uT: U.t,
    s: U.sun,
    sc: U.sunC,
    hor: U.hor,
    top: U.top,
    ng: U.night,
    fog: U.fog,
  },
  vertexShader:
    'attribute vec2 aF;varying vec2 vF;varying vec3 vW;void main(){vF=aF;vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}',
  fragmentShader:
    NOISE +
    `uniform float uT,ng;uniform vec2 fog;uniform vec3 s,sc,hor,top;varying vec2 vF;varying vec3 vW;
 float wv(vec2 p){float l=length(vF);if(l<.05)return vn(p*1.1+uT*.22)*.6+vn(p*2.3-uT*.3)*.4;
  float a=fract(uT*.45),b=fract(uT*.45+.5);vec2 f=vF*2.4;return mix(vn((p-f*a)*3.),vn((p-f*b)*3.+17.),abs(a*2.-1.));}
 void main(){vec2 p=vW.xz;
  #ifndef CREEK
  if(open(p)&&mAt(p).a<.5)discard;
  #endif
  float cr=step(.05,length(vF));float mr=max(abs(p.x),abs(p.y));float d=open(p)?vW.y-hAt(p):mix(vW.y-wAt(p),1.8,smoothstep(700.,750.,mr));
  #ifdef CREEK
  if(vW.y<.02)discard;
  #endif
  float e=.12,w=wv(p);vec3 g=cross(dFdy(vW),dFdx(vW));g=dot(g,g)>1e-12?normalize(g):vec3(0.,1.,0.);if(g.y<0.)g=-g;
  vec3 n=normalize(vec3((w-wv(p+vec2(e,0)))*.55,1.,(w-wv(p+vec2(0,e)))*.55));vec3 v=normalize(cameraPosition-vW);
  float fr=pow(1.-max(dot(n,v),0.),4.);vec3 c=mix(vec3(.16,.42,.38),vec3(.03,.17,.22),smoothstep(0.,2.2,d))*mix(1.,.35,ng*ng);
  c=mix(c,mix(hor,top,.35),clamp(.12+fr*.8,0.,.8));c+=sc*pow(max(dot(reflect(-s,n),v),0.),140.)*.9;
  float edge=smoothstep(.16,.02,d+(w-.5)*.16);float fall=smoothstep(.96,.8,g.y)*smoothstep(.4,.7,w);
  float ring=smoothstep(.06,0.,abs(d-.32-.1*sin(uT*.8+vn(p*.4)*6.))-.015)*smoothstep(.5,.7,vn(p*1.6+uT*.1))*(1.-cr);
  float foam=clamp(edge*.75+fall+ring*.5+cr*smoothstep(.7,.86,w)*.45,0.,1.);c=mix(c,vec3(.88,.93,.9)*mix(1.,.45,ng*ng),foam);
  float al=mix(.62,.95,smoothstep(0.,1.6,d));al=max(al,foam);
  float fg=smoothstep(fog.x,fog.y,length(cameraPosition-vW));gl_FragColor=vec4(mix(c,hor,fg),max(al,fg));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,
});
const sG = new T.PlaneGeometry(2600, 2600);
sG.rotateX(-Math.PI / 2);
sG.setAttribute('aF', new T.BufferAttribute(new Float32Array(8), 2));
const sea = new T.Mesh(sG, wMat);
scene.add(sea);
const cM = wMat.clone();
cM.uniforms = wMat.uniforms;
cM.defines = { CREEK: 1 };
const L = CELLS + 1,
  creeks: (T.Mesh | undefined)[] = Array(TILES);
/** The surface of the streams in one tile, only where there is water */
export function shapeCreek(t: number) {
  const old = creeks[t];
  if (old) {
    scene.remove(old);
    old.geometry.dispose();
    creeks[t] = undefined;
  }
  if (!opened[t]) return;
  const i0 = (t % SIDE) * CELLS,
    j0 = Math.floor(t / SIDE) * CELLS,
    id = new Map<number, number>(),
    pos: number[] = [],
    dir: number[] = [],
    idx: number[] = [];
  const add = (c: number) => {
    let k = id.get(c);
    if (k === undefined) {
      id.set(c, (k = id.size));
      pos.push(at(c % N), W[c]!, at(Math.floor(c / N)));
      dir.push(flow[c * 2]!, flow[c * 2 + 1]!);
    }
    return k;
  };
  for (let j = 0; j < L - 1; j++)
    for (let i = 0; i < L - 1; i++) {
      const c = (j0 + j) * N + i0 + i;
      if (!(W[c]! + W[c + 1]! + W[c + N]! + W[c + N + 1]!)) continue;
      idx.push(add(c), add(c + N), add(c + 1), add(c + 1), add(c + N), add(c + N + 1));
    }
  if (!idx.length) return;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('aF', new T.Float32BufferAttribute(dir, 2));
  g.setIndex(idx);
  const m = (creeks[t] = new T.Mesh(g, cM));
  m.renderOrder = 1;
  scene.add(m);
}
