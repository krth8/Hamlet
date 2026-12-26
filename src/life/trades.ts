import { boards, crewOf, doorsOf, from, gradeOf, isWork, slipAt } from '../core/fun';
import { formOf, sizeIn } from '../core/size';
import { BREW, DRILL, GARDEN, WARDS, YARD, brewIn, drillIn, gardenIn, schoolIn, wardsIn } from '../core/plots';
import { W, groundAt, samp } from '../core/grid';
import { clamp, mix, pick } from '../core/math';
import {
  BARRACKS,
  BOATYARD,
  BREWERY,
  CARTER,
  CHANDLER,
  CARTWRIGHT,
  CHARCOAL,
  DOCTOR,
  FIREHOUSE,
  FURNACES,
  HARBOUR,
  HERBS,
  HOSPITAL,
  HUNTER,
  KILNS,
  LIBRARY,
  LOOKOUT,
  MINE,
  PERCH,
  POST,
  QUAY,
  SCHOOL,
  SLIPS,
  SMELTER,
  STOREHOUSE,
  THEATRE,
  TRADES,
  WASHHOUSE,
  WATERMILL,
  WINDMILL,
  cellsOf,
} from '../core/trades';
import type { Fun, Pt } from '../core/types';
import { st } from '../core/village';
import { groundUnder } from '../generators/fun';
import { run } from '../state';
import { doors, housesBy, spot, wet } from '../world/roads';
import { outside } from '../core/terrain';
import { being, give, type Act, type Being, type Kit, type Look, type Pose, type Task } from './being';
import { CLOTH, HEADS, SKIN } from './dress';
import { JOBS_IN, LOOKS, bayOf, scenery, stir } from './holdings';
import { JOBS_AT, WEARS, WICK, wickOf } from './makers';
import type { Trip } from './goods';
import { PLAYS, announce, forgetPlays, perform } from './plays';
import { busy } from './routine';
import { ball, newShow, type Show } from './shows';
import { dayMode } from '../clock';
import { idOf } from '../core/catalog';
import { berth, hands, kitFor, loads, rolling } from './porters';
import { drive } from './carts';
import { leftAt, ownCrews, staffed } from './crews';
import { act, bring, fetch, into, job, later, moved, type Job, type P3, type Step } from './jobs';
import { way } from './visitors';
import { around } from './work';

/**
 * Those who live and work in the places of core/trades. What they do is a table: a job is some steps, one after the
 * other, and nobody begins on one that somebody else is at. Only what goes beyond the yard is written out by hand.
 */
const r = Math.random;
/** the way up to the lookout and to the top of the kiln */
const RUNGS: [P3, P3] = [
    [0.2, 0, 2.45],
    [0.2, PERCH, 1.45],
  ],
  KILN: [P3, P3] = [
    [1.25, 0, 2.85],
    [0.5, 1.8, 1.2],
  ],
  back = ([a, b]: [P3, P3]): [P3, P3] => [b, a];

/** What there is to do at one stack of charcoal, and at one furnace */
const BURNING: Job[] = [
    // up to the top with a pole, to let some air in. It has to be looked after at night too.
    job(
      [
        { at: [1.25, 2.95], face: [0.5, 1], time: 0.3, kit: 'pole' },
        { climb: KILN, face: [0, 0], time: 3.5, kit: 'pole' },
        act('sweep', [0.5, 1.2], [0, 0], 8, 'pole', { high: 1.8 }),
        { climb: back(KILN), face: [0, 0], time: 3.5, kit: 'pole' },
      ],
      1.5,
      undefined,
      true,
    ),
    job([act('work', [-0.9, 2.6], [0, 0], 9, 'hoe')], 1.5, undefined, true),
  ],
  SMELTING: Job[] = [
    job([act('work', [0.3, 2.9], [-0.4, 2.3], 9, 'pole')], 2),
    job([act('scoop', [-1.9, 2.6], [-1.2, 1.7], 5, 'shovel'), act('throw', [-0.9, 2.3], [-0.4, 0], 2.5, 'shovel')], 2),
  ];
