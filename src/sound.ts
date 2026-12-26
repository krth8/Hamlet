import { curve } from './core/curves';
import { fires } from './core/fun';
import { glow } from './life/lights';
import { horn } from './life/post';
import { toll } from './life/church';
import { crash } from './life/work';
import type { Pt } from './core/types';
import { st } from './core/village';
import type { Being } from './life/being';
import { clamp } from './core/math';
import { Music } from './music';
import { shade } from './world/nature';
import type { Stuff, Work } from './world/works';

/** Everything heard is made on the spot from noise and tones, so there is nothing to load. */
export interface Ear {
  x: number;
  z: number;
  /** how far away the camera is, and which way it looks */
  d: number;
  yaw: number;
  light: number;
  winter?: boolean;
  /** how hard it rains, 0 to 1 */
  rain?: number;
}
/** A sound with a place: how loud, from 0 to 1, and how far to the left or right */
interface Heard {
  loud: number;
  pan: number;
}
const NONE: Heard = { loud: 0, pan: 0 };
/** What is near is heard, and less of it from high up */
function from(e: Ear, x: number, z: number, reach: number): Heard {
  const [dx, dz] = [x - e.x, z - e.z],
    far = Math.hypot(dx, dz),
    loud = clamp(1 - far / reach, 0, 1) ** 2 / (1 + (e.d / 32) ** 2);
  return { loud, pan: clamp((Math.cos(e.yaw) * dx - Math.sin(e.yaw) * dz) / 16, -0.8, 0.8) };
}
const best = (l: Heard[]) => l.reduce((a, b) => (b.loud > a.loud ? b : a), NONE);
/** How loud each thing is where the camera looks */
export function listen(e: Ear, beings: Being[]) {
  const at = (l: readonly { x: number; z: number }[], reach: number) => best(l.map((o) => from(e, o.x, o.z, reach))),
    busy = (act: Being['act']) => beings.filter((b) => b.act === act && !b.route.length && !b.inside && b.here > 0.9);
  const wet = e.rain ?? 0,
    water = st.streams.flatMap((s) => curve(s.p, 0.25).filter((_, i) => i % 6 === 0)) as Pt[];
  return {
    wind: 0.25 + 0.75 * clamp(e.d / 120, 0, 1),
    brook: best(water.map(([x, z]) => from(e, x, z, 15))),
    fire: at([...fires(), ...glow().filter((l) => l.fire)], 14),
    smith: at(
      busy('craft').filter((b) => !b.pose),
      24,
    ),
    /** hooves on the road */
    hoof: at(
      beings.filter((b) => (b.look === 'rider' || b.look === 'horse') && b.v > 0.7 && !b.inside),
      18,
    ),
    /** hammers on a scaffold */
    knock: at(
      busy('craft').filter((b) => b.pose),
      24,
    ),
    lute: at(busy('strum'), 26),
    clap: at([...busy('clap'), ...busy('cheer')], 22),
    axe: at([...busy('chop').filter((b) => b.kit !== 'pick'), ...busy('fell')], 20),
    /** picks and hammers on rock */
    rock: at(
      busy('chop').filter((b) => b.kit === 'pick'),
      22,
    ),
    saw: at(busy('saw'), 18),
    oars: at(
      beings.filter((b) => b.look === 'boat' && b.step > 0.6),
      20,
    ),
    /** the last tree that fell, and when */
    crash: { ...from(e, crash.x, crash.z, 34), at: crash.at },
    steel: at(busy('duel'), 20),
    bill: at(busy('clatter'), 24),
    skates: at(
      beings.filter((b) => b.act === 'skate' && b.v > 1),
      16,
    ),
    /** a snowball that has just hit something */
    thud: at(
      beings.filter((b) => b.look === 'ball' && b.leaving),
      18,
    ),
    /** rain is all around */
    rain: wet * (0.45 + 0.55 / (1 + (e.d / 60) ** 2)),
    /** birds keep to the trees by day, and crickets to the grass at night */
    birds:
      e.light === 2
        ? 0
        : ((1 - 0.85 * wet) * (e.winter ? 0.3 : 1) * (0.35 + 0.65 * clamp(shade(e.x, e.z) * 3, 0, 1))) /
          (1 + (e.d / 60) ** 2),
    crickets: e.light === 2 && !e.winter ? (1 - wet) / (1 + (e.d / 36) ** 2) : 0,
  };
}

