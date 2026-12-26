import { view } from '../view';
import { Vector3 } from 'three/webgpu';
import { EDGE } from '../core/grid';
import { clamp } from '../core/math';
import { local } from '../core/terrain';
import { across, pulled } from '../core/size';
import { ROOF, SIDE, built, highOf, isAloft, isPart, patchOf, settle, type Spot } from '../core/castle';
import type { House } from '../core/types';
import { mark, unmark } from '../core/village';
import { offSide, plan, world } from '../generators/plan';
import { FH } from '../generators/style';
import { level, sightOf } from '../input/pick';
import { showOutline, showPatch } from '../input/ring';
import { cam } from '../render/stage';
import { run } from '../state';
import { fitHouse } from '../input/fits';
import { PLAIN, buildOn, tryHouse, type Action, type Feedback } from '../input/tools';
import { lay, release } from '../input/wraith';
import { askew, lineUp, squared } from '../core/facing';
import { HANDLES, svg } from './icons';

/** Handles around the chosen house: one on each wall, one on the roof and one that turns it. */
const LEAST = 2,
  /** the parts of a castle may be larger */
  most = (h: House) => (isPart(h) ? 14 : 11),
  floors = (h: House) => (isPart(h) ? 12 : 5),
  RADIUS = [0.8, 5] as const;
const box = () => document.getElementById('knobs')!;
let house: House | null = null,
  /** the face of a castle that something new may grow out of */
  spot: Spot | null = null;
export const spotNow = () => spot;
export const setSpot = (s: Spot | null) => void (spot = s);

export function holdHouse(h: House | null, handles = true) {
  house = h;
  box().hidden = !h || !handles;
  if (!h || !handles) spot = null;
  showOutline(h);
  if (!spot) showPatch(null);
}
/** What the marked face is on */
const hostOf = () => spot && built().find((o) => o.s === spot!.on);

/** Nothing is placed higher on the screen than this: there are buttons */
export const TOP = 92;
const V = new Vector3();
/** Where a point in the world is on the screen */
export function project(x: number, y: number, z: number): [number, number] | null {
  V.set(x, y, z).project(cam);
  return V.z < 1 ? [((V.x + 1) / 2) * view.w, ((1 - V.y) / 2) * view.h] : null;
}
const size = (h: House, s: number) => (h.r ? h.r * 2 : across(h, s));
export const roofTop = (h: House) => (isPart(h) ? highOf(h) : h.n * FH) + plan(h).rise + 0.9;

/** Keep the handles at the house while it or the camera moves. */
export function placeKnobs() {
  const h = house;
  if (!h) return;
  showOutline(h);
  if (box().hidden) return;
  const host = hostOf(),
    face = host && patchOf(spot!, host),
    /** how high up the handles at the walls are */
    foot = h.y + (isAloft(h) ? Math.min(0.9, FH / 2) : 0.2);
  showPatch(face ? { ...face, flat: spot!.at === ROOF } : null);
  for (const b of box().children as unknown as HTMLElement[]) {
    const s = b.dataset.s!;
    let p: [number, number] | null = null;
    // it has a wall behind it, and is turned like that
    b.hidden = s === 'grow' ? !face : h.on?.at === SIDE && (s === '2' || s === 'turn');
    if (b.hidden) continue;
    if (s === 'top') {
      p = project(h.x, h.y + roofTop(h), h.z);
      // a tall roof may reach past the top of the screen. That of a castle is built on, so it is beside it then.
      if (p && p[1] < TOP) {
        if (isPart(h))
          for (const e of [-1, 1]) {
            const q = project(
              ...(([a, c]) => [a, h.y + highOf(h), c] as const)(world(h, (e * size(h, 1)) / 2, (e * size(h, 0)) / 2)),
            );
            if (q) p[0] = Math.max(p[0], q[0] + 34);
          }
        p[1] = TOP;
      }
    } else if (s === 'grow') {
      const { x, y, z, out } = face!,
        q = project(x + out[0] * 1.9, y + out[1] * 1.9, z + out[2] * 1.9);
      p = project(x + out[0] * 0.9, y + out[1] * 0.9, z + out[2] * 0.9);
      if (p && q) b.style.setProperty('--turn', Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2 + 'rad');
    } else if (s === 'turn') {
      const [x, z] = world(h, size(h, 1) / 2 + 1.3, size(h, 0) / 2 + 1.3);
      p = project(x, foot, z);
    } else {
      const [x, z] = world(h, ...offSide(+s, 0, size(h, +s) / 2 + 0.9)),
        [x2, z2] = world(h, ...offSide(+s, 0, size(h, +s) / 2 + 1.9));
      p = project(x, foot, z);
      const q = project(x2, foot, z2);
      // the arrow points the way the wall moves
      if (p && q) b.style.setProperty('--turn', Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2 + 'rad');
    }
    b.style.visibility = p ? '' : 'hidden';
    if (p) b.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
  }
}

/** Move one wall and let the opposite one stand */
function stretch(h: House, s: number, to: number) {
  if (h.r) {
    // the side towards what it hangs on stands still
    h.r = clamp(h.on?.at === SIDE && s === 0 ? (h.r + to) / 2 : to, ...RADIUS);
    return settle();
  }
  const { x, z, w, d } = pulled(h, s, to, h.on ? 1 : LEAST, most(h));
  if (h.on) {
    const more = ((s % 2 ? w - h.w : d - h.d) / 2) * (s < 2 ? 1 : -1),
      by = s % 2 ? 'u' : 'v';
    if (s % 2 || h.on.at === ROOF) h.on[by] = (h.on[by] ?? 0) + more;
    Object.assign(h, { w, d });
    return settle();
  }
  if (Math.abs(x) <= EDGE && Math.abs(z) <= EDGE) Object.assign(h, { x, z, w, d });
}

