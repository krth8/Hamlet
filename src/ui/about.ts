import { openAir } from '../core/makers';
import { DAIRY, FARM, FOLD, GROVE, HENS, PATCH, idOf, kindOf, type Good } from '../core/catalog';
import { BASICS, NEED, NEEDED, SERVES, costOf, amuses, type Basic, type Need, type Much } from '../core/needs';
import { BARN, HOME, INN, KEEP } from '../core/uses';
import { CARTER, STOP, STOREHOUSE } from '../core/trades';
import { crewOf } from '../core/fun';
import type { House } from '../core/types';
import { FIELD } from '../core/yards';
import { st } from '../core/village';
import { plans } from '../generators/build';
import { styleOf } from '../generators/plan';
import { STYLES } from '../generators/style';
import {
  cartsAt,
  cartsOut,
  has,
  homes,
  idle,
  late,
  leaves,
  dueIn,
  empty,
  left,
  lifeOf,
  gives,
  makes,
  people,
  posts,
  realm,
  room,
  stateOf,
  stores,
  storesAt,
  wants,
  wantsOf,
  type Store,
  muchOf,
} from '../life/goods';
import { rentersIn, roomsIn } from '../life/census';
import { lodgersAt } from '../life/visitors';
import { busy, hasHours, isOpen, opensAt } from '../life/routine';
import { season } from '../weather';
import { growthOf } from '../core/crops';
import { run } from '../state';
import { HERDS, PARTS } from './builders';
import { COIN, GOODS, LEAVING, PERSON, WANTS, face } from './goods';
import { KINDS, SIGNS, svg, type Item } from './icons';
import { DOES, NEEDS_ARE, coins, crowd, enough, filled, landNow, listed } from './words';

/** What a building is, how it goes, what goes in and comes out of it, and how those who live there are */
export const named = (name: string) => `aria-label="${name}" title="${name}"`;
export const percent = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 100);
/** A picture, what it is, and a bar for how much there is of it */
export const bar = (name: string, icon: string, share: number, low = share < 0.45, much = 1) =>
  `<div class="need">${svg(icon, 27)}<span>${name}</span><i class="${low ? 'low' : ''}" role="img" aria-label="${percent(share)} %" ` +
  `style="--n:${percent(share)}%;--much:${much.toFixed(2)}"></i></div>`;
export const chip = ([name, icon]: Item, none = false) =>
  `<span class="chip${none ? ' none' : ''}">${svg(icon, 22)}${name}</span>`;
const part = (title: string, html: string) => (html ? `<section><h3>${title}</h3>${html}</section>` : ''),
  chips = (html: string) => (html ? `<div class="chips">${html}</div>` : ''),
  strong = (names: string[]) => listed(names.map((s) => `<b>${s.toLowerCase()}</b>`));

const OF_LAND: Record<number, Item> = {
  [FARM]: KINDS.farm![4]!,
  [GROVE]: KINDS.farm![5]!,
  [PATCH]: KINDS.farm![6]!,
  [FOLD]: HERDS[1]!,
  [DAIRY]: HERDS[2]!,
  [HENS]: HERDS[3]!,
};
export const signOf = (use: number): Item => SIGNS[use] ?? OF_LAND[use] ?? SIGNS[HOME]!;
export const useOf = (h: House) => {
  const plan = plans.get(h.s);
  return h.u ?? (plan?.kind === 'barn' ? BARN : plan?.use || HOME);
};
export const inCastle = (h: House) => !!h.r || h.u === KEEP;

/** What is said about it: `now` is how it goes, `wrong` if that is not as it should be, and `more` is all the rest */
export interface Told {
  name: string;
  icon: string;
  does: string;
  now: string;
  wrong: boolean;
  more: string;
}
type Line = [icon: string, text: string];