const JOBS: Record<number, Job[]> = {
  [WINDMILL]: [
    job(bring('sack', [1.5, 2.65], [1.5, 1.9]), 3),
    job(fetch('sack', [1.9, 2.4], [1.6, 1.9]), 2),
    job([act('sweep', [-0.9, 2.9], [0.4, 2.7], 9, 'broom')]),
    // out on the deck, to look at the wind and turn the sails into it
    job([
      into(4),
      act('haul', [1.1, 1.8], [0, 1.4], 8, undefined, { high: 2.02 }),
      act('wave', [-0.9, 1.95], [-3, 8], 6, undefined, { high: 2.02 }),
      into(4),
    ]),
  ],
  [WATERMILL]: [
    job(bring('sack', [-2.9, 2.75], [-3.1, 2]), 3),
    job(fetch('sack', [-3.4, 2.75], [-3.3, 2]), 2),
    job([act('craft', [0.6, 2.75], [0.6, 2.05], 12, 'hammer')], 2),
    job([act('sweep', [-1.2, 2.7], [0, 2.4], 9, 'broom')]),
    job([act('rest', [1.6, 2.6], [3.2, 1.4], 9)]),
  ],
  [STOREHOUSE]: [
    job(fetch('sack', [2.3, 2.6], [2.1, 2], 7), 3),
    job(bring('sack', [1.6, 2.7], [1.9, 2.3], 7), 2),
    job(bring('basket', [-1.6, 2.7], [-2, 2.1], 6), 2),
    job([act('read', [0.95, 3.4], [2.3, 2.3], 12, 'book')]),
    job([act('sweep', [-0.6, 3.5], [0.6, 3.3], 9, 'broom')]),
  ],
  [HUNTER]: [
    job([act('scrub', [2.7, 1.2], [3.1, 1.2], 12, 'brush')], 1.5),
    job([act('scrub', [3.05, -0.55], [3.5, -0.6], 12, 'brush')], 1.5),
    job([act('chop', [-1.6, 3.1], [-1.4, 3.6], 9, 'axe')]),
    job([into(9)]),
  ],
  [BREWERY]: [
    job(bring('sack', [-3, 3.05], [-3, 2.6]), 1.5),
    job([act('pick', [3.7, 1.5], [4.2, 1.5], 10, 'basket'), { inside: true, time: 8, kit: 'basket' }], 2),
    job([act('pick', [3.7, -0.7], [4.2, -0.7], 10, 'basket'), { inside: true, time: 8, kit: 'basket' }], 2),
    job([act('scrub', [0.4, 3.3], [0.4, 2.8], 10, 'brush')], 1.5),
    job([into(3), act('scoop', [-0.4, 2.7], [0.4, 2.8], 3, 'bucket'), { inside: true, time: 6, kit: 'bucket' }]),
    job([act('sweep', [-1, 2.9], [0.2, 2.6], 9, 'broom')]),
  ],
  [HERBS]: [
    job([act('pick', [-3.3, 0.6], [-3.9, 0.6], 7, 'flowers'), into(6)]),
    job([act('pick', [-3.3, -0.2], [-3.9, -0.2], 6), into(12)]),
    // round and round in the pot
    job([act('sweep', [-1.75, 2.6], [-2.3, 2.2], 13, 'stick')], 2),
    job([into(14)]),
  ],
  [DOCTOR]: [
    job([into(20)], 2),
    job([act('read', [1.2, 2.9], [0.4, 4.4], 14, 'book')]),
    job([act('sweep', [-0.9, 2.8], [0.2, 2.9], 7, 'broom')]),
  ],
  [HOSPITAL]: [
    job([into(14)], 2),
    job([act('scoop', [0, 2.2], [0, 3], 2.5, 'bucket'), { inside: true, time: 9, kit: 'bucket' }]),
  ],
  [MINE]: [
    // a load of ore comes out of the dark, and is tipped on the heap
    job(
      [into(9), { at: [-1.7, 2.4], face: [-3, 2], time: 0.6, kit: 'barrow' }, act('pick', [-1.7, 2.4], [-3, 2], 2)],
      3,
    ),
    job([into(9), { at: [-2.1, 3], face: [-3, 2], time: 0.6, kit: 'barrow' }, act('pick', [-2.1, 3], [-3, 2], 2)], 3),
    job([act('haul', [3.45, 1.5], [2.9, 1], 13)], 2.5),
    job([act('chop', [-1.5, 0.75], [-1.7, -1], 12, 'pick')], 1.5),
    job([act('chop', [1.7, 0.75], [1.9, -1], 12, 'pick')], 1.5),
    job([act('scoop', [-2.9, 3.3], [-3, 2], 8, 'shovel')]),
  ],
  [CHARCOAL]: [
    ...BURNING,
    ...KILNS.slice(1).flatMap((u, i) => later(i + 1, BURNING, u)),
    job([act('scoop', [-2.7, 0.6], [-3.6, 0.6], 2), act('pick', [-2.2, 1.7], [0, 0], 3, 'timber')], 2),
    job([act('scoop', [2.5, 0.5], [3, 1], 6, 'shovel')], 1.5),
    job([act('chop', [-2.7, 2.3], [-3.2, 2.6], 9, 'axe')], 1.5),
  ],
  [SMELTER]: [
    // the bellows
    job([act('haul', [2.3, 0.8], [1.6, 0.4], 14)], 3),
    job([act('work', [0.3, 2.9], [-0.4, 2.3], 9, 'pole')], 2),
    job([act('craft', [-1.7, 2.3], [-2.8, 1.9], 11, 'hammer')], 2),
    job([act('scoop', [-2.4, 0.7], [-3, -0.4], 3, 'shovel'), act('throw', [-0.9, 2.3], [-0.4, 0], 2.5, 'shovel')], 2),
    job([into(8)]),
    ...FURNACES.slice(1).flatMap((u, i) => later(i + 1, SMELTING, u)),
  ],
  [SCHOOL]: [
    job([into(26)], 3),
    job([act('talk', [-1.9, 3.7], [-1.2, 4.1], 14, 'stick')], 2),
    job([act('read', [0.9, 3.4], [1.4, 5], 10, 'book')]),
    job([act('sweep', [-0.8, 3.1], [0.6, 3.2], 7, 'broom')]),
  ],
  [LIBRARY]: [
    job([into(24)], 2),
    job([act('sweep', [-0.8, 3.75], [0.6, 3.7], 9, 'broom')]),
    job([act('read', [0.9, 3.7], [0.2, 6], 16, 'book')], 1.5),
    ...[1, -1].flatMap((e, i) =>
      later(i + 1, [
        job([act('sweep', [e * 3.4, 2.2], [e * 4.6, 2.1], 9, 'broom')]),
        job([into(12), act('read', [e * 5.9, 2.2], [e * 5.4, 6], 14, 'book')]),
      ]),
    ),
  ],
  [BARRACKS]: [job([act('scrub', [-1.5, 1.2], [-0.6, 1.1], 9, 'brush')], 1, [0, 3])],
  [LOOKOUT]: [
    job(
      [
        { at: [0.2, 2.7], face: [0.2, 0], time: 0.3 },
        { climb: RUNGS, face: [0.2, 0], time: 7 },
        act('stand', [0.6, 0.6], [6, 9], 16, undefined, { high: PERCH }),
        act('stand', [-0.6, 0.6], [-9, 5], 14, undefined, { high: PERCH }),
        act('wave', [-0.6, 0.7], [-2, 9], 4, undefined, { high: PERCH }),
        act('stand', [-0.5, -0.6], [-5, -9], 14, undefined, { high: PERCH }),
        act('stand', [0.6, -0.5], [9, -5], 16, undefined, { high: PERCH }),
        { climb: back(RUNGS), face: [0.2, 0], time: 7 },
      ],
      6,
      undefined,
      true,
    ),
    job([act('light', [2.4, 2], [2.9, 1.6], 6)], 1, undefined, true),
    job([act('rest', [1.9, 2.5], [2.9, 1.6], 14)], 2, undefined, true),
    job([act('stand', [-1.8, 2.2], [-4, 8], 14)], 1.5, undefined, true),
  ],
  [HARBOUR]: [
    // from the ship into the shed, and the other way
    job(fetch('sack', [2.5, 2.1], [2.5, 4], 4), 3),
    job([into(5), act('pick', [0.3, 2.1], [0.3, 4], 2, 'sack')], 3),
    job([act('haul', [2.75, -1.1], [1.4, -1.9], 14)], 2),
    job([act('sweep', [-1.7, 1.5], [-0.4, 1.4], 8, 'broom')]),
    job([act('fish', [-2.4, 2.1], [-2.4, 6], 18)], 1.2),
    job([act('read', [2.4, 0.9], [3.2, 0.7], 9, 'book')]),
    // up to the loft with it, and down again to the ship
    ...[2.4, -2.4].flatMap((u, i) =>
      later(i + 1, [
        job([act('haul', [u + 0.9, -3.7], [u, -3.6], 13)], 2),
        job(fetch('sack', [u - 1, -3.6], [u - 1, -2.5], 5), 2),
        job([into(5), act('pick', [u - 0.6, -3.4], [u + 0.6, -3.4], 2, 'barrow')], 2),
      ]),
    ),
    ...later(2, [
      job([act('light', [-5.4, -0.55], [-5.4, -1.9], 5)], 1.5),
      job([act('work', [4.6, -2.1], [5.3, -2.1], 10)], 1.5),
    ]),
  ],
  [BOATYARD]: [
    job([act('craft', [-0.6, -3.2], [0.9, -3.2], 11, 'hammer', { made: 1 })], 3),
    job([act('craft', [-0.6, -1.7], [0.9, -1.7], 11, 'hammer', { made: 1 })], 3),
    job([act('craft', [2.35, -2.6], [0.9, -2.6], 11, 'hammer', { made: 1 })], 3),
    job([act('scoop', [2.6, -4.1], [3.6, -4], 2), act('pick', [2.35, -4.1], [0.9, -4], 3, 'timber', { made: 1 })], 2),
    job([act('saw', [4.3, -1.7], [3.6, -2.2], 10, 'saw')], 1.5),
    job(
      [act('scoop', [-1.1, -0.85], [-1.1, -1.4], 3, 'brush'), act('scrub', [-0.6, -2.4], [0.9, -2.4], 8, 'brush')],
      2,
    ),
    ...later(1, [
      job([act('scrub', [2.4, -6.3], [2.5, -7.4], 11, 'brush')], 2),
      job([act('craft', [3.4, -6.3], [3.3, -7.4], 11, 'hammer')], 2),
      job([act('work', [-3.2, -6.6], [-3.2, -6], 10)]),
    ]),
    ...later(2, [
      job([act('craft', [5, -3.2], [6.5, -3.2], 11, 'hammer', { made: 2 })], 3),
      job([act('craft', [5, -1.7], [6.5, -1.7], 11, 'hammer', { made: 2 })], 3),
      job([act('craft', [8, -2.6], [6.5, -2.6], 11, 'hammer', { made: 2 })], 3),
    ]),
  ],
  [CARTWRIGHT]: [
    job([act('craft', [1.65, 2.4], [2.4, 2.3], 11, 'hammer')], 3),
    job([act('craft', [-2.1, 3.25], [-2.1, 2.6], 11, 'hammer')], 3),
    job([act('scrub', [3.2, 2.2], [2.4, 2.2], 8, 'brush')]),
    job(bring('timber', [1.6, 1.4], [2.4, 1.8]), 1.5),
    job([act('saw', [3.1, -0.8], [2.8, -1.4], 9, 'saw')]),
    job([act('sweep', [-0.8, 1.7], [0.4, 1.6], 8, 'broom')]),
  ],
};
/** What more there is to do where there is more of everything, and where it all is */
const LAID: Record<number, (f: Fun, all: Job[]) => Job[]> = {
  [BREWERY](f, all) {
    const { at, tap, pairs, hops } = brewIn(...sizeIn(BREW, f)),
      // some of the poles, spread over them all
      some = hops.filter((_, i) => i % Math.max(1, Math.ceil(hops.length / 6)) === 0);
    return moved(
      [
        ...all,
        ...(tap
          ? [
              job(bring('sack', [-6.4, 3], [-7, 2.7]), 1.5),
              job([act('scrub', [-6.5, 3.1], [-7, 2.7], 10, 'brush')], 1.5),
              job([act('sweep', [-5, 3], [-4, 2.8], 9, 'broom')]),
            ]
          : []),
        ...Array.from({ length: pairs - 1 }, (_, i) =>
          moved(
            [
              job(
                [act('scoop', [1.2, 2.7], [1.6, 1.8], 4, 'shovel'), act('throw', [1.7, 2.6], [1.6, 0.9], 3, 'shovel')],
                2,
              ),
            ],
            (i + 1) * 4.9,
          ),
        ).flat(),
        ...some.map(([u, v]) => job([act('pick', [u + 0.62, v], [u, v], 11, 'basket')], 0.8)),
      ],
      ...at,
    );
  },
  [HERBS](f, all) {
    const { hut, beds, hives } = gardenIn(...sizeIn(GARDEN, f)),
      // about as often as before, however many they are
      much = 5 / beds.length;
    return [
      ...moved(all, ...hut),
      ...beds.map(({ u, v, d }, i) => {
        const at: Pt = [u, v + d / 2 + 0.35];
        return job(
          [
            i % 3 ? act('pick', at, [u, v], 9, 'basket') : act('weed', at, [u, v], 11),
            act('water', at, [u, v], 6, 'can'),
          ],
          much,
        );
      }),
      // honey is medicine too
      ...hives.map(({ u, v, d }) => job([act('work', [u, v + d / 2 + 0.35], [u, v], 10)], 1.5)),
    ];
  },
  [HOSPITAL](f, all) {
    const { more, beds, rests } = wardsIn(...sizeIn(WARDS, f));
    return [
      ...all,
      ...beds.map(([u, v]) =>
        job([act('water', [u - Math.sign(u) * 0.75, v + 0.5], [u, v], 7, 'can')], 1.5 / Math.sqrt(beds.length / 2)),
      ),
      // a word with those who sit in the sun
      ...rests.map(([u, v]) => job([act('talk', [u - Math.sign(u) * 0.6, v + 0.4], [u, v], 9)])),
      job([act('sweep', [-1.3, -0.1 - more], [0, -more], 8, 'broom')]),
    ];
  },
  [SCHOOL](f, all) {
    const { main, back, wings, toys } = schoolIn(...sizeIn(YARD, f));
    return [
      ...moved(all, main, back),
      ...wings.map(({ u, e }) =>
        job([act(e < 0 ? 'read' : 'talk', [u + e * 0.9, 2.45 + back], [u, 4.5 + back], 12, e < 0 ? 'book' : 'stick')]),
      ),
      // an eye on those who play furthest out
      ...toys.filter((o) => !o.tree).map(({ u, v }) => job([act('stand', [u + 1.1, v], [u, v], 12)])),
    ];
  },
  [BARRACKS](f, all) {
    const { main, back, front, wings, rows, straw } = drillIn(...sizeIn(DRILL, f)),
      duel = (at: Pt, face: Pt, much: number, who?: number[]) => job([act('duel', at, face, 12, 'sword')], much, who);
    return [
      ...moved(all, main, back),
      ...[-0.9, 0.9].map((e) =>
        job([act('stand', [main + e, front + 0.4], [main + e, front + 5], 22)], 2, [0, 3], true),
      ),
      ...straw.map(([u, v]) => duel([u, v + 0.75], [u, v], 4 / straw.length, [1, 2])),
      // two who train together
      ...rows.flatMap((v) => [
        duel([main - 0.6, v + 0.6], [main + 0.6, v + 0.6], 2 / rows.length, [1]),
        duel([main + 0.6, v + 0.6], [main - 0.6, v + 0.6], 2 / rows.length, [2]),
      ]),
      ...wings.flatMap(({ u, e }) => [
        duel([u - e * 2.35, 1], [u - e * 2.35, 2.4], 1.5),
        duel([u - e * 2.35, 2.4], [u - e * 2.35, 1], 1.5),
      ]),
    ];
  },
};
const jobsOf = (f: Fun): Job[] => {
  const jobs = JOBS_IN[f.k ?? 0] ?? JOBS_AT[f.k ?? 0];
  if (jobs) return jobs(f);
  const all = JOBS[f.k ?? 0] ?? [];
  return LAID[f.k ?? 0]?.(f, all) ?? all;
};
/** What they look like, the first of them first */
const DRESS: Record<number, Look[]> = {
  [WINDMILL]: ['cap', 'dress'],
  [WATERMILL]: ['hat', 'cap'],
  [STOREHOUSE]: ['cap', 'hat'],
  [HUNTER]: ['archer', 'dress'],
  [BREWERY]: ['smith', 'dress', 'cap'],
  [HERBS]: ['dress'],
  [DOCTOR]: ['merchant'],
  [HOSPITAL]: ['dress', 'merchant', 'dress'],
  [MINE]: ['cap', 'smith', 'cap'],
  [CHARCOAL]: ['smith', 'cap'],
  [SMELTER]: ['smith', 'smith', 'cap'],
  [SCHOOL]: ['merchant'],
  [LIBRARY]: ['dress'],
  [BARRACKS]: ['guard', 'knight', 'knight', 'guard'],
  [LOOKOUT]: ['guard', 'guard'],
  [HARBOUR]: ['cap', 'smith', 'hat'],
  [BOATYARD]: ['smith', 'cap', 'hat'],
  [CARTWRIGHT]: ['smith', 'cap'],
};
/** Clothes that say what they are, where any colour would not do */
const COATS: Record<number, string> = {
  [HOSPITAL]: '#efe6d3',
  [DOCTOR]: '#4f7a78',
  [CHARCOAL]: '#57504a',
  [MINE]: '#7d6a58',
  [HUNTER]: '#5f7048',
  [HERBS]: '#7a5a8a',
  [WINDMILL]: '#e6dcc6',
  [WATERMILL]: '#d8c9a8',
};

