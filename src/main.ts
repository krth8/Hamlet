import './render/sky';
import './render/water';
import { buildBackdrop, detailWoods } from './render/backdrop';
import { demo } from './core/scenes';
import { st, unpack } from './core/village';
import { batches } from './generators/parts';
import { camera, cs, ct, fit } from './input/camera';
import { busy, listen, tick } from './input/pointer';
import { growFlora, showFlora } from './render/flora';
import { growGrass, moveGrass, thin } from './render/grass';
import { lightLamps, placeLamps } from './render/lamps';
import { pick } from './render/herd';
import { detailRocks } from './render/rocks';
import { drawWraith } from './render/wraith';
import { drawCreatures, meetCreature } from './render/creatures';
import { flames } from './life/lights';
import { beings, lights, stepLife } from './life/life';
import { earKnobs, stepSound } from './sound';
import { stepSection } from './render/section';
import { detailGround, keepGround } from './render/ground';
import { closeUp, filmNow, filming, startFilm, stepFilm } from './film/film';
import {
  FX,
  PH,
  PW,
  aoKnobs,
  draw,
  edgeKnobs,
  cloudKnobs,
  fogKnobs,
  opening as lens,
  lightKnobs,
  paintGrass,
  shaftKnobs,
} from './render/post';
// one file is all there is when built, so this cannot be loaded later
import { devPanel } from './ui/dev';
import { air, fallout } from './render/air';
import { chartSnow } from './render/snow';
import {
  R3,
  U,
  gpu,
  haze,
  redrawShadows,
  scene,
  setLight,
  shade,
  turnLight,
  turnRain,
  turnSeason,
  turning,
} from './render/stage';
import { hasGrown } from './generators/build';
import { pickDetail } from './lod';
import { keep } from './offline';
import { farCrowns, swing } from './render/parts';
import { explore } from './explore';
import { rebuild, redetail, relight } from './rebuild';
import { modeOf, readBooks, readSave, saveBooks } from './save';
import { unpackGoods } from './life/goods';
import { pacer } from './core/pace';
import { fine, grader, keepGrade, regrade, whenFine } from './quality';
import { run, touch } from './state';
import { stepDay, unpackDay } from './clock';
import { stepWeather, unpackSky } from './weather';
import { overlook } from './travel';
import { placeSign } from './ui/sign';
import { stepSheet } from './ui/sheet';
import { placeAlarms } from './ui/alarms';
import { showRealm } from './ui/realm';
import { placeGrips } from './ui/grips';
import { placeKnobs } from './ui/knobs';
import { changed, panelOpen, showSky, showSpeed, startUi, ui } from './ui/ui';