/** Either there are too few people, or those without work live somewhere else */
const nobody = (): Line => [
  PERSON[1],
  idle ? 'Nobody works here. It is too far to walk.' : 'Nobody works here. More people have to move in.',
];
/** The one thing that keeps it from working */
function trouble(s: Store): Line | null {
  const { lacks, hands, road } = stateOf(s),
    into = wants(s),
    names = lacks.slice(0, 3).map((g) => GOODS[g][0]);
  if (lacks[0]) {
    const icon = GOODS[lacks[0]][1],
      slow = lacks.find((g) => late(s, g));
    if (slow)
      return [
        signOf(idOf(CARTER))[1],
        `It waits for ${strong([GOODS[slow][0]])}, carried a long way by hand. ${
          stores.some((o) => o.carts) ? 'More carts' : 'A carter'
        } would help.`,
      ];
    if (makes(s)) return [icon, `It waits for ${strong(names)}.`];
    if (into.length > 2 && into.every((g) => has(s, g) < room(s) * 0.12))
      return [icon, `The shelves are empty. Most of all it needs ${strong(names)}.`];
    return [icon, `It has run out of ${strong(names)}.`];
  }
  if (hands) return nobody();
  if (road) return [KINDS.path![1]![1], 'There is no road to it.'];
  return null;
}
/** How it goes when all is well */
function doing(s: Store, use: number): Line | null {
  const out = makes(s),
    into = wants(s),
    at = s.jobs ? `${s.staff ?? 0}${(s.staff ?? 0) < s.jobs ? ` of ${s.jobs}` : ''} at work` : '',
    say = (icon: string, text: string): Line => [icon, [text, at].filter(Boolean).join(' · ')];
  if (kindOf(use)?.grows && season() === 'winter') return say(signOf(use)[1], 'Nothing grows in the snow');
  if (out) {
    const land = st.yards.find((y) => s.lands?.includes(y.s) && (y.k ?? 0) >= FIELD),
      now = land && landNow(land.k!, growthOf(land.s, run.year));
    return say(GOODS[out][1], [enough(out, GOODS[out][0], has(s, out) / room(s)), now].filter(Boolean).join(' · '));
  }
  if (use === idOf(STOREHOUSE)) {
    const n = into.filter((g) => has(s, g) >= 1).length;
    return say(signOf(use)[1], n ? `${n} sort${n > 1 ? 's' : ''} of goods in store` : 'Nothing in store yet');
  }
  if (s.carts) {
    const [all, gone] = [cartsAt(s), Math.min(cartsAt(s), cartsOut(s))];
    return say(
      signOf(use)[1],
      gone ? `${gone} of ${all} carts on the road` : `${all} cart${all > 1 ? 's' : ''} ready to go`,
    );
  }
  if (into.length) {
    const full = into.reduce((n, g) => n + has(s, g) / room(s), 0) / into.length;
    return say(
      GOODS[into[0]!][1],
      into.length < 3
        ? enough(into[0]!, GOODS[into[0]!][0], has(s, into[0]!) / room(s))
        : full > 0.45
          ? 'The shelves are full'
          : 'Enough on the shelves',
    );
  }
  return at ? [PERSON[1], at] : null;
}
/** What goes in, and what comes out */
function trade(s: Store) {
  const out = makes(s),
    share = (g: Good) => has(s, g) / room(s),
    // most of a storehouse is empty, so only what is in it is shown
    store = s.use === idOf(STOREHOUSE),
    into = wants(s).filter((g) => !store || has(s, g) >= 1),
    rows = (l: Good[]) => l.map((g) => bar(GOODS[g][0], GOODS[g][1], share(g), share(g) < 0.12)).join('');
  if (into.length > 3 || store)
    return part(store ? 'In store' : 'Sells', chips(into.map((g) => chip(GOODS[g], share(g) < 0.05)).join('')));
  return part(out ? 'Needs' : 'Uses', rows(into)) + (out ? part('Makes', rows(gives(s))) : '');
}

