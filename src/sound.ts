import { curve } from './core/curves';
import { fires } from './core/fun';
import { clamp } from './core/math';
import type { Pt } from './core/types';
import { st } from './core/village';
import { ups } from './generators/leaf';
import type { Being } from './life/being';
import { toll } from './life/church';
import { strike } from './life/leisure';
import { glow } from './life/lights';
import { horn } from './life/post';
import { crash } from './life/work';
import { Music } from './music';
import { EARS, NONE, from, near, type Ear, type Heard } from './sounds/ear';
import { SOUNDS, band, chain, chirp, crow, running, skittles, type Sound, type SoundName } from './sounds/library';
import { BLOWS, click, lay, through, tone } from './sounds/voice';
import { drawbridges } from './world/moat';
import { shade } from './world/nature';
import type { Work } from './world/works';

export type { Ear } from './sounds/ear';
const names = Object.keys(SOUNDS) as SoundName[],
  /** where everyone was the last time, and how fast that makes them */
  were = new WeakMap<Being, [x: number, z: number, at: number, speed: number]>();
let clock = 0;
function speed(b: Being) {
  const was = were.get(b);
  if (was && clock - was[2] < 0.05) return was[3];
  const v = was && clock - was[2] < 2 ? Math.hypot(b.x - was[0], b.z - was[1]) / (clock - was[2]) : b.v;
  were.set(b, [b.x, b.z, clock, v]);
  return v;
}
/** How loud each thing is where the camera looks. The numbers are how far it is heard, see `from`. */
export function listen(e: Ear, beings: readonly Being[]) {
  const wet = e.rain ?? 0,
    scene = { ear: e, beings, speed },
    best = (l: Iterable<{ x: number; z: number }>, reach: number, carry: number) =>
      near(e, l, reach, carry, 1)[0] ?? NONE,
    // a brook is not worked out where nobody could hear it
    brooks =
      e.d < 90
        ? st.streams.flatMap((s) =>
            (curve(s.p, 0.25).filter((_, i) => i % 6 === 0) as Pt[]).map(([x, z]) => ({ x, z })),
          )
        : [],
    trees = clamp(shade(e.x, e.z) * 2.5, 0, 1),
    low = 1 / (1 + (e.d / 50) ** 2);
  return {
    /** by name, with the loudest first */
    of: Object.fromEntries(
      names.map((k) => {
        const s: Sound = SOUNDS[k];
        return [k, near(e, s.at(scene), s.reach, s.carry)];
      }),
    ) as Record<SoundName, Heard[]>,
    wind: 0.25 + 0.4 * clamp(e.d / 120, 0, 1),
    /** wind in the leaves, of which there are few in winter */
    trees: trees * low * (e.winter ? 0.25 : 1),
    brook: best([...brooks, ...running(e)], 15, 20),
    fire: best([...fires(), ...glow().filter((l) => l.fire)], 13, 14),
    /** rain is all around */
    rain: wet * (0.45 + 0.55 / (1 + (e.d / 60) ** 2)),
    /** birds keep to the trees by day, and crickets to the grass at night */
    birds: e.light === 2 ? 0 : (1 - 0.85 * wet) * (e.winter ? 0.3 : 1) * (0.35 + 0.65 * trees) * low,
    crickets: e.light === 2 && !e.winter ? (1 - wet) / (1 + (e.d / 32) ** 2) : 0,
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
const voices = {} as Record<'wind' | 'trees' | 'brook' | 'fire' | 'rain', Voice>;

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
  noise = lay(ctx, master).noise;
  const wind = stream('wind', 0.5, [
    ['lowpass', 420, 0.4],
    ['bandpass', 260, 0.7],
  ]);
  drift(wind.frequency, 0.07, 110);
  drift(wind.frequency, 0.19, 50);
  // leaves: higher, and in gusts of their own
  const trees = stream('trees', 0.8, [
    ['highpass', 1500, 0.2],
    ['lowpass', 4200, 0.2],
  ]);
  drift(trees.frequency, 0.11, 900);
  drift(trees.frequency, 0.27, 500);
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

const r = Math.random;
let ears: Ear = { x: 0, z: 0, d: 40, yaw: 0, light: 0 },
  free = 0;
/** Something was built, changed or taken away. It is heard as it goes up: the ground floor first and the roof last. */
export function hammer({ how, x, z, of }: Work) {
  if (!ctx || ctx.state !== 'running' || !levels.sound) return;
  const now = ctx.currentTime + 0.02,
    // the player's own work is always heard, only less of it from high up
    { loud, pan } = Number.isNaN(x) ? { loud: 0.7, pan: 0 } : { ...from(ears, x, z, 1e4, 1e4), loud: nearly(ears.d) };
  through(0);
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
  through(0);
  BLOWS[ears.winter ? 'snow' : 'earth'](
    nearly(ears.d) * (0.4 + r() * 0.3),
    r() * 0.3 - 0.15,
    ctx.currentTime + 0.01,
    0.8 + r() * 0.5,
  );
}

let due = 0,
  heard: ReturnType<typeof listen> | null = null;
/** seconds until each comes again. They do not all begin at once. */
const next = { bird: 1, cricket: 0, owl: 9, bubble: 0, drop: 0, crack: 0, chain: 0 },
  wait = Object.fromEntries(names.map((k) => [k, r() * 3])) as Record<SoundName, number>;
let fallen = -1,
  tolled = 0,
  blown = 0,
  bowled = 0,
  was = -1,
  bridges = 0;
const anywhere = () => r() * 1.4 - 0.7;
/** Every frame */
export function stepSound(dt: number, ear: Ear, beings: () => readonly Being[]) {
  if (!ctx || ctx.state !== 'running') return;
  ears = ear;
  clock += dt;
  if ((due -= dt) <= 0) {
    due = 0.3;
    heard = listen(ear, beings());
    band.drum = beings().some((b) => b.act === 'dance' && !b.route.length && from(ear, b.x, b.z, 22, 22).loud > 0);
    const now = ctx.currentTime,
      set = (v: Voice, { loud, pan }: Heard, much: number) => {
        v.gain.gain.setTargetAtTime(loud * much, now, 0.4);
        v.pan.pan.setTargetAtTime(pan, now, 0.4);
      },
      all = (loud: number) => ({ ...NONE, loud });
    set(voices.wind, all(heard.wind), 0.2 * EARS.nature);
    set(voices.trees, all(heard.trees), 0.045 * EARS.nature);
    set(voices.brook, heard.brook, 0.09 * EARS.nature);
    set(voices.fire, heard.fire, 0.4 * EARS.nature);
    set(voices.rain, all(heard.rain), 0.05 * EARS.nature);
  }
  const h = heard!;
  if (levels.music)
    music.step(dt, ear.light, levels.sound && Math.max(h.of.lute[0]?.loud ?? 0, h.of.organ[0]?.loud ?? 0));
  if (!levels.sound) return;
  const now = ctx.currentTime + 0.015,
    // where a great deal goes on each part of it is softer, so that it stays a village and not a din
    full = names.reduce((sum, k) => sum + (h.of[k][0]?.loud ?? 0), 0),
    ease = 1 / Math.max(1, Math.sqrt(full / 2.4));
  for (const k of names) {
    if ((wait[k] -= dt) > 0) continue;
    const s: Sound = SOUNDS[k],
      from = h.of[k];
    if (!from.length) {
      // soon after something comes near it is heard, but never at once for all of them
      wait[k] = 0.1 + r() * 0.3;
      continue;
    }
    const o = s.any ? from[Math.floor(r() * from.length)]! : from[0]!;
    through(o.dull);
    wait[k] = s.play(o.loud * (s.even ?? 1) * ease * EARS[s.part], o.pan, now, ear) || s.every?.() || 1;
  }
  for (const k of Object.keys(next) as (keyof typeof next)[]) next[k] -= dt;
  nature(h, ear, now);
  events(ear, now);
}
/** What is all around, or never quite stops */
function nature(h: NonNullable<typeof heard>, ear: Ear, now: number) {
  through(0.4);
  if (next.bird <= 0) {
    next.bird = 0.8 + r() * 5 * (ear.light === 1 ? 1.8 : 1);
    if (h.birds > 0.03) chirp(h.birds * EARS.nature, anywhere(), now);
  }
  if (next.owl <= 0) {
    next.owl = 14 + r() * 26;
    if (h.crickets > 0.15) {
      const pan = anywhere();
      for (const [at, long] of [
        [0, 0.35],
        [0.55, 0.16],
        [0.78, 0.6],
      ] as const)
        tone('sine', 395, 0.06 * h.crickets * EARS.nature, pan, now + at, long * 1.6, 350);
    }
  }
  through(0);
  if (next.cricket <= 0) {
    next.cricket = 0.55 + r() * 0.7;
    if (h.crickets > 0.03) {
      const pan = r() < 0.5 ? -0.5 : 0.45,
        f = pan < 0 ? 4350 : 4720;
      for (let i = 0; i < 3; i++) tone('sine', f, 0.014 * h.crickets * EARS.nature, pan, now + i * 0.05, 0.04);
    }
  }
  if (next.drop <= 0) {
    next.drop = 0.02 + r() * r() * 0.16;
    if (h.rain > 0.05) {
      const pan = r() * 1.6 - 0.8,
        much = h.rain * (0.3 + r() * 0.7) * EARS.nature;
      if (r() < 0.35) tone('sine', 700 + r() * 1500, 0.012 * much, pan, now, 0.05, 2600);
      else click(1800 + r() * 3200, 3, 0.07 * much, pan, now, 0.025);
    }
  }
  if (next.bubble <= 0) {
    next.bubble = 0.03 + r() * r() * 0.22;
    if (h.brook.loud > 0.01) {
      // now and then a deep one, mostly small ones, each rising as it bursts
      const f = r() < 0.18 ? 230 + r() * 160 : 420 + r() * r() * 900;
      through(h.brook.dull);
      tone(
        'sine',
        f,
        (0.016 + r() * 0.04) * h.brook.loud * EARS.nature,
        clamp(h.brook.pan + r() * 0.5 - 0.25, -1, 1),
        now,
        0.05 + 40 / f,
        f * (1.15 + r() * 0.5),
      );
    }
  }
  if (next.crack <= 0) {
    next.crack = 0.04 + r() * r() * 0.5;
    if (h.fire.loud > 0.01) {
      through(h.fire.dull);
      click(
        900 + r() * 2600,
        2,
        (0.1 + r() * r() * 0.6) * h.fire.loud * EARS.nature,
        h.fire.pan,
        now,
        0.012 + r() * 0.03,
      );
    }
  }
}
/** What happens once, and is counted where it does */
function events(ear: Ear, now: number) {
  const hear = (o: { x: number; z: number }, reach: number, carry: number, does: (h: Heard) => void) => {
    const h = from(ear, o.x, o.z, reach, carry);
    if (h.loud <= 0.01) return;
    through(h.dull);
    does(h);
  };
  if (horn.n !== blown) {
    blown = horn.n;
    hear(horn, 55, 50, ({ loud, pan }) => {
      for (const [f, at, long] of [
        [392, 0, 0.16],
        [392, 0.2, 0.16],
        [587, 0.4, 0.7],
      ] as const)
        for (const [k, much] of [
          [1, 0.06],
          [2, 0.024],
          [3, 0.01],
        ] as const)
          tone('triangle', f * k, much * loud * EARS.people, pan, now + at, long);
    });
  }
  if (toll.n !== tolled) {
    tolled = toll.n;
    // one bell far off, softer than when it is hung up
    hear(toll, 110, 85, ({ loud, pan }) => BLOWS.bell(loud * 0.6 * EARS.people, pan, now, 0.84));
  }
  if (crash.at !== fallen) {
    fallen = crash.at;
    hear(crash, 40, 40, ({ loud, pan }) => {
      loud *= EARS.work;
      BLOWS.leaves(loud * 3, pan, now, 1);
      BLOWS.earth(loud * 1.2, pan, now + 0.08, 0.8);
      tone('sine', 82, 0.3 * loud, pan, now + 0.05, 0.3, 45);
    });
  }
  if (strike.n !== bowled) {
    bowled = strike.n;
    hear(strike, 20, 22, (h) => skittles({ ...h, loud: h.loud * EARS.people }, now, 2.1));
  }
  // one cock wakes the village, and another answers
  if (was === 2 && ear.light === 0) {
    const hens = heard!.of.hen,
      h = hens[0] && { ...hens[0], loud: Math.min(1, hens[0].loud * 2 + 0.05) };
    if (h && !ear.winter) {
      through(0.4);
      crow({ ...h, loud: h.loud * EARS.animals }, now + 0.5);
      through(0.8);
      crow({ ...h, loud: h.loud * 0.4 * EARS.animals, pan: -h.pan }, now + 3.2);
    }
  }
  was = ear.light;
  // the chains of a drawbridge, for as long as it moves
  const up = [...ups.values()].reduce((a, b) => a + b, 0);
  if (up !== bridges && next.chain <= 0) {
    next.chain = 0.28;
    bridges = up;
    const d = drawbridges.find((o) => (ups.get(o.id) ?? 0) % 1 > 0);
    if (d) hear(d, 34, 34, (h) => chain({ ...h, loud: h.loud * EARS.work }, now));
  }
}
/** Numbers for the dev panel */
export const earKnobs = (Object.keys(EARS) as (keyof typeof EARS)[]).map((name) => ({
  name,
  min: 0,
  max: 3,
  step: 0.05,
  get: () => EARS[name],
  set: (v: number) => void (EARS[name] = Math.max(name === 'reach' || name === 'carry' ? 0.1 : 0, v)),
}));
