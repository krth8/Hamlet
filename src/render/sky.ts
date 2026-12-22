import * as T from 'three';
import { U, scene } from './stage';
const sky = new T.Mesh(
  new T.SphereGeometry(400, 24, 16),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { h: U.hor, t: U.top, s: U.sun, c: U.sunC },
    vertexShader:
      'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'varying vec3 d;uniform vec3 h,t,s,c;void main(){vec3 n=normalize(d);vec3 k=mix(h,t,smoothstep(0.,.55,n.y));k+=c*.35*pow(max(dot(n,s),0.),24.);gl_FragColor=vec4(k,1.);\n#include <colorspace_fragment>\n}',
  }),
);
scene.add(sky);
