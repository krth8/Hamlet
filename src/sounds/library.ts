import { APIARY, FOUNTAIN, WASHHOUSE, WATERMILL, WINDMILL } from '../core/trades';
import { H, W, samp } from '../core/grid';
import { clamp } from '../core/math';
import { falls } from '../core/terrain';
import { isPub, PUB } from '../core/uses';
import { st } from '../core/village';
import type { Act, Being, Kit, Look } from '../life/being';
import { turning } from '../life/leisure';
import { busy } from '../life/routine';
import { shade } from '../world/nature';
import { onRopes } from '../world/roads';
import type { Ear, Heard, Spot } from './ear';
import { BLOWS, click, cry, hush, tone, type Throat } from './voice';

/** Everyone there is, and how fast each has moved since the last time, as those on wheels have no speed of their own */
export interface Scene {
  ear: Ear;
  beings: readonly Being[];
  speed(b: Being): number;
}
/** What part of the village it belongs to, for the levels in `EARS` */
export type Part = 'nature' | 'animals' | 'people' | 'work';
export interface Sound {
  part: Part;
  /** how far it is heard along the ground and from above, in metres: see `from` */
  reach: number;
  carry: number;
  /** where it comes from just now */
  at(s: Scene): Iterable<Spot>;
  /** how strong it is against the others, as it was measured */
  even?: number;
  /** any of those that are heard, and not the nearest each time */
  any?: boolean;
  /** seconds until it comes again, where that is not what `play` says */
  every?: () => number;
  /** one time, `at` seconds into the life of the page. May give the seconds until the next. */
  play(loud: number, pan: number, at: number, ear: Ear): number | void;
}
const r = Math.random,
  one = <A>(l: readonly A[]) => l[Math.floor(r() * l.length)]!,
  much = (from: number, more: number) => () => from + r() * more;
/** Those who are busy with something, out in the open */
const seen = (b: Being) => !b.inside && b.here > 0.9,
  busyAt = (...acts: Act[]) => doing((b) => acts.includes(b.act)),
  doing =
    (good: (b: Being) => boolean) =>
    ({ beings }: Scene) =>
      beings.filter((b) => good(b) && !b.route.length && seen(b)),
  withKit =
    (act: Act, ...kits: (Kit | undefined)[]) =>
    (s: Scene) =>
      doing((b) => b.act === act && kits.includes(b.kit))(s),
  kinds =
    (...looks: Look[]) =>
    ({ beings }: Scene) =>
      beings.filter((b) => looks.includes(b.look) && seen(b)),
  moving =
    (least: number, ...looks: Look[]) =>
    (s: Scene) =>
      kinds(...looks)(s).filter((b) => s.speed(b) > least),
  places =
    (...k: number[]) =>
    () =>
      st.fun.filter((f) => k.includes(f.k ?? 0));
const FOLK: ReadonlySet<Look> = new Set([
    'guard',
    'cap',
    'dress',
    'hat',
    'merchant',
    'smith',
    'priest',
    'bride',
    'groom',
    'sweep',
    'child',
    'archer',
    'bard',
    'knight',
  ]),
  YOUNG: ReadonlySet<Look> = new Set(['child', 'tot']);

/** Where water lies by itself, close to where one listens */
export function shores(e: Ear): Spot[] {
  const out: Spot[] = [];
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const x = e.x + i * 5,
        z = e.z + j * 5;
      if (samp(W, x, z) > samp(H, x, z) + 0.12) out.push({ x, z });
    }
  return out;
}
/** Frogs want the water, a warm night and no rain */
const croaking = ({ ear }: Scene) =>
    ear.light === 2 && !ear.winter && !ear.autumn && (ear.rain ?? 0) < 0.3 ? shores(ear) : [],
  /** Birds that belong to the woods are only heard where there are any */
  woods = (e: Ear) => (e.light === 2 ? [] : aside(e, 18).filter((o) => shade(o.x, o.z) > 0.25)),
  aside = (e: Ear, far: number): Spot[] =>
    Array.from({ length: 8 }, (_, i) => ({ x: e.x + Math.cos(i * 0.785) * far, z: e.z + Math.sin(i * 0.785) * far }));

/** What a mouth is like for each animal, and a line that is a little different each time */
const SHEEP = (young: number): Throat => {
    const f = (205 + r() * 70) * young;
    return {
      pitch: [f, f * 1.12, f * 1.05, f * 0.86],
      mouth: [
        [720, 4, 1],
        [1500, 5, 0.6],
        [2600, 5, 0.25],
      ],
      long: 0.55 + r() * 0.45,
      shake: [7.5 + r() * 2, 0.75],
    };
  },
  COW = (): Throat => {
    const f = 88 + r() * 26;
    return {
      pitch: [f * 0.86, f, f * 1.22, f * 1.18, f * 0.8],
      mouth: [
        [260, 2.2, 1],
        [620, 3.5, 0.55],
        [1300, 5, 0.12],
      ],
      long: 1.3 + r() * 0.7,
      rise: 0.3,
    };
  },
  /** what is said is only the tune of talking: a throat, and vowels that change */
  VOWELS: readonly (readonly [number, number])[] = [
    [700, 1150],
    [480, 1850],
    [330, 2150],
    [450, 850],
    [350, 720],
  ];
