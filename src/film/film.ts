import { cs, ct } from '../input/camera';
import { calm } from '../state';
import { eyeOf, type Rig } from './rig';
import { roomAt, seen, survey, type Scene } from './sight';
import { forgetShown, linger, scout, show, type Shot } from './shots';

/**
 * Left alone for a while, the game shows itself: slow takes of what is built and of those who live there. The first touch
 * brings everything back to where it was, and does nothing else.
 */
const KEY = 'lysningen-film',
  /** seconds without a touch before it begins, and before the screen may go dark by itself */
  WAIT = 60,
  AWAKE = 660,
  DARK = 0.75,
  BLEND = 3.5;
const mix = (a: number, b: number, t: number) => a + (b - a) * t,
  soft = (t: number) => t * t * (3 - 2 * t),
  turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  now = (): Rig => ({ ...cs });
const between = (a: Rig, b: Rig, t: number): Rig => ({
  x: mix(a.x, b.x, t),
  z: mix(a.z, b.z, t),
  yaw: a.yaw + turn(b.yaw - a.yaw) * t,
  pit: mix(a.pit, b.pit, t),
  d: mix(a.d, b.d, t),
});

let auto = !calm;
try {
  auto = (localStorage.getItem(KEY) ?? (calm ? '0' : '1')) === '1';
} catch {
  /* not allowed here */
}
export const filmAuto = () => auto;
export function setFilmAuto(on: boolean) {
  auto = on;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* not saved */
  }
}

let phase: 'off' | 'on' | 'home' = 'off',
  shot: Shot | null = null,
  next: Shot | null = null,
  time = 0,
  /** the first frame of a take that did not glide in */
  fresh = false,
  /** the take before, which goes on while one glides over into the next */
  left: { go(dt: number): Rig; since: number } | null = null,
  /** seconds since it began to go dark for the next take */
  dark = -1,
  /** on the way back: from where, for how long, and how high the way goes */
  trip = { from: now(), since: 0, long: 1, up: 0 },
  sight: { s: Scene; due: number; lost: number } | null = null,
  hooks = { before() {}, ready: () => true };
const curtain = () => document.getElementById('film')!;

/** `before` puts away what is open, and `ready` says whether we may begin by ourselves */
export function listenFilm(h: typeof hooks) {
  hooks = h;
  const el = curtain();
  let [x, y, since] = [NaN, 0, 0];
  const wake = (e: Event) => {
    if (phase !== 'on') return;
    e.preventDefault();
    endFilm();
  };
  // it lies over everything, so the touch that wakes the game does not also build something
  el.onpointerdown = wake;
  el.addEventListener('wheel', wake, { passive: false });
  el.onpointermove = (e) => {
    // a table that is bumped into moves the mouse a little
    if (e.pointerType !== 'mouse') return;
    if (Number.isNaN(x) || e.timeStamp - since > 1500) [x, y] = [e.clientX, e.clientY];
    since = e.timeStamp;
    if (Math.hypot(e.clientX - x, e.clientY - y) > 12) wake(e);
  };
  el.onpointerup = el.onpointercancel = (e) => {
    x = NaN;
    if (phase !== 'on' && e.type !== 'pointermove') el.hidden = true;
  };
  el.oncontextmenu = (e) => e.preventDefault();
  addEventListener(
    'keydown',
    (e) => {
      if (phase !== 'on') return;
      e.stopImmediatePropagation();
      wake(e);
      el.hidden = true;
    },
    { capture: true },
  );
}
export const filming = () => phase !== 'off';

