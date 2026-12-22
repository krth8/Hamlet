import * as T from 'three';
import { TILE } from '../core/grid';
import { touch } from '../state';
import { NOISE } from './glsl';
import { R3, U, balance, cam, scene } from './stage';

export const FX = { ao: 0.7, dof: 0.55, glow: 0.5, mist: 0.5, lens: 0.25, ink: 1, line: 0.5 };
try {
  Object.assign(FX, JSON.parse(localStorage.getItem('lysningen-fx') ?? '{}'));
} catch {}
const rt = (o: T.RenderTargetOptions = {}) =>
  new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...o });
const hdr: T.RenderTargetOptions = R3.extensions.has('EXT_color_buffer_float')
  ? { format: T.RGBFormat, internalFormat: 'R11F_G11F_B10F' as T.PixelFormatGPU }
  : {}; // half the memory traffic of RGBA16F
const rS = rt({ depthBuffer: true, samples: touch ? 2 : 4, ...hdr }),
  rA = rt(),
  rA2 = rt(),
  rC = rt(),
  rD = rt(),
  bl = [0, 1, 2, 3, 4].map(() => rt(hdr)),
  bu = [0, 1, 2, 3].map(() => rt(hdr));
rS.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
type Uniforms = Record<string, T.IUniform>;
const X = {
  tD: { value: rS.depthTexture },
  vw: { value: new T.Vector4() },
  px: { value: new T.Vector2() },
  fA: { value: new T.Vector4() },
  lens: { value: 0 },
  line: { value: 0 },
  cm: { value: new T.Matrix4() },
  tF: { value: null as T.Texture | null },
};
const VP = `uniform sampler2D tD,tA,tB,tC,tF;uniform vec4 vw,fA;uniform vec2 px;uniform float lens;varying vec2 u;
float lin(vec2 q){float z=texture2D(tD,q).r*2.-1.;return 1500./(1500.5-z*1499.5);}
vec3 vp(vec2 q){float d=lin(q);return vec3((q*2.-1.)*vw.xy*d,-d);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
const qs = new T.Scene(),
  qc = new T.Camera(),
  qg = new T.BufferGeometry();
qg.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const qm = new T.Mesh<T.BufferGeometry, T.Material>(qg);
qm.frustumCulled = false;
qs.add(qm);
const pass = (f: string, ex: Uniforms = {}) =>
  new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { ...X, tA: { value: null }, tB: { value: null }, tC: { value: null }, ...ex },
    vertexShader: 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: VP + f,
  });
const TAPS = touch ? 16 : 40,
  AOT = touch ? 7 : 12;
const pAO =
  pass(`void main(){float d=lin(u);if(d>150.){gl_FragColor=vec4(1.,d,0.,1.);return;}vec3 p=vp(u),r=vp(u+vec2(px.x,0)),l=vp(u-vec2(px.x,0)),t=vp(u+vec2(0,px.y)),b=vp(u-vec2(0,px.y));
 vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l,dy=abs(t.z-p.z)<abs(p.z-b.z)?t-p:p-b;vec3 n=normalize(cross(dx,dy));
 float R=1.3,a0=ign(gl_FragCoord.xy)*6.283,o=0.,rr=min(R/(d*vw.y*2.),.12);
 for(int i=0;i<${AOT};i++){float k=(float(i)+.5)/${AOT}.,a=a0+float(i)*2.4;vec3 v=vp(u+vec2(cos(a)*vw.y/vw.x,sin(a))*rr*k)-p;float vv=dot(v,v),f=max(1.-vv/(R*R),0.);o+=f*f*max(dot(v,n)-.0025*d,0.)/sqrt(vv+.01);}
 gl_FragColor=vec4(clamp(1.-o/${AOT}.*3.6,0.,1.),d,0.,1.);}`);
const pBl = pass(
  `void main(){vec4 c=texture2D(tA,u);float s=0.,w=0.;for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec4 q=texture2D(tA,u+(vec2(x,y)+.5)*px);float k=max(0.,1.-abs(q.g-c.g)*1.2)+.001;s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`,
);
const pRes = pass(
  NOISE +
    `uniform mat4 cm;uniform vec2 fog;uniform vec3 s,sc,hor,top;uniform float uT,ng,ink,line;
 // 1/depth is linear across a flat surface, so its second difference is zero there and jumps at folds and outlines
 // samples sit on exact pixels, otherwise the difference picks up rounding noise
 float iv(vec2 q,vec2 o){return 1./lin(q+o*px);}
 // the line is drawn on the near side of an edge only, so it is one step wide; inner corners get a faint one
 float edge(vec2 q,float r){q=(floor(q/px)+.5)*px;float w=2.*iv(q,vec2(0.)),a=w-iv(q,vec2(r,0.))-iv(q,vec2(-r,0.)),b=w-iv(q,vec2(0.,r))-iv(q,vec2(0.,-r)),c=w-iv(q,vec2(r))-iv(q,vec2(-r)),f=w-iv(q,vec2(r,-r))-iv(q,vec2(-r,r));
  return max(max(max(a,b),max(c,f)*.7),-.2*min(min(a,b),min(c,f)*.7))/w*2.;}
 void main(){vec4 q=texture2D(tA,u);vec3 c=q.rgb,v=vp(u);float d=-v.z;vec3 w=(cm*vec4(v,1.)).xyz,o=cm[3].xyz,ray=normalize(w-o);
 if(d<1200.){float a=pow(texture2D(tB,u).r,1.+fA.x);c*=mix(vec3(1.),mix(vec3(.10,.09,.15),vec3(1.),a),min(1.,fA.x*1.4)*clamp(q.a,0.,1.));
  float cl=smoothstep(.4,.66,vn(w.xz*.05+vec2(uT*.016,uT*.007))*.7+vn(w.xz*.13+vec2(uT*.03,4.))*.3);c*=1.-.3*cl*(1.-ng*ng);
  float b=.5,dy=o.y-w.y;float m=(abs(dy)<.05?exp(-b*max(o.y,0.)):(exp(-b*max(w.y,0.))-exp(-b*max(o.y,0.)))/(b*dy))*min(length(w-o),130.);m*=(.45+1.1*vn(w.xz*.11+vec2(uT*.05,0.)))*fA.w*mix(.09,.17,min(1.,ng*1.6));
  float sn=max(dot(ray,s),0.);
  if(ink>.01){float bl=vn(w.xz*1.1+w.y*.9)*.6+vn(w.xz*3.7-w.y*2.)*.4;c*=mix(1.,.86+.28*bl,ink);}
  if(ink*line>.01){float R=max(1.,floor(.0014*line/px.y+.5)),pa=2.*vw.y*px.y*R;vec2 wob=(vec2(vn(u*vec2(vw.x/vw.y,1.)*70.),vn(u*vec2(vw.x/vw.y,1.)*70.+9.))-.5)*px*R;
   float l=edge(u+wob,R),t0=pa*1.3+.0011;l=smoothstep(t0,t0*2.6,l)*(1.-smoothstep(25.,140.,d)*.75);
   c=mix(c,c*vec3(.20,.13,.09)+vec3(.012,.007,.004),l*ink*min(.92,.45+.6*line));}
  // aerial perspective: far things lose their red light least and gain blue sky light, warmer towards the sun
  float air=max(0.,d-45.-(fog.x-350.)*.85);vec3 left=exp(-air*vec3(.0011,.0017,.0027));
  vec3 veil=mix(mix(hor,top,.6)*.95+sc*.22*pow(sn,4.),hor,smoothstep(350.,900.,air));c=c*left+veil*(1.-left);
  c=mix(c,hor*1.05+sc*(.06+.5*pow(sn,5.)),min(.8,1.-exp(-m)));}
 float focus=texture2D(tF,vec2(.5)).r,k=(d-focus)/d;k=sign(k)*max(abs(k)-.08,0.);gl_FragColor=vec4(min(c,vec3(12.)),clamp(k*.055*mix(.3,1.,smoothstep(5.,28.,focus))*fA.y,-.016*fA.y-.0001,.016*fA.y+.0001)/(px.y));}`,
  {
    cm: X.cm,
    s: U.sun,
    sc: U.sunC,
    hor: U.hor,
    top: U.top,
    fog: U.fog,
    uT: U.t,
    ng: U.night,
    ink: U.ink,
    line: X.line,
  },
);
// coc in alpha is signed, in full-resolution pixels: negative is nearer than the focus
const pDof = pass(`void main(){vec4 c=texture2D(tA,u);float cs=abs(c.a),t=1.,mx=cs,R=.016*fA.y/px.y;
 if(cs<.6){vec2 e=px*R*.7;float nb=min(min(texture2D(tA,u+e).a,texture2D(tA,u-e).a),min(texture2D(tA,u+vec2(e.x,-e.y)).a,texture2D(tA,u+vec2(-e.x,e.y)).a));if(nb>-1.){gl_FragColor=c;gl_FragColor.a=0.;return;}}
 vec3 col=c.rgb;float a0=ign(gl_FragCoord.xy)*6.283;
 for(int i=1;i<=${TAPS};i++){float k=sqrt(float(i)/${TAPS}.)*R,a=a0+float(i)*2.39996;vec4 q=texture2D(tA,u+vec2(cos(a),sin(a))*k*px);float z=abs(q.a);if(q.a>c.a)z=min(z,cs*2.);float m=smoothstep(k-1.,k+1.,z);col+=mix(col/t,q.rgb,m);if(q.a<-1.)mx=max(mx,z*m);t+=1.;}
 gl_FragColor=vec4(col/t,mx);}`);
const pDn = pass(
  `uniform float first;void main(){vec3 c=vec3(0);for(int i=0;i<4;i++){vec2 o=vec2(i&1,i>>1)*2.-1.;vec3 q=texture2D(tA,u+o*px*.5).rgb;if(first>.5){float l=max(q.r,max(q.g,q.b));q*=smoothstep(.75,1.7,l);q=min(q,vec3(6.));q/=1.+.15*l;}c+=q;}gl_FragColor=vec4(c*.25,1.);}`,
  { first: { value: 0 } },
);
const pUp = pass(
  `void main(){vec3 c=vec3(0);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)c+=texture2D(tA,u+vec2(x,y)*px).rgb*float((2-x*x)*(2-y*y));gl_FragColor=vec4(c/16.+texture2D(tB,u).rgb,1.);}`,
);
const pFin = pass(
  NOISE +
    `uniform float uT,ng,ink;
 vec3 g(vec2 q){vec4 a=texture2D(tA,q);if(fA.y<.01)return a.rgb;vec4 b=texture2D(tB,q);return mix(a.rgb,b.rgb,smoothstep(.6,2.2,max(abs(a.a),b.a)));}
 void main(){vec2 q=u-.5;float r=dot(q,q);vec3 c;if(lens>.01){vec2 o=q*r*.022*lens;c=vec3(g(u+o).r,g(u).g,g(u-o).b);}else c=g(u);
 c+=texture2D(tC,u).rgb*fA.z*.55;float l=dot(c,vec3(.21,.72,.07));c=mix(vec3(l),c,1.1);c*=mix(vec3(.96,.98,1.07),vec3(1.05,1.,.94),smoothstep(.05,.7,l));c*=1.1*(1.-r*.75);
 gl_FragColor=vec4(max(c,0.),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 vec3 e=gl_FragColor.rgb;e=mix(e,e*e*(3.-2.*e),.22);
 if(ink>.01){vec2 f=gl_FragCoord.xy*px.y*900.;float y=dot(e,vec3(.3,.59,.11));vec3 k=mix(vec3(y),e,.9);k=mix(k,pow(k,vec3(.9)),.8);k=k*vec3(1.0,.965,.86)+vec3(.03,.024,.018);
  k*=.965+.05*vn(f*.55)+.03*vn(f*.13);e=mix(e,mix(k,e*vec3(1.05,1.,.95),ng*ng*.6),ink);}
 gl_FragColor.rgb=e+(ign(gl_FragCoord.xy+mod(uT*60.,64.)*5.6)-.5)*.018;}`,
  { uT: U.t, ng: U.night, ink: U.ink },
);
type RT = T.WebGLRenderTarget | null;
function blit(m: T.ShaderMaterial, out: RT, a: RT, b: RT, c: RT, w: number, h: number) {
  m.uniforms.tA!.value = a?.texture || null;
  m.uniforms.tB!.value = b?.texture || null;
  m.uniforms.tC!.value = c?.texture || null;
  X.px.value.set(1 / w, 1 / h);
  qm.material = m;
  R3.setRenderTarget(out);
  R3.render(qs, qc);
}
// What the middle of the screen shows is in focus. One pixel holds that distance and eases to each new one.
const foc = [0, 1].map(() => rt({ minFilter: T.NearestFilter, magFilter: T.NearestFilter }));
const pFoc = pass(
  `uniform float ease;void main(){float s=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)s+=1./lin(vec2(.5)+vec2(x,y)*.012);
 float to=9./s,was=texture2D(tA,vec2(.5)).r;gl_FragColor=vec4(was>.4?exp(mix(log(was),log(to),ease)):to,0.,0.,1.);}`,
  { ease: { value: 1 } },
);
foc.forEach((t) => t.setSize(1, 1));
export let PW = 4,
  PH = 4;
export function sizePost() {
  const v = R3.getDrawingBufferSize(new T.Vector2());
  PW = v.x;
  PH = v.y;
  const z = (t: T.WebGLRenderTarget, k: number) =>
    t.setSize(Math.max(2, Math.ceil(PW / k)), Math.max(2, Math.ceil(PH / k)));
  z(rS, 1);
  z(rC, 1);
  z(rA, 2);
  z(rA2, 2);
  z(rD, 2);
  bl.forEach((t, i) => z(t, 4 << i));
  bu.forEach((t, i) => z(t, 4 << i));
  U.px.value = PH / (2 * Math.tan((cam.fov * Math.PI) / 360));
  R3.shadowMap.needsUpdate = true;
}
/** Render one frame, `dt` seconds after the last. */
export function draw(dt: number) {
  const t = Math.tan((cam.fov * Math.PI) / 360);
  X.vw.value.set(t * cam.aspect, t, 0, 0);
  // a drawing has little lens to it: less blur, haze and glow the more ink there is
  const k = (U.ink.value = FX.ink);
  balance();
  X.fA.value.set(FX.ao * (1 - 0.1 * k), FX.dof * (1 - 0.35 * k), FX.glow * (1 - 0.55 * k), FX.mist * (1 - 0.6 * k));
  X.lens.value = FX.lens * (1 - k);
  X.line.value = FX.line;
  X.cm.value.copy(cam.matrixWorld);
  R3.setRenderTarget(rS);
  R3.render(scene, cam);
  pFoc.uniforms.ease!.value = 1 - Math.exp(-dt * 5);
  foc.reverse();
  blit(pFoc, foc[0]!, foc[1]!, null, null, 1, 1);
  X.tF.value = foc[0]!.texture;
  if (FX.ao > 0.01) {
    blit(pAO, rA, null, null, null, rA.width, rA.height);
    blit(pBl, rA2, rA, null, null, rA.width, rA.height);
  }
  blit(pRes, rC, rS, rA2, null, PW, PH);
  if (FX.dof > 0.01) blit(pDof, rD, rC, null, null, PW, PH);
  if (FX.glow > 0.01) {
    for (let i = 0; i < 5; i++) {
      const a = i ? bl[i - 1]! : rC;
      pDn.uniforms.first!.value = i ? 0 : 1;
      blit(pDn, bl[i]!, a, null, null, i ? a.width : PW / 2, i ? a.height : PH / 2);
    }
    let q = bl[4]!;
    for (let i = 3; i >= 0; i--) {
      blit(pUp, bu[i]!, q, bl[i]!, null, q.width, q.height);
      q = bu[i]!;
    }
  }
  blit(pFin, null, rC, rD, bu[0]!, PW, PH);
}

const painted = new T.WebGLRenderTarget(touch ? 768 : 1024, touch ? 768 : 1024, { depthBuffer: false }),
  pGrass = pass(NOISE + `void main(){vec2 p=(u-.5)*${TILE}.+uGc;gl_FragColor=vec4(sqrt(grassC(p)),fb(p*1.3));}`, {
    uGc: U.gc,
  });
/** Paint the grass colours around the camera once, so each frame only has to look them up. */
export function paintGrass() {
  qm.material = pGrass;
  R3.setRenderTarget(painted);
  R3.render(qs, qc);
  R3.setRenderTarget(null);
  U.G.value = painted.texture;
}
