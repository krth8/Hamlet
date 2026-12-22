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
  cam = new T.PerspectiveCamera(32, 1, 0.5, 600);
const fog = new T.Fog(0xffffff, 60, 190);
scene.fog = fog;
const hemi = new T.HemisphereLight(0xffffff, 0x6d7a4a, 1.4),
  sun = new T.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 10, far: 130 });
sun.shadow.normalBias = 0.06;
sun.shadow.bias = -0.0004;
sun.shadow.radius = 3;
scene.add(hemi, sun, sun.target);
/** Uniforms shared by all materials */
export const U = {
  px: { value: 1000 },
  t: { value: 0 },
  sun: { value: new T.Vector3() },
  sunC: { value: new T.Color() },
  hor: { value: new T.Color() },
  top: { value: new T.Color() },
  night: { value: 0 },
  H: { value: null as T.Texture | null },
  M: { value: null as T.Texture | null },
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
export function setLight() {
  const L = LIGHTS[run.light]!;
  U.sun.value.set(L.sun[0]!, L.sun[1]!, L.sun[2]!).normalize();
  sun.position.copy(U.sun.value).multiplyScalar(65);
  sun.color.set(L.c);
  sun.intensity = L.i;
  hemi.color.set(L.h);
  hemi.intensity = L.hi;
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
