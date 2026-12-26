import { from } from '../core/fun';
import { groundAt } from '../core/grid';
import {
  APIARY,
  CARTER,
  CELLAR,
  CLAYPIT,
  COOPER,
  CREAMERY,
  DAIRYING,
  DIGGINGS,
  FILING,
  FIREHOUSE,
  HAULAGE,
  HOPS,
  LAUNDRY,
  MAILS,
  MALTHOUSE,
  MALTING,
  MEADOW,
  MILLHALL,
  PLANKS,
  POLES,
  POST,
  SAWMILL,
  SHAFTS,
  STAVES,
  TOWNHALL,
  COUNCIL,
  TREAD,
  VINES,
  VINEYARD,
  WASHHOUSE,
  WATCH,
  WINERY,
  cartsIn,
  clayIn,
  cooperIn,
  dairyIn,
  fireIn,
  hallIn,
  hivesIn,
  hopsIn,
  maltIn,
  postIn,
  sawIn,
  vinesIn,
  washIn,
  wineIn,
} from '../core/holdings';
import { clamp } from '../core/math';
import { sizeIn } from '../core/size';
import type { Fun, Pt } from '../core/types';
import { run } from '../state';
import type { Being, Look, Pose } from './being';
import { berth, rolling } from './porters';
import { act, bring, fetch, into, job, type Job, type P3 } from './jobs';

/** What those in core/holdings do all day, and what moves there without them. A part of life/trades. */

/** Some of many, spread over them all */
export const some = <T>(l: T[], n: number): T[] => l.filter((_, i) => i % Math.max(1, Math.ceil(l.length / n)) === 0);
/** Up something, a while there and down again */
const up = (foot: P3, top: P3, face: Pt, what: Parameters<typeof act>[0], time: number, much = 1): Job =>
  job(
    [
      { at: [foot[0], foot[2]], face, time: 0.3 },
      { climb: [foot, top], face, time: 1 + top[1] * 1.6 },
      act(what, [top[0], top[2]], face, time, undefined, { high: top[1] }),
      { climb: [top, foot], face, time: 1 + top[1] * 1.6 },
    ],
    much,
  );
/** At a row of things in a yard, from the front of it */
export const at = ([u, v]: Pt, by = 0.7): [Pt, Pt] => [
  [u, v + by],
  [u, v],
];

/** How high whoever ties hops stands, and whoever treads grapes */
export const RUNG = 1.5,
  TUB = 0.45,
  /** the balcony of the town hall, and the top of the tower of the fire station */
  BALCONY = 2.75,
  LOOK = 5.2;

