import { deckOf, from } from '../core/fun';
import type { Fun, Pt } from '../core/types';
import type { Act, Being, Kit, Look, Say, Task } from './being';
import type { Show } from './shows';

/**
 * The plays at a theatre with a house of its own. One is a table: for every part, where it is on the boards and what it
 * does there until so many seconds in. The first two parts are all that is needed, and a larger crew plays the others too.
 */
interface Cue {
  /** seconds from when the curtain goes, until the next one */
  to: number;
  /** metres to the side of the middle, and ahead of it */
  at: Pt;
  act: Act;
  /** which part to turn to. Left out it is those who look on. */
  see?: number;
  kit?: Kit;
  say?: Say;
}
export interface Part {
  look: Look;
  /** which side of the curtain they come from */
  side: -1 | 1;
  cues: Cue[];
}
export interface Play {
  long: number;
  parts: Part[];
}
const cue = (to: number, u: number, v: number, act: Act, see?: number, more: Partial<Cue> = {}): Cue => ({
    ...{ to, at: [u, v], act, see },
    ...more,
  }),
  part = (look: Look, side: -1 | 1, ...cues: Cue[]): Part => ({ look, side, cues }),
  steel = { kit: 'sword' } as const;
export const PLAYS: Play[] = [
  // two knights and a lady: one of them falls, and the other gets to dance
  {
    long: 46,
    parts: [
      part(
        'knight',
        -1,
        cue(8, -0.9, 0.3, 'wave', undefined, steel),
        cue(13, -0.7, 0.2, 'cheer', 1, steel),
        cue(29, -0.45, 0.2, 'duel', 1, steel),
        cue(35, -0.5, 0.5, 'cheer', undefined, steel),
        cue(46, -0.4, 0.4, 'dance', 2),
      ),
      part(
        'knight',
        1,
        cue(5, 1.5, -0.6, 'stand', 0, steel),
        cue(13, 0.9, 0.2, 'wave', 0, { ...steel, say: 'cross' }),
        cue(29, 0.6, 0.2, 'duel', 0, steel),
        cue(46, 1.2, 0, 'sleep', 0),
      ),
      part(
        'dress',
        -1,
        cue(13, -0.1, -0.6, 'stand', 0, { say: 'heart' }),
        cue(29, -1.5, -0.5, 'pray', 1),
        cue(35, -1.1, 0, 'cheer', 0),
        cue(46, 0.3, 0.4, 'dance', 0, { say: 'heart' }),
      ),
      part('bard', 1, cue(46, 1.8, 0.7, 'strum')),
      part('merchant', -1, cue(13, -1.7, 0.7, 'read', undefined, { kit: 'book' }), cue(46, -1.8, 0.7, 'stand', 1)),
      part('priest', 1, cue(31, 1.8, -0.6, 'stand', 0), cue(46, 1.7, -0.3, 'pray', 1)),
    ],
  },
  // a song under a window, a father who will not hear of it, and a wedding
  {
    long: 48,
    parts: [
      part(
        'bard',
        -1,
        cue(12, -1.1, 0.4, 'strum', 1, { say: 'tune' }),
        cue(22, -0.4, 0.3, 'dance', 1),
        cue(30, -1.3, 0.4, 'pray', 1),
        cue(36, -0.9, 0.3, 'bow', 1),
        cue(48, -0.4, 0.4, 'dance', 1, { say: 'heart' }),
      ),
      part(
        'bride',
        1,
        cue(12, 1.1, -0.4, 'wave', 0, { say: 'heart' }),
        cue(22, 0.4, 0.3, 'dance', 0),
        cue(30, 0.7, -0.5, 'pray', 0),
        cue(36, 0, -0.4, 'stand', 0),
        cue(48, 0.4, 0.4, 'dance', 0),
      ),
      part(
        'merchant',
        1,
        cue(20, 1.9, -0.7, 'stand', 0),
        cue(30, -0.4, 0.3, 'beat', 0, { kit: 'stick', say: 'cross' }),
        cue(36, 1.4, 0.3, 'stand', 1, { kit: 'stick' }),
        cue(48, 1.5, 0.3, 'clap', 0, { say: 'heart' }),
      ),
      part('priest', 1, cue(36, 1.9, -0.6, 'stand', 1), cue(48, 0, -0.6, 'wave', undefined, { say: 'heart' })),
      part('dress', -1, cue(36, -1.8, -0.6, 'stand', 0), cue(48, -1.6, 0.1, 'dance', 5)),
      part('groom', -1, cue(36, -1.8, 0.6, 'stand', 1), cue(48, -1.6, 0.7, 'dance', 4)),
    ],
  },
  // a king who falls asleep, and the fool who is king as long as he does
  {
    long: 47,
    parts: [
      part(
        'groom',
        1,
        cue(5, 1.1, 0.2, 'wave'),
        cue(15, 1.1, 0.2, 'stand', 1),
        cue(19, 1.1, 0.2, 'clap', 1),
        cue(30, 1.3, 0, 'sleep', 1),
        cue(35, 1, 0.2, 'cheer', 1, { say: 'cross' }),
        cue(41, -0.8, 0.4, 'beat', 1, { kit: 'stick' }),
        cue(47, 0.6, 0.4, 'clap', 1, { say: 'heart' }),
      ),
      part(
        'bard',
        -1,
        cue(5, -0.7, 0.2, 'bow', 0),
        cue(15, -0.5, 0.3, 'juggle'),
        cue(19, -0.5, 0.3, 'bow', 0),
        cue(30, 0.5, 0.4, 'cheer', undefined, { kit: 'stick' }),
        cue(35, 0.1, 0.5, 'stand', 0),
        cue(41, -1.6, 0.5, 'wave', 0),
        cue(47, -0.4, 0.5, 'juggle'),
      ),
      part(
        'knight',
        1,
        cue(19, 1.9, -0.6, 'stand', 1, steel),
        cue(33, 1.9, -0.6, 'rest', undefined, steel),
        cue(47, 1.9, -0.5, 'cheer', 1, steel),
      ),
      part('dress', 1, cue(19, 0.5, -0.6, 'stand', 1), cue(33, 0.3, -0.6, 'dance', 1), cue(47, 0.2, -0.6, 'clap', 1)),
      part('merchant', -1, cue(47, -1.9, -0.5, 'strum')),
      part('priest', -1, cue(30, -1.8, 0.7, 'read', undefined, { kit: 'book' }), cue(47, -1.8, 0.7, 'pray', 0)),
    ],
  },
];