type Level = 'sound' | 'music';
const KEY = 'lysningen-';
/** From 0 to 1, as set by the player */
export const levels: Record<Level, number> = { sound: 0.6, music: 0.5 };
try {
  for (const k of ['sound', 'music'] as const)
    levels[k] = clamp(+(localStorage.getItem(KEY + k) ?? levels[k]) || 0, 0, 1);
} catch {
  /* as it was made */
}
let ctx: AudioContext | null = null,
  master: GainNode,
  tune: GainNode,
  music: Music,
  noise: AudioBuffer;
interface Voice {
  gain: GainNode;
  pan: StereoPannerNode;
}
const voices = {} as Record<'wind' | 'brook' | 'fire' | 'rain', Voice>;

/** Twice as far up sounds about twice as loud */
const gain = (k: Level) => levels[k] ** 2 * (k === 'sound' ? 3 : 1);
export function setLevel(k: Level, v: number) {
  levels[k] = v;
  try {
    localStorage.setItem(KEY + k, String(v));
  } catch {
    /* not kept */
  }
  if (!ctx) return;
  (k === 'sound' ? master : tune).gain.setTargetAtTime(gain(k), ctx.currentTime, 0.1);
  wake();
}
const silent = () => !levels.sound && !levels.music;
/** Silent while nobody is there to hear it */
function wake() {
  if (!ctx) return;
  if (document.hidden || silent()) void ctx.suspend();
  else void ctx.resume().catch(() => {});
}
/** A voice that is always there, only more or less of it: noise through filters */
function stream(name: keyof typeof voices, rate: number, filters: [BiquadFilterType, number, number][]) {
  const c = ctx!,
    src = new AudioBufferSourceNode(c, { buffer: noise, loop: true, playbackRate: rate }),
    gain = new GainNode(c, { gain: 0 }),
    pan = new StereoPannerNode(c);
  let last: AudioNode = src;
  for (const [type, frequency, Q] of filters) last = last.connect(new BiquadFilterNode(c, { type, frequency, Q }));
  last.connect(gain).connect(pan).connect(master);
  src.start(0, Math.random() * 3);
  voices[name] = { gain, pan };
  return last as BiquadFilterNode;
}
/** Slow changes in a value, as of gusts */
function drift(to: AudioParam, speed: number, depth: number) {
  const lfo = new OscillatorNode(ctx!, { frequency: speed }),
    much = new GainNode(ctx!, { gain: depth });
  lfo.connect(much).connect(to);
  lfo.start();
}
function begin() {
  if (ctx || silent() || typeof AudioContext === 'undefined') return;
  ctx = new AudioContext();
  master = new GainNode(ctx, { gain: 0 });
  const out = new DynamicsCompressorNode(ctx, { threshold: -18, ratio: 5 });
  out.connect(ctx.destination);
  master.connect(out);
  tune = new GainNode(ctx, { gain: gain('music') });
  tune.connect(out);
  music = new Music(ctx, tune);
  master.gain.setTargetAtTime(gain('sound'), ctx.currentTime, 1.5);
  const n = ctx.sampleRate * 4;
  noise = new AudioBuffer({ length: n, sampleRate: ctx.sampleRate });
  const data = noise.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  // no click where it begins again
  for (let i = 0; i < 2000; i++) data[i] = data[i]! * (i / 2000) + data[n - 2000 + i]! * (1 - i / 2000);
  const wind = stream('wind', 0.5, [
    ['lowpass', 420, 0.4],
    ['bandpass', 260, 0.7],
  ]);
  drift(wind.frequency, 0.07, 110);
  drift(wind.frequency, 0.19, 50);
  // only a soft bed: the brook itself is heard in its bubbles
  const brook = stream('brook', 0.7, [
    ['lowpass', 1500, 0.2],
    ['bandpass', 760, 0.6],
  ]);
  drift(brook.frequency, 0.31, 120);
  // a soft hush, and single drops on top of it
  stream('rain', 0.9, [
    ['highpass', 700, 0.3],
    ['lowpass', 5200, 0.3],
  ]);
  stream('fire', 0.4, [['lowpass', 190, 0.5]]);
  document.addEventListener('visibilitychange', wake);
}
// no page may make a sound before it is touched
if (typeof document !== 'undefined')
  for (const e of ['pointerup', 'keydown', 'touchend'])
    addEventListener(
      e,
      () => {
        begin();
        wake();
      },
      { passive: true, capture: true },
    );

