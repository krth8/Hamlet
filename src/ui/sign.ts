import { dim, wraith, type Need } from '../input/wraith';
import { project } from './knobs';
import { NEEDS, svg } from './icons';

/** A sign over what cannot stand where it is held: what it needs, and the way to the nearest place that has it */
const box = () => document.getElementById('need')!;
let shown: Need | null = null;
export function placeSign() {
  const w = wraith,
    e = box(),
    p = w && project(w.at[0], w.at[1] + (w.parts.length ? 2.9 : 0.8), w.at[2]);
  e.hidden = !p;
  if (!w || !p) return void (shown = null);
  if (shown !== w.need) {
    const [name, icon] = NEEDS[w.need];
    e.innerHTML = `<div class="sheet">${svg(icon, 54)}<b>${svg(NEEDS.no[1], 24)}</b></div><i></i>`;
    e.ariaLabel = name;
    shown = w.need;
  }
  const wide = document.documentElement.clientWidth,
    x = Math.max(52, Math.min(wide - 52, p[0])),
    y = Math.max(205, p[1]);
  e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  e.style.opacity = String(dim());
  // an arrow around the edge of the sign
  const arrow = e.querySelector('i')!,
    t = w.there,
    mid = t && [0, 1].map((k) => t.reduce((s, q) => s + q[k as 0 | 1], 0) / t.length),
    q = mid && project(mid[0]!, w.at[1], mid[1]!);
  arrow.hidden = !q;
  if (q) arrow.style.setProperty('--to', Math.atan2(q[1] - (y - 48), q[0] - x) + 'rad');
}
