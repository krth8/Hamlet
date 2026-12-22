import * as T from 'three';
import { H, samp } from '../core/grid';
import { st } from '../core/village';
import { FLAME } from '../generators/lamp';
import { U } from './stage';

/**
 * Many lights at little cost: the land is split into square cells seen from above, and each cell lists the lamps that
 * reach it. A pixel only looks at the lamps in its own cell, so the price does not grow with the number of lamps.
 */
export const MAX = 256,
  RADIUS = 8,
  SIDE = 18,
  CELL = 4,
  EACH = 8;
const at = new Float32Array(MAX * 4),
  cells = new Float32Array(SIDE * SIDE * EACH);
const tAt = new T.DataTexture(at, MAX, 1, T.RGBAFormat, T.FloatType),
  tCells = new T.DataTexture(cells, (SIDE * EACH) / 4, SIDE, T.RGBAFormat, T.FloatType);
U.lamp.value = tAt;
U.cell.value = tCells;

export function placeLamps() {
  st.lamps.forEach((l, i) => at.set([l.x, samp(H, l.x, l.z) + FLAME, l.z, 0], i * 4));
  cells.fill(-1);
  for (let j = 0; j < SIDE; j++)
    for (let i = 0; i < SIDE; i++) {
      const x = (i + 0.5 - SIDE / 2) * CELL,
        z = (j + 0.5 - SIDE / 2) * CELL;
      st.lamps
        .map(
          (l, k) =>
            [
              Math.hypot(Math.max(0, Math.abs(l.x - x) - CELL / 2), Math.max(0, Math.abs(l.z - z) - CELL / 2)),
              k,
            ] as const,
        )
        .filter(([d]) => d < RADIUS)
        .sort((a, b) => a[0] - b[0])
        .slice(0, EACH)
        .forEach(([, k], n) => (cells[(j * SIDE + i) * EACH + n] = k));
    }
  tAt.needsUpdate = tCells.needsUpdate = true;
}

export const LAMPS = `uniform highp sampler2D uLamp,uCell;uniform mat4 uCam;uniform float uNight;
vec3 lamps(vec3 w,vec3 n){vec2 c=w.xz/${CELL}.+${SIDE / 2}.;if(min(c.x,c.y)<0.||max(c.x,c.y)>=${SIDE}.)return vec3(0.);
 ivec2 i=ivec2(c);float s=0.;
 for(int k=0;k<${EACH};k++){float id=texelFetch(uCell,ivec2(i.x*${EACH / 4}+k/4,i.y),0)[k%4];if(id<0.)break;
  vec3 d=texelFetch(uLamp,ivec2(int(id),0),0).xyz-w;float q=dot(d,d),a=max(0.,1.-q/${RADIUS * RADIUS}.);
  s+=a*a/(.5+.35*q)*max(0.,.25+.75*dot(n,d)/sqrt(q));}
 return vec3(1.,.52,.19)*s;}
`;
/** After sun and sky: drain the colour from moonlight, then add the warm lamps. */
export const LIT = `#include <lights_fragment_end>
 if(uNight>.3){float moon=smoothstep(.6,1.,uNight)*.7;vec3 blue=vec3(.24,.48,1.3);
  reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,dot(reflectedLight.directDiffuse,vec3(.21,.72,.07))*blue,moon);
  reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,dot(reflectedLight.indirectDiffuse,vec3(.21,.72,.07))*blue,moon);
  reflectedLight.directDiffuse+=lamps((uCam*vec4(-vViewPosition,1.)).xyz,inverseTransformDirection(normal,viewMatrix))*BRDF_Lambert(diffuseColor.rgb)*26.*smoothstep(.3,.9,uNight);}`;