/** A short sound somewhere to the side */
function place(loud: number, pan: number, at: number, long: number): GainNode {
  const g = new GainNode(ctx!, { gain: 0 });
  g.gain.setValueAtTime(loud, at);
  g.gain.exponentialRampToValueAtTime(Math.max(1e-5, loud * 0.001), at + long);
  g.connect(new StereoPannerNode(ctx!, { pan })).connect(master);
  return g;
}
function tone(
  type: OscillatorType,
  frequency: number,
  loud: number,
  pan: number,
  at: number,
  long: number,
  bend?: number,
) {
  const o = new OscillatorNode(ctx!, { type, frequency });
  if (bend) o.frequency.exponentialRampToValueAtTime(bend, at + long * 0.8);
  o.connect(place(loud, pan, at, long));
  o.start(at);
  o.stop(at + long);
}
function click(frequency: number, Q: number, loud: number, pan: number, at: number, long: number) {
  const s = new AudioBufferSourceNode(ctx!, { buffer: noise });
  s.connect(new BiquadFilterNode(ctx!, { type: 'bandpass', frequency, Q })).connect(place(loud, pan, at, long));
  s.start(at, Math.random() * 3, long);
}
const r = Math.random;
/** A few notes from a bird: each has a phrase that it says again */
function chirp(loud: number) {
  const pan = r() * 1.4 - 0.7,
    kind = Math.floor(r() * 3),
    f = [3400, 2500, 4300][kind]! * (0.9 + r() * 0.25),
    n = 2 + Math.floor(r() * 4),
    far = 0.25 + r() * 0.75;
  for (let i = 0; i < n; i++) {
    const at = ctx!.currentTime + 0.05 + i * [0.13, 0.24, 0.085][kind]!,
      up = kind === 1 ? (i % 2 ? 0.8 : 1.15) : 1 + Math.sin(i * 2) * 0.12;
    tone('sine', f * up, 0.055 * loud * far, pan, at, [0.1, 0.2, 0.06][kind]!, f * up * [1.25, 0.86, 0.78][kind]!);
  }
}
/** A slow old tune in no hurry, made up as it goes: D dorian, mostly by step */
const SCALE = [146.8, 164.8, 174.6, 196, 220, 246.9, 261.6, 293.7, 329.6, 349.2, 392, 440];
let note = 4,
  beat = 0;
