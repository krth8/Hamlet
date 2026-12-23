import * as T from 'three/webgpu';
import { clock, dayMode } from '../clock';
import { calm, run, touch } from '../state';
import { type Bit, Fn, shared, texture, vec2 } from './tsl';
const LAMP = new T.Color('#ffc35c').multiplyScalar(1.7);
export const glassMat = new T.MeshBasicNodeMaterial(),
  /** colour of window panes: dark by day, lit at night */
  glow = shared(new T.Color());
export const cv = document.getElementById('c') as HTMLCanvasElement,
  /** Draws with WebGPU where there is such a thing, and with WebGL 2 elsewhere. `#gl` asks for the latter. */
  R3 = new T.WebGPURenderer({
    canvas: cv,
    antialias: false,
    powerPreference: 'high-performance',
    forceWebGL: /gl/.test(location.hash),
  });
await R3.init();
const back = R3.backend as Bit;
/** Can the GPU work things out by itself? In WebGL, and on the simplest kind of WebGPU, it only draws. */
export const gpu: boolean = !!back.isWebGPUBackend && !back.compatibilityMode;
R3.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.3 : 2));
R3.shadowMap.enabled = true;
R3.shadowMap.type = T.PCFShadowMap;
// the last pass of post.ts does both of these
R3.toneMapping = T.NoToneMapping;
R3.outputColorSpace = T.LinearSRGBColorSpace;
export const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(32, 1, 0.5, 1500);
const fog = new T.Fog(0xffffff, 350, 950);
scene.fog = fog;
export const sun = new T.DirectionalLight(0xffffff, 3);
const hemi = new T.HemisphereLight(0xffffff, 0x6d7a4a, 1.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0009;
sun.shadow.autoUpdate = false;
// the player's layer, and that of what only casts shadows
sun.shadow.camera.layers.enable(1);
/** Draw the shadows anew in the next frame */
export const redrawShadows = () => void (sun.shadow.needsUpdate = true);
// four looks at a map that is already smooth between its points. No noise, which would show in a drawing.
(sun.shadow as Bit).filterNode = Fn(({ depthTexture, shadowCoord }: Bit) => {
  const at = (x: number, y: number) =>
    texture(depthTexture, shadowCoord.xy.add(vec2(x, y).div(sun.shadow.mapSize.x))).compare(shadowCoord.z);
  return at(-0.7, -0.3).add(at(0.3, -0.7)).add(at(0.7, 0.3)).add(at(-0.3, 0.7)).mul(0.25);
});
scene.add(hemi, sun, sun.target);
const blank = new T.DataTexture(new Uint8Array(4), 1, 1);
blank.needsUpdate = true;
/** Uniforms shared by all materials */
export const U = {
  px: shared(1000),
  /** 0: soft 3D, 1: drawn with ink and watercolour */
  ink: shared(1),
  t: shared(0),
  sun: shared(new T.Vector3()),
  sunC: shared(new T.Color()),
  hor: shared(new T.Color()),
  top: shared(new T.Color()),
  night: shared(0),
  /** 1 when snow lies on everything */
  snow: shared(0),
  /** how far autumn has come */
  fall: shared(0),
  /** how hard it rains or snows, and how wet everything is, which it stays for a while */
  rain: shared(0),
  wet: shared(0),
  /** places swept for skating: middle and size */
  rinks: Array.from({ length: 4 }, () => shared(new T.Vector4())),
  /**
   * doors and gates that move just now. A door: where its hinge is and how far it is turned. A gate: its middle, and 10
   * plus how far its grille is drawn up. `gates` is the same for all of them.
   */
  ajar: Array.from({ length: 10 }, () => shared(new T.Vector4())),
  gates: shared(1),
  /** where the haze starts and where it hides everything */
  fog: shared(new T.Vector2(350, 950)),
  /** fine heights and wear of open land, one layer per tile, and which tiles are open. See fields.ts */
  H: null as Bit,
  M: null as Bit,
  O: null as Bit,
  /** heights of all land */
  W: texture(blank),
  /** grass colours painted for a square around the camera, and its middle */
  G: texture(blank),
  gc: shared(new T.Vector2(1e6, 0)),
  /** the house that is cut open: its middle and how it is turned, and half its size with how brightly it is lit */
  in0: shared(new T.Vector4()),
  in1: shared(new T.Vector4()),
};
/** The three the player can hold time at, and by them all others are made. See HOURS in clock.ts. */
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
type Hour = (typeof LIGHTS)[number];
const [NOON, DUSK, DARKEST] = LIGHTS as [Hour, Hour, Hour],
  HORIZON = 0.07,
  /** nothing shines as one body sets and the other rises, on the other side */
  FIRST = { i: 0, h: '#7a86c4', hi: 2, g: '#3d4a74', hor: '#a08aa8', top: '#33457c', w: 0.8 },
  LAST = { i: 0, h: '#9088ba', hi: 1.95, g: '#4a4a6c', hor: '#c98f96', top: '#44528e', w: 0.8 };
/** The light around the clock. In between it goes evenly from one to the next. */
const DAYLIGHT: [hour: number, light: Hour][] = [
  [0, { ...DARKEST, sun: [0.42, 0.78, -0.5] }],
  [2, { ...DARKEST, sun: [-0.15, 0.8, -0.55] }],
  [5.1, { ...DARKEST, ...FIRST, sun: [-0.9, HORIZON, -0.42] }],
  [5.1, { ...NOON, ...FIRST, c: '#ffab78', sun: [0.95, HORIZON, 0.3] }],
  [
    6.8,
    {
      ...NOON,
      sun: [0.88, 0.32, 0.38],
      c: '#ffc08e',
      i: 3.1,
      h: '#cfc8dc',
      hi: 1.32,
      hor: '#f3d6ba',
      top: '#8aaac8',
      w: 0.22,
    },
  ],
  [9, { ...NOON, sun: [0.68, 0.66, 0.5], c: '#ffe0b4', i: 3.3 }],
  [12.3, { ...NOON, sun: [0.02, 0.92, 0.56], c: '#ffecc8', i: 3.1 }],
  [15.5, NOON],
  [17.4, { ...NOON, sun: [-0.88, 0.5, 0.42], c: '#ffcf94', hor: '#e6dcc4', w: 0.12 }],
  [19, DUSK],
  [20.5, { ...DUSK, ...LAST, c: '#ff8a5c', sun: [-0.96, HORIZON, 0.28] }],
  [20.5, { ...DARKEST, ...LAST, sun: [0.95, HORIZON, -0.2] }],
  [22.5, DARKEST],
  [24, { ...DARKEST, sun: [0.42, 0.78, -0.5] }],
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
  sun.shadow.normalBias = 0.003 * size;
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
const read = (L: Hour): Light => ({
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
const TINTS = ['c', 'h', 'g', 'hor', 'top'] as const,
  /** the same, ready to be mixed */
  HOURLY = DAYLIGHT.map(([h, L]) => [h, read(L)] as const);
/** Makes `to` into what the light is at an hour */
function lightAt(hour: number, to: Light): Light {
  const n = HOURLY.findIndex(([h], i) => i > 0 && hour < h),
    [h0, a] = HOURLY[n < 0 ? HOURLY.length - 2 : n - 1]!,
    [h1, b] = HOURLY[n < 0 ? HOURLY.length - 1 : n]!,
    k = T.MathUtils.clamp((hour - h0) / (h1 - h0), 0, 1);
  for (const q of TINTS) to[q].lerpColors(a[q], b[q], k);
  // both rise from the horizon and sink to it, rather than cutting the corner under it
  to.sun.lerpVectors(a.sun, b.sun, k).normalize();
  // they are at full strength long before they are high up
  to.i = a.i && b.i ? T.MathUtils.lerp(a.i, b.i, k) : (a.i || b.i) * Math.min(1, (a.i ? 1 - k : k) * 2.2);
  to.hi = T.MathUtils.lerp(a.hi, b.hi, k);
  to.w = T.MathUtils.lerp(a.w, b.w, k);
  to.moon = a.moon;
  return to;
}
const now = read(LIGHTS[0]!);
let from = read(LIGHTS[0]!),
  goal = from,
  progress = 1;
/** True while the sun or moon is moving */
export const turning = () => progress < 1;

/** How much of the sun comes through the clouds. The moon is only a little dimmed, or nothing would be seen. */
const bright = () => 1 - U.rain.value * (0.62 - 0.3 * now.w),
  CLOUD = [new T.Color('#b4c0c3'), new T.Color('#8c9ca5')] as const,
  DARK = [new T.Color('#26375c'), new T.Color('#101a36')] as const,
  haze0 = new T.Color();
/** Colours of sky and light, as the time of day and the weather have them */
function tinge() {
  const k = U.rain.value,
    grey = (to: T.Color, own: T.Color, i: 0 | 1) =>
      to.copy(own).lerp(haze0.copy(CLOUD[i]).lerp(DARK[i], T.MathUtils.smoothstep(now.w, 0.5, 1)), k * 0.8);
  sun.color.copy(now.c).lerp(haze0.set('#dfe6ea'), k * 0.5 * (1 - now.w));
  hemi.color.copy(now.h);
  shine();
  balance();
  U.sunC.value
    .copy(sun.color)
    .multiplyScalar(now.i / 3)
    .multiplyScalar(bright());
  grey(U.hor.value, now.hor, 0);
  grey(U.top.value, now.top, 1);
  fog.color.copy(U.hor.value);
}
/** Clouds gather in a few seconds. It takes longer for everything to be wet, and much longer to dry. */
export function turnRain(dt: number) {
  const goal = run.falls ? run.pour : 0,
    soak = +run.rain,
    k = U.rain.value,
    w = U.wet.value;
  if (w !== soak) U.wet.value = T.MathUtils.clamp(w + (soak ? dt / 9 : -dt / 45), 0, 1);
  if (k === goal) return;
  U.rain.value = calm || dt === Infinity ? goal : towards(k, goal, dt / 5);
  tinge();
}
/** The drawn style wants a little more of both */
export function balance() {
  const k = U.ink.value;
  sun.intensity = now.i * (1 + 0.05 * k) * bright();
  hemi.intensity = now.hi * (1 + 0.1 * k) * (1 + 0.15 * U.rain.value);
}
const WHITE = new T.Color('#c3cfe0');
/** Snow throws light back up */
const shine = () => hemi.groundColor.copy(now.g).lerp(WHITE, U.snow.value * (0.5 - 0.35 * now.w));
const towards = (v: number, goal: number, by: number) =>
  calm || by === Infinity ? goal : v + T.MathUtils.clamp(goal - v, -by, by);
/** Snow comes and goes over a few seconds. The leaves take longer to turn, and those that hang on in the winter are few. */
export function turnSeason(dt: number) {
  const white = +run.winter,
    gold = run.autumn ? 1 : run.winter ? 0.45 : 0;
  if (U.fall.value !== gold) U.fall.value = towards(U.fall.value, gold, dt / 7);
  if (U.snow.value === white) return;
  U.snow.value = towards(U.snow.value, white, dt / 4);
  shine();
}
/** Go to the chosen time of day, at once or by moving the sun there. */
export function setLight(instant = false) {
  from = { ...now, sun: now.sun.clone() };
  for (const k of TINTS) from[k] = now[k].clone();
  goal = lightAt(clock.hour, read(LIGHTS[0]!));
  progress = 0;
  if (instant || calm) turnLight(Infinity);
}
/** Move the light a step. Between day and night one body sets before the other rises. */
export function turnLight(dt: number) {
  if (progress >= 1) return follow(dt);
  const swap = from.moon !== goal.moon;
  progress = Math.min(1, progress + dt / (swap ? 4.5 : 2.5));
  const k = T.MathUtils.smoothstep(progress, 0, 1);
  for (const q of TINTS) now[q].lerpColors(from[q], goal[q], k);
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
  cast();
  run.shadow = Math.max(run.shadow, progress < 1 ? 0.1 : 1);
}
/** Everything that is lit by it */
function cast() {
  U.sun.value.copy(now.sun);
  aimSun();
  tinge();
  U.night.value = now.w;
  (glow.value as T.Color).set('#33505c').lerp(LAMP, now.w);
}
/** Shadows cost the most of all this, so the sun goes in steps too small to be seen: a twentieth of a degree, or a tenth */
const PACE = touch ? 0.5 : 0.25;
let since = 0;
function follow(dt: number) {
  if (dayMode() !== 'auto' || (since += dt) < PACE) return;
  since = 0;
  lightAt(clock.hour, now);
  cast();
  redrawShadows();
}