interface Hand {
  b: Being;
  /** which of the crew, and which mill or house of them all when there are more side by side */
  n: number;
  row: number;
  todo: Task[];
  at: Job | null;
  /** and what they did last */
  was?: Job;
  /** what is left of it */
  steps: Step[];
  /** for those who go home again: how many seconds until they are done for now */
  left?: () => number;
  /** out with this one of the carts, or on the way to it */
  bay?: number;
}
interface Yard {
  f: Fun;
  sig: string;
  jobs: Job[];
  /** where each of them stands, when there are more than one */
  cells: Pt[];
  hands: Hand[];
  /** those who live in the village and lend a hand, by who they are */
  helpers: Map<string, Hand>;
  props: Being[];
  /** at a theatre: the play that is on or about to begin, and who has a part in it */
  troupe?: { show: Show; waits: Set<Hand>; cast: Hand[]; begun: Set<Hand> };
  /** which one was the last, and seconds until the next */
  played: number;
  pause: number;
  /** the hull on each slip: how far it has come, and when it went into the water */
  done: number[];
  off: number[];
}
let yards: Yard[] = [],
  count = 0,
  clock = 0;
const never = (): Task => ({ time: Infinity }),
  fair = () => !run.rain && run.light !== 2,
  /** nobody has to be in bed there while it is dark */
  awake = (y: Yard, j: Job) => fair() || !!j.always || (y.f.k === LOOKOUT && run.light === 2);