export const JOBS_IN: Record<number, (f: Fun) => Job[]> = {
  [HOPS](f) {
    const { hut, poles, ladders } = hopsIn(...sizeIn(POLES, f));
    return [
      job(bring('sack', [hut[0] + 0.9, hut[1] + 1.6], [hut[0] + 0.9, hut[1] + 1])),
      ...some(poles, 8).map(([u, v]) =>
        job([act('pick', [u + 0.7, v], [u, v], 11, 'basket'), { inside: true, time: 5, kit: 'basket' }]),
      ),
      ...some(poles.slice(2), 4).map(([u, v]) => job([act('work', [u + 0.7, v], [u, v], 9, 'hoe')], 0.7)),
      ...ladders.map(([u, v]) => up([u + 0.8, 0, v], [u + 0.4, RUNG, v], [u, v], 'pick', 10)),
    ];
  },
  [MALTHOUSE](f) {
    const { main, kiln, front, mats } = maltIn(...sizeIn(MALTING, f));
    return [
      job(bring('sack', [main.u + 1.4, front + 0.6], [main.u + 1.4, front]), 1.5),
      job(fetch('sack', [main.u - 1.3, front + 0.6], [main.u - 1.3, front]), 1.5),
      // the sack under the gable goes up
      job([act('haul', [main.u + main.w * 0.32, front + 0.75], [main.u + main.w * 0.32, front], 12)], 2),
      job([act('scoop', [kiln[0], front + 0.3], [kiln[0], front - 1], 7, 'shovel')], 1.5),
      ...some(mats, 8).flatMap(([u, v]) => [
        job([act('work', [u - 0.4, v + 0.75], [u, v], 11, 'hoe')]),
        job([act('sow', [u + 0.5, v + 0.75], [u, v], 6)], 0.4),
      ]),
    ];
  },
  [APIARY](f) {
    const { front, hives } = hivesIn(...sizeIn(MEADOW, f));
    return [
      job([into(12)]),
      job([act('scrub', [1, front + 0.6], [1, front], 8, 'brush')]),
      ...some(hives, 9).map((p, i) =>
        job([
          act('water', ...at(p, 0.65), 4, 'can'),
          act('work', ...at(p, 0.65), 9),
          ...(i % 2 ? [{ inside: true, time: 6, kit: 'bucket' as const }] : []),
        ]),
      ),
    ];
  },
  [VINEYARD](f) {
    const { hut, rows } = vinesIn(...sizeIn(VINES, f));
    return [
      job(fetch('basket', [hut[0] + 0.9, hut[1] + 1.6], [hut[0] + 0.9, hut[1] + 1])),
      ...some(rows, 8).flatMap((o, i) => {
        const [a, b] = [o.from + (o.to - o.from) * 0.3, o.from + (o.to - o.from) * 0.7];
        return [
          job([act('pick', ...at([a, o.v], 0.65), 9, 'basket'), act('pick', ...at([b, o.v], 0.65), 9, 'basket')], 1.5),
          job([act(i % 2 ? 'weed' : 'craft', ...at([b, o.v], 0.65), 10, i % 2 ? undefined : 'sickle')], 0.5),
        ];
      }),
    ];
  },
  [WINERY](f) {
    const { v, bays, casks, front } = wineIn(...sizeIn(CELLAR, f));
    return [
      ...bays.flatMap(({ u, press }) =>
        press
          ? [
              // round goes the screw
              job([act('haul', [u + 0.95, v + 0.5], [u, v], 13)], 1.5),
              job([act('scoop', [u - 0.4, v + 0.95], [u, v], 3, 'bucket'), { inside: true, time: 6, kit: 'bucket' }]),
            ]
          : [
              up([u, 0, v + 1.1], [u - 0.12, TUB, v + 0.1], [u, v + 6], 'dance', 16, 2),
              job([act('throw', [u - 0.75, v + 0.95], [u, v], 5, 'basket')]),
            ],
      ),
      job([act('sweep', [1.4, front + 0.7], [2.4, front + 0.6], 8, 'broom')]),
      ...some(casks, 5).map((p) => job([act('scrub', ...at(p), 9, 'brush')], 0.7)),
    ];
  },
  [CREAMERY](f) {
    const { at: h, front, cells } = dairyIn(...sizeIn(DAIRYING, f));
    return [
      // up and down in the churn
      job([act('haul', [h[0] + 1.7, front + 1.15], [h[0] + 1.7, front + 0.5], 14)], 2),
      job(fetch('bucket', [h[0] - 1.4, front + 0.75], [h[0] - 1.4, front]), 1.5),
      job([act('sweep', [h[0] - 0.6, front + 1], [h[0] + 0.5, front + 0.9], 7, 'broom')]),
      ...some(cells, 7).map((p, i) =>
        job([act(i % 2 ? 'scrub' : 'pick', ...at(p), 9, i % 2 ? 'brush' : 'basket')], 0.8),
      ),
    ];
  },
  [CLAYPIT](f) {
    const { foot, digs, mill, racks, heaps } = clayIn(...sizeIn(DIGGINGS, f));
    return [
      ...some(digs, 6).map((u, i) =>
        job(
          i % 2
            ? [act('chop', [u, foot + 0.55], [u, foot - 1], 11, 'pick')]
            : [
                act('scoop', [u, foot + 0.55], [u, foot - 1], 9, 'shovel'),
                { at: [mill[0], mill[1] - 2.25], face: mill, time: 0.6, kit: 'barrow' },
                act('pick', [mill[0], mill[1] - 2.25], mill, 2),
              ],
          1.5,
        ),
      ),
      ...some(heaps, 3).map(([u, v]) => job([act('scoop', [u, v + 0.95], [u, v], 8, 'shovel')], 0.8)),
      ...some(racks, 6).map((p) => job([act('craft', ...at(p), 11)])),
      job(bring('basket', ...at(racks[0]!))),
    ];
  },
  [COOPER](f) {
    const { at: h, front, cells } = cooperIn(...sizeIn(STAVES, f));
    return [
      job(bring('timber', [h[0] - 1.2, front + 0.7], [h[0] - 1.2, front])),
      job([act('sweep', [h[0] + 0.8, front + 0.8], [h[0] + 1.6, front + 0.7], 7, 'broom')], 0.7),
      ...some(cells, 8).map((p, i) =>
        job([act(i % 3 === 2 ? 'scrub' : 'craft', ...at(p), 11, i % 3 === 2 ? 'brush' : 'hammer')], 1.5),
      ),
    ];
  },
  [SAWMILL](f) {
    const { at: h, cells } = sawIn(...sizeIn(PLANKS, f)),
      mid = h[0] - MILLHALL[0] / 2 + FILING + (MILLHALL[0] - FILING) / 2;
    return [
      // two at the saw, one on each side
      job([act('saw', [mid - 0.6, h[1] + 0.8], [mid - 0.6, h[1]], 14)], 3),
      job([act('saw', [mid + 0.6, h[1] - 0.8], [mid + 0.6, h[1]], 14)], 3),
      job([act('haul', [mid + 1.9, h[1] + 0.75], [mid + 1.4, h[1]], 9)], 1.5),
      ...some(cells, 7).map((p, i) =>
        job(
          i % 2
            ? [act('chop', ...at(p), 9, 'axe')]
            : [act('scoop', [mid + 1.2, h[1] + 0.85], [mid + 1.2, h[1]], 2), act('pick', ...at(p), 3, 'timber')],
        ),
      ),
    ];
  },
  [TOWNHALL](f) {
    const { front, benches } = hallIn(...sizeIn(COUNCIL, f));
    return [
      job([into(22)], 1.5),
      // a word to everybody from the balcony
      job(
        [
          into(4),
          act('read', [0, front + 1.5], [0, front + 9], 7, 'book', { high: BALCONY }),
          act('wave', [0, front + 1.5], [0, front + 9], 5, undefined, { high: BALCONY }),
          into(4),
        ],
        1.5,
        [0],
      ),
      job([act('stand', [-1.6, front + 0.7], [-1.6, front + 6], 16)]),
      job([act('sweep', [1.5, front + 1.6], [0.4, front + 1.7], 9, 'broom')], 1, [1, 2, 3, 4]),
      ...some(benches, 3).map(([u, v]) => job([act('sweep', [u, v + 0.8], [u, v], 6, 'broom')], 0.5, [1, 2, 3, 4])),
    ];
  },
  [POST](f) {
    const { at: h, front, cells } = postIn(...sizeIn(MAILS, f));
    return [
      job([into(10)], 1.5),
      job(bring('bag', [h[0] + 1.6, front + 0.7], [h[0] + 1.6, front])),
      ...some(cells, 6).map((p, i) =>
        job([
          act(i % 2 ? 'pick' : 'sow', ...at(p), 7, i % 2 ? 'bag' : undefined),
          ...(i % 2 ? [{ inside: true, time: 6, kit: 'bag' as const }] : []),
        ]),
      ),
    ];
  },
  [FIREHOUSE](f) {
    const { tower, bays, stand, front, drill } = fireIn(...sizeIn(WATCH, f));
    return [
      // two at the pump of each engine
      ...bays.flatMap((u) =>
        [-1, 1].map((e) => job([act('haul', [u + e * 0.95, stand], [u, stand], 12)], 3 / bays.length)),
      ),
      job([act('scrub', [bays[0]!, stand + 0.9], [bays[0]!, stand], 9, 'brush')]),
      ...some(drill, 6).map((p, i) =>
        job(
          i % 2
            ? [act('scoop', ...at(p), 2, 'bucket'), act('throw', ...at(p), 3, 'bucket')]
            : [act('chop', ...at(p), 7, 'axe')],
        ),
      ),
      // somebody is awake in the tower all night
      job(
        [
          { at: [tower[0], tower[1] + 1.55], face: tower, time: 0.3 },
          {
            climb: [
              [tower[0], 0, tower[1] + 1.55],
              [tower[0], LOOK, tower[1] + 0.95],
            ],
            face: tower,
            time: 8,
          },
          act('stand', [tower[0], tower[1] + 0.5], [tower[0] + 5, tower[1] + 9], 18, undefined, { high: LOOK }),
          act('stand', [tower[0], tower[1] + 0.5], [tower[0] - 9, tower[1] + 3], 18, undefined, { high: LOOK }),
          {
            climb: [
              [tower[0], LOOK, tower[1] + 0.95],
              [tower[0], 0, tower[1] + 1.55],
            ],
            face: tower,
            time: 8,
          },
        ],
        1.5,
        undefined,
        true,
      ),
      job([act('stand', [bays[bays.length - 1]! + 1, front + 0.6], [0, front + 9], 14)], 0.7, undefined, true),
    ];
  },
  [WASHHOUSE](f) {
    const { boiler, pool, mid, lines } = washIn(...sizeIn(LAUNDRY, f));
    return [
      job([into(9)]),
      job(
        [
          act('scoop', [pool.u - pool.w / 2 - 0.45, mid + 0.3], [pool.u, mid], 3, 'bucket'),
          { inside: true, time: 7, kit: 'bucket' },
        ],
        1.5,
      ),
      job([act('chop', [boiler.u - 0.6, boiler.v + 2.4], [boiler.u - 0.9, boiler.v + 3], 6, 'axe')], 0.7),
      ...lines.map(([u, v]) =>
        job(
          [
            act('pick', [u - 0.6, v + 0.5], [u - 0.6, v], 6, 'basket'),
            act('work', [u + 0.6, v + 0.5], [u + 0.6, v], 6),
          ],
          4 / lines.length,
        ),
      ),
    ];
  },
  [CARTER](f) {
    const { stable, front, bays, trough, cells } = cartsIn(...sizeIn(HAULAGE, f));
    return [
      job(fetch('bucket', [trough[0], trough[1] + 0.6], trough), 1.5),
      job(bring('sack', [stable.u + 1.3, front + 0.6], [stable.u + 1.3, front])),
      job([into(12)]),
      job([act('sweep', [stable.u + 0.7, front + 1.4], [stable.u, front + 1], 8, 'broom')]),
      // the horses are brushed, and the wheels are looked at
      ...bays.map((u, i) =>
        job([
          act(i % 2 ? 'craft' : 'scrub', [u - 0.8, front + 0.35], [u, front - 0.6], 10, i % 2 ? 'hammer' : 'brush'),
        ]),
      ),
      ...some(cells, 5).map((p, i) =>
        job([act(i % 2 ? 'scoop' : 'pick', ...at(p), 8, i % 2 ? 'shovel' : 'sack')], 0.7),
      ),
    ];
  },
};
/** Where the horse in front of one of the carts of a carter stands, and whoever is to drive it gets up */
export function bayOf(f: Fun, n: number): { horse: Pt; by: Pt } | null {
  const { bays, axle, front } = cartsIn(...sizeIn(HAULAGE, f)),
    u = bays[n];
  return u === undefined ? null : { horse: [u, axle + SHAFTS], by: [u + 0.8, front + 0.35] };
}
export interface Looks {
  dress: Look[];
  coat?: string;
}
export const LOOKS: Record<number, Looks> = {
  [HOPS]: { dress: ['hat', 'dress', 'cap'] },
  [MALTHOUSE]: { dress: ['cap', 'smith', 'dress'], coat: '#d8c08c' },
  [APIARY]: { dress: ['hat', 'hat', 'dress'], coat: '#f1e7cf' },
  [VINEYARD]: { dress: ['hat', 'dress', 'hat'], coat: '#8a5a72' },
  [WINERY]: { dress: ['smith', 'dress', 'cap', 'dress'], coat: '#8c4a5c' },
  [CREAMERY]: { dress: ['dress', 'cap', 'dress'], coat: '#eef0ea' },
  [CLAYPIT]: { dress: ['cap', 'smith', 'hat'], coat: '#b5794f' },
  [COOPER]: { dress: ['smith', 'cap', 'smith'] },
  [SAWMILL]: { dress: ['smith', 'cap', 'hat'], coat: '#a8674a' },
  [TOWNHALL]: { dress: ['merchant', 'dress', 'cap'] },
  [POST]: { dress: ['cap', 'dress', 'cap'], coat: '#3f6f9e' },
  [FIREHOUSE]: { dress: ['guard', 'smith', 'cap', 'smith'], coat: '#b5432f' },
  [WASHHOUSE]: { dress: ['dress', 'dress', 'cap'], coat: '#a9c3cc' },
  [CARTER]: { dress: ['hat', 'cap', 'hat', 'dress'], coat: '#5b7a8a' },
};

