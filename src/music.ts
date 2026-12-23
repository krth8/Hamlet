import { clamp } from './core/math';

/** Quiet music that makes itself up: slow chords, a harp and now and then a flute. No two pieces are the same. */
export interface Note {
  /** seconds from the start of the piece */
  at: number;
  long: number;
  /** in half tones, 69 is the A of 440 Hz */
  key: number;
  loud: number;
  by: 'pad' | 'bass' | 'harp' | 'flute';
}
/** All moods keep to the white keys, so that they go with the lutes in the village */
interface Mood {
  beat: number;
  /** the middle of the tune */
  high: number;
  /** chords by their keys above C, the root first */
  rounds: number[][][];
}
const C = [0, 4, 7, 2],
  D = [2, 5, 9, 4],
  Em = [4, 7, 11, 2],
  F = [5, 9, 0, 4],
  G = [7, 11, 2],
  Am = [9, 0, 4, 7];
/** Same order as the light: morning, evening, night */
const MOODS: Mood[] = [
  {
    beat: 0.66,
    high: 74,
    rounds: [
      [F, C, D, G],
      [C, Am, F, C],
      [C, Em, F, G],
    ],
  },
  {
    beat: 0.76,
    high: 71,
    rounds: [
      [Am, F, C, G],
      [F, Em, D, C],
      [D, F, Am, C],
    ],
  },
  {
    beat: 0.95,
    high: 67,
    rounds: [
      [D, Am, F, C],
      [Am, Em, F, Am],
      [F, C, D, Am],
    ],
  },
];
const WHITE = [0, 2, 4, 5, 7, 9, 11],
  /** beats for each chord, as in a slow waltz */
  BEATS = 6,
  RHYTHMS = [
    [2, 1, 3],
    [3, 1, 2],
    [1, 1, 1, 3],
    [2, 1, 2, 1],
    [1.5, 0.5, 1, 3],
  ];
type Luck = () => number;
const one = <A>(l: readonly A[], r: Luck) => l[Math.floor(r() * l.length)]!;
/** The key of some pitches that is nearest to another */
function nearest(keys: number[], to: number) {
  for (let d = 0; d < 7; d++) for (const k of [to - d, to + d]) if (keys.includes(((k % 12) + 12) % 12)) return k;
  return to;
}
/** Up or down the white keys */
function walk(key: number, steps: number) {
  for (let n = Math.abs(steps); n > 0; n--)
    do key += Math.sign(steps);
    while (!WHITE.includes(key % 12));
  return key;
}
/** Where the voices of the chords begin */
const VOICES = [55, 60, 64];
/**
 * One piece of music, a minute or two long. It ends on the beat where the next one begins, and hands on its voices,
 * so that piece follows piece without a seam. `bar` is the time from chord to chord.
 */
export function compose(
  light: number,
  r: Luck,
  from: number[] = VOICES,
): { notes: Note[]; long: number; bar: number; voices: number[] } {
  const { beat, high, rounds } = MOODS[light] ?? MOODS[0]!,
    notes: Note[] = [],
    home = one(rounds, r),
    away = one(rounds, r),
    /** the tune is one small idea that comes back: a rhythm, and where it goes from there */
    idea = () => ({ rhythm: one(RHYTHMS, r), steps: Array.from({ length: 4 }, () => one([-2, -1, -1, 1, 1, 2], r)) }),
    a = idea(),
    b = idea();
  // who plays in each round
  const plan: [number[][], string][] = [
    [home, ''],
    [home, 'harp'],
    [home, 'harp flute'],
    [away, r() < 0.5 ? 'harp' : 'flute'],
    [home, 'harp flute'],
    [home, light === 2 ? '' : 'harp'],
  ];
  let t = 0,
    voices = from;
  for (const [chords, who] of plan)
    chords.forEach((chord, n) => {
      const long = beat * BEATS;
      // every voice goes to the nearest key of the new chord that no other has
      const taken = new Set<number>();
      voices = voices.map((v) => {
        const free = chord.filter((k) => !taken.has(k)),
          to = nearest(free.length ? free : chord, clamp(v, 53, 67));
        taken.add(to % 12);
        return to;
      });
      for (const key of voices) notes.push({ at: t, long: long * 1.15, key, loud: 0.8, by: 'pad' });
      notes.push({ at: t, long, key: 36 + chord[0]!, loud: 0.8, by: 'bass' });
      if (who.includes('harp')) {
        const up = [0, 1, 2, 3, 2, 1].map((i) => nearest([chord[i % chord.length]!], 62 + i * 4));
        for (let i = 0; i < BEATS; i++)
          if (i === 0 || r() < 0.72)
            notes.push({
              at: t + i * beat + r() * 0.03,
              long: 2.6,
              key: up[i]!,
              loud: (i % 3 ? 0.55 : 0.85) * (0.85 + r() * 0.3),
              by: 'harp',
            });
      }
      if (who.includes('flute')) {
        const { rhythm, steps } = n === 2 ? b : a;
        let key = nearest(chord.slice(0, 3), high + [0, 2, 4, 0][n]!),
          at = t;
        rhythm.forEach((beats, i) => {
          if (i) key = clamp(walk(key, steps[i]!), high - 9, high + 10);
          // rests on a key of the chord
          if (beats >= 2) key = nearest(chord.slice(0, 3), key);
          else key = nearest(WHITE, key);
          notes.push({ at, long: beats * beat * 0.95, key, loud: 0.75 + r() * 0.2, by: 'flute' });
          at += beats * beat;
        });
      }
      t += long;
    });
  return { notes: notes.sort((p, q) => p.at - q.at), long: t, bar: beat * BEATS, voices };
}