/** A few words from somebody. No language, only how it goes up and down. */
function words(loud: number, pan: number, at: number, high: number, n: number) {
  const f = high * (0.88 + r() * 0.3),
    asks = r() < 0.3;
  let t = at;
  for (let i = 0; i < n; i++) {
    const [a, b] = one(VOWELS),
      long = 0.09 + r() * 0.09,
      k = 1 + Math.sin(i * 1.7) * 0.09 - (i / n) * 0.12 + (asks && i === n - 1 ? 0.35 : 0);
    cry(
      {
        pitch: [f * k, f * k * (0.95 + r() * 0.12)],
        mouth: [
          [a, 5, 1],
          [b, 7, 0.4],
        ],
        long,
        rise: 0.25,
      },
      loud * (0.7 + r() * 0.3),
      pan,
      t,
    );
    t += long + 0.015 + (r() < 0.18 ? 0.12 : 0);
  }
}
function laugh(loud: number, pan: number, at: number, high: number) {
  const f = high * (0.95 + r() * 0.35),
    n = 3 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++)
    cry(
      {
        pitch: [f * (1.15 - i * 0.05), f * (0.95 - i * 0.05)],
        mouth: [
          [900, 3.5, 1],
          [1700, 5, 0.5],
        ],
        long: 0.095,
        rise: 0.2,
      },
      loud * (1 - i * 0.1),
      pan,
      at + i * (0.135 + r() * 0.01),
    );
}
/** A slow old tune in no hurry, made up as it goes: D dorian, mostly by step */
const SCALE = [146.8, 164.8, 174.6, 196, 220, 246.9, 261.6, 293.7, 329.6, 349.2, 392, 440];
let note = 4,
  beat = 0,
  /** where the barrel organ of the carousel has come to */
  crank = 0;
/** They dance to it: a drum goes with the lute. Set each time one listens. */
export const band = { drum: false };
/** An old waltz for the carousel, in steps of the scale of C */
const WALTZ = [7, 9, 11, 14, 11, 9, 7, 6, 7, 9, 7, 5, 4, 5, 7, 11, 9, 7, 9, 7, 6, 7, 7, 7],
  WHITE = [0, 2, 4, 5, 7, 9, 11];