/** The arrow on the marked face: what is pulled out of it, and what comes of it */
function startGrow(b: HTMLElement, ui: Feedback, grown: (h: House) => void) {
  const from = (e: PointerEvent) => ({ x: 0, z: 0, h: null, wall: null, ok: true, far: 0, sight: sightOf(e) });
  let act: (Action & { part: House }) | null = null,
    id = -1,
    [x, y] = [0, 0];
  const start = () => {
    const host = hostOf();
    if (!host) return null;
    mark();
    return buildOn(host, spot!, PLAIN[0]!, ui);
  };
  const end = (keep: boolean) => {
    const a = act;
    act = null;
    id = -1;
    if (!a) return;
    if (!keep) a.cancel?.();
    const stays = keep && a.end();
    run.dirty = true;
    run.shadow = 2;
    if (!stays) return unmark();
    settle();
    grown(a.part);
  };
  b.onpointerdown = (e) => {
    if (act) return;
    b.setPointerCapture(e.pointerId);
    [id, x, y] = [e.pointerId, e.clientX, e.clientY];
    act = start();
  };
  b.onpointermove = (e) => {
    if (id === e.pointerId) act?.move?.(from(e), Math.hypot(e.clientX - x, e.clientY - y));
  };
  b.onpointerup = (e) => void (id === e.pointerId && end(true));
  b.onpointercancel = (e) => void (id === e.pointerId && end(false));
  b.onkeydown = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    act = start();
    end(true);
  };
}
export function startKnobs(changed: () => void, ui: Feedback, grown: (h: House) => void) {
  box().innerHTML = ['0', '1', '2', '3', 'top', 'turn', 'grow']
    .map((s) => {
      const [name, icon] = HANDLES[s === 'top' || s === 'turn' || s === 'grow' ? s : 'side'];
      return `<button data-s="${s}" aria-label="${name}" title="${name}">${svg(icon, 32)}</button>`;
    })
    .join('');
  const dirty = () => void (run.dirty = true);
  for (const b of box().children as unknown as HTMLElement[]) {
    const s = b.dataset.s!;
    if (s === 'grow') {
      startGrow(b, ui, grown);
      continue;
    }
    let drag: {
      id: number;
      was: string;
      y: number;
      n: number;
      floor: number;
      a: number;
      from: number;
      free: boolean;
      /** how far it has been turned */
      t?: number;
    } | null = null;
    /** The angle of the pointer around the middle of the house */
    const around = (e: PointerEvent, h: House) => {
      const p = level(e, h.y);
      return p ? Math.atan2(p[0] - h.x, p[1] - h.z) : null;
    };
    const shape = (h: House) => [h.x, h.z, h.a, h.w, h.d, h.r, h.n].join();
    b.onpointerdown = (e) => {
      const h = house;
      if (!h || drag) return;
      b.setPointerCapture(e.pointerId);
      mark();
      // a floor in pixels, so the house follows the finger
      const low = project(h.x, h.y, h.z),
        high = project(h.x, h.y + FH, h.z);
      drag = {
        id: e.pointerId,
        was: shape(h),
        y: e.clientY,
        n: h.n,
        floor: low && high ? Math.max(14, low[1] - high[1]) : 40,
        a: h.a,
        from: around(e, h) ?? 0,
        free: !!fitHouse(h),
      };
    };
    b.onpointermove = (e) => {
      const h = house;
      if (!h || drag?.id !== e.pointerId) return;
      const { x, z, a, w, d, r } = h,
        on = h.on && { ...h.on };
      if (s === 'top') {
        const n = clamp(drag.n + Math.round((drag.y - e.clientY) / drag.floor), 1, floors(h));
        if (n === h.n) return;
        h.n = n;
      } else if (s === 'turn') {
        const a = around(e, h);
        if (a === null) return;
        const step = Math.PI / 36;
        const to = drag.a + a - drag.from,
          line = lineUp(h.x, h.z, h.s);
        // it catches where it is in line with what is around it
        h.a = line !== null && askew(line, to) < step ? squared(line, to) : Math.round(to / step) * step;
        if (h.on) h.on.t += h.a - drag.a - (drag.t ?? 0);
        drag.t = h.a - drag.a;
      } else {
        const p = level(e, h.y + (isAloft(h) ? Math.min(0.9, FH / 2) : 0.2));
        if (!p) return;
        const [u, v] = local(h, ...p),
          out = [v, u, -v, -u][+s]! - 0.9;
        stretch(h, +s, Math.round(out * 10) / 10);
      }
      // it keeps the last shape that there was room for
      if (s !== 'top' && !drag.free && !tryHouse(h)) {
        Object.assign(h, { x, z, a, w, d, r }, on && { on });
        settle();
      } else lay();
      dirty();
    };
    const end = (e: PointerEvent) => {
      if (drag?.id !== e.pointerId) return;
      release();
      const same = !house || shape(house) === drag.was;
      drag = null;
      if (same) return unmark();
      dirty();
      run.shadow = 2;
      changed();
    };
    b.onpointerup = b.onpointercancel = end;
    b.onkeydown = (e) => {
      const h = house,
        by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (!h || !by) return;
      e.preventDefault();
      e.stopPropagation();
      mark();
      if (s === 'top') h.n = clamp(h.n + by, 1, floors(h));
      else if (s === 'turn' && h.on) h.on.t += (by * Math.PI) / 36;
      else if (s === 'turn') h.a += (by * Math.PI) / 36;
      else stretch(h, +s, size(h, +s) / 2 + by * 0.25);
      dirty();
      run.shadow = 2;
      changed();
    };
  }
}
