import { view } from '../view';
import { Vector3 } from 'three/webgpu';
import { EDGE } from '../core/grid';
import { clamp } from '../core/math';
import { local } from '../core/terrain';
import { across, pulled } from '../core/size';
import type { House } from '../core/types';
import { KEEP } from '../core/uses';
import { mark, unmark } from '../core/village';
import { offSide, plan, world } from '../generators/plan';
import { FH } from '../generators/style';
import { level } from '../input/pick';
import { showOutline } from '../input/ring';
import { cam } from '../render/stage';
import { run } from '../state';
import { fitHouse } from '../input/fits';
import { tryHouse } from '../input/tools';
import { lay, release } from '../input/wraith';
import { askew, lineUp, squared } from '../core/facing';
import { HANDLES, svg } from './icons';

/** Handles around the chosen house: one on each wall, one on the roof and one that turns it. */
const LEAST = 2,
  /** the parts of a castle may be larger */
  most = (h: House) => (h.u === KEEP ? 14 : 11),
  floors = (h: House) => (h.r || h.u === KEEP ? 7 : 5),
  RADIUS = [1.1, 3] as const;
const box = () => document.getElementById('knobs')!;
let house: House | null = null;

export function holdHouse(h: House | null, handles = true) {
  house = h;
  box().hidden = !h || !handles;
  showOutline(h);
}

/** Nothing is placed higher on the screen than this: there are buttons */
export const TOP = 92;
const V = new Vector3();
/** Where a point in the world is on the screen */
export function project(x: number, y: number, z: number): [number, number] | null {
  V.set(x, y, z).project(cam);
  return V.z < 1 ? [((V.x + 1) / 2) * view.w, ((1 - V.y) / 2) * view.h] : null;
}
const size = (h: House, s: number) => (h.r ? h.r * 2 : across(h, s));
export const roofTop = (h: House) => h.n * FH + plan(h).rise + 0.9;

/** Keep the handles at the house while it or the camera moves. */
export function placeKnobs() {
  const h = house;
  if (!h) return;
  showOutline(h);
  if (box().hidden) return;
  for (const b of box().children as unknown as HTMLElement[]) {
    const s = b.dataset.s!;
    let p: [number, number] | null;
    if (s === 'top') {
      p = project(h.x, h.y + roofTop(h), h.z);
      // a tall roof may reach past the top of the screen
      if (p) p[1] = Math.max(TOP, p[1]);
    } else if (s === 'turn') {
      const [x, z] = world(h, size(h, 1) / 2 + 1.3, size(h, 0) / 2 + 1.3);
      p = project(x, h.y + 0.2, z);
    } else {
      const [x, z] = world(h, ...offSide(+s, 0, size(h, +s) / 2 + 0.9)),
        [x2, z2] = world(h, ...offSide(+s, 0, size(h, +s) / 2 + 1.9));
      p = project(x, h.y + 0.2, z);
      const q = project(x2, h.y + 0.2, z2);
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
    h.r = clamp(to, ...RADIUS);
    return;
  }
  const { x, z, w, d } = pulled(h, s, to, LEAST, most(h));
  if (Math.abs(x) <= EDGE && Math.abs(z) <= EDGE) Object.assign(h, { x, z, w, d });
}

export function startKnobs(changed: () => void) {
  box().innerHTML = ['0', '1', '2', '3', 'top', 'turn']
    .map((s) => {
      const [name, icon] = HANDLES[s === 'top' || s === 'turn' ? s : 'side'];
      return `<button data-s="${s}" aria-label="${name}" title="${name}">${svg(icon, 32)}</button>`;
    })
    .join('');
  const dirty = () => void (run.dirty = true);
  for (const b of box().children as unknown as HTMLElement[]) {
    const s = b.dataset.s!;
    let drag: {
      id: number;
      was: string;
      y: number;
      n: number;
      floor: number;
      a: number;
      from: number;
      free: boolean;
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
      const { x, z, a, w, d, r } = h;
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
      } else {
        const p = level(e, h.y + 0.2);
        if (!p) return;
        const [u, v] = local(h, ...p),
          out = [v, u, -v, -u][+s]! - 0.9;
        stretch(h, +s, Math.round(out * 10) / 10);
      }
      // it keeps the last shape that there was room for
      if (s !== 'top' && !drag.free && !tryHouse(h)) Object.assign(h, { x, z, a, w, d, r });
      else lay();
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
      else if (s === 'turn') h.a += (by * Math.PI) / 36;
      else stretch(h, +s, size(h, +s) / 2 + by * 0.25);
      dirty();
      run.shadow = 2;
      changed();
    };
  }
}
