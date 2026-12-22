import * as T from 'three';
import { H, S, samp } from '../core/grid';
import { clamp } from '../core/math';
import { st } from '../core/village';
import { flame } from '../generators/lamp';
import { calm } from '../state';
import { U } from './stage';

/**
 * Many lights at little cost: the land is split into square cells seen from above, and each cell lists the lamps that
 * reach it. A pixel only looks at the lamps in its own cell, so the price does not grow with the number of lamps.
 */
export const MAX = 256,
  RADIUS = 8,
  CELL = 4,
  SIDE = S / CELL,
  EACH = 8;
const at = new Float32Array(MAX * 4),
  cells = new Float32Array(SIDE * SIDE * EACH);
const tAt = new T.DataTexture(at, MAX, 1, T.RGBAFormat, T.FloatType),
  tCells = new T.DataTexture(cells, (SIDE * EACH) / 4, SIDE, T.RGBAFormat, T.FloatType);
U.lamp.value = tAt;
U.cell.value = tCells;

/** How far each lamp has come up, by seed. The fourth number in `at` */
let bright = new Map<number, number>();
/** Lamps come up one after another when it gets dark, and fade away in the morning. */
export function lightLamps(dt: number) {
  const dark = U.night.value > 0.3;
  let moved = false;
  st.lamps.slice(0, MAX).forEach((l, k) => {
    const was = bright.get(l.s) ?? 0,
      // each takes its own time, between 3 and 7 seconds
      speed = dark ? 1 / (3 + (l.s % 41) / 10) : 0.7,
      b = calm ? +dark : clamp(was + (dark ? dt : -dt) * speed, 0, 1);
    bright.set(l.s, b);
    const shown = b * b * (3 - 2 * b);
    if (Math.abs(at[k * 4 + 3]! - shown) < 1e-6) return;
    at[k * 4 + 3] = shown;
    moved = true;
  });
  if (moved) tAt.needsUpdate = true;
}

let last = '';
export function placeLamps() {
  if (bright.size > st.lamps.length) bright = new Map(st.lamps.map((l) => [l.s, bright.get(l.s) ?? 0]));
  const lit = st.lamps.map((l) => [l.x, samp(H, l.x, l.z) + flame(l), l.z] as const),
    now = lit.join();
  if (now === last) return;
  last = now;
  cells.fill(-1);
  const near = new Map<number, [distance: number, lamp: number][]>(),
    c = (v: number) => Math.min(SIDE - 1, Math.max(0, Math.floor(v / CELL + SIDE / 2)));
  lit.forEach(([x, y, z], k) => {
    at.set([x, y, z], k * 4);
    for (let j = c(z - RADIUS); j <= c(z + RADIUS); j++)
      for (let i = c(x - RADIUS); i <= c(x + RADIUS); i++) {
        const gap = (v: number, n: number) => Math.max(0, Math.abs(v - (n + 0.5 - SIDE / 2) * CELL) - CELL / 2),
          d = Math.hypot(gap(x, i), gap(z, j)),
          id = j * SIDE + i;
        if (d >= RADIUS) continue;
        if (!near.has(id)) near.set(id, []);
        near.get(id)!.push([d, k]);
      }
  });
  for (const [id, list] of near)
    list
      .sort((a, b) => a[0] - b[0])
      .slice(0, EACH)
      .forEach(([, k], n) => (cells[id * EACH + n] = k));
  tAt.needsUpdate = tCells.needsUpdate = true;
}

export const LAMPS = `uniform highp sampler2D uLamp,uCell;uniform mat4 uCam;uniform float uNight;
vec3 lamps(vec3 w,vec3 n){vec2 c=w.xz/${CELL}.+${SIDE / 2}.;if(min(c.x,c.y)<0.||max(c.x,c.y)>=${SIDE}.)return vec3(0.);
 ivec2 i=ivec2(c);float s=0.;
 for(int k=0;k<${EACH};k++){float id=texelFetch(uCell,ivec2(i.x*${EACH / 4}+k/4,i.y),0)[k%4];if(id<0.)break;
  vec4 l=texelFetch(uLamp,ivec2(int(id),0),0);vec3 d=l.xyz-w;float q=dot(d,d),a=max(0.,1.-q/${RADIUS * RADIUS}.);
  s+=l.w*a*a/(.5+.35*q)*max(0.,.25+.75*dot(n,d)/sqrt(q));}
 return vec3(1.,.52,.19)*s;}
`;
/** After sun and sky: drain the colour from moonlight, then add the warm lamps. */
export const LIT = `#include <lights_fragment_end>
 if(uNight>.3){float moon=smoothstep(.6,1.,uNight)*.7;vec3 blue=vec3(.24,.48,1.3);
  reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,dot(reflectedLight.directDiffuse,vec3(.21,.72,.07))*blue,moon);
  reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,dot(reflectedLight.indirectDiffuse,vec3(.21,.72,.07))*blue,moon);
  reflectedLight.directDiffuse+=lamps((uCam*vec4(-vViewPosition,1.)).xyz,inverseTransformDirection(normal,viewMatrix))*BRDF_Lambert(diffuseColor.rgb)*13.*smoothstep(.3,.9,uNight);}
 // the moon is bright so that its light carries; its glints need less
 reflectedLight.directDiffuse+=reflectedLight.directSpecular*mix(1.35,.75,uNight);`;