export const SOUNDS = {
  /* ---- nature ---- */
  cuckoo: {
    part: 'nature',
    reach: 40,
    carry: 45,
    any: true,
    at: ({ ear }) => (ear.winter || ear.autumn || (ear.rain ?? 0) > 0.3 ? [] : woods(ear)),
    every: much(24, 40),
    play(loud, pan, at) {
      const n = 2 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++)
        for (const [f, off, long] of [
          [660, 0, 0.2],
          [524, 0.3, 0.32],
        ] as const)
          tone('sine', f, 0.12 * loud, pan, at + i * 1.25 + off, long, f * 0.985);
    },
  },
  pecker: {
    part: 'nature',
    reach: 36,
    carry: 40,
    even: 1.3,
    any: true,
    at: ({ ear }) => ((ear.rain ?? 0) > 0.3 ? [] : woods(ear)),
    every: much(16, 34),
    play(loud, pan, at) {
      // faster and weaker towards the end
      for (let i = 0, t = 0; i < 15; i++, t += 0.055 - i * 0.0014)
        click(1150, 7, 0.75 * loud * (1 - i * 0.045), pan, at + t, 0.03);
    },
  },
  crow: {
    part: 'nature',
    reach: 45,
    carry: 45,
    even: 0.7,
    any: true,
    at: ({ ear }) => ((ear.autumn || ear.winter) && ear.light !== 2 ? aside(ear, 20) : []),
    every: much(14, 30),
    play(loud, pan, at) {
      const f = 480 + r() * 90,
        n = 2 + Math.floor(r() * 2);
      for (let i = 0; i < n; i++)
        cry(
          {
            pitch: [f, f * 1.06, f * 0.8],
            mouth: [
              [1250, 2.5, 1],
              [2300, 4, 0.5],
            ],
            long: 0.27,
            shake: [68, 0.9],
          },
          0.3 * loud,
          pan,
          at + i * 0.42,
        );
    },
  },
  frog: {
    part: 'nature',
    reach: 20,
    carry: 22,
    any: true,
    at: croaking,
    every: much(0.35, 1.6),
    play(loud, pan, at) {
      const f = 420 + r() * 420,
        n = 2 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++)
        cry(
          {
            pitch: [f * 0.8, f * 1.12],
            mouth: [
              [f * 1.6, 3, 1],
              [f * 3, 5, 0.5],
            ],
            long: 0.11,
            shake: [46, 0.8],
          },
          0.13 * loud,
          pan,
          at + i * 0.17,
        );
    },
  },
  // small waves that reach the shore
  lap: {
    part: 'nature',
    reach: 18,
    carry: 18,
    any: true,
    at: ({ ear }) => (ear.winter ? [] : shores(ear)),
    every: much(0.7, 1.5),
    play(loud, pan, at) {
      hush(420, 900 + r() * 500, 0.8, 0.045 * loud, pan, at, 0.7 + r() * 0.6, 0.3);
      if (r() < 0.4) tone('sine', 380 + r() * 260, 0.022 * loud, pan, at + 0.3, 0.09, 760);
    },
  },
  gull: {
    part: 'nature',
    reach: 45,
    carry: 45,
    even: 0.65,
    any: true,
    // where there is wide water, and boats
    at: ({ ear, beings }) =>
      ear.light === 2
        ? []
        : beings.filter((b) => b.look === 'boat' || b.look === 'ship').map((b) => ({ x: b.x, z: b.z })),
    every: much(9, 20),
    play(loud, pan, at) {
      const f = 1050 + r() * 200,
        n = 2 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++)
        cry(
          {
            pitch: [f * 0.8, f * 1.3, f * 1.1, f * 0.75],
            mouth: [
              [1700, 2, 1],
              [3100, 4, 0.4],
            ],
            long: i ? 0.24 : 0.5,
          },
          0.13 * loud * (1 - i * 0.12),
          pan,
          at + (i ? 0.35 + i * 0.3 : 0),
        );
    },
  },
  bees: {
    part: 'nature',
    reach: 9,
    carry: 10,
    even: 1.3,
    any: true,
    at: ({ ear }) => (ear.winter || ear.light === 2 || (ear.rain ?? 0) > 0.2 ? [] : places(APIARY)()),
    every: much(0.5, 0.9),
    play(loud, pan, at) {
      const f = 185 + r() * 60;
      cry(
        {
          pitch: [f, f * 1.12, f * 0.94, f * 1.05],
          mouth: [
            [420, 1.5, 1],
            [900, 2, 0.4],
          ],
          long: 1.1 + r() * 0.8,
          rise: 0.45,
        },
        0.07 * loud,
        clamp(pan + r() * 0.8 - 0.4, -1, 1),
        at,
      );
    },
  },

  /* ---- animals ---- */
  sheep: {
    part: 'animals',
    reach: 26,
    carry: 26,
    any: true,
    at: kinds('sheep'),
    every: much(3, 9),
    play: (loud, pan, at) => cry(SHEEP(1), 0.42 * loud, pan, at),
  },
  goat: {
    part: 'animals',
    reach: 24,
    carry: 24,
    any: true,
    at: kinds('goat'),
    every: much(4, 10),
    play: (loud, pan, at) => cry({ ...SHEEP(1.55), long: 0.4 + r() * 0.25 }, 0.36 * loud, pan, at),
  },
  cow: {
    part: 'animals',
    reach: 30,
    carry: 30,
    even: 0.55,
    any: true,
    at: kinds('cow'),
    every: much(7, 16),
    play: (loud, pan, at) => cry(COW(), 0.5 * loud, pan, at),
  },
  // a bell around the neck of one that walks about
  cowbell: {
    part: 'animals',
    reach: 20,
    carry: 20,
    any: true,
    at: moving(0.15, 'cow', 'goat'),
    every: much(0.45, 0.8),
    play(loud, pan, at) {
      for (const [f, k, long] of [
        [820, 1, 0.3],
        [1310, 0.6, 0.2],
        [2230, 0.3, 0.12],
      ] as const)
        tone('triangle', f * (0.99 + r() * 0.02), 0.035 * k * loud, pan, at, long);
    },
  },
  pig: {
    part: 'animals',
    reach: 18,
    carry: 18,
    any: true,
    at: kinds('pig'),
    every: much(1.6, 4),
    play(loud, pan, at) {
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const f = 95 + r() * 40;
        cry(
          {
            pitch: [f, f * 1.25, f * 0.8],
            mouth: [
              [480, 2.5, 1],
              [1150, 3, 0.7],
            ],
            long: 0.15 + r() * 0.1,
            shake: [34, 0.9],
          },
          0.34 * loud,
          pan,
          at + i * 0.27,
        );
      }
    },
  },
  hen: {
    part: 'animals',
    reach: 15,
    carry: 15,
    any: true,
    at: ({ ear, ...s }) => (ear.light === 2 ? [] : kinds('hen')({ ear, ...s })),
    every: much(0.9, 2.6),
    play(loud, pan, at) {
      const n = 2 + Math.floor(r() * 4),
        egg = r() < 0.18;
      for (let i = 0; i <= n; i++) {
        // and when there is an egg, everyone is told
        const last = egg && i === n,
          f = last ? 720 : 430 + r() * 110;
        if (i === n && !egg) break;
        cry(
          {
            pitch: last ? [f * 0.7, f * 1.25, f] : [f * 1.15, f * 0.8],
            mouth: [
              [950, 3, 1],
              [2100, 4, 0.5],
            ],
            long: last ? 0.38 : 0.07,
          },
          0.2 * loud,
          pan,
          at + i * (0.16 + r() * 0.05),
        );
      }
    },
  },
  duck: {
    part: 'animals',
    reach: 20,
    carry: 20,
    even: 2,
    any: true,
    at: kinds('duck'),
    every: much(3, 8),
    play(loud, pan, at) {
      const n = 1 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++)
        cry(
          {
            pitch: [265, 240, 205],
            mouth: [
              [1150, 4, 1],
              [2350, 5, 0.6],
            ],
            long: 0.16,
            shake: [55, 0.4],
          },
          0.3 * loud * (1 - i * 0.13),
          pan,
          at + i * 0.22,
        );
    },
  },
  dog: {
    part: 'animals',
    reach: 28,
    carry: 30,
    even: 0.6,
    any: true,
    at: kinds('dog'),
    every: much(9, 22),
    play(loud, pan, at) {
      const f = 210 + r() * 170,
        n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        cry(
          {
            pitch: [f * 0.9, f * 1.7, f * 0.75],
            mouth: [
              [650, 2, 1],
              [1500, 3, 0.7],
            ],
            long: 0.15,
            rise: 0.08,
          },
          0.45 * loud,
          pan,
          at + i * 0.31,
        );
        click(1100, 1, 0.12 * loud, pan, at + i * 0.31, 0.06);
      }
    },
  },
  cat: {
    part: 'animals',
    reach: 14,
    carry: 14,
    any: true,
    at: kinds('cat'),
    every: much(10, 24),
    play(loud, pan, at) {
      const f = 520 + r() * 130;
      cry(
        {
          pitch: [f * 0.85, f * 1.25, f * 1.2, f * 0.8],
          mouth: [
            [1050, 2.5, 1],
            [2500, 4, 0.5],
          ],
          long: 0.6 + r() * 0.3,
          rise: 0.3,
        },
        0.2 * loud,
        pan,
        at,
      );
    },
  },
  // a horse blows through its nose
  snort: {
    part: 'animals',
    reach: 18,
    carry: 18,
    any: true,
    at: (s) => kinds('cob', 'horse')(s).filter((b) => s.speed(b) < 0.2),
    every: much(6, 12),
    play(loud, pan, at) {
      for (let i = 0; i < 9; i++) click(650 - i * 25, 1.2, 0.3 * loud * (1 - i * 0.08), pan, at + i * 0.042, 0.05);
      hush(1500, 700, 0.6, 0.09 * loud, pan, at, 0.45, 0.15);
    },
  },
  bill: {
    part: 'animals',
    reach: 24,
    carry: 28,
    even: 2,
    at: busyAt('clatter'),
    every: much(0.4, 0.5),
    play(loud, pan, at) {
      for (let i = 0; i < 8; i++) click(900 + r() * 260, 9, 0.16 * loud, pan, at + i * 0.042, 0.02);
    },
  },
  hoof: {
    part: 'animals',
    reach: 20,
    carry: 22,
    even: 2.5,
    at: moving(0.5, 'rider', 'horse', 'cob'),
    // four beats, not quite even
    every: much(0.17, 0.05),
    play: (loud, pan, at) => BLOWS.wood(loud * (0.1 + r() * 0.08), pan, at, 1.5 + r() * 0.5),
  },

  /* ---- people ---- */
  talk: {
    part: 'people',
    reach: 11,
    carry: 13,
    even: 1.6,
    any: true,
    at: doing((b) => b.act === 'talk' && FOLK.has(b.look) && b.look !== 'child'),
    every: much(0.7, 1.6),
    play: (loud, pan, at) => words(0.24 * loud, pan, at, one([112, 128, 190, 215]), 3 + Math.floor(r() * 6)),
  },
  // many at once are heard from a little further away, and nobody can be made out
  crowd: {
    part: 'people',
    reach: 22,
    carry: 26,
    any: true,
    at(s) {
      const all = doing((b) => FOLK.has(b.look) && ['talk', 'eat', 'cheer', 'clap', 'dance', 'sit'].includes(b.act))(s);
      // those who have at least three others close by
      return all.length > 90
        ? all
        : all.filter((b) => all.filter((o) => Math.abs(o.x - b.x) + Math.abs(o.z - b.z) < 5).length > 3);
    },
    every: much(0.12, 0.3),
    play: (loud, pan, at) => words(0.1 * loud, pan, at, one([105, 120, 135, 185, 205, 225]), 2 + Math.floor(r() * 4)),
  },
  // and behind the door of a pub in the evening
  pub: {
    part: 'people',
    reach: 13,
    carry: 15,
    even: 1.5,
    any: true,
    at: () => (busy(PUB) > 0.35 ? st.houses.filter((h) => isPub(h.u ?? 0)) : []),
    every: much(0.18, 0.5),
    play(loud, pan, at) {
      if (r() < 0.12) laugh(0.1 * loud, pan, at, one([150, 240]));
      else words(0.085 * loud, pan, at, one([105, 120, 140, 200]), 2 + Math.floor(r() * 5));
      if (r() < 0.12) tone('sine', 2300 + r() * 900, 0.012 * loud, pan, at + 0.1, 0.25);
    },
  },
  children: {
    part: 'people',
    reach: 22,
    carry: 24,
    any: true,
    at: (s) =>
      s.beings.filter(
        (b) =>
          YOUNG.has(b.look) &&
          seen(b) &&
          (['play', 'swing', 'throw', 'hoop', 'sled', 'cheer', 'fly', 'swim'].includes(b.act) || s.speed(b) > 1.6),
      ),
    every: much(1.4, 3.6),
    play(loud, pan, at) {
      if (r() < 0.6) laugh(0.2 * loud, pan, at, 370);
      else words(0.2 * loud, pan, at, 340, 2 + Math.floor(r() * 3));
    },
  },
  steps: {
    part: 'people',
    reach: 9,
    carry: 9,
    even: 3,
    any: true,
    at: (s) => s.beings.filter((b) => FOLK.has(b.look) && b.v > 0.5 && !b.up && seen(b)),
    every: much(0.24, 0.12),
    play(loud, pan, at, ear) {
      if (ear.winter) return BLOWS.snow(0.16 * loud, pan, at, 1);
      click(260 + r() * 120, 1.2, 0.16 * loud, pan, at, 0.05);
      click(2400 + r() * 1200, 1.2, 0.025 * loud, pan, at + 0.012, 0.05);
    },
  },
  // ropes and planks under those who go over a bridge that hangs
  ropes: {
    part: 'people',
    reach: 14,
    carry: 14,
    even: 2,
    any: true,
    at: (s) => s.beings.filter((b) => b.v > 0.3 && onRopes(b.x, b.z) && FOLK.has(b.look) && seen(b)),
    every: much(0.5, 0.7),
    play(loud, pan, at) {
      const f = 300 + r() * 160;
      cry(
        { pitch: [f, f * 1.25, f * 1.1], mouth: [[1100, 4, 1]], long: 0.3, rise: 0.5, shake: [30, 0.7] },
        0.05 * loud,
        pan,
        at,
      );
      click(620 + r() * 200, 4, 0.09 * loud, pan, at + 0.1, 0.05);
    },
  },
  // somebody goes in or comes out
  door: {
    part: 'people',
    reach: 14,
    carry: 14,
    even: 1.5,
    at: ({ beings }) =>
      beings.filter((b) => FOLK.has(b.look) && b.inside && !b.route.length && b.here > 0 && b.here < 0.9),
    every: much(0.8, 0.5),
    play(loud, pan, at) {
      cry(
        { pitch: [190, 260, 230], mouth: [[1300, 5, 1]], long: 0.32, rise: 0.5, shake: [31, 0.9] },
        0.045 * loud,
        pan,
        at,
      );
      BLOWS.wood(0.5 * loud, pan, at + 0.42, 0.62);
      click(2300, 6, 0.07 * loud, pan, at + 0.45, 0.02);
    },
  },
  lute: {
    part: 'people',
    reach: 22,
    carry: 22,
    even: 0.7,
    at: busyAt('strum'),
    play(loud, pan, at) {
      const ring = (f: number, k: number) => {
        tone('triangle', f, 0.2 * loud * k, pan, at, 1.5);
        tone('sine', f * 2, 0.075 * loud * k, pan, at, 0.7);
        click(f * 6, 3, 0.07 * loud * k, pan, at, 0.03);
      };
      if (band.drum && beat % 4 === 0) {
        tone('sine', 128, 0.24 * loud, pan, at, 0.2, 76);
        click(520, 1, 0.09 * loud, pan, at, 0.05);
      }
      if (beat % 8 === 0) {
        note = one([4, 7, 2, 0]);
        ring(SCALE[0]! / (r() < 0.5 ? 1 : 1.335), 0.8);
      } else note = clamp(note + one([-2, -1, -1, 1, 1, 2, 3]), 0, SCALE.length - 1);
      ring(SCALE[note]!, 1);
      return [0.32, 0.32, 0.64, 0.32, 0.32, 0.64, 0.32, 0.96][beat++ % 8]!;
    },
  },
  organ: {
    part: 'people',
    reach: 26,
    carry: 28,
    at: turning,
    play(loud, pan, at) {
      const pipe = (step: number, k: number, long: number) => {
          const f = 261.6 * 2 ** (Math.floor(step / 7) + WHITE[((step % 7) + 7) % 7]! / 12);
          for (const [n, l] of [
            [1, 1],
            [2, 0.4],
            [3, 0.16],
          ] as const)
            tone('triangle', f * n * 1.003, 0.075 * loud * k * l, pan, at, long);
        },
        i = crank++ % (WALTZ.length * 2),
        up = WALTZ[i % WALTZ.length]!;
      pipe(up, 1, 0.42);
      if (i % 3 === 0) pipe([0, 0, 3, 4, 0, 4, 4, 0][Math.floor(i / 3) % 8]! - 7, 1.2, 0.5);
      else pipe([2, 2, 5, 4, 2, 4, 4, 2][Math.floor(i / 3) % 8]!, 0.4, 0.16);
      return 0.27;
    },
  },
  clap: {
    part: 'people',
    reach: 22,
    carry: 24,
    even: 2,
    any: true,
    at: busyAt('clap', 'cheer'),
    // many hands, none of them in time
    every: much(0.02, 0.07),
    play: (loud, pan, at) =>
      click(900 + r() * 900, 1.6, 0.2 * loud * (0.4 + r() * 0.6), clamp(pan + r() * 0.5 - 0.25, -1, 1), at, 0.04),
  },
  swing: {
    part: 'people',
    reach: 13,
    carry: 14,
    even: 2,
    at: busyAt('swing'),
    every: () => 1.35,
    play: (loud, pan, at) =>
      cry(
        { pitch: [540, 700, 610], mouth: [[1700, 5, 1]], long: 0.34, rise: 0.5, shake: [24, 0.6] },
        0.06 * loud,
        pan,
        at,
      ),
  },
  splash: {
    part: 'people',
    reach: 18,
    carry: 18,
    even: 1.5,
    any: true,
    at: busyAt('swim'),
    every: much(0.7, 1.4),
    play: (loud, pan, at) => BLOWS.water(loud * (0.6 + r() * 0.8), pan, at, 0.9 + r() * 0.4),
  },
  skates: {
    part: 'people',
    reach: 16,
    carry: 18,
    any: true,
    at: ({ beings }) => beings.filter((b) => b.act === 'skate' && b.v > 1 && seen(b)),
    every: much(0.45, 0.35),
    play: (loud, pan, at) => hush(3300, 2300, 0.8, 0.06 * loud, pan, at, 0.36, 0.3),
  },
  sled: {
    part: 'people',
    reach: 18,
    carry: 20,
    at: (s) => moving(1, 'sledge')(s),
    every: () => 0.5,
    play: (loud, pan, at) => hush(900, 1500, 0.6, 0.11 * loud, pan, at, 0.75, 0.4),
  },
  // a snowball that has just hit something
  thud: {
    part: 'people',
    reach: 18,
    carry: 20,
    at: ({ beings }) => beings.filter((b) => b.look === 'ball' && b.leaving),
    every: () => 0.3,
    play: (loud, pan, at) => BLOWS.snow(loud * 1.4, pan, at, 1),
  },
  steel: {
    part: 'people',
    reach: 22,
    carry: 26,
    even: 1.4,
    at: busyAt('duel'),
    every: much(0.5, 0.75),
    play(loud, pan, at) {
      const f = 1900 + r() * 700;
      tone('triangle', f, 0.055 * loud, pan, at, 0.22);
      tone('sine', f * 2.71, 0.028 * loud, pan, at, 0.13);
      click(3600, 2, 0.08 * loud, pan, at, 0.03);
    },
  },
  // the string, and then the straw
  bow: {
    part: 'people',
    reach: 18,
    carry: 20,
    any: true,
    at: busyAt('shoot'),
    every: much(1.6, 1.8),
    play(loud, pan, at) {
      tone('triangle', 215, 0.13 * loud, pan, at, 0.14, 150);
      hush(2600, 1200, 1, 0.05 * loud, pan, at + 0.02, 0.22, 0.2);
      click(330, 1.2, 0.5 * loud, pan, at + 0.3, 0.08);
    },
  },

  /* ---- work ---- */
  smith: {
    part: 'work',
    reach: 26,
    carry: 28,
    at: doing((b) => b.act === 'craft' && !b.pose),
    every: () => 0.98,
    play(loud, pan, at) {
      for (const [f, k, long] of [
        [1180, 0.1, 0.5],
        [2790, 0.06, 0.32],
        [4170, 0.035, 0.2],
      ] as const)
        tone('sine', f * (0.99 + r() * 0.02), k * loud, pan, at, long);
      click(1900, 1.2, 0.3 * loud, pan, at, 0.03);
      // now and then the hammer rests on the anvil
      if (r() < 0.3) tone('sine', 1180, 0.03 * loud, pan, at + 0.24, 0.3);
    },
  },
  // hammers on a scaffold
  knock: {
    part: 'work',
    reach: 24,
    carry: 28,
    at: doing((b) => b.act === 'craft' && !!b.pose),
    // three or four blows, and a pause
    every: () => (r() < 0.27 ? 1 + r() : 0.36),
    play: (loud, pan, at) => BLOWS.wood(loud * 0.8, pan, at, 1.15 + r() * 0.1),
  },
  axe: {
    part: 'work',
    reach: 24,
    carry: 28,
    at: doing((b) => (b.act === 'chop' && b.kit !== 'pick') || b.act === 'fell'),
    every: () => 1.61,
    play(loud, pan, at) {
      click(620, 2.5, 0.5 * loud, pan, at, 0.07);
      tone('sine', 170, 0.16 * loud, pan, at, 0.09, 95);
    },
  },
  rock: {
    part: 'work',
    reach: 24,
    carry: 28,
    any: true,
    at: withKit('chop', 'pick'),
    every: much(0.8, 0.8),
    play: (loud, pan, at) => BLOWS.stone(loud * 0.8, pan, at, 1.15 + r() * 0.2),
  },
  saw: {
    part: 'work',
    reach: 20,
    carry: 22,
    at: busyAt('saw'),
    // to and fro, the one a little brighter than the other
    every: () => 0.58,
    play(loud, pan, at) {
      hush(1300, 1700, 1.1, 0.15 * loud, pan, at, 0.25, 0.3);
      hush(1250, 950, 1.1, 0.13 * loud, pan, at + 0.29, 0.25, 0.3);
    },
  },
  oars: {
    part: 'work',
    reach: 20,
    carry: 22,
    even: 1.8,
    at: ({ beings }) => beings.filter((b) => b.look === 'boat' && b.step > 0.6),
    every: () => 2.51,
    play(loud, pan, at) {
      BLOWS.water(loud * 0.8, pan, at, 0.8);
      click(480, 6, 0.07 * loud, pan, at + 0.9, 0.06);
    },
  },
  hoe: {
    part: 'work',
    reach: 16,
    carry: 17,
    even: 2,
    any: true,
    at: busyAt('work', 'weed', 'sow'),
    every: much(0.7, 1),
    play(loud, pan, at) {
      BLOWS.earth(loud * 0.3, pan, at, 1.4 + r() * 0.4);
      if (r() < 0.3) click(3100, 8, 0.04 * loud, pan, at, 0.03);
    },
  },
  shovel: {
    part: 'work',
    reach: 17,
    carry: 18,
    any: true,
    at: withKit('scoop', 'shovel'),
    every: much(1.1, 0.9),
    play(loud, pan, at, ear) {
      hush(ear.winter ? 1100 : 1700, ear.winter ? 700 : 2600, 0.9, 0.16 * loud, pan, at, 0.28, 0.5);
      BLOWS[ear.winter ? 'snow' : 'gravel'](loud * 0.7, pan, at + 0.55, 0.8);
    },
  },
  sweep: {
    part: 'work',
    reach: 14,
    carry: 15,
    any: true,
    at: busyAt('sweep', 'rake'),
    every: much(0.6, 0.2),
    play: (loud, pan, at) => hush(2300, 3800, 0.7, 0.1 * loud, pan, at, 0.36, 0.35),
  },
  scythe: {
    part: 'work',
    reach: 18,
    carry: 19,
    any: true,
    at: busyAt('mow', 'reap'),
    every: much(1.15, 0.2),
    play(loud, pan, at) {
      hush(3400, 5600, 1.2, 0.13 * loud, pan, at, 0.42, 0.6);
      BLOWS.straw(loud * 0.7, pan, at + 0.32, 1);
    },
  },
  hay: {
    part: 'work',
    reach: 15,
    carry: 16,
    even: 1.5,
    any: true,
    at: busyAt('pitch', 'pick'),
    every: much(0.9, 1.2),
    play: (loud, pan, at) => BLOWS[r() < 0.5 ? 'straw' : 'leaves'](loud * 0.7, pan, at, 1),
  },
  // a well: the winch complains, and the bucket comes up
  winch: {
    part: 'work',
    reach: 16,
    carry: 17,
    even: 1.3,
    at: busyAt('draw'),
    every: much(0.85, 0.2),
    play(loud, pan, at) {
      const f = 330 + r() * 60;
      cry(
        { pitch: [f, f * 1.35, f * 1.1], mouth: [[1400, 6, 1]], long: 0.42, rise: 0.5, shake: [19, 0.7] },
        0.12 * loud,
        pan,
        at,
      );
      if (r() < 0.35) BLOWS.water(loud * 0.5, pan, at + 0.3, 1.2);
    },
  },
  pour: {
    part: 'work',
    reach: 13,
    carry: 14,
    any: true,
    at: busyAt('water', 'milk'),
    every: much(0.5, 0.2),
    play: (loud, pan, at) => hush(2700, 3600, 0.8, 0.07 * loud, pan, at, 0.5, 0.35),
  },
  scrub: {
    part: 'work',
    reach: 13,
    carry: 14,
    even: 1.3,
    any: true,
    at: busyAt('scrub', 'groom'),
    every: much(0.34, 0.1),
    play: (loud, pan, at) => hush(1500, 2100, 0.9, 0.08 * loud, pan, at, 0.2, 0.4),
  },
  // a rug that gets what it has coming
  beat: {
    part: 'work',
    reach: 20,
    carry: 22,
    at: busyAt('beat'),
    every: much(0.75, 0.3),
    play: (loud, pan, at) => BLOWS.cloth(loud * 1.3, pan, at, 0.7),
  },
  cart: {
    part: 'work',
    reach: 20,
    carry: 22,
    even: 2,
    any: true,
    at: moving(0.25, 'cart', 'coach', 'plough'),
    every: much(0.16, 0.12),
    play(loud, pan, at) {
      // wheels over stones, and an axle that wants grease
      click(210 + r() * 160, 1.2, 0.3 * loud, pan, at, 0.1);
      click(1500 + r() * 900, 1.5, 0.045 * loud, pan, at, 0.05);
      if (r() < 0.13)
        cry(
          { pitch: [610, 760, 690], mouth: [[1900, 6, 1]], long: 0.24, rise: 0.5, shake: [27, 0.6] },
          0.045 * loud,
          pan,
          at,
        );
    },
  },
  // the axle of the sails, and the cloth on them
  windmill: {
    part: 'work',
    reach: 22,
    carry: 26,
    at: places(WINDMILL),
    every: () => 1.5,
    play(loud, pan, at) {
      hush(300, 620, 0.8, 0.13 * loud, pan, at, 1.1, 0.5);
      BLOWS.wood(loud * 0.22, pan, at + 0.7, 0.5);
      if (r() < 0.35)
        cry(
          { pitch: [250, 330, 290], mouth: [[900, 5, 1]], long: 0.6, rise: 0.5, shake: [17, 0.7] },
          0.07 * loud,
          pan,
          at,
        );
    },
  },
  // each board of the wheel as it goes into the water
  wheel: {
    part: 'work',
    reach: 22,
    carry: 25,
    at: ({ ear }) => (ear.winter ? [] : places(WATERMILL)()),
    every: much(0.42, 0.05),
    play(loud, pan, at) {
      BLOWS.water(loud * 0.8, pan, at, 0.75);
      hush(700, 420, 0.7, 0.1 * loud, pan, at, 0.5, 0.3);
      BLOWS.wood(loud * 0.14, pan, at + 0.2, 0.55);
    },
  },
} satisfies Record<string, Sound>;
export type SoundName = keyof typeof SOUNDS;

