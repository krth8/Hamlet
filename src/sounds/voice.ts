import type { Stuff } from '../world/works';
import type { Heard } from './ear';

/** What sounds are made of: tones, noise through filters, and voices. Nothing is loaded. */
export interface Desk {
  ctx: BaseAudioContext;
  noise: AudioBuffer;
  /** from what is close to what is far off, which is duller and has more of the land in it */
  ways: AudioNode[];
}
let desk: Desk, way: AudioNode;
const r = Math.random;
/** Duller for each step away: the highest that gets through, and how much comes back from the hills */
const WAYS: readonly (readonly [number, number])[] = [
  [18000, 0.05],
  [5200, 0.16],
  [2200, 0.32],
];
export function lay(ctx: BaseAudioContext, to: AudioNode): Desk {
  const n = ctx.sampleRate * 4,
    noise = new AudioBuffer({ length: n, sampleRate: ctx.sampleRate }),
    data = noise.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = r() * 2 - 1;
  // no click where it begins again
  for (let i = 0; i < 2000; i++) data[i] = data[i]! * (i / 2000) + data[n - 2000 + i]! * (1 - i / 2000);
  // hills and walls that answer, softly and without being a room
  const long = Math.floor(ctx.sampleRate * 1.3),
    echo = new AudioBuffer({ length: long, numberOfChannels: 2, sampleRate: ctx.sampleRate });
  for (const side of [0, 1]) {
    const e = echo.getChannelData(side);
    for (let i = 0, soft = 0; i < long; i++) {
      soft += (r() * 2 - 1 - soft) * (0.35 - (0.27 * i) / long);
      e[i] = soft * (1 - i / long) ** 3.5 * Math.min(1, i / 1400);
    }
  }
  const hills = new ConvolverNode(ctx, { buffer: echo });
  hills.connect(to);
  desk = {
    ctx,
    noise,
    ways: WAYS.map(([frequency, much]) => {
      const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency, Q: 0.2 });
      f.connect(to);
      f.connect(new GainNode(ctx, { gain: much })).connect(hills);
      return f;
    }),
  };
  way = desk.ways[0]!;
  return desk;
}
/** What is made from now on comes from this far off */
export const through = (dull: number) => void (way = desk.ways[dull < 0.3 ? 0 : dull < 0.65 ? 1 : 2]!);

/** Loud at once, and then it dies away */
function place(loud: number, pan: number, at: number, long: number): GainNode {
  const g = new GainNode(desk.ctx, { gain: 0 });
  g.gain.setValueAtTime(loud, at);
  g.gain.exponentialRampToValueAtTime(Math.max(1e-5, loud * 0.001), at + long);
  g.connect(new StereoPannerNode(desk.ctx, { pan })).connect(way);
  return g;
}
/** Swells and dies away: `rise` is how much of the time the first takes */
function swell(loud: number, pan: number, at: number, long: number, rise: number): GainNode {
  const g = new GainNode(desk.ctx, { gain: 0 });
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(loud, at + long * rise);
  g.gain.setValueAtTime(loud, at + long * Math.max(rise, 0.55));
  g.gain.linearRampToValueAtTime(0, at + long);
  g.connect(new StereoPannerNode(desk.ctx, { pan })).connect(way);
  return g;
}
export function tone(
  type: OscillatorType,
  frequency: number,
  loud: number,
  pan: number,
  at: number,
  long: number,
  bend?: number,
) {
  const o = new OscillatorNode(desk.ctx, { type, frequency });
  if (bend) {
    o.frequency.setValueAtTime(frequency, at);
    o.frequency.exponentialRampToValueAtTime(bend, at + long * 0.8);
  }
  o.connect(place(loud, pan, at, long));
  o.start(at);
  o.stop(at + long);
}
export function click(frequency: number, Q: number, loud: number, pan: number, at: number, long: number) {
  const s = new AudioBufferSourceNode(desk.ctx, { buffer: desk.noise });
  s.connect(new BiquadFilterNode(desk.ctx, { type: 'bandpass', frequency, Q })).connect(place(loud, pan, at, long));
  s.start(at, r() * 3, long);
}
/** Something drawn along: noise that goes from one pitch to another, and swells on the way */
export function hush(
  f: number,
  to: number,
  Q: number,
  loud: number,
  pan: number,
  at: number,
  long: number,
  rise = 0.4,
) {
  const s = new AudioBufferSourceNode(desk.ctx, { buffer: desk.noise }),
    b = new BiquadFilterNode(desk.ctx, { type: 'bandpass', frequency: f, Q });
  b.frequency.setValueAtTime(f, at);
  b.frequency.exponentialRampToValueAtTime(to, at + long);
  s.connect(b).connect(swell(loud, pan, at, long, rise));
  s.start(at, r() * 2, long + 0.05);
}
/** A throat: a buzz that follows a line of pitches, through a mouth of a few shapes */
export interface Throat {
  pitch: number[];
  /** what the mouth lets through: pitch, how narrow, how much */
  mouth: readonly (readonly [number, number, number])[];
  long: number;
  /** times a second it trembles, and how much */
  shake?: readonly [number, number];
  /** how much of the time it takes to open */
  rise?: number;
  type?: OscillatorType;
}
export function cry(t: Throat, loud: number, pan: number, at: number) {
  const { ctx } = desk,
    o = new OscillatorNode(ctx, { type: t.type ?? 'sawtooth', frequency: t.pitch[0]! }),
    g = swell(loud, pan, at, t.long, t.rise ?? 0.15);
  o.frequency.setValueAtTime(t.pitch[0]!, at);
  t.pitch.slice(1).forEach((f, i, l) => o.frequency.linearRampToValueAtTime(f, at + (t.long * (i + 1)) / l.length));
  let last: AudioNode = o;
  if (t.shake) {
    const [speed, much] = t.shake,
      trem = new GainNode(ctx, { gain: 1 - much / 2 }),
      lfo = new OscillatorNode(ctx, { frequency: speed }),
      deep = new GainNode(ctx, { gain: much / 2 }),
      sway = new GainNode(ctx, { gain: t.pitch[0]! * 0.05 * much });
    lfo.connect(deep).connect(trem.gain);
    lfo.connect(sway).connect(o.frequency);
    lfo.start(at);
    lfo.stop(at + t.long);
    last = o.connect(trem);
  }
  for (const [frequency, Q, gain] of t.mouth)
    last
      .connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency, Q }))
      .connect(new GainNode(ctx, { gain }))
      .connect(g);
  o.start(at);
  o.stop(at + t.long);
}

