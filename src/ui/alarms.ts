import { view } from '../view';
import { H, samp } from '../core/grid';
import { idOf } from '../core/catalog';
import { CARTER, tradeOf } from '../core/trades';
import type { House } from '../core/types';
import { st } from '../core/village';
import { filming } from '../film/film';
import { cs } from '../input/camera';
import { placeBy, type Thing } from '../input/things';
import { mood, realm } from '../life/goods';
import { troubles, type Trouble } from '../life/troubles';
import { GOODS, LEAVING, PERSON, WANTS, face } from './goods';
import { KINDS, NEEDS, SIGNS, svg, type Item } from './icons';
import { project, roofTop } from './knobs';
import { openNow } from './panels';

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
      : {
          hands: PERSON,
          road: KINDS.path![1]!,
          leaving: LEAVING,
          sad: face(0),
          cart: ['A cart', SIGNS[idOf(CARTER)]![1]] as Item,
        }[t.kind];
const TOLD = {
  good: 'Missing: ',
  need: 'Missing: ',
  hands: 'Missing: ',
  road: 'No road: ',
  cart: 'Missing: ',
  leaving: '',
  sad: '',
};
let list: { t: Trouble; at: () => [number, number, number]; e: HTMLElement }[] = [],
  sign = '',
  due = 0,
  open: (o: House | Thing) => void = () => {},
  /** from far away there is only one sign, over the middle of the village: how they are */
  all: HTMLElement | null = null,
  how = '';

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
export function startAlarms(to: typeof open, stats: () => void) {
  open = to;
  all = document.createElement('button');
  all.className = 'all';
  all.onclick = stats;
}
function overview() {
  const { houses } = st,
    [name, icon] = face(mood()),
    mid = (k: 'x' | 'y' | 'z') => houses.reduce((s, h) => s + h[k], 0) / houses.length,
    p = houses.length ? project(mid('x'), mid('y') + 9, mid('z')) : null;
  if (!all) return;
  if (all.parentNode !== box() || box().childElementCount > 1) box().replaceChildren(all);
  // the others are put back when one comes closer
  sign = '';
  if (how !== name) {
    all.title = all.ariaLabel = name;
    all.innerHTML = svg(icon, 44);
    how = name;
  }
  const off = !p || p[1] < 120 || p[1] > view.h - 90 || p[0] < 20 || p[0] > view.w - 20;
  all.style.visibility = off ? 'hidden' : '';
  if (!off) all.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
}
export function placeAlarms(dt: number) {
  const off = realm.mode !== 'life' || filming() || !!openNow();
  if (box().hidden !== off) box().hidden = off;
  if (off) return;
  if (cs.d > FAR) {
    due = 0;
    return overview();
  }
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
