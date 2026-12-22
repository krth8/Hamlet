import * as T from 'three';
import { run, touch } from '../state';
export const glassMat = new T.MeshBasicMaterial();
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
  .replace('varying vec3 vViewPosition;', 'varying vec3 vViewPosition;\nuniform float uInk;')
  .replace(
    'vec3 irradiance = dotNL',
    'dotNL = mix( dotNL, .62 * smoothstep( .10, .2, dotNL ) + .3 * smoothstep( .5, .62, dotNL ), uInk );\n\tvec3 irradiance = dotNL',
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
  G: { value: null as T.Texture | null },
};
export const LIGHTS = [
  {
    n: 'Formiddag',
    sun: [-0.75, 0.72, 0.5],
    c: '#ffe2b0',
    i: 3.3,
    h: '#cfe6f2',
    hi: 1.5,
    hor: '#d5e6e0',
    top: '#7db4cf',
    w: 0,
    e: 1,
  },
  {
    n: 'Kveldssol',
    sun: [-0.95, 0.32, 0.35],
    c: '#ffb070',
    i: 3.6,
    h: '#d3c6dc',
    hi: 1.25,
    hor: '#f6cfa4',
    top: '#8a9fc4',
    w: 0.55,
    e: 1,
  },
  {
    n: 'Skumring',
    sun: [0.6, 0.6, -0.5],
    c: '#93b0ee',
    i: 2,
    h: '#93a8d6',
    hi: 1.9,
    hor: '#6f86ad',
    top: '#263a66',
    w: 1,
    e: 1,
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
/** The drawn style wants a little more of both. */
export function balance() {
  const L = LIGHTS[run.light]!,
    k = U.ink.value;
  sun.intensity = L.i * (1 + 0.05 * k);
  hemi.intensity = L.hi * (1 + 0.1 * k);
}
export function setLight() {
  const L = LIGHTS[run.light]!;
  U.sun.value.set(L.sun[0]!, L.sun[1]!, L.sun[2]!).normalize();
  aimSun();
  sun.color.set(L.c);
  hemi.color.set(L.h);
  balance();
  U.sunC.value.set(L.c).multiplyScalar(L.i / 3);
  U.hor.value.set(L.hor);
  U.top.value.set(L.top);
  fog.color.set(L.hor);
  U.night.value = L.w;
  glassMat.color.set('#33505c').lerp(new T.Color('#ffc35c').multiplyScalar(1.7), L.w);
  run.shadow = 9;
  document.getElementById('light')!.setAttribute('aria-label', 'Bytt lys, nå ' + L.n.toLowerCase());
  document.querySelector('h1')!.style.color = run.light == 2 ? '#f4f7ea' : '#1d3b37';
}
