import * as T from 'three';
import { NOISE } from './glsl';
import { U, scene } from './stage';

/** Gradient sky. In the drawn style it also gets painted clouds and layers of distant hills. */
const sky = new T.Mesh(
  new T.SphereGeometry(1300, 32, 24),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { h: U.hor, t: U.top, s: U.sun, c: U.sunC, ink: U.ink, ng: U.night, uT: U.t },
    vertexShader:
      'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      NOISE +
      `varying vec3 d;uniform vec3 h,t,s,c;uniform float ink,ng,uT;
float puff(vec2 p){float a=0.;for(int i=0;i<3;i++){float f=exp2(float(i))*1.0;vec2 q=p*f+float(i)*7.,g=floor(q);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 e=g+vec2(x,y),o=vec2(h21(e),h21(e+9.))*.7+.15;a=max(a,(1.-length(q-e-o)/(.55+.4*h21(e+4.)))/(1.+float(i)*.7)+vn(p*.7+3.)*.55*step(0.,1.-length(q-e-o)));}}return a;}
void main(){vec3 n=normalize(d);vec3 k=mix(h,t,smoothstep(0.,.55,n.y));k+=c*.35*pow(max(dot(n,s),0.),24.)*(1.-.6*ink);
 if(ink>.01){float az=atan(n.x,n.z);vec3 p=mix(h,vec3(1.,.93,.76),.35*(1.-ng));p=mix(p,mix(t,vec3(.55,.75,.82),.35*(1.-ng)),smoothstep(.04,.42,n.y));
  vec2 q=vec2(az*3.1+uT*.004,n.y*7.5);float band=smoothstep(.04,.13,n.y)*(1.-smoothstep(.34,.6,n.y));
  float cover=vn(vec2(az*1.6+2.,n.y*3.));float a=puff(q)*band*smoothstep(.2,.48,cover),b=puff(q+vec2(s.x*.0-.1,.22))*band*smoothstep(.2,.48,cover);
  float m=smoothstep(.34,.385,a);vec3 cl=mix(mix(h,vec3(.78,.74,.8),.4)*.92,mix(vec3(1.,.96,.86),h,ng*.8),smoothstep(-.10,.16,a-b+.03));p=mix(p,cl,m*.93);
  for(int i=0;i<4;i++){float f=float(i),z=vn(vec2(az*(3.+f*2.2)+f*11.,f))*.7+vn(vec2(az*(9.+f*5.)+f*5.,f))*.3;float y=.062-.0165*f+z*(.05-.006*f);
   vec3 g=mix(vec3(.42,.56,.62),vec3(.36,.46,.17),f/3.);g=mix(g,h,.55-.13*f)*mix(1.,.45,ng*ng);g*=.93+.14*vn(vec2(az*60.,n.y*190.));p=mix(p,g,smoothstep(y+.0012,y-.0012,n.y));}
  k=mix(k,p,ink);}
 gl_FragColor=vec4(k,1.);
#include <colorspace_fragment>
}`,
  }),
);
sky.frustumCulled = false;
sky.renderOrder = -1;
sky.onBeforeRender = (_r, _s, camera) => {
  sky.position.copy(camera.position).setY(0);
  sky.updateMatrixWorld();
};
scene.add(sky);