const place = (y: Yard, p: Pt, h?: Hand): Pt => {
    const [u, v] = (h && y.cells[h.row]) || [0, 0];
    return from(y.f, p[0] + u, p[1] + v);
  },
  /** the door that is theirs */
  own = (y: Yard, h: Hand): Pt => {
    const all = doorsOf(y.f);
    return all[y.cells.length > 1 ? h.row : h.n % all.length]!;
  },
  whole = (k: number) => TRADES[k]!.crew ?? 1,
  walk = (a: Pt, b: Pt): Pt[] => way(spot(...a, 30), spot(...b, 30)) ?? [b],
  here = (h: Hand): Pt => [h.b.x, h.b.z],
  then = (fn: () => void): Task => ({ hold: () => (fn(), false) });
const indoors = (y: Yard, h: Hand, time: number, kit?: Kit): Task => {
  const from = here(h),
    door = own(y, h),
    { pose } = h.b;
  // from up on the deck of the mill they go in where they are, and come out at the door
  if (pose && pose(h.b, run.time).y > groundAt(...from) + 0.5) {
    h.todo.unshift({ from: door, inside: true, time });
    return { pose, inside: true, time: 0.6 };
  }
  return {
    // whoever is in there already stays, and does not go out to come in
    route: h.b.inside && Math.hypot(from[0] - door[0], from[1] - door[1]) < 1.5 ? [] : walk(from, door),
    pace: fair() ? 1.1 : 1.6,
    inside: true,
    time,
    kit,
  };
};
/** One step of a job, from wherever they are when it begins */
function doing(y: Yard, h: Hand, s: Step): Task {
  if (s.inside) return indoors(y, h, s.time, s.kit);
  const foot = groundAt(y.f.x, y.f.z),
    face = s.face && place(y, s.face, h),
    about = { act: s.act, time: s.time, kit: s.kit, face };
  if (s.climb) {
    const [a, b] = s.climb,
      [p, q] = [place(y, [a[0], a[2]], h), place(y, [b[0], b[2]], h)],
      turn = Math.atan2(face![0] - p[0], face![1] - p[1]),
      pose: Pose = (o) => {
        const k = clamp(1 - o.time / s.time, 0, 1);
        return {
          x: mix(p[0], q[0], k),
          y: foot + mix(a[1], b[1], k) + Math.abs(Math.sin(k * 16)) * 0.05,
          z: mix(p[1], q[1], k),
          a: turn,
        };
      };
    // the end of it is where they are from now on
    return { ...about, act: 'haul', from: q, pose };
  }
  const p = place(y, s.at!, h);
  if (s.high !== undefined)
    return { ...about, from: p, pose: (o) => ({ x: p[0], y: foot + s.high!, z: p[1], a: o.a }) };
  return { ...about, route: walk(here(h), p), pace: s.kit === 'barrow' ? 0.8 : 1.05 };
}
const free = (y: Yard, h: Hand, j: Job) =>
  (!j.who || j.who.includes(h.n % whole(y.f.k!))) &&
  (j.g ?? 0) <= gradeOf(y.f) &&
  // nobody rehearses in the middle of a play
  !(y.troupe && j.steps.some((s) => s.high !== undefined)) &&
  awake(y, j) &&
  !y.hands.some((o) => o !== h && o.at === j && o.row === h.row) &&
  ![...y.helpers.values()].some((o) => o !== h && !o.b.leaving && o.at === j && o.row === h.row);
