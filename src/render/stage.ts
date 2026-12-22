import * as T from 'three';
import { calm, run, touch } from '../state';
export const glassMat = new T.MeshBasicMaterial();
const LAMP = new T.Color('#ffc35c').multiplyScalar(1.7);
export const cv = document.getElementById('c') as HTMLCanvasElement,
  R3 = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
R3.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.3 : 2));
R3.shadowMap.enabled = true;
R3.shadowMap.type = T.PCFSoftShadowMap;
R3.shadowMap.autoUpdate = false;
R3.toneMapping = T.ACESFilmicToneMapping;
export const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(32, 1, 0.5, 1500);
const fog = new T.Fog(0xffffff, 350, 950);
scene.fog = fog;
// Sunlight falls in soft steps instead of a smooth ramp, like two washes of paint
T.ShaderChunk.lights_lambert_pars_fragment = T.ShaderChunk.lights_lambert_pars_fragment
  .replace(
    'varying vec3 vViewPosition;',
    'varying vec3 vViewPosition;\nuniform float uInk;\n#ifndef GLOSS\n#define GLOSS 0.\n#define SHINE 20.\n#define OWN 0.\n#endif\nfloat gloss=GLOSS,shine=SHINE,own=OWN;vec3 tilt=vec3(0.);',
  )
  .replace(
    'vec3 irradiance = dotNL',
    `dotNL = mix( dotNL, .62 * smoothstep( .10, .2, dotNL ) + .3 * smoothstep( .5, .62, dotNL ), uInk );
  // sun and moon glint. The colour already has the shadow in it, so nothing shines in the shade.
  if(gloss>0.){vec3 gn=normalize(geometryNormal+tilt),gh=normalize(directLight.direction+geometryViewDir);
   float gs=pow(saturate(dot(gn,gh)),shine),gf=pow(1.-saturate(dot(geometryViewDir,gh)),4.);
   gs=mix(gs,gs*.45+.55*smoothstep(.3,.62,gs),uInk);
   reflectedLight.directSpecular+=directLight.color*mix(vec3(1.),material.diffuseColor*2.2,own)*gs*gloss*(.75+1.6*gf)*smoothstep(0.,.15,dot(geometryNormal,directLight.direction));}
	vec3 irradiance = dotNL`,
  );
const hemi = new T.HemisphereLight(0xffffff, 0x6d7a4a, 1.4),
  sun = new T.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.radius = 3;
scene.add(hemi, sun, sun.target);
/** Uniforms shared by all materials */
export const U = {
  px: { value: 1000 },
  /** 0: soft 3D, 1: drawn with ink and watercolour */
  ink: { value: 1 },
  t: { value: 0 },
  sun: { value: new T.Vector3() },
  sunC: { value: new T.Color() },
  hor: { value: new T.Color() },
  top: { value: new T.Color() },
  night: { value: 0 },
  /** where the haze starts and where it hides everything */
  fog: { value: new T.Vector2(350, 950) },
  H: { value: null as T.Texture | null },
  M: { value: null as T.Texture | null },
  W: { value: null as T.Texture | null },
  /** which tiles are open */
  O: { value: null as T.Texture | null },
  /** grass colours painted for a square around the camera, and its middle */
  G: { value: null as T.Texture | null },
  gc: { value: new T.Vector2(1e6, 0) },
  lamp: { value: null as T.Texture | null },
  cell: { value: null as T.Texture | null },
  cam: { value: cam.matrixWorld },
};
export const LIGHTS = [
  {
    sun: [-0.75, 0.72, 0.5],
    c: '#ffe2b0',
    i: 3.3,
    h: '#cfe6f2',
    hi: 1.5,
    g: '#6d7a4a',
    hor: '#d5e6e0',
    top: '#7db4cf',
    w: 0,
    moon: false,
  },
  {
    sun: [-0.95, 0.32, 0.35],
    c: '#ffb070',
    i: 3.6,
    h: '#d3c6dc',
    hi: 1.25,
    g: '#6d7a4a',
    hor: '#f6cfa4',
    top: '#8a9fc4',
    w: 0.55,
    moon: false,
  },
  {
    sun: [0.75, 0.6, -0.45],
    c: '#8fb0ff',
    i: 4.6,
    h: '#4a64b8',
    hi: 1.05,
    g: '#1c2850',
    hor: '#3b5490',
    top: '#0d1a42',
    w: 1,
    moon: true,
  },
];
const reach = { x: NaN, z: NaN, size: 0 };
/** Keep the shadows where the camera looks, over a wider area the further out it is. */
export function shade(x: number, z: number, dist: number) {
  const size = [30, 45, 70, 110, 170].find((s) => s >= dist * 0.65) ?? 170,
    grid = size / 6;
  x = Math.round(x / grid) * grid;
  z = Math.round(z / grid) * grid;
  if (x === reach.x && z === reach.z && size === reach.size) return;
  Object.assign(reach, { x, z, size });
  aimSun();
  run.shadow = Math.max(run.shadow, 0.1);
}
function aimSun() {
  const { x, z, size } = reach,
    away = size * 1.8 + 60;
  if (!size) return;
  sun.target.position.set(x, 0, z);
  sun.position.copy(U.sun.value).multiplyScalar(away).add(sun.target.position);
  Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: away * 2 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.002 * size;
}
/** The haze backs away as the camera zooms out, so the village stays clear from far above. */
export function haze(dist: number) {
  const out = Math.max(0, dist - 95);
  U.fog.value.set(350 + out * 1.1, 950 + out * 0.5);
  fog.near = U.fog.value.x;
  fog.far = U.fog.value.y;
}
/** The light as it is right now, on its way between two entries of LIGHTS */
interface Light {
  sun: T.Vector3;
  c: T.Color;
  h: T.Color;
  g: T.Color;
  hor: T.Color;
  top: T.Color;
  i: number;
  hi: number;
  w: number;
  /** which of the two is up */
  moon: boolean;
}
const read = (L: (typeof LIGHTS)[number]): Light => ({
  sun: new T.Vector3(...(L.sun as [number, number, number])).normalize(),
  c: new T.Color(L.c),
  h: new T.Color(L.h),
  g: new T.Color(L.g),
  hor: new T.Color(L.hor),
  top: new T.Color(L.top),
  i: L.i,
  hi: L.hi,
  w: L.w,
  moon: L.moon,
});
const now = read(LIGHTS[0]!);
let from = read(LIGHTS[0]!),
  goal = from,
  progress = 1;