/** Those passing through, and those who live there and work in the village */
function lodging(h: House) {
  const all = roomsIn(h),
    now = lodgersAt(h.s);
  return part(
    `Rooms · ${all} for travellers, ${rentersIn(h)} to live in`,
    bar(now ? `${now} staying now` : 'Nobody staying now', PERSON[1], now / Math.max(1, all), false),
  );
}
/** How many come at this time of day, and when it opens if nobody is there */
function guests(id: number, s?: Store) {
  const shut = !!s?.jobs && !isOpen(id, s.staff ?? 0),
    much = shut ? 0 : busy(id);
  return part(
    s?.seats ? `Guests · room for ${s.seats}` : 'Guests',
    bar(shut ? (s.staff ? `Opens at ${opensAt(id, s.staff)}` : 'Closed') : filled(much), PERSON[1], much, false),
  );
}
/** Those who live there, and how they are */
const settled = (seed: number) => {
  const h = homes.find((o) => o.s === seed),
    l = h && lifeOf(seed);
  return h && l && !h.hut && h.adults + h.kids ? { h, l } : null;
};
/** What they have, and what they lack */
function needs(seed: number, id: string | number, home: boolean) {
  const o = settled(seed);
  if (!o || empty(seed)) return '';
  const { h, l } = o,
    n = people(),
    grows: Much = muchOf(l),
    have = (k: Need) =>
      k in BASICS
        ? Math.min(l.met[k] ?? 1, l.pantry[k as Basic] / Math.max(1, BASICS[k as Basic].day * (h.adults + h.kids) * 2))
        : (l.met[k] ?? 1);
  // some of the bars grow with the village
  const all = NEEDED.filter((k) => n >= NEED[k].from).map((k) => ({
      k,
      has: have(k),
      much: grows[k] ?? 1,
    })),
    // the worst first, and the rest only by their pictures
    [least, rest] = [all.sort((a, b) => a.has * a.much - a.much - (b.has * b.much - b.much)), [] as typeof all];
  while (least.length > 3) rest.unshift(least.pop()!);
  return part(
    home
      ? 'What they have'
      : `${id === INN ? 'Those who live here' : 'The family upstairs'} · ${crowd(h.adults, h.kids)}`,
    least
      .map(({ k, has, much }) => bar(NEEDS_ARE[k], WANTS[k][1], has, (l.met[k] ?? 1) < 0.4 && much > 0.25, much))
      .join('') +
      (rest.length
        ? `<div class="say well">${rest
            .slice(0, 5)
            .map(({ k }) => `<span class="sign" role="img" ${named(NEEDS_ARE[k])}>${svg(WANTS[k][1], 24)}</span>`)
            .join('')}<span>${rest[0]!.has > 0.45 ? 'All else is well' : 'And more'}</span></div>`
        : ''),
  );
}
function family(seed: number): { now: Line | null; wrong: Line | null } {
  if (dueIn(seed)) return { now: [PERSON[1], 'A family is on its way to move in.'], wrong: null };
  if (left(seed)) return { now: [LEAVING[1], 'Empty. The family has moved away.'], wrong: null };
  const o = settled(seed);
  if (!o) return { now: null, wrong: null };
  const { h, l } = o,
    [how, icon] = face(l.well),
    lack = wantsOf(seed)
      .slice(0, 2)
      .map((k) => WANTS[k][0]);
  return {
    now: [icon, `${crowd(h.adults, h.kids)} · ${how}`],
    wrong: leaves(seed)
      ? [LEAVING[1], `They are packing to leave.${lack.length ? ` They miss ${strong(lack)}.` : ''}`]
      : lack.length && l.well < 0.6
        ? [icon, `They miss ${strong(lack)}.`]
        : null,
  };
}
const says = (l: Line | null) => (l ? `${svg(l[0], 28)}<span>${l[1]}</span>` : '');

