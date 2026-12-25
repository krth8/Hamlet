import type { Grip, Thing } from '../input/things';
import { mark, unmark } from '../core/village';
import { level } from '../input/pick';
import { showMark } from '../input/ring';
import { cs } from '../input/camera';
import type { Action } from '../input/tools';
import { run } from '../state';
import { HANDLES, svg } from './icons';
import { TOP, project } from './knobs';
import { lay, release } from '../input/wraith';

/** Handles on whatever is being changed that is not a house */
const box = () => document.getElementById('grips')!;
let thing: Thing | null = null,
  grips: Grip[] = [],
  /** the one that is held, and where it is meanwhile */
  held: { grip: Grip; at: [number, number, number] } | null = null,
  /** it can be changed, and is not only looked at */
  loose = false,
  changed = () => {};

export function holdThing(t: Thing | null, handles = true) {
  thing = t;
  held = null;
  loose = !!t && handles;
  grips = (loose && t?.grips()) || [];
  box().hidden = !loose;
  box().replaceChildren(...grips.map(button));
  showMark(t && t.mark);
}

/** Keep them in place while the thing or the camera moves */
export function placeGrips() {
  if (!thing) return;
  showMark(thing.mark);
  const beads: [HTMLElement, number, number, number][] = [],
    taken: [number, number][] = [];
  [...box().children].forEach((b, i) => {
    const g = grips[i]!,
      at = held?.grip === g ? held.at : g.at(),
      p = project(...at),
      e = b as HTMLElement;
    e.style.visibility = p ? '' : 'hidden';
    if (!p) return;
    // the top of a tall tree may be above the screen
    if (g.kind === 'top') p[1] = Math.max(TOP, p[1]);
    e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
    if (g.kind === 'bend') {
      // the ends come first, and then whatever there is room for
      const last = grips.filter((o) => o.kind === 'bend').length - 1;
      beads.push([
        e,
        ...(p.slice(0, 2) as [number, number]),
        held?.grip === g ? 0 : i === 0 || i === last ? 1 : 2 + (i % 2),
      ]);
    } else taken.push([p[0], p[1]]);
    if (!g.out) return;
    const q = project(at[0] + g.out[0], at[1], at[2] + g.out[1]);
    if (q) e.style.setProperty('--turn', Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2 + 'rad');
  });
  beads.sort((a, b) => a[3] - b[3]);
  for (const [e, x, y, rank] of beads)
    if (rank && taken.some(([u, v]) => Math.hypot(u - x, v - y) < 40)) e.style.visibility = 'hidden';
    else taken.push([x, y]);
}
/** The line that is chosen can be pulled at any place. Null when the finger is not on it. */
export function pullLine(x: number, z: number): Action | null {
  const t = loose ? thing : null,
    g = t?.holdAt?.(x, z, 0.7 + cs.d * 0.016);
  if (!t || !g) return null;
  const go = g.pull();
  let moved = false;
  return {
    move(q, far) {
      if (!moved && far < 6) return;
      moved = true;
      go(q.x - x, q.z - z, 0);
      run.dirty = true;
    },
    end() {
      release();
      if (moved) {
        g.settle?.();
        run.dirty = true;
      }
      if (moved && thing === t) holdThing(t);
      return moved;
    },
    cancel() {
      go(0, 0, 0);
      lay();
      run.dirty = true;
      if (thing === t) holdThing(t);
    },
  };
}

function button(g: Grip) {
  const b = document.createElement('button'),
    [name, icon] = HANDLES[g.kind === 'side' ? 'wide' : g.kind === 'bend' ? 'move' : g.kind];
  b.dataset.grip = g.kind;
  b.title = b.ariaLabel = g.name ?? name;
  b.innerHTML = g.kind === 'bend' ? '' : svg(icon, 32);
  const done = () => {
    release();
    g.settle?.();
    held = null;
    run.dirty = true;
    run.shadow = 2;
    changed();
    // a longer line has more places to hold
    if (thing && thing.grips().length !== grips.length) holdThing(thing);
  };
  b.onpointerdown = (e) => {
    if (held) return;
    const at = g.at(),
      from = level(e, at[1]),
      foot = project(...at),
      over = project(at[0], at[1] + 1, at[2]);
    if (!from) return;
    b.setPointerCapture(e.pointerId);
    mark();
    const go = g.pull(),
      metre = foot && over ? Math.max(12, foot[1] - over[1]) : 40,
      me = (held = { grip: g, at });
    let moved = false;
    b.onpointermove = (o) => {
      if (o.pointerId !== e.pointerId || held !== me) return;
      if (!moved && Math.hypot(o.clientX - e.clientX, o.clientY - e.clientY) < 4) return;
      const to = level(o, at[1]);
      if (!to) return;
      moved = true;
      go(to[0] - from[0], to[1] - from[1], (e.clientY - o.clientY) / metre);
      // the others are where the thing says
      me.at =
        g.kind === 'bend' || (g.kind === 'move' && !thing?.place)
          ? [at[0] + to[0] - from[0], at[1], at[2] + to[1] - from[1]]
          : g.at();
      run.dirty = true;
    };
    b.onpointerup = b.onpointercancel = (o) => {
      if (o.pointerId !== e.pointerId) return;
      b.onpointermove = b.onpointerup = b.onpointercancel = null;
      if (held !== me) return;
      if (moved && !g.tap) return done();
      if (g.tap && o.type === 'pointerup') {
        g.tap();
        return done();
      }
      held = null;
      unmark();
    };
  };
  b.onkeydown = (e) => {
    if (g.tap && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      mark();
      g.tap();
      return done();
    }
    const by = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!by || g.tap) return;
    e.preventDefault();
    e.stopPropagation();
    mark();
    const [x, z] = by as [number, number],
      more = (x - z) * 0.25;
    if (g.nudge) g.nudge(x - z > 0 ? 1 : -1);
    else if (g.kind === 'move' || g.kind === 'bend') g.pull()(x * 0.5, z * 0.5, 0);
    else g.pull()((g.out?.[0] ?? 0) * more, (g.out?.[1] ?? 0) * more, more);
    done();
  };
  return b;
}
export const startGrips = (then: () => void) => void (changed = then);
