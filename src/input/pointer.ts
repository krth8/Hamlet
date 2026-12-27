import { view } from '../view';
import { clamp } from '../core/math';
import { cv } from '../render/stage';
import { ct, lim, pan } from './camera';
import { poke } from '../life/life';
import type { House } from '../core/types';
import { aim, type Hit } from './pick';
import { setBuilding } from './hand';
import { ring, showRing } from './ring';
import { thingAt } from './things';
import { begin, finish, tool, type Action, type Feedback, grabs } from './tools';

type Drag =
  | { kind: 'tool'; act: Action; x: number; y: number }
  /** a finger that is down, but may yet be the first of two */
  | { kind: 'wait'; q: Hit; x: number; y: number; left: number }
  | { kind: 'orbit'; tap?: Hit }
  | { kind: 'pan' };
interface Pinch {
  /** fingers down; when it changes, start measuring anew */
  n: number;
  x: number;
  y: number;
  d: number;
  r: number;
}

let drag: Drag | null = null;
/** How long a finger rests before it takes hold, in seconds, and how far it may slip before that */
const REST = 0.11,
  SLIP = 7;
let press = (): Action | null => null;
/** True while the player is holding a tool */
export const busy = () => drag !== null;
export const tick = (dt: number) => {
  if (drag?.kind === 'tool') {
    drag.act.tick?.(dt);
    around(drag.act);
  } else if (drag?.kind === 'wait' && (drag.left -= dt) <= 0) press();
  glide(dt);
};

/** Arrow keys and WASD travel over the landscape, faster the further out you are */
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [1, 0],
  KeyA: [1, 0],
  ArrowRight: [-1, 0],
  KeyD: [-1, 0],
  ArrowUp: [0, 1],
  KeyW: [0, 1],
  ArrowDown: [0, -1],
  KeyS: [0, -1],
};
const held = new Set<string>();
addEventListener('keydown', (e) => {
  if (!KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
  e.preventDefault();
  held.add(e.code);
});
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('blur', () => held.clear());
function glide(dt: number) {
  let x = 0,
    y = 0;
  for (const k of held) {
    x += KEYS[k]![0];
    y += KEYS[k]![1];
  }
  if (x || y) pan(x * dt * view.h * 0.8, y * dt * view.h * 0.8);
}

const radius = (q: Hit) => {
  if (!q.ok || tool.name === 'look') return 0;
  if (tool.name === 'land') return tool.size;
  if (tool.name === 'tree' || tool.name === 'erase') return 1.2;
  return q.h && grabs() ? 0 : 0.6;
};
const hover = (q: Hit) => showRing(q.x, q.z, radius(q));
/** What is being pulled out may have the ring itself */
const around = (a: Action) => {
  const o = a.ring?.();
  if (o) showRing(o.x, o.z, o.r);
};

/** One finger or the left button uses the tool. Two fingers move, turn and zoom, three tilt; so do the other buttons and the wheel. */
export function listen(ui: Feedback, changed: () => void) {
  const down = new Map<number, [number, number]>();
  let pinch: Pinch | null = null,
    went = 0;

  const stop = (cancelled: boolean) => {
    const d = drag;
    drag = null;
    setBuilding(false);
    if (d?.kind !== 'tool') return;
    finish(d.act, cancelled);
    changed();
  };

  const take = (q: Hit, x: number, y: number) => {
    const act = begin(q, ui);
    setBuilding(!!act);
    drag = act ? { kind: 'tool', act, x, y } : { kind: 'orbit', tap: tool.name === 'look' ? q : undefined };
    return act;
  };
  press = () => (drag?.kind === 'wait' ? take(drag.q, drag.x, drag.y) : null);

  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    down.set(e.pointerId, [e.clientX, e.clientY]);
    if (down.size === 2) {
      stop(true);
      pinch = null;
    }
    if (down.size !== 1) return;
    if (e.button === 1 || (e.button === 2 && e.shiftKey)) drag = { kind: 'pan' };
    else if (e.button === 2) drag = { kind: 'orbit' };
    else {
      const q = aim(e);
      went = 0;
      if (e.pointerType === 'touch' && tool.name !== 'look')
        drag = { kind: 'wait', q, x: e.clientX, y: e.clientY, left: REST };
      else take(q, e.clientX, e.clientY);
      hover(q);
    }
  });

  cv.addEventListener('pointermove', (e) => {
    const p = down.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') hover(aim(e));
      return;
    }
    if (drag?.kind === 'wait' && down.size === 1 && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > SLIP) press();
    const dx = e.clientX - p[0],
      dy = e.clientY - p[1];
    p[0] = e.clientX;
    p[1] = e.clientY;
    if (down.size >= 2) {
      const all = [...down.values()],
        [a, b] = all as [[number, number], [number, number]];
      const g: Pinch = {
        n: all.length,
        x: (a[0] + b[0]) / 2,
        y: all.length > 2 ? all.reduce((sum, q) => sum + q[1], 0) / all.length : (a[1] + b[1]) / 2,
        d: Math.hypot(a[0] - b[0], a[1] - b[1]),
        r: Math.atan2(b[1] - a[1], b[0] - a[0]),
      };
      if (pinch?.n === g.n && g.n > 2) {
        ct.pit += (g.y - pinch.y) * 0.005;
        lim();
      } else if (pinch?.n === g.n) {
        pan(g.x - pinch.x, g.y - pinch.y);
        ct.d *= pinch.d / Math.max(20, g.d);
        ct.yaw += Math.atan2(Math.sin(g.r - pinch.r), Math.cos(g.r - pinch.r));
        lim();
      }
      pinch = g;
      ring.visible = false;
    } else if (!pinch && drag?.kind === 'orbit') {
      went += Math.hypot(dx, dy);
      ct.yaw -= dx * 0.006;
      ct.pit += dy * 0.005;
      lim();
    } else if (!pinch && drag?.kind === 'pan') pan(dx, dy);
    else if (!pinch && drag?.kind === 'tool') {
      const q = aim(e);
      hover(q);
      if (q.ok) drag.act.move?.(q, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
      around(drag.act);
    }
  });

  const up = (e: PointerEvent) => {
    if (!down.delete(e.pointerId) || down.size) return;
    // a quick tap
    if (drag?.kind === 'wait' && e.type !== 'pointercancel') press()?.tick?.(0.06);
    if (!pinch && drag?.kind === 'orbit' && drag.tap && went < 8) {
      const { h, x, z, spot } = drag.tap,
        thing = thingAt(drag.tap);
      // someone who stands there is greeted, and otherwise it is about what they stand on
      if (thing && (h || !poke(x, z))) ui.choose(thing);
      else if (h) ui.peek(h, spot);
      else if (!thing && !poke(x, z)) ui.peek(null);
    }
    if (!pinch) stop(e.type === 'pointercancel');
    pinch = null;
    if (e.pointerType !== 'mouse') ring.visible = false;
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      ct.d *= Math.exp(clamp(e.deltaY, -120, 120) * 0.0014);
      lim();
    },
    { passive: false },
  );
}
