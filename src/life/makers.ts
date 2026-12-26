import {
  BLOWING,
  BOARDS,
  BOOT,
  CANDLE,
  CHANDLER,
  COBBLING,
  CONE,
  DIPPING,
  GLASSWORKS,
  LEANTO,
  LEG,
  PLAYHOUSE,
  SALES,
  SEWING,
  SHOEMAKER,
  TAILOR,
  TANNERY,
  TANNING,
  THEATRE,
  bootIn,
  glassIn,
  sewIn,
  tanIn,
  theatreIn,
  waxIn,
} from '../core/makers';
import { sizeIn } from '../core/size';
import type { Fun, Pt } from '../core/types';
import type { Act, Kit } from './being';
import { act, bring, fetch, into, job, type Job, type Step } from './jobs';
import { at, some, type Looks } from './holdings';

/** Where the flame of the great candle is, and how high up */
export const WICK = 4.45,
  wickOf = (f: Fun): Pt => {
    const [u, v] = waxIn(...sizeIn(DIPPING, f)).at;
    return [u + CANDLE.u, v];
  };
/** What those in core/makers do all day. A part of life/trades, like life/holdings. */
export const JOBS_AT: Record<number, (f: Fun) => Job[]> = {
  [TANNERY](f) {
    const { at: h, front, pits, frames } = tanIn(...sizeIn(TANNING, f));
    return [
      job(bring('sack', [h[0] - 0.9, front + 0.7], [h[0] - 0.9, front])),
      ...some(pits, 9).map((p, i) => {
        // from the one side of the pit or the other
        const by: Pt = [p[0], p[1] + (i % 2 ? 1.12 : -1.12)];
        return job(
          i % 3 === 1
            ? [act('scoop', by, p, 3, 'bucket'), act('pick', by, p, 4), act('throw', by, p, 3, 'bucket')]
            : [act('work', by, p, 12, i % 3 ? 'pole' : 'hoe')],
          1.5,
        );
      }),
      ...some(frames, 6).map((p, i) => job([act(i % 2 ? 'work' : 'scrub', ...at(p), 11, i % 2 ? undefined : 'brush')])),
    ];
  },
  [SHOEMAKER](f) {
    const { at: h, front, cells } = bootIn(...sizeIn(COBBLING, f)),
      door = h[0] + LEG.u;
    return [
      job([into(12)]),
      job(fetch('sack', [door + 1.1, front + 0.7], [door + 1.1, front])),
      // boots as large as these have to be polished too
      job([act('scrub', [h[0] + BOOT[0] / 2 - 0.9, front + 0.5], [h[0] + BOOT[0] / 2 - 0.9, h[1]], 10, 'brush')], 1.5),
      job([act('sweep', [door - 0.6, front + 1], [door + 0.4, front + 0.9], 7, 'broom')], 0.6),
      ...some(cells, 8).map((p, i) =>
        job(
          [act(i % 3 === 2 ? 'craft' : i % 3 ? 'scrub' : 'pick', ...at(p), 10, i % 3 === 1 ? 'brush' : undefined)],
          1.3,
        ),
      ),
    ];
  },
  [TAILOR](f) {
    const { at: h, front, cells } = sewIn(...sizeIn(SEWING, f));
    return [
      job([into(12)]),
      job(bring('basket', [h[0] + 1.3, front + 0.7], [h[0] + 1.3, front])),
      job([
        act('stand', [h[0] - 1.4, front + 1.1], [h[0] - 1.4, front], 6),
        act('work', [h[0] - 1.4, front + 0.9], [h[0] - 1.4, front], 5),
      ]),
      ...some(cells, 8).map((p, i) =>
        job(
          i % 3 === 2
            ? [act('beat', ...at(p), 8, 'beater')]
            : [act('work', ...at(p), 9), { at: [p[0] + 0.5, p[1] + 0.8], face: p, act: 'pick', time: 4 }],
          1.3,
        ),
      ),
    ];
  },
  [CHANDLER](f) {
    const { at: h, front, cells } = waxIn(...sizeIn(DIPPING, f)),
      pot: Pt = [h[0] + CANDLE.u - 0.2, front + 0.55];
    return [
      job(bring('basket', [h[0] + LEANTO.u + 0.8, front + 0.7], [h[0] + LEANTO.u + 0.8, front])),
      // up and down in the wax, and a little thicker each time
      job([act('haul', [pot[0], pot[1] + 0.8], pot, 13, 'stick')], 2.5),
      job([act('chop', [pot[0] + 0.95, pot[1] + 0.4], [pot[0] + 1, front], 5, 'axe')], 0.5),
      ...some(cells, 8).map((p, i) =>
        job([act('haul', [pot[0], pot[1] + 0.8], pot, 4, 'stick'), act(i % 2 ? 'pick' : 'work', ...at(p), 7, 'stick')]),
      ),
    ];
  },
  [GLASSWORKS](f) {
    const { at: h, front, cells } = glassIn(...sizeIn(BLOWING, f)),
      x = h[0] + CONE.u,
      mouth: Pt = [x, h[1] + CONE.r],
      by: Pt = [x, mouth[1] + 0.85],
      side: Pt = [x + 1.2, mouth[1] + 1.2];
    return [
      // into the fire, blown out in the open, and into the fire again
      job(
        [
          act('work', by, mouth, 6, 'pole'),
          act('fish', side, [side[0] + 1, side[1] + 3], 7, 'pole'),
          act('work', by, mouth, 5, 'pole'),
        ],
        3,
      ),
      job([act('scoop', [x - 0.8, mouth[1] + 0.8], mouth, 8, 'shovel')], 1.3),
      job(bring('basket', [h[0] + SALES.u + 1.1, front + 0.7], [h[0] + SALES.u + 1.1, front])),
      ...some(cells, 8).map((p, i) =>
        job(
          i % 4 === 3
            ? [act('scoop', ...at(p), 6, 'shovel')]
            : [act(i % 2 ? 'scrub' : 'pick', ...at(p), 8, i % 2 ? 'brush' : 'basket')],
        ),
      ),
    ];
  },
  [THEATRE](f) {
    const { deck, inner, lip, benches, seats, gate } = theatreIn(...sizeIn(PLAYHOUSE, f)),
      // where on the boards, as a share of how wide they are
      on = (k: number, v = 0.25): Pt => [(k * deck.w) / 2, deck.v + v],
      up = (a: Act, k: number, time: number, kit?: Kit, to?: Pt): Step => {
        const p = on(k);
        return act(a, p, to ?? [p[0] * 0.5, lip + 6], time, kit, { high: BOARDS });
      },
      /** out from behind the curtain, what they are there for, and a bow */
      scene = (steps: Step[], k: number, who: number[], much = 3): Job =>
        job([into(4), ...steps, up('bow', k, 3), into(5)], much, who);
    return [
      // a word to everybody, with the skull or the letter in the hand
      scene([up('read', -0.3, 9, 'book'), up('wave', -0.3, 4)], -0.3, [0, 3]),
      scene([up('duel', -0.35, 13, 'sword', on(0.4))], -0.35, [0]),
      scene([up('duel', 0.35, 13, 'sword', on(-0.4))], 0.35, [1]),
      scene([up('strum', 0.65, 16)], 0.65, [1, 4]),
      scene([up('dance', 0, 13)], 0, [2, 5]),
      scene([up('juggle', 0.1, 11), up('cheer', 0.1, 3)], 0.1, [2, 3]),
      // and somebody has to see to the house
      job(
        [
          act('sweep', [0, lip + 1.2], [0, lip], 8, 'broom'),
          act('sweep', [0, gate - 1.1], [1, gate - 1.1], 7, 'broom'),
        ],
        0.6,
      ),
      job(
        [act('stand', [0.9, gate - 0.2], [0.9, gate + 5], 12), act('wave', [0.9, gate - 0.2], [0.9, gate + 5], 4)],
        0.8,
      ),
      job([act('light', [-inner + 1.3, lip + 0.5], [-inner + 1.8, lip - 0.4], 5, 'stick')], 0.5),
      ...some(benches, 4).map(([u, v]) => job([act('scrub', [u, v - 0.6], [u, v], 6, 'brush')], 0.3)),
      ...some(seats, 4).map(({ at, by }) => job([act('scrub', by, at, 6, 'brush')], 0.3)),
    ];
  },
};
export const WEARS: Record<number, Looks> = {
  [TANNERY]: { dress: ['smith', 'cap', 'smith', 'hat'], coat: '#a5683c' },
  [SHOEMAKER]: { dress: ['smith', 'cap', 'dress'], coat: '#5f7d56' },
  [TAILOR]: { dress: ['dress', 'merchant', 'dress'], coat: '#a8577c' },
  [CHANDLER]: { dress: ['smith', 'dress', 'cap'], coat: '#e3c27a' },
  [GLASSWORKS]: { dress: ['smith', 'cap', 'smith', 'dress'], coat: '#3f7f86' },
  [THEATRE]: { dress: ['knight', 'bard', 'dress', 'merchant', 'bard', 'bride'] },
};
