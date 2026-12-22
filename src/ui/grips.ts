import type { Grip, Thing } from '../input/things';
import { mark, unmark } from '../core/village';
import { level } from '../input/pick';
import { showMark } from '../input/ring';
import { run } from '../state';
import { HANDLES, svg } from './icons';
import { project } from './knobs';

/** Handles on whatever is chosen that is not a house */
const box = () => document.getElementById('grips')!;
let thing: Thing | null = null,
  grips: Grip[] = [],
  /** the one that is held, and where it is meanwhile */
  held: { grip: Grip; at: [number, number, number] } | null = null,
  changed = () => {};

export function holdThing(t: Thing | null) {
  thing = t;
  held = null;
  grips = t?.grips() ?? [];
  box().hidden = !t;
  box().replaceChildren(...grips.map(button));
  showMark(t && t.mark);
}

/** Keep them in place while the thing or the camera moves */
export function placeGrips() {
  if (!thing) return;
  showMark(thing.mark);
  [...box().children].forEach((b, i) => {
    const g = grips[i]!,
      at = held?.grip === g ? held.at : g.at(),
      p = project(...at),
      e = b as HTMLElement;
    e.style.visibility = p ? '' : 'hidden';
    if (!p) return;
    // the top of a tall tree may be above the screen
    if (g.kind === 'top') p[1] = Math.max(92, p[1]);
    e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
    if (!g.out) return;
    const q = project(at[0] + g.out[0], at[1], at[2] + g.out[1]);
    if (q) e.style.setProperty('--turn', Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2 + 'rad');
  });
}

function button(g: Grip) {
  const b = document.createElement('button'),
    [name, icon] = HANDLES[g.kind === 'side' ? 'wide' : g.kind];
  b.dataset.g = g.kind;
  b.title = b.ariaLabel = name;
  b.innerHTML = svg(icon, 32);
  const done = () => {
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
        g.kind === 'move' && thing?.tool !== 'fun' ? [at[0] + to[0] - from[0], at[1], at[2] + to[1] - from[1]] : g.at();
      run.dirty = true;
    };
    b.onpointerup = b.onpointercancel = (o) => {
      if (o.pointerId !== e.pointerId) return;
      b.onpointermove = b.onpointerup = b.onpointercancel = null;
      if (held !== me) return;
      if (moved) return done();
      held = null;
      unmark();
    };
  };
  b.onkeydown = (e) => {
    const by = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    mark();
    const [x, z] = by as [number, number],
      more = (x - z) * 0.25;
    if (g.kind === 'move') g.pull()(x * 0.5, z * 0.5, 0);
    else g.pull()((g.out?.[0] ?? 0) * more, (g.out?.[1] ?? 0) * more, more);
    done();
  };
  return b;
}
export const startGrips = (then: () => void) => void (changed = then);
