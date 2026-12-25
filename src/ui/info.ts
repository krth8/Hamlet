import { view } from '../view';
import { H, samp } from '../core/grid';
import type { House, Pt } from '../core/types';
import { realm } from '../life/goods';
import { about } from './about';
import { over, project } from './knobs';

const box = () => document.getElementById('info')!;
let held: { seed: number; outline: () => Pt[] } | null = null,
  shown = '',
  due = 0;
const corners = (h: House): Pt[] => {
  const [c, s] = [Math.cos(h.a), Math.sin(h.a)];
  return [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ].map(([u, v]) => {
    const [x, z] = [(u! * h.w) / 2, (v! * h.d) / 2];
    return [h.x + x * c + z * s, h.z - x * s + z * c];
  });
};
export function holdInfo(o: House | { seed: number; mark: Pt[] } | null) {
  held = !o ? null : 'w' in o ? { seed: o.s, outline: () => corners(o) } : { seed: o.seed, outline: () => o.mark };
  due = 0;
  shown = '';
  if (!held) box().hidden = true;
  over.y = 92;
}
const bare = (html: string) => html.replace(/\d+ ?%/g, '');
/** Most of the time only the bars have moved, and then the drawings are left alone */
function write(e: HTMLElement, html: string) {
  const same = bare(html) === bare(shown);
  shown = html;
  if (!same) return void (e.innerHTML = html);
  const t = document.createElement('template');
  t.innerHTML = html;
  const all = t.content.querySelectorAll<HTMLElement>('.tile');
  e.querySelectorAll<HTMLElement>('.tile').forEach((o, i) => {
    const n = all[i]!;
    if (o.title === n.title) return;
    o.title = o.ariaLabel = n.title;
    o.querySelector('i')?.setAttribute('style', n.querySelector('i')!.getAttribute('style')!);
  });
}
/** Somebody is looking closely at one thing */
export const reading = () => !!held;
/** Beside what it is about, or at the top where there is no room for that */
export function placeInfo(dt: number) {
  if (!held) return;
  const e = box();
  if ((due -= dt) <= 0) {
    due = 0.5;
    const html = about(held.seed);
    if (html !== shown) write(e, html);
    e.hidden = !html;
  }
  if (e.hidden) return void (over.y = 92);
  const at = held.outline().flatMap(([x, z]) => {
      const p = project(x, samp(H, x, z), z);
      return p ? [p] : [];
    }),
    [w, h] = [e.offsetWidth, e.offsetHeight],
    top = realm.mode === 'life' ? 122 : 70,
    // the handles stand around it
    away = 62,
    right = Math.max(...at.map((p) => p[0])) + away,
    before = Math.min(...at.map((p) => p[0])) - away - w,
    middle = at.reduce((sum, p) => sum + p[1], 0) / at.length - h * 0.75,
    beside = at.length && (right + w < view.w - 8 ? right : before > 8 ? before : null);
  const [x, y] =
    typeof beside === 'number' ? [beside, Math.max(top, Math.min(view.h - h - 190, middle))] : [(view.w - w) / 2, top];
  // the handle on the roof keeps below it
  over.y = typeof beside === 'number' ? 92 : top + h + 28;
  // on whole pixels: thin lines are lost in between
  e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
}