/** All there is to tell about a building, a place or a yard. Null when there is nothing by that seed. */
export function about(seed: number): Told | null {
  const h = st.houses.find((o) => o.s === seed),
    f = st.fun.find((o) => o.s === seed),
    y = st.yards.find((o) => o.s === seed);
  if (!h && !f && !y) return null;
  if (h && inCastle(h)) {
    const wood = STYLES.indexOf(styleOf(h)) === 2,
      [name, icon] = h.r ? (['Tower', KINDS.tower![+wood]![1]] as Item) : PARTS(wood)[h.f ?? 0]!;
    return { name, icon, does: DOES[KEEP]!, now: '', wrong: false, more: '' };
  }
  const all = storesAt(seed),
    use = h ? useOf(h) : f ? idOf(f.k ?? 0) : (all.find((s) => s.lands?.includes(seed)) ?? all[0])?.use;
  if (y && (use === undefined || (y.k ?? 0) < FIELD)) {
    // land that nobody looks after, or a pasture
    const k = y.k ?? 0,
      o = all[0],
      [name, icon] = k >= FIELD ? KINDS.farm![k]! : o ? signOf(o.use) : KINDS.farm![k]!;
    return {
      name,
      icon,
      does: DOES[k >= FIELD ? FARM - (k - FIELD) : (o?.use ?? NaN)] ?? '',
      now:
        k >= FIELD
          ? says([PERSON[1], 'Nobody looks after it. It needs a barn or a home close by.'])
          : o
            ? says(doing(o, o.use))
            : '',
      wrong: k >= FIELD,
      more: '',
    };
  }
  const id = use!,
    good = (Object.keys(SERVES) as Need[]).filter((k) => SERVES[k]![id]),
    mine = all.find((s) => s.use === id),
    crew = f ? crewOf(f) : 0,
    // in life they are of those who live in the village, and there may be too few of them
    post = posts().find((o) => o.s === seed),
    [name, icon] = signOf(id),
    home = id === HOME,
    theirs = h ? family(h.s) : { now: null, wrong: null },
    others = all.filter((s) => s !== mine);
  if (amuses(id)) good.push('fun');
  if (id === idOf(STOP)) good.push('travel');
  if (id === idOf(CARTER)) good.push('deliveries');
  const coming = !!dueIn(seed),
    wrong = coming
      ? null
      : ((mine && trouble(mine)) ??
        (post && !post.staff ? nobody() : null) ??
        (home || leaves(seed) ? theirs.wrong : null)),
    fine =
      (coming ? theirs.now : null) ??
      (mine && doing(mine, id)) ??
      (home
        ? theirs.now
        : crew
          ? ([PERSON[1], post ? `${post.staff} of ${crew} at work` : `${crew} at work`] as Line)
          : null),
    cost = realm.mode === 'life' ? costOf(id) : 0;
  return {
    name,
    icon,
    does: home && empty(seed) ? 'A home for a family' : (DOES[id] ?? ''),
    now: says(wrong ?? fine),
    wrong: !!wrong,
    more:
      // who it is about, when what is wrong was more important
      (wrong && home && theirs.now ? `<section><div class="say">${says(theirs.now)}</div></section>` : '') +
      // how many come at this time of day
      (hasHours(id) && !(f && openAir(f)) ? guests(id, mine) : '') +
      (h && id === INN ? lodging(h) : '') +
      (mine ? trade(mine) : '') +
      // the fields and animals that belong to it
      part(
        'The farm',
        others
          .map((s) => {
            const g = makes(s);
            return g ? bar(GOODS[g][0], signOf(s.use)[1], has(s, g) / room(s), false) : '';
          })
          .join(''),
      ) +
      part('Good for', chips(good.map((k) => chip([NEEDS_ARE[k], WANTS[k][1]])).join(''))) +
      (cost
        ? `<section><div class="say">${svg(COIN[1], 27)}<span>Costs ${coins(cost)} a day</span></div></section>`
        : '') +
      (h ? needs(h.s, id, home) : ''),
  };
}
