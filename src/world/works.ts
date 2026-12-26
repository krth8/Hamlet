import { CHAPEL, FISHER, FLORIST, KEEP, MILL, POTTER, SHOP, SMITHY, WEAVER } from '../core/uses';
import type { House, Pt, Stroke, Village } from '../core/types';
import { PALISADE } from '../core/walls';
import { FENCE, FIELD, GARDEN, ORCHARD, STONES } from '../core/yards';
import type { Plan } from '../generators/plan';

/** What things are made of, as far as one can hear */
export type Stuff =
  'wood' | 'stone' | 'clay' | 'gravel' | 'earth' | 'water' | 'leaves' | 'straw' | 'cloth' | 'metal' | 'bell' | 'snow';
/** Something that was done in the village since the last look */
export interface Work {
  /** put up whole, changed a little, or taken away */
  how: 'build' | 'add' | 'remove';
  x: number;
  z: number;
  /** in the order in which it goes up */
  of: Stuff[];
}
/** What only the rules know: how a house turned out, and whether a bridge is of wood */
export interface Known {
  plan(h: House): Pick<Plan, 'kind' | 'style' | 'use'> | undefined;
  wooden(f: Stroke, k?: number): boolean;
  winter: boolean;
}

/** Walls and roof of each building style */
const BODY: Stuff[][] = [
    ['stone', 'wood', 'clay'],
    ['stone', 'stone', 'clay'],
    ['wood', 'wood', 'leaves'],
  ],
  TRADE: Record<number, Stuff> = {
    [SHOP]: 'cloth',
    [SMITHY]: 'metal',
    [MILL]: 'cloth',
    [FISHER]: 'water',
    [CHAPEL]: 'bell',
    [FLORIST]: 'leaves',
    [WEAVER]: 'cloth',
    [POTTER]: 'clay',
  },
  /** in the order of core/fun */
  FUN: Stuff[][] = [
    ['wood', 'cloth'],
    ['wood', 'wood'],
    ['cloth'],
    ['wood', 'water'],
    ['wood', 'straw'],
    ['wood', 'leaves'],
    ['wood', 'cloth'],
    ['wood', 'water'],
    ['wood', 'wood'],
    ['stone', 'stone'],
  ],
  LAMP: Stuff[][] = [['wood', 'metal'], ['stone', 'stone'], ['metal']];
export function houseOf(h: House, k: Known): Stuff[] {
  const p = k.plan(h);
  if (p?.use === KEEP && p.style !== 2) return ['stone', 'stone', 'stone'];
  const body = BODY[p?.style ?? h.k ?? 0] ?? BODY[0]!;
  if (p?.kind === 'barn') return ['wood', 'wood', body[2] === 'leaves' ? 'leaves' : 'clay'];
  const more = TRADE[p?.use ?? 0];
  return more ? [...body, more] : body;
}
const yardOf = (f: Stroke): Stuff[] => {
  const k = f.k ?? FENCE;
  if (k === FIELD) return ['earth', 'straw'];
  if (k === ORCHARD) return ['earth', 'leaves'];
  if (k === GARDEN) return ['wood', 'earth', 'leaves'];
  return [k === STONES ? 'stone' : 'wood'];
};

/** One thing: what it looks like as a number or a text, when it was put up, and where it was changed last */
interface Seen {
  sig: string;
  born: number;
  at: Pt;
  of: () => Stuff[];
}
const r = (v = 0) => Math.round(v);
function* all(st: Village, k: Known): Generator<[string, Seen]> {
  for (const h of [...st.houses, ...st.aloft])
    yield [
      'h' + h.s,
      {
        // one tap for each metre it moves or half metre it grows
        sig: [
          r(h.x),
          r(h.z),
          r(h.w * 2),
          r(h.d * 2),
          r((h.r ?? 0) * 3),
          h.n,
          h.k,
          h.c,
          h.u,
          h.f,
          h.e,
          h.top,
          h.open,
        ].join(),
        born: h.born ?? -99,
        at: [h.x, h.z],
        of: () => houseOf(h, k),
      },
    ];
  const strokes: [string, Stroke[], (f: Stroke) => Stuff[]][] = [
    ['s', st.streams, () => ['water']],
    [
      'p',
      st.paths,
      (f) => (f.k === 3 ? ['wood'] : f.k === 2 ? ['stone', 'gravel'] : [k.winter ? 'snow' : 'gravel', 'gravel']),
    ],
    ['b', st.bridges, (f) => (k.wooden(f) ? ['wood', 'wood'] : ['stone', 'stone'])],
    ['y', st.yards, yardOf],
    ['w', st.walls, (f) => (f.k === PALISADE ? ['wood', 'wood'] : ['stone', 'stone'])],
  ];
  for (const [t, list, of] of strokes)
    for (const f of list) {
      const p = f.p,
        [a, b, c] = [p[0]!, p[p.length >> 1]!, p[p.length - 1]!];
      yield [
        t + f.s,
        {
          sig: [
            p.length,
            ...[...a, ...b, ...c].map(r),
            f.k,
            f.b,
            r((f.w ?? 1) * 4),
            r((f.wide ?? 1) * 4),
            r((f.h ?? 1) * 4),
          ].join(),
          born: f.born ?? -99,
          at: c,
          of: () => of(f),
        },
      ];
    }
  for (const l of st.lamps)
    yield [
      'l' + l.s,
      {
        sig: [r(l.x), r(l.z), l.k, r((l.a ?? 0) * 4)].join(),
        born: l.born ?? -99,
        at: [l.x, l.z],
        of: () => LAMP[l.k ?? 0]!,
      },
    ];
  for (const f of st.fun)
    yield [
      'f' + f.s,
      {
        sig: [r(f.x), r(f.z), r(f.a * 4), f.k, f.g, f.w, f.d].join(),
        born: f.born ?? -99,
        at: [f.x, f.z],
        of: () => FUN[f.k ?? 0] ?? ['stone', 'wood', 'clay'],
      },
    ];
}

let seen: Map<string, Seen> | null = null,
  trees = 0,
  cut = 0;
/** Another village: nothing was built, it was there already */
export const lookAway = () => void (seen = null);
/** What was done since the last time. A whole village at once is nobody's work, and makes no sound. */
export function look(st: Village, k: Known): Work[] {
  const now = new Map(all(st, k)),
    was = seen,
    out: Work[] = [],
    done = (how: Work['how'], s: Seen) => out.push({ how, x: s.at[0], z: s.at[1], of: s.of() }),
    grew = st.trees.length - trees,
    fell = st.cut.length - cut,
    last = st.trees[st.trees.length - 1];
  seen = now;
  trees = st.trees.length;
  cut = st.cut.length;
  if (!was) return [];
  for (const [id, s] of now) {
    const o = was.get(id);
    if (s.born > 0 && s.born !== o?.born) done('build', s);
    else if (s.sig !== o?.sig) done('add', s);
  }
  for (const [id, o] of was) if (!now.has(id)) done('remove', o);
  // a wild tree that is made one's own is cut and planted at once
  if (grew > 0 && fell <= 0 && last) out.push({ how: 'add', x: last[0], z: last[1], of: ['earth', 'leaves'] });
  else if (grew < 0 || (fell > 0 && grew === 0)) out.push({ how: 'remove', x: NaN, z: NaN, of: ['leaves', 'wood'] });
  return out.length > 8 ? [] : out;
}
