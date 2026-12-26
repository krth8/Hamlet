import { st } from '../core/village';
import { crewOf } from '../core/fun';
import { CATALOG, idOf, kindOf, type Good } from '../core/catalog';
import { BASICS, NEED, SERVES, amuses, bears, wellBeing, type Basic, type Need } from '../core/needs';
import { CARTER, STOP } from '../core/trades';
import { BARN } from '../core/uses';
import { ownCrews } from './crews';
import {
  deliveries,
  muchOf,
  dueIn,
  empty,
  gives,
  homes,
  idle,
  late,
  leaves,
  lifeOf,
  people,
  posts,
  present,
  realm,
  runsOut,
  stateOf,
  stores,
} from './goods';

/** What is wrong in a village, for the player to see to. In a cosy one there is never anything. */
export type Trouble = { s: number; weight: number } & (
  { kind: 'good'; what: Good } | { kind: 'need'; what: Need } | { kind: 'hands' | 'road' | 'cart' | 'leaving' | 'sad' }
);
/** What each household has to get for itself. The rest is for all of them, see `missing`. */
const OWN: Need[] = ['food', 'heat'];
const met = (house: number, k: Need) => lifeOf(house)?.met[k] ?? 1;

/** The worst thing at each house and place, the worst of all first */
export function troubles(): Trouble[] {
  if (realm.mode !== 'life') return [];
  const worst = new Map<number, Trouble>(),
    tell = (t: Trouble) => {
      if (t.weight > (worst.get(t.s)?.weight ?? 0)) worst.set(t.s, t);
    };
  for (const h of homes) {
    if (empty(h.s) || !(h.adults + h.kids)) continue;
    if (leaves(h.s)) tell({ s: h.s, kind: 'leaving', weight: 10 });
    for (const what of OWN)
      if (met(h.s, what) < 0.4) tell({ s: h.s, kind: 'need', what, weight: what === 'food' ? 6 : 5 });
    if ((lifeOf(h.s)?.well ?? 1) < 0.3) tell({ s: h.s, kind: 'sad', weight: 4 });
  }
  for (const o of stores) {
    // they are soon there to see to it themselves
    if (dueIn(o.h.s)) continue;
    const { lacks, hands, road } = stateOf(o),
      { s } = o.h;
    if (hands) tell({ s, kind: 'hands', weight: 3 });
    if (road) tell({ s, kind: 'road', weight: 2.5 });
    if (lacks.some((g) => late(o, g))) tell({ s, kind: 'cart', weight: 2.2 });
    if (lacks[0]) tell({ s, kind: 'good', what: lacks[0], weight: 2 });
  }
  for (const o of posts()) if (!o.staff) tell({ s: o.s!, kind: 'hands', weight: 3 });
  return [...worst.values()].sort((a, b) => b.weight - a.weight);
}
const average = (what: (house: number) => number) => {
  let n = 0,
    sum = 0;
  for (const h of homes) {
    if (empty(h.s)) continue;
    n += h.adults + h.kids;
    sum += (h.adults + h.kids) * what(h.s);
  }
  return n ? sum / n : 1;
};
/** What most of them have too little of, that all of them share */
export function missing(): Need[] {
  const n = people();
  return (Object.keys(NEED) as Need[]).filter(
    (k) => !OWN.includes(k) && n >= NEED[k].from && n > 0 && average((h) => met(h, k)) < 0.45 && matters(k) > 0.25,
  );
}
/** From 0 to 1, how much a need means to them. Only a few grow with the village. */
const matters = (k: Need) =>
  k === 'travel' ? average((h) => lifeOf(h)?.far ?? 0) : k === 'deliveries' ? deliveries().much : 1;
/** How they are for everything they need, the worst first */
export const needsNow = () => {
  const n = people();
  return (Object.keys(NEED) as Need[])
    .filter((k) => n >= NEED[k].from)
    .map((need) => ({ need, met: average((h) => met(h, need)), much: matters(need) }))
    .sort((a, b) => a.met * a.much + (1 - a.much) - (b.met * b.much + (1 - b.much)));
};
/**
 * What the workshops and shops are short of, and at how many of them. When those who make it wait for something
 * themselves, that is what is missing: another brewery is no help where there is no malt.
 */
export function shortages(): { good: Good; n: number }[] {
  const all = new Map<Good, number>();
  // what is on its way on foot is made here, and only a cart is missing
  for (const s of stores) for (const g of stateOf(s).lacks) if (!late(s, g)) all.set(g, (all.get(g) ?? 0) + 1);
  const waits = new Set<Good>();
  // from what is made last to what it is made of. Whatever is added on the way is looked at too.
  for (const [g, n] of all) {
    const by = stores.filter((s) => gives(s).includes(g)),
      of = by.map((s) => (kindOf(s.use)!.of ?? []).filter((o) => runsOut(s, o) || stateOf(s).lacks.includes(o)));
    if (!by.length || of.some((l) => !l.length)) continue;
    waits.add(g);
    by.forEach((s, i) => {
      for (const o of of[i]!) if (!late(s, o)) all.set(o, Math.max(all.get(o) ?? 0, n));
    });
  }
  return [...all]
    .filter(([g]) => !waits.has(g))
    .map(([good, n]) => ({ good, n }))
    .sort((a, b) => b.n - a.n);
}
/** What can be built when there is too little of something, what is not here yet first */
export function remedies(need: Need): number[] {
  const here = new Set([...stores.map((s) => s.use), ...present()]),
    seen = CATALOG.filter((o) => !o.hidden),
    ids =
      need in BASICS
        ? seen.filter((o) => o.good && BASICS[need as Basic].of.includes(o.good)).map((o) => o.id)
        : need === 'fun'
          ? seen.filter((o) => amuses(o.id)).map((o) => o.id)
          : need === 'travel'
            ? [idOf(STOP)]
            : need === 'deliveries'
              ? [idOf(CARTER)]
              : Object.keys(SERVES[need] ?? {}).map(Number);
  return ids.sort((a, b) => +here.has(a) - +here.has(b)).slice(0, 4);
}
/** Where a good comes from: what makes it, or the barn that goes with the animals */
export const makerOf = (g: Good) => {
  const o = CATALOG.find((q) => (q.good === g || q.also === g) && !q.hidden);
  return o ? o.id : BARN;
};
/** How many there is work for, and how many of those places are taken */
export const work = () => {
  // those who run a place come with it in a cosy village, and in life they are of those who live there
  const crews = ownCrews() ? st.fun.reduce((n, f) => n + crewOf(f), 0) : 0,
    places = new Set(posts().map((o) => o.s)),
    all = [...stores.filter((s) => !places.has(s.h.s)), ...posts()];
  return all.reduce((o, s) => ({ ...o, jobs: o.jobs + (s.jobs ?? 0), staff: o.staff + (s.staff ?? 0) }), {
    jobs: crews,
    staff: crews,
    idle,
  });
};
/** The most they can be asked to pay without minding it */
export const fair = () => bears(average((h) => wellBeing(lifeOf(h)?.met ?? {}, people(), muchOf(lifeOf(h)))));