/** seconds an errand in the village can take */
const AWAY = 90;
function next(y: Yard, h: Hand): Task {
  const t = h.todo.shift();
  if (t) return t;
  if (h.at) {
    // steps are worked out one at a time, since each begins where the last one ended
    const s = h.steps.shift();
    if (s) {
      if (s.made) h.todo.push(then(() => made(y, s.made!)));
      return doing(y, h, s);
    }
    h.at = null;
  }
  // nobody is here as this one now, or they are to go home
  if (h.left?.() === 0) return { ...indoors(y, h, 0.5), hold: () => h.left?.() === 0 };
  const turn = y.troupe && goOn(y, h);
  if (turn) {
    h.todo = turn;
    return h.todo.shift()!;
  }
  // nobody sets out on a long way just before they go home
  if (fair() && (h.left?.() ?? AWAY) >= AWAY && (r() < 0.45 || y.f.k === CARTER)) {
    const far = beyond(y, h);
    if (far) {
      h.todo = far;
      return h.todo.shift()!;
    }
  }
  // and whoever has been in for a while does something else first, if there is anything
  const all = y.jobs.filter((j) => free(y, h, j)),
    out = h.was?.steps.every((s) => s.inside) ? all.filter((j) => j !== h.was) : all,
    list = out.length ? out : all;
  let k = r() * list.reduce((n, j) => n + (j.much ?? 1), 0);
  const j = list.find((o) => (k -= o.much ?? 1) < 0);
  if (!j) return { ...indoors(y, h, 3 + r() * 5), hold: () => !ready(y, h) && h.left?.() !== 0 };
  h.at = h.was = j;
  h.steps = j.steps.slice(1);
  const first = j.steps[0]!;
  if (first.made) h.todo.push(then(() => made(y, first.made!)));
  // nobody takes quite as long as anybody else
  return doing(y, h, { ...first, time: first.climb ? first.time : first.time * (0.8 + r() * 0.5) });
}
const ready = (y: Yard, h: Hand) => !!y.troupe || y.jobs.some((j) => free(y, h, j));

