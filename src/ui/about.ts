import { DAIRY, FARM, FOLD, GROVE, HENS, PATCH, idOf, type Good } from '../core/catalog';
import { BASICS, NEED, NEEDED, SERVES, costOf, amuses, type Basic, type Need } from '../core/needs';
import { BARN, HOME, KEEP } from '../core/uses';
import { STOP, STOREHOUSE } from '../core/trades';
import { crewOf } from '../core/fun';
import { st } from '../core/village';
import { plans } from '../generators/build';
import {
  has,
  homes,
  left,
  lifeOf,
  makes,
  people,
  realm,
  room,
  stateOf,
  storesAt,
  wants,
  type Store,
} from '../life/goods';
import { HERDS } from './builders';
import { ARROW, CHILD, COIN, GOODS, PERSON, WANTS, face } from './goods';
import { KINDS, NEEDS, SIGNS, svg, type Item } from './icons';

/** What a building is, what goes in and comes out of it, and how those who live there are, on a small sheet beside it */
export const named = (name: string) => `role="img" aria-label="${name}" title="${name}"`;
export const percent = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 100);
/** One thing with a bar for how much there is of it, or a red sign for what is missing */
export function tile([name, icon]: Item, share?: number, wrong = false, size = 30, much = 1) {
  const full = share === undefined ? '' : percent(share);
  return (
    `<span class="tile${wrong ? ' wrong' : ''}" ${named(name + (full === '' ? '' : `, ${full} %`) + (wrong ? ', missing' : ''))}>` +
    svg(icon, size) +
    (full === '' ? '' : `<i style="--n:${full}%;--much:${much.toFixed(2)}"></i>`) +
    (wrong ? svg(NEEDS.no[1], 15, 'class="no"') : '') +
    '</span>'
  );
}
export const count = ([name, icon]: Item, n: number | string) =>
  `<span class="count" ${named(`${name}: ${n}`)}>${svg(icon, 24)}<b>${n}</b></span>`;

const OF_LAND: Record<number, Item> = {
  [FARM]: KINDS.farm![4]!,
  [GROVE]: KINDS.farm![5]!,
  [PATCH]: KINDS.farm![6]!,
  [FOLD]: HERDS[1]!,
  [DAIRY]: HERDS[2]!,
  [HENS]: HERDS[3]!,
};
export const signOf = (use: number): Item => SIGNS[use] ?? OF_LAND[use] ?? SIGNS[HOME]!;

/** What goes in, and what comes out */
function trade(s: Store, whole: boolean) {
  const { lacks, road } = stateOf(s),
    share = (g: Good) => has(s, g) / room(s),
    out = makes(s),
    // most of a storehouse is empty, so only what is in it is shown
    store = s.use === idOf(STOREHOUSE),
    into = wants(s).filter((g) => !store || has(s, g) >= 1),
    small = into.length > 5 ? 24 : 30;
  if (!into.length && !out && !road) return '';
  return (
    (whole ? '' : svg(signOf(s.use)[1], 30, 'class="of"')) +
    into.map((g) => tile(GOODS[g], share(g), lacks.includes(g), small)).join('') +
    (out && into.length ? `<span class="arrow" aria-hidden="true">${svg(ARROW[1], 20)}</span>` : '') +
    (out ? tile(GOODS[out], share(out)) : '') +
    (road ? tile(['No road to it', KINDS.path![1]![1]], undefined, true) : '')
  );
}
const line = (html: string) => (html ? `<div class="line">${html}</div>` : '');
/** Those who live there, and how they are */
const settled = (seed: number) => {
  const h = homes.find((o) => o.s === seed),
    l = h && lifeOf(seed);
  return h && l && !h.hut && h.adults + h.kids ? { h, l } : null;
};
function household(seed: number) {
  const o = settled(seed);
  if (!o) return '';
  if (left(seed)) return `<hr>${count(PERSON, 0)}`;
  return `<hr>${count(PERSON, o.h.adults)}${o.h.kids ? count(CHILD, o.h.kids) : ''}${tile(face(o.l.well))}`;
}
/** What they have, and what they lack */
function needs(seed: number) {
  const o = settled(seed);
  if (!o || left(seed)) return '';
  const { h, l } = o,
    n = people(),
    have = (k: Need) =>
      k in BASICS
        ? Math.min(l.met[k] ?? 1, l.pantry[k as Basic] / Math.max(1, BASICS[k as Basic].day * (h.adults + h.kids) * 2))
        : (l.met[k] ?? 1);
  return (
    '<div class="line many">' +
    NEEDED.filter((k) => n >= NEED[k].from)
      .map((k) => {
        // the bar for getting about grows with how far they have to go
        const much = k === 'travel' ? l.far : 1;
        return tile(WANTS[k], have(k), (l.met[k] ?? 1) < 0.4 && much > 0.25, 24, much);
      })
      .join('') +
    '</div>'
  );
}
/** All there is to tell about a building, a place or a yard. Empty when there is nothing. */
export function about(seed: number): string {
  const h = st.houses.find((o) => o.s === seed),
    f = st.fun.find((o) => o.s === seed),
    y = st.yards.find((o) => o.s === seed);
  if (h?.r || (h && h.u === KEEP)) return '';
  const all = storesAt(seed),
    plan = h && plans.get(h.s),
    use = h ? (h.u ?? (plan?.kind === 'barn' ? BARN : plan?.use || HOME)) : f ? idOf(f.k ?? 0) : (all[0]?.use ?? 0);
  if (y && !all.length) {
    // land that nobody looks after, or a yard with nothing to it
    if (!(y.k! >= 4)) return '';
    return `<div class="line">${svg(KINDS.farm![y.k!]![1], 44)}${tile(PERSON, undefined, true)}</div>`;
  }
  if (!h && !f && !y) return '';
  const gives = (Object.keys(SERVES) as Need[]).filter((k) => SERVES[k]![use]),
    mine = all.find((s) => s.use === use),
    jobs = mine?.jobs ?? 0,
    crew = f ? crewOf(f) : 0,
    [name, icon] = signOf(use);
  if (amuses(use)) gives.push('fun');
  if (use === idOf(STOP)) gives.push('travel');
  return (
    `<div class="line head"><span ${named(name)}>${svg(icon, 44)}</span>` +
    (jobs
      ? `<span class="count" ${named(`At work: ${mine!.staff ?? 0} of ${jobs}`)}>${Array.from({ length: jobs }, (_, i) => svg(PERSON[1], 24, i < (mine!.staff ?? 0) ? '' : 'class="none"')).join('')}</span>`
      : crew
        ? count(PERSON, crew)
        : '') +
    gives.map((k) => tile(WANTS[k])).join('') +
    (realm.mode === 'life' && costOf(use) ? count(['What it costs in a day', COIN[1]], -costOf(use)) : '') +
    (h ? household(h.s) : '') +
    '</div>' +
    line(mine ? trade(mine, true) : '') +
    // the fields and animals that belong to it, side by side
    line(
      all
        .filter((s) => s !== mine)
        .map((s) => trade(s, false))
        .join(''),
    ) +
    (h ? needs(h.s) : '')
  );
}
