import { view } from '../view';
import { H, samp } from '../core/grid';
import { tradeOf } from '../core/trades';
import type { House } from '../core/types';
import { st } from '../core/village';
import { filming } from '../film/film';
import { cs } from '../input/camera';
import { placeBy, type Thing } from '../input/things';
import { realm } from '../life/goods';
import { troubles, type Trouble } from '../life/troubles';
import { GOODS, LEAVING, PERSON, WANTS, face } from './goods';
import { KINDS, NEEDS, svg, type Item } from './icons';
import { reading } from './info';
import { project, roofTop } from './knobs';

/** Small signs over the buildings where something is wrong. Only in a village that is played that way. */
const MOST = 14,
  /** how far out they can still be told apart */
  FAR = 120;
const box = () => document.getElementById('alarms')!;
const itemOf = (t: Trouble): Item =>
  t.kind === 'good'
    ? GOODS[t.what]
    : t.kind === 'need'
      ? WANTS[t.what]
      : { hands: PERSON, road: KINDS.path![1]!, leaving: LEAVING, sad: face(0) }[t.kind];
const TOLD = { good: 'Missing: ', need: 'Missing: ', hands: 'Missing: ', road: 'No road: ', leaving: '', sad: '' };
let list: { t: Trouble; at: () => [number, number, number]; e: HTMLElement }[] = [],
  sign = '',
  due = 0,
  open: (o: House | Thing) => void = () => {};

/** Above the middle of a house or a place */
function over(seed: number): (() => [number, number, number]) | null {
  const h = st.houses.find((o) => o.s === seed);
  if (h) return () => [h.x, h.y + roofTop(h) + 0.4, h.z];
  const f = st.fun.find((o) => o.s === seed);
  return f ? () => [f.x, samp(H, f.x, f.z) + (tradeOf(f)?.tall?.[0] ?? 2.4) + 0.8, f.z] : null;
}
function look() {
  const all = troubles().flatMap((t) => {
      const at = over(t.s);
      return at ? [{ t, at }] : [];
    }),
    now = JSON.stringify(all.map((o) => o.t));
  if (now === sign) return;
  sign = now;
  list = all.map(({ t, at }) => {
    const e = document.createElement('button'),
      [name, icon] = itemOf(t);
    e.className = t.kind;
    e.title = e.ariaLabel = TOLD[t.kind] + name;
    e.innerHTML = svg(icon, 26) + (t.kind === 'leaving' || t.kind === 'sad' ? '' : svg(NEEDS.no[1], 15, 'class="no"'));
    e.onclick = () => {
      const o = st.houses.find((q) => q.s === t.s) ?? placeBy(t.s);
      if (o) open(o);
    };
    return { t, at, e };
  });
  box().replaceChildren(...list.map((o) => o.e));
}
export function startAlarms(to: typeof open) {
  open = to;
}
export function placeAlarms(dt: number) {
  const off = realm.mode !== 'life' || cs.d > FAR || filming() || reading();
  if (box().hidden !== off) box().hidden = off;
  if (off) return;
  if ((due -= dt) <= 0) {
    due = 1;
    look();
  }
  const taken: [number, number][] = [];
  // the worst come first, and what would lie on top of another waits until one comes closer
  for (const { at, e } of list) {
    const p = project(...at()),
      free =
        p &&
        taken.length < MOST &&
        p[0] > 10 &&
        p[0] < view.w - 10 &&
        p[1] > 110 &&
        p[1] < view.h - 80 &&
        !taken.some(([x, y]) => Math.abs(x - p[0]) < 40 && Math.abs(y - p[1]) < 44);
    e.style.visibility = free ? '' : 'hidden';
    if (!free) continue;
    taken.push([p[0], p[1]]);
    e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
  }
}