/* ---- plays ---- */
/** Seconds that a play takes, with all that goes before and after it */
const EVENING = 80;
/** Behind the curtain until all of them are there, then on to the boards, and in again */
function goOn(y: Yard, h: Hand): Task[] | null {
  const t = y.troupe!,
    n = t.cast.indexOf(h);
  if (!y.hands.includes(h)) return null;
  if (t.show.phase === 'gather' && !t.waits.has(h)) {
    t.waits.add(h);
    return [{ ...indoors(y, h, 0.1), hold: () => y.troupe === t && t.show.phase === 'gather' }];
  }
  if (t.show.phase !== 'play' || n < 0 || t.begun.has(h)) return null;
  t.begun.add(h);
  return [
    ...perform(y.f, h.b, t.show, n, t.cast.length),
    { inside: true, time: 0.6 },
    { from: own(y, h), inside: true, time: 3, look: dressed(y.f, h.n) },
  ];
}
function stepPlay(y: Yard, dt: number) {
  const t = y.troupe,
    can = y.hands.filter((h) => !h.b.leaving && (h.left?.() ?? 0) > 0);
  if (!t) {
    if ((y.pause -= dt) > 0 || !fair() || (dayMode() !== 'day' && busy(idOf(THEATRE)) < 0.7)) return;
    if (can.filter((h) => h.left!() > EVENING).length < 2) return;
    y.played = (y.played + 1) % PLAYS.length;
    const show = newShow(y.played);
    y.troupe = { show, waits: new Set(), cast: [], begun: new Set() };
    return announce(y.f.s, show);
  }
  const s = t.show,
    go = (phase: Show['phase'], long: number) => Object.assign(s, { phase, long, time: 0 });
  s.time += dt;
  if (s.phase === 'gather') {
    const here = [...t.waits].filter((h) => can.includes(h) && h.b.inside && !h.b.route.length),
      all = here.length === can.length && s.time > 6;
    if (here.length > 1 && (all || s.time > 45)) {
      const { long, parts } = PLAYS[s.what]!;
      t.cast = here.sort((a, b) => a.n - b.n).slice(0, parts.length);
      go('play', long);
    } else if (s.time > s.long) go('over', 0);
  } else if (s.time > s.long) go(s.phase === 'play' ? 'bow' : 'over', 6.5);
  if (run.rain && s.phase !== 'over') {
    go('over', 0);
    for (const h of t.begun) {
      h.todo = [];
      give(h.b, indoors(y, h, 4));
    }
  }
  if (s.phase !== 'over') return;
  y.troupe = undefined;
  // by day only now and then
  y.pause = (dayMode() === 'day' ? 90 : 18) + r() * 15;
  announce(y.f.s);
}

/* ---- those who come to help ---- */
/** Not where one has to be a soldier, or sit up all night */
const ALONE = new Set([BARRACKS, LOOKOUT]);
/** How many there is something to do for, besides those who live there */
export const helpAt = (f: Fun) =>
  isWork(f) && TRADES[f.k ?? 0] && !ALONE.has(f.k!) ? Math.min(crewOf(f), jobsOf(f).length >> 1) : 0;
/** The next thing to do for somebody who works there by day. Null when they are done, or the place is gone. */
export function lend(place: number, b: Being, left: () => number): Task | null {
  const y = yards.find((o) => o.f.s === place);
  if (!y) return null;
  let h = y.helpers.get(b.id);
  if (!h || h.b !== b) {
    const n = crewOf(y.f) + y.helpers.size;
    h = { b, n, row: n % y.cells.length, todo: [], at: null, steps: [] };
    y.helpers.set(b.id, h);
  }
  h.left = left;
  // whatever was begun is brought to an end, so that nobody leaves from the top of a ladder
  if (!h.steps.length && !h.todo.length && !left()) {
    y.helpers.delete(b.id);
    return null;
  }
  return next(y, h);
}
/** Whether they have come there by now, and not only set out */
export const lends = (place: number, b: Being) => !!yards.find((o) => o.f.s === place)?.helpers.has(b.id);
/** Something else came up */
export const unlend = (b: Being) => {
  for (const y of yards) y.helpers.delete(b.id);
};

/* ---- away from the yard ---- */
function beyond(y: Yard, h: Hand): Task[] | null {
  const t = hands((s) => s.h.s === y.f.s, h.left?.());
  if (t) return carry(y, h, t);
  if (y.f.k === CARTER) return y.hands.includes(h) ? setOff(y, h) : null;
  if (y.f.k === HUNTER && h.n === 0) return hunt(y, h);
  if (y.f.k === DOCTOR || (y.f.k === HERBS && r() < 0.4)) return visit(y, h, y.f.k === DOCTOR ? 'bag' : 'basket');
  // letters to every door, clean linen home again, and an eye on all the chimneys
  if (y.f.k === POST && r() < 0.8) return visit(y, h, 'bag');
  if (y.f.k === WASHHOUSE && r() < 0.4) return visit(y, h, 'basket');
  if (y.f.k === FIREHOUSE && h.n === 0 && r() < 0.4) return patrol(y, h);
  if (y.f.k === BARRACKS && (h.n % 4 === 0 || h.n % 4 === 3) && r() < 0.6) return patrol(y, h);
  return null;
}
/** What is made here, to those who need it */
function carry(y: Yard, h: Hand, t: Trip): Task[] | null {
  const from = t.from!.way,
    to = t.to!.way,
    there = way(from, to),
    kit = kitFor(t.g);
  if (!there) return null;
  t.shown = true;
  return [
    { route: walk(here(h), [from.x, from.z]), pace: 1.05, act: 'pick', time: 2.5, face: [y.f.x, y.f.z] },
    { route: there, pace: kit === 'barrow' ? 0.9 : 1.1, kit, act: 'pick', time: 2.5, face: [t.to!.h.x, t.to!.h.z] },
    { route: walk([to.x, to.z], own(y, h)), pace: 1.1, inside: true, time: 3 },
  ];
}
/** With the first cart that is in, for something that waits for it */
function setOff(y: Yard, h: Hand): Task[] | null {
  const t = loads(y.f.s),
    { f, hands } = y,
    n = t ? [...Array(crewOf(f)).keys()].find((i) => bayOf(f, i) && !hands.some((o) => o.bay === i)) : undefined;
  if (!t || n === undefined) return null;
  const { horse, by } = bayOf(f, n)!,
    side = place(y, by);
  t.shown = true;
  h.bay = n;
  const back = (home: boolean) => {
    rolling.delete(berth(f.s, n));
    delete h.bay;
    h.b.next = () => next(y, h);
    give(h.b, { ...(home && { from: side }), act: 'stand', time: 1.5, face: place(y, horse) });
  };
  return [
    { route: walk(here(h), side), pace: 1.3, act: 'work', time: 3, face: place(y, horse) },
    then(() => {
      if (drive(h.b, place(y, horse), f.a, t, back)) rolling.add(berth(f.s, n));
      else delete h.bay;
    }),
  ];
}
/** Out into the wood, a shot, and home with something for the pot */
function hunt(y: Yard, h: Hand): Task[] | null {
  const trees = around(y.f);
  for (let i = 0; trees.length && i < 8; i++) {
    const t = pick(trees, r),
      a = r() * 6.283,
      by: Pt = [t.x + Math.sin(a) * 1.2, t.z + Math.cos(a) * 1.2],
      aim: Pt = [t.x + Math.sin(a) * 9, t.z + Math.cos(a) * 9];
    if (wet(...by) || housesBy(...by).some((o) => outside(o, ...by) < 1)) continue;
    const there = way(spot(...here(h), 30), spot(...by, 30));
    if (!there) continue;
    const catchAt: Pt = [by[0] + Math.sin(a) * 1.6, by[1] + Math.cos(a) * 1.6],
      goes = !wet(...catchAt) && !housesBy(...catchAt).some((o) => outside(o, ...catchAt) < 0.5),
      rail = place(y, [-2.6, 2.95]);
    return [
      { route: there, pace: 0.95, time: 3 + r() * 3, face: aim },
      { act: 'shoot', time: 7 + r() * 5, face: aim },
      { route: goes ? [catchAt] : [], pace: 1.3, act: 'scoop', time: 1.8 },
      { route: [by, ...walk(by, rail)], pace: 0.95, kit: 'game', act: 'pick', time: 3, face: place(y, [-2.8, 2.4]) },
    ];
  }
  return null;
}
/** To somebody's door, in for a while, and home again */
function visit(y: Yard, h: Hand, kit: Kit): Task[] | null {
  const near = doors.filter((d) => Math.hypot(d.x - y.f.x, d.z - y.f.z) < 45);
  if (!near.length) return null;
  const to = pick(near, r),
    there = way(spot(...here(h), 30), to);
  if (!there) return null;
  const end = there[there.length - 1] ?? here(h);
  return [
    { route: there, pace: 1.2, kit, time: 0.8 },
    { inside: true, time: 12 + r() * 10, kit },
    { route: walk(end, own(y, h)), pace: 1.1, kit, inside: true, time: 6 },
  ];
}
/** A round through the village, with a stop or two on the way */
function patrol(y: Yard, h: Hand): Task[] | null {
  const near = doors.filter((d) => Math.hypot(d.x - y.f.x, d.z - y.f.z) < 40);
  let at = here(h);
  const out: Task[] = [];
  for (let i = 0; i < 2 && near.length; i++) {
    const to = pick(near, r),
      there = way(spot(...at, 30), to);
    if (!there?.length) continue;
    // not all the way up to the door
    const route = there.length > 2 ? there.slice(0, -1) : there;
    at = route[route.length - 1]!;
    out.push({ route, pace: 0.95, act: 'stand', time: 5 + r() * 5 });
  }
  if (!out.length) return null;
  return [...out, { route: walk(at, own(y, h)), pace: 0.95, time: 2 }];
}