/** Water that runs all the time: fountains, the wash house and the foot of a fall, besides the brooks themselves */
export const running = (ear: Ear): Spot[] => [
  ...(ear.winter ? [] : places(FOUNTAIN, WASHHOUSE, WATERMILL)()),
  ...falls,
];

/** A few notes from a small bird: each has a phrase that it says again */
export function chirp(loud: number, pan: number, at: number) {
  const kind = Math.floor(r() * 5),
    f = [3400, 2500, 4300, 3900, 1900][kind]! * (0.9 + r() * 0.25),
    n = [5, 5, 5, 6, 4][kind]! - Math.floor(r() * 3),
    far = 0.25 + r() * 0.75;
  for (let i = 0; i < n; i++) {
    const up =
      kind === 1
        ? i % 2
          ? 0.8
          : 1.15
        : // a tit, up and down like a small saw
          kind === 3
          ? i % 2
            ? 0.76
            : 1
          : // a blackbird, who takes his time and makes it up
            kind === 4
            ? 0.8 + r() * 0.6
            : 1 + Math.sin(i * 2) * 0.12;
    tone(
      'sine',
      f * up,
      0.055 * loud * far,
      pan,
      at + i * [0.13, 0.24, 0.085, 0.16, 0.27][kind]!,
      [0.1, 0.2, 0.06, 0.12, 0.24][kind]!,
      f * up * [1.25, 0.86, 0.78, 0.98, 1.12][kind]!,
    );
  }
}
/** The first light of day */
export function crow(h: Heard, at: number) {
  const f = 480 + r() * 80;
  for (const [off, long, line] of [
    [0, 0.17, [0.8, 1]],
    [0.22, 0.15, [1, 1.05]],
    [0.42, 0.3, [1.1, 1.45, 1.35]],
    [0.76, 0.95, [1.45, 1.6, 1.5, 1.0]],
  ] as const)
    cry(
      {
        pitch: line.map((k) => k * f),
        mouth: [
          [1150, 2, 1],
          [2400, 3.5, 0.7],
        ],
        long,
        shake: [38, 0.25],
      },
      0.34 * h.loud,
      h.pan,
      at + off,
    );
}
/** Nine pins and a ball, `after` seconds from now */
export function skittles(h: Heard, at: number, after: number) {
  hush(170, 260, 1, 0.5 * h.loud, h.pan, at, after, 0.8);
  for (let i = 0; i < 8; i++)
    BLOWS.wood(h.loud * (0.9 - i * 0.07), h.pan, at + after * 0.88 + i * (0.03 + r() * 0.05), 1.5 + r() * 0.8);
}
/** One link after another over the edge of the wall */
export function chain(h: Heard, at: number) {
  for (let i = 0; i < 3; i++) click(2300 + r() * 1500, 6, 0.14 * h.loud, h.pan, at + i * 0.09 + r() * 0.03, 0.05);
  click(240, 1.5, 0.2 * h.loud, h.pan, at, 0.12);
}