export function startFilm() {
  if (phase === 'on') return;
  hooks.before();
  forgetShown();
  phase = 'on';
  shot = next = left = null;
  dark = -1;
  curtain().hidden = false;
  document.documentElement.classList.add('filming');
  for (let i = 0; i < 12 && !next; i++) next = scout();
  cut();
}
function endFilm() {
  phase = 'home';
  shot = next = null;
  const from = now(),
    far = Math.hypot(from.x - ct.x, from.z - ct.z);
  // the long way round is never the way home
  trip = { from, since: 0, long: 1.1 + Math.min(0.9, far / 90), up: far * 0.35 };
  curtain().style.opacity = '0';
  document.documentElement.classList.remove('filming');
  // the wheel and the mouse are not let go of
  setTimeout(() => phase !== 'on' && !curtain().matches(':active') && (curtain().hidden = true), 400);
}
/** Over to the next take: gliding when it is near and the way is clear, and otherwise through the dark */
function cut() {
  if (next?.over?.()) next = scout();
  const to = next ?? linger(now()),
    from = now(),
    first = to.step(0),
    near =
      Math.hypot(first.x - from.x, first.z - from.z) < 26 &&
      Math.abs(turn(first.yaw - from.yaw)) < 1.3 &&
      Math.abs(first.d - from.d) < 26;
  const s = near && survey(first.x, first.z, 50),
    clear = s && [0.2, 0.4, 0.6, 0.8].every((t) => roomAt(s, between(from, first, t)));
  next = to;
  if (clear) begin(shot ? going() : () => from);
  else dark = 0;
}
/** What moves the camera now, to go on with while the next take comes in */
function going() {
  const [on, was] = [shot!, left];
  return (dt: number) => {
    const rig = on.step(dt);
    if (!was || was.since >= BLEND) return rig;
    was.since += dt;
    return between(was.go(dt), rig, soft(Math.min(1, was.since / BLEND)));
  };
}
function begin(go?: (dt: number) => Rig) {
  shot = next!;
  next = null;
  show(shot);
  time = 0;
  fresh = !go;
  left = go ? { go, since: 0 } : null;
  sight = null;
}
/** Is whatever we look at still in view? People go where nobody expected. */
function lost(dt: number, rig: Rig) {
  if (!shot || shot.kind !== 'follow' || left) return false;
  if (!sight || Math.hypot(sight.s.x - rig.x, sight.s.z - rig.z) > 9)
    sight = { s: survey(rig.x, rig.z, rig.d + 12), due: 0, lost: sight?.lost ?? 0 };
  if ((sight.due -= dt) > 0) return false;
  sight.due = 0.3;
  if (!roomAt(sight.s, rig)) return true;
  sight.lost = seen(sight.s, rig) ? 0 : sight.lost + 1;
  return sight.lost > 4;
}

/**
 * Before the camera is moved. `idle` is how many seconds nothing was touched. Gives back how quickly the camera follows
 * the ground up and down, or 0 when it goes by itself.
 */
export function stepFilm(dt: number, idle: number): number {
  stayAwake(idle);
  if (phase === 'off' && auto && idle > WAIT && hooks.ready()) startFilm();
  if (phase === 'off') return 0;
  if (phase === 'home') {
    const t = Math.min(1, (trip.since += dt) / trip.long),
      e = soft(t);
    Object.assign(cs, between(trip.from, ct, e));
    cs.d += trip.up * Math.sin(Math.PI * e);
    if (t < 1) return 7;
    // whole turns that were made on the way do not matter
    Object.assign(cs, ct);
    phase = 'off';
    return 7;
  }
  if (dark >= 0) {
    dark += dt;
    if (dark >= DARK + 0.15 && next) begin();
    // some frames to lay out the new place before the light comes back
    if (dark > DARK + 0.55) dark = -1;
  }
  curtain().style.opacity = dark >= 0 ? '1' : '0';
  if (!shot) return 2.5;
  time += dt;
  let rig = shot.step(dt);
  if (left) {
    const t = Math.min(1, (left.since += dt) / BLEND);
    rig = between(left.go(dt), rig, soft(t));
    if (t === 1) left = null;
  }
  Object.assign(cs, rig);
  if (dark < 0) {
    // look for the next one while this one runs, a little each frame
    if (time > shot.long - 7 && !next) next = scout();
    if (time > shot.long || shot.over?.() || lost(dt, rig)) {
      for (let i = 0; i < 6 && !next; i++) next = scout();
      cut();
    }
  }
  if (!fresh) return 2.5;
  fresh = false;
  return 1e3;
}
/** 0 to 1: how much the lens is opened, for those who are seen from close by */
export const closeUp = () => (phase === 'on' && shot && (shot.kind === 'close' || shot.kind === 'follow') ? 1 : 0);
export const filmNow = () => ({ phase, shot, dark, eye: eyeOf(cs) });

/* ---- the screen ---- */
let lock: WakeLockSentinel | null = null,
  asked = false;
/** Phones go dark within a minute, before there was anything to see. After ten minutes they may. */
function stayAwake(idle: number) {
  const want = (auto || phase === 'on') && idle < AWAKE && !document.hidden;
  if (!want) {
    void lock?.release().catch(() => {});
    lock = null;
    asked = false;
  } else if (!lock && !asked && idle > 5) {
    asked = true;
    navigator.wakeLock?.request('screen').then(
      (l) => {
        lock = l;
        // it is taken away when the page is hidden, and asked for again when it is back
        l.addEventListener('release', () => {
          if (lock === l) lock = null;
          asked = false;
        });
      },
      () => {},
    );
  }
}