/** Somebody looks in, and nobody is there: whoever is closest to the door goes to see what it is */
export function callIn(place: number) {
  const y = yards.find((o) => o.f.s === place);
  // nobody leaves the stage for that
  if (!y || y.troupe) return;
  const far = (h: Hand) => {
      const door = own(y, h);
      return Math.hypot(h.b.x - door[0], h.b.z - door[1]);
    },
    // not those who are up on something, or away in the village
    list = y.hands
      .filter((h) => h.left?.() !== 0 && h.bay === undefined && !h.b.pose && !h.b.leaving && far(h) < 12)
      .sort((a, b) => far(a) - far(b));
  // somebody is there, or on the way in
  if (y.hands.some((h) => h.b.inside && !h.b.pose && far(h) < 12)) return;
  const h = list[0];
  if (!h) return;
  Object.assign(h, { at: null, steps: [], todo: [] });
  give(h.b, { ...indoors(y, h, 25), pace: 1.5 });
}

/* ---- what stands there and moves ---- */
function thing(look: Look, x: number, z: number, a: number, pose: Pose, tint = '#fff', size = 1): Being {
  const b = being({ id: 'jt' + ++count, look, s: count, x, z, a, size, tints: [tint, tint, tint], next: never });
  return Object.assign(b, { pose, time: Infinity });
}
/** seconds a hull takes to glide down into the water and out of sight */
const LAUNCH = 11,
  HULLS = ['#c98a4a', '#b5653f', '#7d9fb5', '#8fa957'];