function pluck(loud: number, pan: number) {
  const at = ctx!.currentTime + 0.03,
    ring = (f: number, much: number) => {
      tone('triangle', f, 0.13 * loud * much, pan, at, 1.5);
      tone('sine', f * 2, 0.05 * loud * much, pan, at, 0.7);
      click(f * 6, 3, 0.05 * loud * much, pan, at, 0.03);
    };
  if (beat % 8 === 0) {
    note = [4, 7, 2, 0][Math.floor(r() * 4)]!;
    ring(SCALE[0]! / (r() < 0.5 ? 1 : 1.335), 0.8);
  } else note = clamp(note + [-2, -1, -1, 1, 1, 2, 3][Math.floor(r() * 7)]!, 0, SCALE.length - 1);
  ring(SCALE[note]!, 1);
  return [0.32, 0.32, 0.64, 0.32, 0.32, 0.64, 0.32, 0.96][beat++ % 8]!;
}
/** One blow, or whatever else it takes, for each thing a village is made of */
const BLOWS: Record<Stuff, (loud: number, pan: number, at: number, low: number) => void> = {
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
let ears: Ear = { x: 0, z: 0, d: 40, yaw: 0, light: 0 },
  free = 0;
/** Something was built, changed or taken away. It is heard as it goes up: the ground floor first and the roof last. */
export function hammer({ how, x, z, of }: Work) {
  if (!ctx || ctx.state !== 'running' || !levels.sound) return;
  const now = ctx.currentTime + 0.02,
    // the player's own work is always heard, only less of it from high up
    { loud, pan } = Number.isNaN(x) ? { loud: 0.7, pan: 0 } : { ...from(ears, x, z, 1e4), loud: nearly(ears.d) };
  if (how === 'add') {
    // while something is drawn or pulled at there is a tap now and then
    if (now < free) return;
    free = now + 0.085;
    BLOWS[of[Math.floor(r() * of.length)]!](loud * (0.45 + r() * 0.2), pan, now, 0.95 + r() * 0.15);
  } else if (how === 'build') {
    let at = now;
    for (const [i, stuff] of of.entries()) {
      const once = stuff === 'bell',
        n = once ? 1 : 2 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) {
        BLOWS[stuff](loud * (0.7 + r() * 0.3), clamp(pan + r() * 0.24 - 0.12, -1, 1), at, 0.94 + r() * 0.14 + i * 0.05);
        at += 0.085 + r() * 0.05;
      }
      at += 0.05;
    }
    free = at;
  } else {
    // it comes down faster than it went up, lower and lower, into a little dust
    const l = [...of].reverse().filter((s) => s !== 'bell');
    for (let k = 0; k < 6; k++)
      BLOWS[l[Math.min(l.length - 1, Math.floor((k / 6) * l.length))]!](
        loud * (0.75 - k * 0.07),
        pan,
        now + k * (0.045 + r() * 0.03),
        1 - k * 0.07,
      );
    click(420, 0.5, 0.12 * loud, pan, now + 0.1, 0.5);
    free = now + 0.3;
  }
}
const nearly = (d: number) => 0.35 + 0.65 / (1 + (d / 45) ** 2);
let spade = 0;
/** The ground is being shaped */
export function dig(dt: number) {
  if (!ctx || ctx.state !== 'running' || !levels.sound || (spade -= dt) > 0) return;
  spade = 0.13 + r() * 0.09;
  BLOWS[ears.winter ? 'snow' : 'earth'](
    nearly(ears.d) * (0.4 + r() * 0.3),
    r() * 0.3 - 0.15,
    ctx.currentTime + 0.01,
    0.8 + r() * 0.5,
  );
}

let due = 0,
  heard: ReturnType<typeof listen> | null = null;
const next = {
  bird: 1,
  smith: 0,
  lute: 0,
  clap: 0,
  axe: 0,
  steel: 0,
  bill: 0,
  cricket: 0,
  crack: 0,
  owl: 9,
  bubble: 0,
  skate: 0,
  drop: 0,
  thud: 0,
  knock: 0,
  hoof: 0,
  rock: 0,
  saw: 0,
  oars: 0,
};
let fallen = -1,
  tolled = 0,
  blown = 0;