const backend = (R3.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU (basic)' : 'WebGL';
let frame = 0,
  /** the number `flames` had when light and smoke were last seen to */
  burning = 0,
  last = 0,
  touched = 0;
for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown'])
  addEventListener(e, () => (touched = performance.now()), { passive: true, capture: true });

document.addEventListener('visibilitychange', () => {
  touched = performance.now();
  grader.again();
  // it may be a while, or for good
  if (document.hidden) saveBooks();
});

/** How long the last frames took to work out and to draw, in milliseconds. Asked now and then, and only WebGPU says. */
let work = 0;
const queue = gpu
  ? (R3.backend as unknown as { device: { queue: { onSubmittedWorkDone(): Promise<unknown> } } }).device.queue
  : null;
/** Keep to what the device can do, see core/grade */
function adapt(ms: number) {
  const found = grader.frame(ms, work);
  if (frame % 30 === 0 && panelOpen())
    showSpeed(
      `${Math.round(1000 / grader.pace)} fps · ${PW} × ${PH} · ${gpu ? 'WebGPU' : backend}${work ? ` · ${work.toFixed(1)} ms` : ''}`,
    );
  if (found < 0) regrade(true);
  else if (found) keepGrade();
}

const due = pacer(60),
  dueCalm = pacer(30);
let /** seconds since the books were last put away */ unsaved = 0,
  /** when the buildings last got the detail they need */
  detailed = 0;
export function step(now: number) {
  const ms = now - last;
  // a phone left alone runs at half rate to stay cool
  const idle =
    touch &&
    !filming() &&
    !busy() &&
    !run.dirty &&
    run.shadow <= 0 &&
    performance.now() - touched > 2500 &&
    !panelOpen();
  // phones and tablets with quick screens stop near 60. A computer draws as fast as its screen.
  const began = performance.now();
  const drawn = !touch || (grader.calm ? dueCalm : due)(now);
  if (idle ? ms < 30 : !drawn) return;
  last = now;
  const dt = Math.min(0.05, ms / 1000 || 0.016);
  U.t.value += dt;
  run.time = U.t.value;
  if (!idle && !filming() && !turning() && ms < 200) adapt(ms);
  frame++;
  tick(dt);
  if (run.dirty && (run.cost < 7 || frame % 2)) {
    run.dirty = run.detail = false;
    rebuild();
  } else if (run.detail && !run.dirty && now - detailed > 150) {
    // the camera passes the line for one building after another, and all the parts are laid out again for each
    detailed = now;
    run.detail = false;
    redetail(touch ? 3 : 6);
  }
  lens.close += (closeUp() - lens.close) * Math.min(1, dt * 1.5);
  camera(dt, stepFilm(dt, busy() ? 0 : (performance.now() - touched) / 1000));
  explore(cs.x, cs.z, cs.d);
  if (cs.d < 130 && moveGrass(cs.x, cs.z)) {
    paintGrass();
    growGrass();
    growFlora(false);
  }
  keepGround();
  thin(cs.d);
  showFlora(cs.d);
  haze(cs.d);
  turnLight(dt);
  turnSeason(dt);
  // the sun waits where it is while the light is on its way there
  const hour = !turning() && stepDay(dt);
  if (stepWeather(dt)) {
    // some animals come and go with the snow
    run.dirty = true;
    showSky();
  } else if (hour) showSky();
  if (frame % 20 === 0 && hasGrown()) run.detail = true;
  turnRain(dt);
  chartSnow(cs.x, cs.z);
  fallout(cs.x, cs.z, cs.d);
  lightLamps(dt);
  shade(cs.d);
  detailWoods();
  detailRocks();
  detailGround();
  stepSection(cs.yaw, dt);
  const were = lights;
  stepLife(dt);
  if (lights !== were) relight();
  if (flames !== burning) {
    burning = flames;
    placeLamps();
    air();
  }
  stepSound(
    dt,
    {
      x: cs.x,
      z: cs.z,
      d: cs.d,
      yaw: cs.yaw,
      light: run.light,
      winter: run.winter,
      autumn: run.autumn,
      spring: run.spring,
      rain: U.rain.value * (1 - U.snow.value),
    },
    () => beings,
  );
  swing();
  drawCreatures();
  if (
    frame % 15 === 0 &&
    !run.dirty &&
    performance.now() - touched > 700 &&
    Math.hypot(ct.x - cs.x, ct.z - cs.z) < 0.05
  )
    meetCreature();
  drawWraith(U.t.value);
  if (run.shadow > 0) {
    run.shadow -= dt;
    if (frame % (touch ? 3 : 2) === 0 || run.shadow <= 0) redrawShadows();
  }
  pickDetail();
  farCrowns(cs.d);
  placeKnobs();
  placeGrips();
  placeSign();
  stepSheet(dt);
  placeAlarms(dt);
  showRealm(dt);
  if ((unsaved += dt) > 30) {
    unsaved = 0;
    saveBooks();
  }
  pick();
  draw(dt);
  if (queue && frame % 15 === 0) void queue.onSubmittedWorkDone().then(() => (work = performance.now() - began));
}

const loading = document.getElementById('load')!,
  windows = loading.querySelectorAll('.lit');
/** Light so many windows of the loading picture, and wait until that can be seen. The rest keeps the page busy. */
const ready = (n: number) => {
  windows.forEach((w, i) => w.classList.toggle('on', i < n));
  return new Promise<void>((on) => {
    requestAnimationFrame(() => setTimeout(on, 20));
    // a hidden page draws no frames
    setTimeout(on, 150);
  });
};
/** Lift the curtain once the first frames, which are slow, have been drawn */
function unveil(frames = 4) {
  if (frames) return void requestAnimationFrame(() => unveil(frames - 1));
  loading.classList.add('done');
  setTimeout(() => (loading.hidden = true), 750);
}
async function start() {
  await ready(1);
  const saved = readSave();
  if (saved) {
    unpack(saved);
    unpackDay(saved.c?.day, saved.l);
    unpackSky(saved.c?.sky, saved.n, saved.k);
  } else demo();
  unpackGoods(modeOf(), readBooks());
  await ready(2);
  buildBackdrop();
  await ready(3);
  U.t.value = 5;
  setLight(true);
  turnSeason(Infinity);
  fit();
  overlook();
  whenFine(() => {
    fit();
    placeLamps();
    run.detail = true;
  });
  startUi();
  listen(ui, changed);
  camera(1);
  pickDetail(Infinity);
  await ready(4);
  step(0);
  await ready(5);

  const debug = import.meta.env.DEV && location.hash.startsWith('#test');
  if (debug)
    Object.assign(globalThis, {
      game: { st, ct, cs, U, step, batches, FX, R3, scene, film: { start: startFilm, now: filmNow } },
    });
  else R3.setAnimationLoop(step);
  if (debug) loading.hidden = true;
  else unveil();
  // numbers to try by hand, on any device
  let tuned = false;
  const tune = () => {
    if (tuned || !/dev/.test(location.hash)) return;
    tuned = true;
    whenFine(
      devPanel(
        {
          'Sun and moon': lightKnobs,
          Fog: fogKnobs,
          'Low clouds': cloudKnobs,
          'Light shafts': shaftKnobs,
          Edges: edgeKnobs,
          AO: aoKnobs,
          Sound: earKnobs,
        },
        (group) => (group === 'AO' && !fine.shade ? 'Inactive: held at 30 fps' : ''),
      ),
    );
  };
  tune();
  addEventListener('hashchange', tune);
}
void start();
keep();