/** Another plank is in place on a slip. With the last of them it is a ship. */
function made(y: Yard, slip: number) {
  const i = slip - 1;
  if (y.f.k !== BOATYARD || y.off[i]! >= 0) return;
  y.done[i] = Math.min(1, y.done[i]! + 0.06);
  if (y.done[i]! < 1) return;
  y.off[i] = clock;
  for (const h of y.hands) if (!h.b.route.length && r() < 0.7) h.b.say = { what: 'heart', time: 3 };
}
function props(y: Yard) {
  const { f } = y,
    foot = groundAt(f.x, f.z),
    fire = (p: Pt, high: number, size: number) => {
      const [x, z] = place(y, p);
      return thing('blaze', x, z, f.a, () => ({ x, y: foot + high, z }), '#fff', size);
    };
  if (f.k === SMELTER) return FURNACES.slice(0, 1 + gradeOf(f)).map((u) => fire([u - 0.4, 0], 5.2, 0.85));
  if (f.k === CHANDLER) return [fire(wickOf(f), WICK, 1)];
  if (f.k === THEATRE)
    return [0, 1, 2].map((i) =>
      thing(
        'ball',
        f.x,
        f.z,
        0,
        () => {
          const b = y.hands.find((h) => h.b.act === 'juggle' && !h.b.route.length && !h.b.inside)?.b;
          if (!b) return { x: f.x, y: -50, z: f.z };
          const [u, high, v] = ball(i, run.time, b.size),
            [c, d] = [Math.cos(b.a), Math.sin(b.a)];
          return { x: b.x + c * u + d * v, y: boards(f) + high, z: b.z - d * u + c * v };
        },
        ['#d9604e', '#e9b44c', '#6f94ad'][i],
      ),
    );
  if (f.k === LOOKOUT) return [fire([2.9, 1.6], 1.95, 0.8)];
  if (f.k === HARBOUR) {
    const [x, z] = place(y, [-0.3, QUAY.berth + 0.15]),
      sea = Math.max(0, samp(W, x, z)),
      ship = thing(
        'ship',
        x,
        z,
        f.a + Math.PI / 2,
        () => ({
          x,
          y: sea - 0.28 + Math.sin(run.time * 0.9) * 0.035,
          z,
          pitch: Math.sin(run.time * 0.7 + 1) * 0.014,
          a: f.a + Math.PI / 2 + Math.sin(run.time * 0.4) * 0.012,
        }),
        '#a5653f',
      );
    return [ship];
  }
  if (f.k === BOATYARD) {
    return SLIPS.slice(0, gradeOf(f) > 1 ? 2 : 1).map((u, i) =>
      thing(
        'hull',
        ...place(y, [u, -2.6]),
        f.a,
        () => {
          const off = y.off[i]!,
            t = off < 0 ? 0 : clamp((clock - off - 2) / (LAUNCH - 2), 0, 1),
            v = -2.6 + t * t * 9,
            [x, z] = place(y, [u, v]),
            sea = Math.max(0, samp(W, x, z)) - 0.3 + Math.sin(run.time * 0.9) * 0.03,
            on = (q: number) => Math.max(slipAt(f, q, u) + 0.08, sea);
          return { x, y: on(v), z, a: f.a, pitch: Math.atan2(on(v - 1.6) - on(v + 1.6), 3.2) };
        },
        HULLS[(f.s + i) % HULLS.length],
      ),
    );
  }
  return scenery(f, thing);
}
/** What the nth of a crew goes about in */
function dressed(f: Fun, n: number): Look {
  const l = DRESS[f.k!] ?? (LOOKS[f.k!] ?? WEARS[f.k!])?.dress ?? ['cap'];
  return l[n % l.length]!;
}
function found(f: Fun, sig: string): Yard {
  const y: Yard = {
    f,
    sig,
    jobs: jobsOf(f),
    cells: cellsOf(f),
    hands: [],
    helpers: new Map(),
    props: [],
    // they are not both ready at once
    played: f.s % PLAYS.length,
    pause: 4,
    done: SLIPS.map((_, i) => 0.15 + ((f.s + i * 3) % 5) * 0.1),
    off: SLIPS.map(() => -1),
  };
  announce(f.s);
  y.props = props(y);
  for (const k of rolling) if (k.startsWith(f.s + ':')) rolling.delete(k);
  const looks = LOOKS[f.k!] ?? WEARS[f.k!];
  for (let i = 0; i < crewOf(f); i++) {
    const h = { n: i, row: 0, todo: [], at: null, steps: [] } as unknown as Hand;
    if (y.cells.length > 1) h.row = Math.floor(i / whole(f.k!));
    h.left = () => leftAt(f.s, i);
    const [x, z] = own(y, h);
    h.b = being({
      id: 'jt' + ++count,
      look: dressed(f, i),
      s: Math.floor(r() * 9999),
      x,
      z,
      a: f.a,
      size: 0.94 + r() * 0.14,
      tints: [COATS[f.k!] ?? looks?.coat ?? pick(CLOTH, r), pick(HEADS, r), pick(SKIN, r)],
      next: () => next(y, h),
    });
    // out through the door, one after the other
    give(h.b, { inside: true, time: 0.5 + i * 1.6 + r() });
    h.b.inside = true;
    staffed(f.s, i, h.b);
    y.hands.push(h);
  }
  return y;
}
/** Those at work now. A place that was moved or changed begins anew. */
export function keepTrades(): Being[] {
  const old = new Map(yards.map((y) => [y.f.s, y]));
  yards = st.fun
    .filter((f) => isWork(f) && TRADES[f.k ?? 0])
    .map((f) => {
      const sig = [...formOf(f), groundUnder(f), ownCrews()].join(),
        was = old.get(f.s);
      if (was?.sig !== sig) return found(f, sig);
      was.f = f;
      for (const [id, h] of was.helpers) if (h.b.leaving) was.helpers.delete(id);
      return was;
    });
  // the carts of one that is not there any more
  for (const k of rolling) if (!yards.some((y) => k.startsWith(y.f.s + ':'))) rolling.delete(k);
  return yards.flatMap((y) => [...y.props, ...y.hands.map((h) => h.b)]);
}
export function stepTrades(dt: number) {
  clock += dt;
  for (const y of yards) {
    stir(y.f, y.props, dt);
    if (y.f.k === THEATRE) stepPlay(y, dt);
    const b = y.props[0];
    if (!b) continue;
    // a beacon is lit when it is dark
    if (y.f.k === LOOKOUT) b.inside = run.light !== 2;
    // the sail is let out to dry now and then
    if (y.f.k === HARBOUR)
      b.step = mix(b.step, Math.sin(run.time * 0.045 + y.f.s) > 0 && !run.rain ? 1 : 0.1, dt * 0.35);
    if (y.f.k === BOATYARD)
      y.props.forEach((hull, i) => {
        const off = y.off[i]!;
        hull.step = y.done[i]!;
        hull.inside = off >= 0 && clock - off > LAUNCH;
        if (off < 0 || clock - off <= LAUNCH + 3) return;
        // and then a new keel is laid
        y.off[i] = -1;
        y.done[i] = 0.05;
        const c = HULLS[count++ % HULLS.length]!;
        hull.tints = [c, c, c];
      });
  }
}
export function forgetTrades() {
  rolling.clear();
  forgetPlays();
  yards = [];
}
/** Where in the village somebody has to stand in all these jobs, for a test to see that it can be reached */
export const stands = (f: Fun): Pt[] =>
  cellsOf(f).flatMap(([u, v]) =>
    jobsOf(f).flatMap((j) =>
      (j.g ?? 0) > gradeOf(f)
        ? []
        : j.steps.flatMap((s) => (s.at && s.high === undefined ? [from(f, s.at[0] + u, s.at[1] + v)] : [])),
    ),
  );