/** Every frame */
export function stepSound(dt: number, ear: Ear, beings: () => Being[]) {
  if (!ctx || ctx.state !== 'running') return;
  ears = ear;
  if ((due -= dt) <= 0) {
    due = 0.3;
    heard = listen(ear, beings());
    const now = ctx.currentTime,
      set = (v: Voice, { loud, pan }: Heard, much: number) => {
        v.gain.gain.setTargetAtTime(loud * much, now, 0.4);
        v.pan.pan.setTargetAtTime(pan, now, 0.4);
      };
    set(voices.wind, { loud: heard.wind, pan: 0 }, 0.2);
    set(voices.brook, heard.brook, 0.07);
    set(voices.fire, heard.fire, 0.9);
    set(voices.rain, { loud: heard.rain, pan: 0 }, 0.05);
  }
  if (levels.music) music.step(dt, ear.light, levels.sound && heard!.lute.loud);
  if (!levels.sound) return;
  const h = heard!,
    now = ctx.currentTime;
  for (const k of Object.keys(next) as (keyof typeof next)[]) next[k] -= dt;
  if (next.bird <= 0) {
    next.bird = 0.8 + r() * 5 * (ear.light === 1 ? 1.8 : 1);
    if (h.birds > 0.05) chirp(h.birds);
  }
  if (next.cricket <= 0) {
    next.cricket = 0.55 + r() * 0.7;
    if (h.crickets > 0.05) {
      const pan = r() < 0.5 ? -0.5 : 0.45,
        f = pan < 0 ? 4350 : 4720;
      for (let i = 0; i < 3; i++) tone('sine', f, 0.014 * h.crickets, pan, now + 0.03 + i * 0.05, 0.04);
    }
  }
  if (next.owl <= 0) {
    next.owl = 14 + r() * 26;
    if (h.crickets > 0.2) {
      const pan = r() * 1.2 - 0.6;
      for (const [at, long] of [
        [0, 0.35],
        [0.55, 0.16],
        [0.78, 0.6],
      ] as const)
        tone('sine', 395, 0.045 * h.crickets, pan, now + 0.05 + at, long * 1.6, 350);
    }
  }
  if (next.bill <= 0) {
    next.bill = 0.4 + r() * 0.5;
    const { loud, pan } = h.bill;
    if (loud > 0.01)
      for (let i = 0; i < 8; i++) click(900 + r() * 260, 9, 0.16 * loud, pan, now + 0.02 + i * 0.042, 0.02);
  }
  if (next.smith <= 0) {
    next.smith = 0.98;
    if (h.smith.loud > 0.01) {
      const { loud, pan } = h.smith;
      for (const [f, much, long] of [
        [1180, 0.1, 0.5],
        [2790, 0.06, 0.32],
        [4170, 0.035, 0.2],
      ] as const)
        tone('sine', f * (0.99 + r() * 0.02), much * loud, pan, now + 0.02, long);
      click(1900, 1.2, 0.3 * loud, pan, now + 0.02, 0.03);
    }
  }
  if (next.lute <= 0) next.lute = h.lute.loud > 0.01 ? pluck(Math.sqrt(h.lute.loud), h.lute.pan) : 0.5;
  if (next.clap <= 0) {
    // many hands, none of them in time
    next.clap = 0.02 + r() * 0.07;
    if (h.clap.loud > 0.01)
      click(
        900 + r() * 900,
        1.6,
        0.13 * h.clap.loud * (0.4 + r() * 0.6),
        clamp(h.clap.pan + r() * 0.5 - 0.25, -1, 1),
        now,
        0.04,
      );
  }
  if (next.axe <= 0) {
    next.axe = 1.61;
    if (h.axe.loud > 0.01) {
      const { loud, pan } = h.axe;
      click(620, 2.5, 0.42 * loud, pan, now, 0.07);
      tone('sine', 170, 0.13 * loud, pan, now, 0.09, 95);
    }
  }
  if (next.steel <= 0) {
    next.steel = 0.5 + r() * 0.75;
    if (h.steel.loud > 0.01) {
      const { loud, pan } = h.steel,
        f = 1900 + r() * 700;
      tone('triangle', f, 0.035 * loud, pan, now, 0.22);
      tone('sine', f * 2.71, 0.018 * loud, pan, now, 0.13);
      click(3600, 2, 0.05 * loud, pan, now, 0.03);
    }
  }
  if (next.bubble <= 0) {
    next.bubble = 0.03 + r() * r() * 0.22;
    if (h.brook.loud > 0.01) {
      // now and then a deep one, mostly small ones, each rising as it bursts
      const f = r() < 0.18 ? 230 + r() * 160 : 420 + r() * r() * 900,
        long = 0.05 + 40 / f;
      tone(
        'sine',
        f,
        (0.012 + r() * 0.03) * h.brook.loud,
        clamp(h.brook.pan + r() * 0.5 - 0.25, -1, 1),
        now + 0.01,
        long,
        f * (1.15 + r() * 0.5),
      );
    }
  }
  if (next.skate <= 0) {
    next.skate = 0.45 + r() * 0.35;
    if (h.skates.loud > 0.01) click(2600 + r() * 900, 0.8, 0.035 * h.skates.loud, h.skates.pan, now + 0.01, 0.3);
  }
  if (next.thud <= 0 && h.thud.loud > 0.01) {
    next.thud = 0.3;
    BLOWS.snow(h.thud.loud * 1.4, h.thud.pan, now + 0.01, 1);
  }
  if (next.rock <= 0) {
    next.rock = 0.8 + r() * 0.8;
    if (h.rock.loud > 0.01) BLOWS.stone(h.rock.loud * 0.8, h.rock.pan, now + 0.01, 1.15 + r() * 0.2);
  }
  if (next.saw <= 0) {
    // to and fro, the one a little brighter than the other
    next.saw = 0.58;
    if (h.saw.loud > 0.01)
      for (const [k, f] of [1500, 1150].entries())
        click(f, 1.1, 0.085 * h.saw.loud, h.saw.pan, now + 0.01 + k * 0.29, 0.22);
  }
  if (next.oars <= 0) {
    next.oars = 2.51;
    if (h.oars.loud > 0.01) {
      BLOWS.water(h.oars.loud * 0.7, h.oars.pan, now + 0.01, 0.8);
      click(480, 6, 0.05 * h.oars.loud, h.oars.pan, now + 0.9, 0.06);
    }
  }
  if (horn.n !== blown) {
    blown = horn.n;
    const { loud, pan } = from(ear, horn.x, horn.z, 45);
    if (loud > 0.01)
      for (const [f, at, long] of [
        [392, 0, 0.16],
        [392, 0.2, 0.16],
        [587, 0.4, 0.7],
      ] as const)
        for (const [k, much] of [
          [1, 0.05],
          [2, 0.02],
          [3, 0.009],
        ] as const)
          tone('triangle', f * k, much * loud, pan, now + 0.02 + at, long);
  }
  if (toll.n !== tolled) {
    tolled = toll.n;
    // one bell far off, softer than when it is hung up
    const { loud, pan } = from(ear, toll.x, toll.z, 60);
    if (loud > 0.01) BLOWS.bell(loud * 0.55, pan, now + 0.02, 0.84);
  }
  if (h.crash.at !== fallen) {
    fallen = h.crash.at;
    if (h.crash.loud > 0.01) {
      const { loud, pan } = h.crash;
      BLOWS.leaves(loud * 3, pan, now + 0.01, 1);
      BLOWS.earth(loud * 1.2, pan, now + 0.08, 0.8);
      tone('sine', 82, 0.3 * loud, pan, now + 0.05, 0.3, 45);
    }
  }
  if (next.hoof <= 0) {
    // four beats, not quite even
    next.hoof = 0.17 + r() * 0.05;
    if (h.hoof.loud > 0.02) BLOWS.wood(h.hoof.loud * (0.1 + r() * 0.08), h.hoof.pan, now + 0.01, 1.5 + r() * 0.5);
  }
  if (next.knock <= 0) {
    // three or four blows, and a pause
    next.knock = r() < 0.27 ? 1 + r() : 0.36;
    if (h.knock.loud > 0.01) BLOWS.wood(h.knock.loud * 0.8, h.knock.pan, now + 0.01, 1.15 + r() * 0.1);
  }
  if (next.drop <= 0) {
    next.drop = 0.02 + r() * r() * 0.16;
    if (h.rain > 0.05) {
      const pan = r() * 1.6 - 0.8,
        much = h.rain * (0.3 + r() * 0.7);
      if (r() < 0.35) tone('sine', 700 + r() * 1500, 0.012 * much, pan, now, 0.05, 2600);
      else click(1800 + r() * 3200, 3, 0.07 * much, pan, now, 0.025);
    }
  }
  if (next.crack <= 0) {
    next.crack = 0.04 + r() * r() * 0.5;
    if (h.fire.loud > 0.01)
      click(900 + r() * 2600, 2, (0.15 + r() * 0.6) * h.fire.loud, h.fire.pan, now + 0.01, 0.012 + r() * 0.03);
  }
}