/** True while the sun or moon is moving */
export const turning = () => progress < 1;
const HORIZON = 0.07;

/** The drawn style wants a little more of both */
export function balance() {
  const k = U.ink.value;
  sun.intensity = now.i * (1 + 0.05 * k);
  hemi.intensity = now.hi * (1 + 0.1 * k);
}
/** Go to the chosen time of day, at once or by moving the sun there. */
export function setLight(instant = false) {
  from = { ...now, sun: now.sun.clone() };
  for (const k of ['c', 'h', 'g', 'hor', 'top'] as const) from[k] = now[k].clone();
  goal = read(LIGHTS[run.light]!);
  progress = 0;
  if (instant || calm) turnLight(Infinity);
}
/** Move the light a step. Between day and night one body sets before the other rises. */
export function turnLight(dt: number) {
  if (progress >= 1) return;
  const swap = from.moon !== goal.moon;
  progress = Math.min(1, progress + dt / (swap ? 4.5 : 2.5));
  const k = T.MathUtils.smoothstep(progress, 0, 1);
  for (const q of ['c', 'h', 'g', 'hor', 'top'] as const) now[q].lerpColors(from[q], goal[q], k);
  now.hi = T.MathUtils.lerp(from.hi, goal.hi, k);
  now.w = T.MathUtils.lerp(from.w, goal.w, k);
  if (swap) {
    const rising = k >= 0.5,
      end = rising ? goal : from,
      up = Math.abs(k * 2 - 1);
    now.moon = end.moon;
    now.c.copy(end.c);
    now.i = end.i * T.MathUtils.smoothstep(up, 0, 0.5);
    now.sun
      .copy(end.sun)
      .setY(T.MathUtils.lerp(HORIZON, end.sun.y, up))
      .normalize();
  } else {
    now.moon = goal.moon;
    now.i = T.MathUtils.lerp(from.i, goal.i, k);
    now.sun.lerpVectors(from.sun, goal.sun, k).normalize();
  }
  U.sun.value.copy(now.sun);
  aimSun();
  sun.color.copy(now.c);
  hemi.color.copy(now.h);
  hemi.groundColor.copy(now.g);
  balance();
  U.sunC.value.copy(now.c).multiplyScalar(now.i / 3);
  U.hor.value.copy(now.hor);
  U.top.value.copy(now.top);
  fog.color.copy(now.hor);
  U.night.value = now.w;
  glassMat.color.set('#33505c').lerp(LAMP, now.w);
  run.shadow = Math.max(run.shadow, progress < 1 ? 0.1 : 1);
}