type Thing = (look: Look, x: number, z: number, a: number, pose: Pose, tint?: string, size?: number) => Being;
/** How far along the log is that goes through the saw: slowly forward and quickly back */
const feed = (t: number) => {
  const k = (t / 14) % 1;
  return k < 0.85 ? k / 0.85 : (1 - k) / 0.15;
};
/** What moves there by itself */
export function scenery(f: Fun, thing: Thing): Being[] {
  const y = groundAt(f.x, f.z);
  if (f.k === APIARY) {
    // bees go around their hives, and stay at home in the snow and in the dark
    const { hives } = hivesIn(...sizeIn(MEADOW, f));
    return some(hives, 8).flatMap(([u, v], i) =>
      [0, 1].map((n) => {
        const [x, z] = from(f, u, v),
          b = thing(
            'moth',
            x,
            z,
            0,
            () => {
              const t = run.time * (0.9 + n * 0.35) + i * 1.9 + n * 3,
                q = 0.45 + 0.35 * Math.sin(t * 0.37);
              return {
                x: x + Math.sin(t) * q,
                y: y + 1 + 0.35 * Math.sin(t * 1.7 + n),
                z: z + Math.cos(t * 1.3) * q,
                a: t + Math.PI / 2,
              };
            },
            n ? '#e8b23c' : '#f0c95a',
            0.55,
          );
        return b;
      }),
    );
  }
  if (f.k === CLAYPIT) {
    const { mill } = clayIn(...sizeIn(DIGGINGS, f)),
      [x, z] = from(f, ...mill);
    const h: Being = thing('horse', x, z, 0, () => {
      // so far around as it has walked
      const a = h.step / 7 / TREAD;
      return { x: x + Math.sin(a) * TREAD, y, z: z + Math.cos(a) * TREAD, a: a + Math.PI / 2 };
    });
    return [h];
  }
  if (f.k === SAWMILL) {
    const { at: p } = sawIn(...sizeIn(PLANKS, f)),
      mid = p[0] - MILLHALL[0] / 2 + FILING + (MILLHALL[0] - FILING) / 2;
    const log: Being = thing(
      'logs',
      ...from(f, mid, p[1]),
      f.a + Math.PI / 2,
      () => {
        const [x, z] = from(f, mid - 0.3 + 1.2 * feed(log.step), p[1]);
        return { x, y: y + 0.12, z, a: f.a + Math.PI / 2 };
      },
      '#b98a5c',
    );
    return [log];
  }
  if (f.k === FIREHOUSE) {
    const { drill } = fireIn(...sizeIn(WATCH, f)),
      spot = drill[drill.length - 1];
    if (!spot) return [];
    const [x, z] = from(f, ...spot);
    return [thing('blaze', x, z, f.a, () => ({ x, y: y + 0.55, z }), '#fff', 0.7)];
  }
  if (f.k === CARTER) {
    // a cart and a horse for each, as long as they are at home
    const { bays, axle } = cartsIn(...sizeIn(HAULAGE, f));
    return bays.flatMap((u) =>
      [
        ['cart', axle] as const,
        // the one that is out begins just where this one stood
        ['horse', axle + SHAFTS] as const,
      ].map(([look, v]) => {
        const [x, z] = from(f, u, v);
        return Object.assign(
          thing(look, x, z, f.a, () => ({ x, y, z, a: f.a })),
          look === 'horse' && { act: 'eat' },
        );
      }),
    );
  }
  if (f.k === POST) {
    // the cart that takes it all away stands ready
    const { cells } = postIn(...sizeIn(MAILS, f)),
      [x, z] = from(f, ...cells[0]!),
      still: Pose = () => ({ x, y, z, a: f.a + Math.PI / 2 });
    return [thing('cart', x, z, f.a + Math.PI / 2, still), thing('sacks', x, z, f.a + Math.PI / 2, still, '#d8c39a')];
  }
  return [];
}
/** Somebody works there right now, or not */
export function stir(f: Fun, l: Being[], dt: number) {
  const fair = !run.rain && run.light !== 2;
  for (const [i, b] of l.entries()) {
    // at night and in the rain the horses are in the stable
    if (f.k === CARTER) b.inside = rolling.has(berth(f.s, i >> 1)) || (i % 2 > 0 && !fair);
    if (f.k === APIARY) {
      b.inside = !fair || run.winter;
      b.step += dt * 9;
    }
    if (f.k === CLAYPIT) {
      b.v = fair ? 0.7 : 0;
      b.step += b.v * dt * 7;
    }
    if (f.k === SAWMILL && fair) b.step += dt;
    // lit to be put out again
    if (f.k === FIREHOUSE) b.inside = !fair || clamp(Math.sin(run.time * 0.11 + f.s), 0, 1) === 0;
  }
}
