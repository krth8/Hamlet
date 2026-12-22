import * as T from 'three';
import { H, samp } from '../core/grid';
import { hash } from '../core/math';
import { st } from '../core/village';
import { U, scene } from './stage';
const puffs = (n: number, vs: string, fs: string) => {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute(
    'aS',
    new T.BufferAttribute(
      new Float32Array(n).map((_, i) => hash(i, 7)),
      1,
    ),
  );
  const m = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: U.t, ng: U.night, hor: U.hor, sc: U.sunC, uPx: U.px },
      vertexShader:
        'attribute float aS;uniform float uT,uPx,ng;varying float vA;void main(){vec3 p=position;float sz;' +
        vs +
        'vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=sz*uPx/-v.z;}',
      fragmentShader:
        'uniform vec3 hor,sc;uniform float ng;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;' +
        fs +
        '}',
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 3;
  scene.add(m);
  return m;
};
const PUFF = 16,
  smoke = puffs(
    60 * PUFF,
    'float a=fract(uT*.11+aS+float(gl_VertexID%16)/16.);p+=vec3(1.5*a*a+.18*sin(a*9.+aS*30.)*a,2.6*a,.6*a*a);sz=.3+1.25*a;vA=smoothstep(0.,.12,a)*(1.-a)*(1.-a)*.42;',
    'gl_FragColor=vec4(mix(hor,vec3(.9),.35)*mix(.95,.5,ng*ng)+sc*.1,vA*smoothstep(1.,.1,d));',
  );
const flies = puffs(
  70,
  'p+=vec3(sin(uT*.5+aS*40.),.4*sin(uT*.8+aS*90.),cos(uT*.4+aS*70.));sz=.16;vA=smoothstep(.5,1.,ng)*pow(.5+.5*sin(uT*2.+aS*200.),3.);',
  'if(vA<.01)discard;gl_FragColor=vec4(vec3(3.2,2.6,.7),vA*smoothstep(1.,.0,d));',
);

export function air() {
  const a = smoke.geometry.attributes.position!;
  let n = 0;
  for (const h of st.houses)
    if (!h.r && n < 60) {
      const c = Math.cos(h.a),
        s = Math.sin(h.a),
        u = h.w * 0.28,
        v = h.d * 0.18;
      for (let i = 0; i < PUFF; i++)
        a.setXYZ(n * PUFF + i, h.x + c * u + s * v, h.y + h.n * 1.95 + h.d * 0.56 + 1, h.z - s * u + c * v);
      n++;
    }
  smoke.geometry.setDrawRange(0, n * PUFF);
  a.needsUpdate = true;
  const f = flies.geometry.attributes.position!;
  for (let i = 0; i < 70; i++) {
    const x = U.gc.value.x + (hash(i, 1) - 0.5) * 34,
      z = U.gc.value.y + (hash(i, 2) - 0.5) * 34;
    f.setXYZ(i, x, Math.max(0, samp(H, x, z)) + 0.9, z);
  }
  f.needsUpdate = true;
}