/** One blow, or whatever else it takes, for each thing a village is made of */
export const BLOWS: Record<Stuff, (loud: number, pan: number, at: number, low: number) => void> = {
  // set down on wood: a hollow knock
  wood(loud, pan, at, low) {
    click((500 + r() * 450) * low, 5, 0.5 * loud, pan, at, 0.06);
    tone('sine', (170 + r() * 70) * low, 0.13 * loud, pan, at, 0.09, 105 * low);
  },
  // a chink, a dull weight, and grit
  stone(loud, pan, at, low) {
    const f = (1500 + r() * 900) * low;
    click(f, 9, 0.6 * loud, pan, at, 0.05);
    tone('triangle', f * 1.45, 0.018 * loud, pan, at, 0.05);
    tone('sine', (96 + r() * 26) * low, 0.2 * loud, pan, at, 0.11, 60);
    click(2600, 0.8, 0.07 * loud, pan, at + 0.02, 0.12);
  },
  // tiles against one another
  clay(loud, pan, at, low) {
    const f = (1150 + r() * 700) * low;
    tone('triangle', f, 0.05 * loud, pan, at, 0.07, f * 0.94);
    click(f * 2.1, 6, 0.26 * loud, pan, at, 0.04);
  },
  gravel(loud, pan, at, low) {
    for (let i = 0; i < 6; i++)
      click((1900 + r() * 2600) * low, 2.5, (0.09 + r() * 0.13) * loud, pan, at + i * 0.018 + r() * 0.02, 0.025);
    click(700 * low, 0.8, 0.1 * loud, pan, at, 0.12);
  },
  earth(loud, pan, at, low) {
    click(190 * low, 1, 0.75 * loud, pan, at, 0.16);
    click(900 * low, 0.7, 0.05 * loud, pan, at + 0.02, 0.16);
  },
  water(loud, pan, at, low) {
    click(750, 0.6, 0.07 * loud, pan, at, 0.28);
    for (let i = 0; i < 3; i++) {
      const f = (330 + r() * 520) * low;
      tone('sine', f, 0.055 * loud, pan, at + i * 0.06 + r() * 0.04, 0.09, f * 1.6);
    }
  },
  leaves(loud, pan, at) {
    for (let i = 0; i < 3; i++) click(3000 + r() * 2200, 0.7, 0.07 * loud, pan, at + i * 0.05 + r() * 0.03, 0.1);
  },
  straw(loud, pan, at) {
    for (let i = 0; i < 4; i++) click(4200 + r() * 1800, 1.5, 0.07 * loud, pan, at + i * 0.03, 0.05);
  },
  // a flap
  cloth(loud, pan, at, low) {
    click(420 * low, 0.8, 0.3 * loud, pan, at, 0.12);
    click(1500 * low, 0.6, 0.06 * loud, pan, at + 0.05, 0.16);
  },
  metal(loud, pan, at, low) {
    for (const [k, much] of [
      [1, 0.045],
      [2.36, 0.025],
      [3.53, 0.014],
    ] as const)
      tone('sine', 1240 * low * k, much * loud, pan, at, 0.42 / k);
    click(2100, 2, 0.14 * loud, pan, at, 0.03);
  },
  bell(loud, pan, at, low) {
    for (const [k, much, long] of [
      [0.5, 0.03, 2.6],
      [1, 0.06, 2.2],
      [1.19, 0.03, 1.6],
      [2, 0.03, 1.1],
      [3.01, 0.012, 0.6],
    ] as const)
      tone('sine', 587 * low * k, much * loud, pan, at, long);
  },
  // feet in fresh snow
  snow(loud, pan, at) {
    for (let i = 0; i < 4; i++) click(1000 + r() * 700, 1.4, 0.13 * loud, pan, at + i * 0.028, 0.045);
  },
};