/** seconds that notes are handed over before they sound */
const AHEAD = 0.8;
const hertz = (key: number) => 440 * 2 ** ((key - 69) / 12);
/** Plays piece after piece into a node, for as long as anyone listens */
export class Music {
  private readonly dry: GainNode;
  private readonly room: ConvolverNode;
  private piece: ReturnType<typeof compose> | null = null;
  private from = 0;
  private next = 0;
  private light = 0;
  private readonly level: GainNode;
  constructor(
    private readonly ctx: AudioContext,
    to: AudioNode,
  ) {
    this.level = new GainNode(ctx, { gain: 1 });
    this.dry = new GainNode(ctx, { gain: 1 });
    // a large soft room, out of noise that dies away
    const n = Math.floor(ctx.sampleRate * 3.2),
      echo = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: ctx.sampleRate });
    for (const side of [0, 1]) {
      const data = echo.getChannelData(side);
      for (let i = 0, soft = 0; i < n; i++) {
        soft += (Math.random() * 2 - 1 - soft) * (0.5 - (0.4 * i) / n);
        data[i] = soft * (1 - i / n) ** 3 * Math.min(1, i / 600);
      }
    }
    this.room = new ConvolverNode(ctx, { buffer: echo });
    this.dry.connect(this.level);
    this.dry
      .connect(this.room)
      .connect(new GainNode(ctx, { gain: 0.8 }))
      .connect(this.level);
    this.level.connect(to);
  }
  /** Every frame. Others who play are let to be heard. */
  step(dt: number, light: number, others: number) {
    const now = this.ctx.currentTime;
    if (this.piece && light !== this.light) {
      // another time of day has other music, from the next chord on
      const { bar } = this.piece,
        begun = this.piece.notes[this.next - 1]?.at ?? 0;
      this.begin(light, this.from + (Math.floor(begun / bar + 1e-6) + 1) * bar);
    }
    this.level.gain.setTargetAtTime(1 - 0.75 * clamp(others * 3, 0, 1), now, 0.8);
    if (!this.piece) this.begin(light, now + 1.5);
    // a little ahead, so that a slow frame is not heard
    for (;;) {
      const { notes, long } = this.piece!;
      for (; this.next < notes.length && this.from + notes[this.next]!.at < now + AHEAD; this.next++) {
        const n = notes[this.next]!,
          at = this.from + n.at;
        // notes that a sleeping page missed
        if (at > now - 0.2) this.play(n, Math.max(at, now));
      }
      if (this.next < notes.length || this.from + long >= now + AHEAD) return;
      this.begin(light, this.from + long);
    }
  }
  /** The next piece, on the beat where the last one ends */
  private begin(light: number, at: number) {
    this.piece = compose(light, Math.random, this.piece?.voices);
    this.light = light;
    this.from = at;
    this.next = 0;
  }
  private play({ key, long, loud, by }: Note, at: number) {
    const c = this.ctx,
      f = hertz(key),
      g = new GainNode(c, { gain: 0 }),
      v = g.gain;
    const voice = (
      type: OscillatorType,
      frequency: number,
      detune: number,
      much: number,
      to: AudioNode,
      end: number,
    ) => {
      const o = new OscillatorNode(c, { type, frequency, detune });
      if (much === 1) o.connect(to);
      else o.connect(new GainNode(c, { gain: much })).connect(to);
      o.start(at);
      o.stop(end);
      return o;
    };
    /** swells, stays, and dies away */
    const swell = (top: number, rise: number, fall: number) => {
      v.setValueAtTime(0, at);
      v.linearRampToValueAtTime(top, at + rise);
      v.setValueAtTime(top, at + Math.max(rise, long - fall * 0.3));
      v.linearRampToValueAtTime(0, at + long + fall);
      return at + long + fall;
    };
    g.connect(this.dry);
    if (by === 'pad') {
      const soft = new BiquadFilterNode(c, { type: 'lowpass', frequency: 520, Q: 0.3 }),
        end = swell(0.05 * loud, 1.8, 2.2);
      soft.frequency.setValueAtTime(420, at);
      soft.frequency.linearRampToValueAtTime(900, at + long * 0.6);
      soft.frequency.linearRampToValueAtTime(420, end);
      soft.connect(g);
      voice('sawtooth', f, -6, 1, soft, end);
      voice('sawtooth', f, 7, 1, soft, end);
      voice('sine', f, 0, 1, soft, end);
    } else if (by === 'bass') voice('sine', f, 0, 1, g, swell(0.1 * loud, 0.5, 1.6));
    else if (by === 'harp') {
      const end = at + long;
      v.setValueAtTime(0, at);
      v.linearRampToValueAtTime(0.1 * loud, at + 0.008);
      v.exponentialRampToValueAtTime(1e-4, end);
      voice('triangle', f, 0, 1, g, end);
      voice('sine', f * 2, 3, 0.35, g, at + 0.9);
      voice('sine', f * 3, 0, 0.12, g, at + 0.4);
    } else {
      const end = swell(0.055 * loud, 0.14, 0.35),
        sway = new OscillatorNode(c, { frequency: 4.6 }),
        deep = new GainNode(c, { gain: 0 });
      // the tone begins to sway only when it is held
      deep.gain.setValueAtTime(0, at + 0.3);
      deep.gain.linearRampToValueAtTime(f * 0.006, at + 1.1);
      sway.connect(deep);
      sway.start(at);
      sway.stop(end);
      deep.connect(voice('sine', f, 0, 1, g, end).frequency);
      voice('triangle', f, 2, 0.35, g, end);
      voice('sine', f * 2, 0, 0.12, g, end);
    }
  }
}
