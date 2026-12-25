import type { Good } from '../core/catalog';
import { NEED, bears, wellBeing, type Need } from '../core/needs';
import { homes, leaves, left, lifeOf, people, realm, stateOf, stores } from './goods';

/** What is wrong in a village, for the player to see to. In a cosy one there is never anything. */
export type Trouble = { s: number; weight: number } & (
  { kind: 'good'; what: Good } | { kind: 'need'; what: Need } | { kind: 'hands' | 'road' | 'leaving' | 'sad' }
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
    if (left(h.s) || !(h.adults + h.kids)) continue;
    if (leaves(h.s)) tell({ s: h.s, kind: 'leaving', weight: 10 });
    for (const what of OWN)
      if (met(h.s, what) < 0.4) tell({ s: h.s, kind: 'need', what, weight: what === 'food' ? 6 : 5 });
    if ((lifeOf(h.s)?.well ?? 1) < 0.3) tell({ s: h.s, kind: 'sad', weight: 4 });
  }
  for (const o of stores) {
    const { lacks, hands, road } = stateOf(o),
      { s } = o.h;
    if (hands) tell({ s, kind: 'hands', weight: 3 });
    if (road) tell({ s, kind: 'road', weight: 2.5 });
    if (lacks[0]) tell({ s, kind: 'good', what: lacks[0], weight: 2 });
  }
  return [...worst.values()].sort((a, b) => b.weight - a.weight);
}
const average = (what: (house: number) => number) => {
  let n = 0,
    sum = 0;
  for (const h of homes) {
    if (left(h.s)) continue;
    n += h.adults + h.kids;
    sum += (h.adults + h.kids) * what(h.s);
  }
  return n ? sum / n : 1;
};
/** What most of them have too little of, that all of them share */
export function missing(): Need[] {
  const n = people();
  return (Object.keys(NEED) as Need[]).filter(
    (k) => !OWN.includes(k) && n >= NEED[k].from && n > 0 && average((h) => met(h, k)) < 0.45,
  );
}
/** The most they can be asked to pay without minding it */
export const fair = () => bears(average((h) => wellBeing(lifeOf(h)?.met ?? {}, people())));