/** What is on at each theatre with a house. Those who sit down there look here, and life/trades has those who play. */
const on = new Map<number, Show>();
export const playAt = (seed: number) => on.get(seed);
export const announce = (seed: number, s?: Show) => void (s ? on.set(seed, s) : on.delete(seed));
export const forgetPlays = () => on.clear();

/** Out from behind the curtain, all of it as the clock of the show has it, and a bow side by side */
export function perform(f: Fun, b: Being, s: Show, n: number, of: number): Task[] {
  const p = PLAYS[s.what]!.parts[n]!,
    deck = deckOf(f),
    // a small stage is not as wide as the play would like it to be
    tight = Math.min(1, (deck.w / 2 - 0.3) / 1.9),
    up = ([u, v]: Pt): Pt => from(f, u * tight, deck.v + v),
    seen = (at: Pt, see?: number, to = 0): Pt => {
      if (see === undefined || see >= of) return from(f, at[0] * 0.5, 30);
      // where that one is meanwhile
      const o = PLAYS[s.what]!.parts[see]!.cues;
      return up((o.find((c) => c.to >= to) ?? o.at(-1)!).at);
    },
    look = p.look,
    door = up([p.side * 1.9, -0.75]),
    on = (): boolean => s.phase === 'play';
  return [
    { from: door, look, time: 0.1 },
    ...p.cues.flatMap((c, i): Task[] => [
      {
        hold() {
          if (c.say && on()) b.say = { what: c.say, time: 2.4 };
          return false;
        },
      },
      {
        ...{ look, kit: c.kit, act: c.act, time: 0.1, pace: i ? 1.3 : 1, route: [up(c.at)] },
        face: seen(c.at, c.see, c.to),
        hold: () => on() && s.time < c.to,
      },
    ]),
    {
      ...{ look, act: 'bow', time: 0.1, pace: 1.3, route: [up([(n - (of - 1) / 2) * 0.72, 0.65])] },
      face: from(f, 0, 30),
      hold: () => s.phase === 'bow',
    },
    { look, route: [door], pace: 1.2, time: 0.1 },
  ];
}
