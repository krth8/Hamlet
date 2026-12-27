import * as T from 'three/webgpu';
import { W, groundAt, samp } from '../core/grid';
import { ACTS, KITS, SAYS, SHOULDERED, busyWith, kitOf, type Act, type Look } from '../life/being';
import { floorAt } from '../world/roads';
import { beings } from '../life/life';
import { RELEASE, THROW } from '../life/toys';
import { BLOWS } from '../life/rugs';
import { SAG } from '../life/garlands';
import { DRAW, LOOSE } from '../life/leisure';
import { indoors } from '../life/indoors';
import { touch } from '../state';
import { FIRES, spots } from './air';
import {
  AHEAD,
  ARM,
  BODY,
  ELBOW,
  DROPS,
  FIGURES,
  HEAD,
  HELD,
  LANTERN,
  LEG,
  OTHER,
  OTHER_HELD,
  REACH,
  TAIL,
  TOOL,
  USED,
  WING,
  kits,
} from './figures';
import { patch } from './patch';
import { U, cam, scene } from './stage';
import {
  type Bit,
  Discard,
  Fn,
  If,
  abs,
  attribute,
  bool,
  cameraViewMatrix,
  cos,
  float,
  floor,
  fract,
  int,
  length,
  min,
  mix,
  normalGeometry,
  place,
  positionGeometry,
  select,
  sin,
  spot,
  sqrt,
  ss,
  step,
  texture,
  varyingProperty,
  vec2,
  vec3,
  vec4,
} from './tsl';

/** How fast a scythe goes to and fro */
const MOW = 2.3;
/** How fast oars go around */
const ROW = 2.5;
/** How far each sinks when it lies down */
const LOW: Partial<Record<Look | 'kit', number>> = {
  sheep: 0.16,
  hen: 0.06,
  stag: 0.34,
  doe: 0.34,
  rabbit: 0.04,
  dog: 0.13,
  cat: 0.08,
  stork: 0.2,
  cow: 0.32,
  cob: 0.36,
  pig: 0.09,
  goat: 0.2,
};

const tone: Bit = varyingProperty('vec3', 'vTone'),
  lit: Bit = varyingProperty('float', 'vLit'),
  PIVOT = 0.42;
const turned = (p: Bit, a: Bit): Bit => {
  const c = cos(a).toVar(),
    s = sin(a).toVar();
  return vec2(c.mul(p.x).sub(s.mul(p.y)), s.mul(p.x).add(c.mul(p.y)));
};
/** Colours travel three to an attribute, since a mesh can only have so many of those */
const pack = (c: T.Color) => {
  const n = (v: number) => Math.round(Math.sqrt(Math.min(1, v)) * 255);
  return n(c.r) * 65536 + n(c.g) * 256 + n(c.b);
};
const unpack = (v: Bit): Bit => {
  const r = floor(v.div(65536)).toVar(),
    g = floor(v.sub(r.mul(65536)).div(256)).toVar(),
    c = vec3(r, g, v.sub(r.mul(65536)).sub(g.mul(256)))
      .div(255)
      .toVar();
  return c.mul(c);
};
/** Something with a mesh of its own: everyone of a look, or all that is held in hands */
type Shape = Look | 'kit';
const THINGS = new Set<Shape>([
    'swing',
    'seesaw',
    'ribbon',
    'arrow',
    'ball',
    'blaze',
    'snowman',
    'kite',
    'scaffold',
    'ladder',
    'cart',
    'coach',
    'sacks',
    'crates',
    'string',
    'logs',
    'blocks',
    'boat',
    'trout',
    'hole',
    'fir',
    'oak',
    'stump',
    'trunk',
    'hoist',
    'wheels',
    'plough',
    'bell',
    'posy',
    'wash',
    'petals',
    'soot',
    'nest',
    'sheet',
    'hoop',
    'pony',
    'pin',
    'balloon',
    'ship',
    'hull',
    'kegs',
    'rack',
    'rug',
    'swath',
    'stack',
    'heap',
    'litter',
    'pyre',
    'stall',
    'pumpkins',
    'bale',
    'tub',
    'towel',
    'drift',
    'sledge',
    'garland',
    'yule',
    'booth',
    'brazier',
    'gifts',
  ]),
  /** the only things with a shadow */
  SHADED = new Set<Look>([
    'snowman',
    'cart',
    'coach',
    'plough',
    'fir',
    'oak',
    'balloon',
    'hull',
    'stack',
    'heap',
    'pyre',
    'stall',
    'bale',
    'sledge',
    'yule',
    'booth',
    'gifts',
  ]),
  /** too small or too far up to be seen from as far as a swing or a fire */
  LITTLE = new Set<Look>([
    'arrow',
    'ball',
    'snowman',
    'kite',
    'string',
    'trout',
    'posy',
    'wash',
    'petals',
    'soot',
    'sheet',
    'hoop',
    'rack',
    'rug',
    'litter',
    'towel',
    'tub',
    'pumpkins',
    'sledge',
    'gifts',
  ]),
  /** with candles and lanterns that are brighter in the dark */
  GLOWS = new Set<Shape>(['yule', 'booth', 'brazier']),
  ANIMALS = new Set<Shape>([
    'dog',
    'cat',
    'sheep',
    'horse',
    'hen',
    'duck',
    'stag',
    'doe',
    'rabbit',
    'bird',
    'moth',
    'stork',
    'cow',
    'cob',
    'pig',
    'goat',
  ]);
/** Things are moved whole, see life/leisure */
function still(look: Shape) {
  const k = attribute('aLimb', 'vec4').w,
    c = attribute('aColor', 'vec3');
  lit.assign(0);
  const dyed = attribute('iT', 'vec3');
  tone.assign(
    select(
      k.greaterThan(0.5),
      unpack(select(k.greaterThan(2.5), dyed.z, select(k.greaterThan(1.5), dyed.y, dyed.x))).mul(c),
      c,
    ),
  );
  const p = vec3(positionGeometry).toVar();
  if (GLOWS.has(look) || look === 'garland')
    lit.assign(
      step(0.5, attribute('aLimb', 'vec4').z)
        .mul(mix(0.16, look === 'garland' ? 1.9 : 1, U.night))
        .mul(
          sin(U.t.mul(2.3).add(p.y.mul(31)).add(p.x.mul(17)))
            .mul(0.16)
            .add(0.9),
        ),
    );
  if (look === 'garland') {
    // `step` is how long it is, and in the hundreds how much of it is up. Every part knows how far along it is.
    const t = attribute('aLimb', 'vec4').x.toVar(),
      k = attribute('iM', 'vec4').x.toVar(),
      up = floor(k.div(100)).div(100).toVar(),
      long = k.sub(floor(k.div(100)).mul(100));
    p.assign(
      select(
        t.greaterThan(up),
        vec3(0),
        p.add(
          vec3(
            0,
            t
              .mul(t.oneMinus())
              .mul(long)
              .mul(-4 * SAG),
            t.mul(long),
          ),
        ),
      ),
    );
  }
  if (look === 'sledge')
    // the rope is in the hand of whoever pulls it, or of whoever sits there
    p.addAssign(vec3(0, 0.06, -0.62).mul(attribute('aLimb', 'vec4').x).mul(attribute('iM', 'vec4').x));
  if (look === 'blaze') {
    // flames lick upwards, each in its own time
    const high = ss(0.1, 0.8, p.y).toVar(),
      own = floor(p.x.mul(5)).add(floor(p.z.mul(5)).mul(1.7)),
      at = U.t.mul(7).add(p.y.mul(-6));
    p.y.mulAssign(sin(U.t.mul(9).add(own)).mul(0.13).add(1));
    p.x.addAssign(sin(at.add(own)).mul(0.07).mul(high));
    p.z.addAssign(cos(at.mul(0.83).add(own)).mul(0.07).mul(high));
  }
  if (look === 'scaffold' || look === 'ladder') {
    // as tall as it has to be
    const tall = attribute('iM', 'vec4').x;
    p.y.assign(select(attribute('aLimb', 'vec4').z.greaterThan(0.5), p.y.add(tall), p.y.mul(tall)));
  }
  if (look === 'cart' || look === 'coach') {
    // the wheels go round
    const own = attribute('aLimb', 'vec4'),
      way = turned(p.yz.sub(own.xy), attribute('iM', 'vec4').x);
    p.yz.assign(select(own.z.greaterThan(0.5), way.add(own.xy), p.yz));
  }
  if (look === 'boat') {
    // both oars forward through the air and back in the water, in time with the one who rows. At rest they trail behind.
    const own = attribute('aLimb', 'vec4'),
      rowing = attribute('iM', 'vec4').x,
      e = select(own.z.greaterThan(1.5), -1, 1).toVar(),
      lock = vec3(e.mul(own.y), own.x, 0).toVar(),
      o = p.sub(lock).toVar();
    o.xz.assign(turned(o.xz, e.mul(mix(-1.5, cos(U.t.mul(ROW)).mul(0.5), rowing))));
    o.xy.assign(turned(o.xy, e.mul(mix(0.16, sin(U.t.mul(ROW)).mul(0.2).sub(0.04), rowing))));
    p.assign(select(own.z.greaterThan(0.5), o.add(lock), p));
  }
  if (look === 'hoist') {
    // the rope is let out as far as `step` says, and what hangs on it is there unless that is over 10
    const own = attribute('aLimb', 'vec4'),
      far = attribute('iM', 'vec4').x.toVar(),
      long = select(far.greaterThan(9.99), far.sub(10), far).toVar();
    p.y.assign(
      select(
        own.z.greaterThan(1.5),
        p.y.sub(long),
        select(own.z.greaterThan(0.5), own.x.add(p.y.sub(own.x).mul(long)), p.y),
      ),
    );
    If(own.z.greaterThan(2.5).and(far.greaterThan(9.99)), () => p.assign(vec3(0, own.x, 0)));
  }
  if (look === 'balloon') {
    // the rope reaches all the way down to where it is tied
    const own = attribute('aLimb', 'vec4').z,
      high = attribute('iM', 'vec4').x;
    p.y.assign(select(own.greaterThan(0.5), p.y.mul(high.add(0.3)), p.y));
  }
  if (look === 'hull') {
    // the keel first, then ribs, and planks from the bottom up
    p.assign(select(attribute('aLimb', 'vec4').z.greaterThan(attribute('iM', 'vec4').x), vec3(0), p));
  }
  if (look === 'ship') {
    // the sail comes down from the yard as far as it is let out
    const own = attribute('aLimb', 'vec4'),
      set = attribute('iM', 'vec4').x;
    p.z.assign(select(own.z.greaterThan(0.5), p.z.sub(own.y).mul(set).add(own.y), p.z));
    p.y.assign(select(own.z.greaterThan(0.5), p.y.sub(own.x).mul(set).add(own.x), p.y));
  }
  if (look === 'snowman') {
    // the balls come one after the other, each from its foot up
    const own = attribute('aLimb', 'vec4'),
      k = attribute('iM', 'vec4').x.sub(own.z).clamp(0, 1).toVar();
    p.assign(vec3(p.x.mul(k), p.y.sub(own.x).mul(k).add(own.x.mul(k)), p.z.mul(k)));
  }
  if (look === 'wash') {
    // one of the shapes, more in the wind the further it is from the line
    const deep = p.y.negate().max(0).toVar(),
      at = U.t
        .mul(1.7)
        .add(fract(attribute('iM', 'vec4').w).mul(50))
        .toVar(),
      gust = sin(U.t.mul(0.5).add(at.mul(0.2)))
        .mul(0.5)
        .add(0.6)
        .toVar();
    p.x.addAssign(
      sin(at)
        .mul(0.4)
        .add(sin(at.mul(2.7).sub(deep.mul(5))).mul(0.22))
        .add(0.25)
        .mul(gust)
        .mul(deep)
        .mul(0.8),
    );
    p.z.addAssign(
      sin(at.mul(1.3).add(p.y.mul(4)))
        .mul(deep)
        .mul(0.05),
    );
    p.assign(select(abs(attribute('aLimb', 'vec4').z.sub(attribute('iM', 'vec4').x)).lessThan(0.5), p, vec3(0)));
  }
  if (look === 'kite') {
    const tail = p.y.add(0.42).negate().max(0).toVar(),
      at = U.t.mul(4.2).sub(tail.mul(5));
    p.x.addAssign(sin(at).mul(tail).mul(0.28));
    p.z.addAssign(cos(at.mul(0.7)).mul(tail).mul(0.22).sub(tail.mul(0.35)));
  }
  return place(p, spot(), normalGeometry);
}
/** Limbs and all else that moves. Knows the parts of the body in figures.ts, and what people do by the order of ACTS. */
const moving = (look: Shape) => () => {
  if (THINGS.has(look)) return still(look);
  const M = attribute('iM', 'vec4'),
    speed = M.y,
    act = int(M.w).toVar(),
    // on skates every step is a long one
    stride = select(act.equal(17), M.x.mul(0.27), M.x).toVar(),
    is = (...l: Act[]): Bit => l.map((a): Bit => act.equal(ACTS.indexOf(a))).reduce((a, b) => a.or(b)),
    /** something in the right hand: 1 over the shoulder, 2 hanging down */
    carries = floor(M.z.mul(0.5)).toVar(),
    // they dance on the move
    busy = select(is('dance', 'skate', 'roll', 'mow'), 1, M.z.sub(carries.mul(2))).toVar(),
    sits = act.equal(6).or(act.equal(11)).or(is('row', 'milk')).toVar(),
    limbs = attribute('aLimb', 'vec4'),
    limb = int(limbs.z.add(0.5)).toVar(),
    hinge = limbs.yx,
    p = positionGeometry,
    T0 = U.t,
    t = T0.add(fract(M.w).mul(9)).toVar(),
    /** how hard it walks or runs */
    effort = min(speed.mul(CALM[look]?.[0] ?? 0.6), CALM[look]?.[1] ?? 0.85).toVar(),
    swing = sin(stride).mul(effort).toVar(),
    person = !ANIMALS.has(look),
    afoot = person && look !== 'rider',
    hoofed = CALM[look] !== undefined,
    winged = look === 'bird' || look === 'moth' || look === 'hen' || look === 'duck' || look === 'stork',
    isLeg = limb.equal(LEG).or(limb.equal(OTHER)).toVar(),
    isArm = limb.greaterThan(HEAD).and(limb.lessThan(WING)).or(limb.greaterThanEqual(HELD)).toVar(),
    right = limb.equal(ARM).or(limb.equal(TOOL)).or(limb.equal(HELD)).or(limb.greaterThanEqual(USED)).toVar(),
    /** up in the air at play */
    leap = abs(sin(t.mul(5.5)))
      .mul(select(act.equal(10), busy, 0))
      .toVar();
  // how far a limb is bent, how far the part beyond its knee or elbow is, and where that joint is
  const be = float(0).toVar(),
    beyond = float(0).toVar(),
    joint = vec2(hinge).toVar(),
    aside = float(0).toVar();
  const doing = (n: number | Act, a: Bit) =>
    If(act.equal(typeof n === 'number' ? n : ACTS.indexOf(n)), () => be.subAssign(busy.mul(a)));
  /** an axe goes up slowly and comes down at once */
  const blow = fract(t.mul(0.62)).toVar(),
    axe = ss(0.05, 0.55, blow)
      .mul(ss(0.68, 0.6, blow))
      .toVar(),
    strike = sin(t.mul(5.2))
      .mul(sin(t.mul(1.9).add(1)).mul(0.35).add(0.65))
      .toVar(),
    curtsy = sin(T0.mul(2.1)).mul(0.5).add(0.5).toVar();
  If(isLeg, () => {
    const e = select(limb.equal(LEG), 1, -1).toVar(),
      // the foot is lifted while the leg comes forward
      lifted = cos(stride).mul(e).negate().max(0).mul(effort).toVar();
    be.assign(select(sits, busy.mul(-1.35), swing.mul(e).sub(lifted.mul(afoot ? 0.35 : hoofed ? 0.75 : 0.2))));
    be.subAssign(leap.mul(0.5));
    beyond.assign(lifted.mul(afoot ? 1.5 : hoofed ? 2.3 : 1.1).add(effort.mul(afoot ? 0.12 : 0)));
    beyond.assign(select(sits, busy.mul(1.35), beyond.add(leap.mul(1.1))));
    // legs go back and forth on a swing, straight out on a blanket, and paddle in the water
    If(act.equal(11), () => beyond.subAssign(sin(T0.mul(2.15)).mul(0.55).mul(busy)));
    If(act.equal(12), () => {
      be.assign(busy.mul(-1.45));
      beyond.assign(busy.mul(select(limb.equal(LEG), 0.12, 0.5)));
    });
    // straight out in front on a sledge
    If(is('sled'), () => {
      be.assign(busy.mul(e.mul(0.05).sub(1.38)));
      beyond.assign(busy.mul(0.3));
    });
    If(act.equal(13), () => be.assign(sin(t.mul(6)).mul(e).mul(0.4)));
    // up a ladder, a rung at a time
    If(is('climb'), () => {
      const up = sin(t.mul(5)).mul(e).mul(0.5).add(0.5).toVar();
      be.assign(up.mul(busy).mul(-0.9));
      beyond.assign(up.mul(busy).mul(1.2));
    });
    If(act.equal(14), () => be.subAssign(e.mul(0.16).mul(busy)));
    // on their knees
    If(is('weed', 'scrub'), () => {
      be.assign(busy.mul(-1.15));
      beyond.assign(busy.mul(1.75));
    });
    If(is('duel', 'chop', 'reap', 'scoop', 'fell', 'saw', 'haul', 'beat', 'rake', 'pitch'), () =>
      be.subAssign(e.mul(0.22).mul(busy)),
    );
    // the hind legs of animals bend the other way
    if (!afoot) beyond.mulAssign(select(limbs.y.lessThan(-0.01), -0.8, 1));
    joint.y.mulAssign(0.5);
  })
    .ElseIf(limb.equal(HEAD), () => {
      be.assign(
        select(
          act.equal(1),
          busy.mul(
            sin(T0.mul(7).add(stride))
              .mul(0.12)
              .add(EAT[look] ?? 1.05),
          ),
          select(
            act.equal(2),
            busy.mul(0.45),
            select(
              act.equal(3),
              busy.mul(sin(t.mul(4))).mul(0.09),
              sin(stride.mul(2))
                .mul(min(speed, 1))
                .mul(hoofed ? 0.035 : 0.06),
            ),
          ),
        ),
      );
      doing('pick', 0.35);
      doing('fly', 0.4);
      doing('light', 0.3);
      doing('pray', 0.42);
      doing('read', 0.36);
      doing('scrub', 0.2);
      // the bill goes up and back, and claps
      doing(
        'clatter',
        sin(t.mul(34))
          .mul(0.07)
          .sub(ss(-0.4, 0.8, sin(t.mul(2.2))).mul(1.5)),
      );
      // looks about now and then
      const about = (k: number) => ss(0.55, 0.8, sin(t.mul(0.47).add(k)));
      aside.assign(
        about(0)
          .sub(about(2.4))
          .mul(0.65)
          .mul(min(speed, 1).mul(0.8).oneMinus())
          .mul(
            select(
              act
                .equal(1)
                .or(act.equal(2))
                .or(act.equal(9))
                .or(is('bow', 'weed', 'juggle', 'duel')),
              0,
              1,
            ),
          ),
      );
    })
    .ElseIf(limb.equal(TAIL), () => {
      aside.assign(
        sin(t.mul(look === 'sheep' ? 9 : look === 'dog' ? 13 : 2.3))
          .mul(ss(-0.2, 0.5, sin(t.mul(0.8))))
          .mul(0.35),
      );
      be.assign(effort.mul(0.35));
    })
    .ElseIf(isArm, () => {
      be.assign(select(right, swing.negate(), swing).mul(look === 'guard' ? 0.45 : 0.85));
      doing(3, select(right, sin(t.mul(5)).mul(0.45).add(0.8), sin(t.mul(3.1)).mul(0.3).add(0.35)));
      doing(
        4,
        sin(t.mul(4))
          .mul(0.6)
          .add(select(right, 1, 1.1)),
      );
      doing(5, select(select(carries.greaterThan(0), right.not(), right), sin(t.mul(12)).mul(0.4).add(2.6), 0));
      // now and then a sip
      doing(
        6,
        select(
          right,
          ss(0.75, 0.95, sin(t.mul(0.9)))
            .mul(1.35)
            .add(0.75),
          0.7,
        ),
      );
      doing(
        7,
        select(
          right,
          sqrt(abs(sin(t.mul(3.2))))
            .mul(0.75)
            .add(1.35),
          0.9,
        ),
      );
      doing(8, select(right, sin(t.mul(1.3)).mul(0.06).add(0.8), 0.75));
      doing(
        10,
        sin(t.mul(11).add(select(right, 0, 2)))
          .mul(0.3)
          .add(2.7),
      );
      // hold on to the ropes
      doing(11, 1.75);
      // leaning back on one hand, and now and then something to eat
      doing(
        12,
        select(
          right,
          ss(0.6, 0.9, sin(t.mul(0.7)))
            .mul(1.5)
            .add(0.5),
          -0.6,
        ),
      );
      doing(
        13,
        sin(t.mul(3.2).add(select(right, 0, 3.14)))
          .mul(0.7)
          .add(1.7),
      );
      // the bow is held out and the string pulled back, slowly, and then let go
      if (look === 'archer') {
        const c = fract(t.mul(DRAW)).toVar(),
          drawn = ss(0.2, 0.5, c).mul(ss(LOOSE + 0.02, LOOSE, c)),
          raised = ss(0.05, 0.25, c).mul(ss(0.95, 0.8, c));
        doing(14, select(right, drawn.mul(0.9).add(raised.mul(1.25)), raised.mul(1.1).add(0.5)));
      }
      if (look === 'bard')
        doing(
          15,
          select(
            right,
            sin(t.mul(9))
              .mul(sin(t.mul(1.3)).mul(0.1).add(0.2))
              .add(1.05),
            sin(t.mul(2.1)).mul(0.12).add(1.75),
          ),
        );
      // hands on the back, as those do who have skated before
      doing(17, sin(stride).mul(0.12).sub(0.55));
      doing(16, select(right, 2.35, sin(t.mul(5)).mul(0.3).add(0.5)));
      // on the land
      doing('sow', select(right, sin(t.mul(4.4)).mul(0.25).add(1), 0.95));
      doing('reap', 1.05);
      doing('water', select(right, 0.75, 0.1));
      doing(
        'weed',
        sin(t.mul(4).add(select(right, 0, 2.6)))
          .mul(0.35)
          .add(1.15),
      );
      doing(
        'pick',
        select(
          right,
          0.75,
          ss(-0.4, 0.4, sin(t.mul(1.6)))
            .mul(1.5)
            .add(1.2),
        ),
      );
      doing(
        'scoop',
        sin(t.mul(2.6))
          .mul(0.3)
          .add(select(right, 0.55, 0.85)),
      );
      doing('lean', 1.35);
      doing('sled', sin(t.mul(9)).mul(0.05).add(1.2));
      doing(
        'climb',
        sin(t.mul(5))
          .mul(select(right, 0.45, -0.45))
          .add(2),
      );
      // and about the house
      doing(
        'draw',
        sin(t.mul(3.6).add(select(right, 0, 3.14)))
          .mul(0.55)
          .add(1.35),
      );
      doing('sweep', select(right, 0.3, 0.75));
      doing('chop', axe.mul(2.1).add(0.75));
      // at work among trees and on the water
      doing('fell', select(right, 1.5, 1.35));
      doing('saw', select(right, sin(t.mul(5.4)).mul(0.42).add(0.95), 0.6));
      doing(
        'haul',
        sin(t.mul(2.8).add(select(right, 0, 2.2)))
          .mul(0.5)
          .add(1.1),
      );
      doing(
        'milk',
        sin(t.mul(6).add(select(right, 0, 3.14)))
          .mul(0.16)
          .add(1.15),
      );
      doing(
        'groom',
        sin(t.mul(3.4).add(select(right, 0, 1.2)))
          .mul(0.4)
          .add(1.35),
      );
      doing('steer', 0.8);
      doing('pray', 1.2);
      doing('read', 1.05);
      doing('scrub', sin(t.mul(6)).mul(0.4).add(1));
      doing('plunge', sin(t.mul(3.4)).mul(0.5).add(1.75));
      doing('row', cos(T0.mul(ROW)).mul(-0.42).add(1.3));
      doing('light', select(right, 1.4, 0.2));
      // at a show
      doing('clap', 1.35);
      doing(
        'cheer',
        sin(t.mul(8).add(select(right, 0, 1.4)))
          .mul(0.25)
          .add(2.6),
      );
      doing('bow', select(right, curtsy.mul(0.9), curtsy.mul(-0.5)));
      doing(
        'juggle',
        sin(T0.mul(8.4).add(select(right, 0, 3.14)))
          .mul(0.22)
          .add(1.1),
      );
      // back slowly and forward at once, and the ball goes in between
      const pitch = fract(t.mul(THROW)).toVar();
      doing(
        'throw',
        select(
          right,
          ss(0.05, 0.45, pitch)
            .mul(ss(RELEASE + 0.1, RELEASE - 0.06, pitch))
            .mul(2.6)
            .add(0.55),
          0.7,
        ),
      );
      doing('roll', 1.15);
      doing('fly', select(right, sin(t.mul(1.9)).mul(0.12).add(1.75), sin(t.mul(1.9).add(1)).mul(0.12).add(1.45)));
      doing('duel', select(right, strike.mul(0.85).add(1.35), 0.8));
      // round and flat, from the side
      doing('beat', select(right, 1.25, 0.25));
      // hay and leaves: a wide swing low over the ground, a pull towards oneself, and a heave up
      doing('mow', select(right, 0.02, 0.6));
      doing('rake', select(right, sin(t.mul(2.6)).mul(0.25).add(0.12), sin(t.mul(2.6)).mul(0.25).add(0.8)));
      doing(
        'pitch',
        select(
          right,
          ss(-0.2, 0.9, sin(t.mul(2.2)))
            .mul(0.95)
            .add(0.55),
          1.05,
        ),
      );
      const across = (n: Act, a: Bit) => If(is(n), () => aside.assign(busy.mul(a)));
      across('sow', select(right, sin(t.mul(2.2)).mul(0.75), 0));
      across(
        'reap',
        sin(t.mul(2.7))
          .mul(0.6)
          .add(select(right, 0.2, 0.35)),
      );
      across(
        'sweep',
        sin(t.mul(3.2))
          .mul(0.3)
          .add(select(right, 0.15, -0.35)),
      );
      across(
        'clap',
        sin(t.mul(15))
          .mul(0.17)
          .add(0.4)
          .mul(select(right, 1, -1)),
      );
      across('beat', select(right, sin(t.mul(BLOWS)).mul(0.62).add(0.15), 0));
      across(
        'mow',
        sin(t.mul(MOW))
          .mul(0.75)
          .add(select(right, -0.1, 0.1)),
      );
      across('pray', select(right, 0.42, -0.42));
      across('read', select(right, 0.3, -0.3));
      // wide out to the right, and into the trunk
      across('fell', axe.mul(1.25).sub(0.42));
      across('scoop', select(right, 0.25, -0.35));
      // whoever carries something keeps that arm still, but for the work it is meant for
      If(right.and(carries.greaterThan(0)), () => {
        const free = select(
          is(
            'work',
            'craft',
            'fish',
            'sow',
            'reap',
            'water',
            'pick',
            'sweep',
            'chop',
            'fell',
            'saw',
            'duel',
            'lean',
            'light',
            'scoop',
            'read',
            'plunge',
            'beat',
            'mow',
            'rake',
            'pitch',
          ),
          busy.oneMinus(),
          1,
        );
        be.assign(mix(be, select(carries.greaterThan(1.5), 0, -0.75), free));
      });
      // both hands on the shafts
      If(carries.greaterThan(2.5), () => be.assign(-0.02));
      // both hands on the reins, and they hardly move
      if (look === 'rider') be.assign(swing.mul(0.12).sub(0.55));
      // arms are never quite straight, and bend more the more they do. High up they are stretched out.
      const high = act
        .equal(5)
        .or(act.equal(10))
        .or(act.equal(13))
        .or(act.equal(16).and(right))
        .or(act.equal(14).and(right.not()))
        .or(is('cheer', 'throw'))
        .or(is('pick').and(right.not()))
        .toVar();
      beyond.assign(
        be
          .min(0)
          .mul(select(high, 0.1, 0.5))
          .sub(effort.mul(0.7))
          .sub(look === 'rider' ? 0.75 : 0.12),
      );
      be.assign(select(be.lessThan(0), be.mul(select(high, 0.95, 0.55)), be));
      // the forearm goes up beside the shoulder
      If(right.and(carries.equal(1)), () =>
        beyond.assign(
          mix(
            beyond,
            -2.05,
            select(
              is('work', 'fish', 'chop', 'fell', 'lean', 'light', 'scoop', 'mow', 'rake', 'pitch'),
              busy.oneMinus(),
              1,
            ),
          ),
        ),
      );
      joint.assign(vec2(0.01, hinge.y.sub(ELBOW)));
    });
  // leaning over the work, from the hips up, and into a run
  const above = afoot ? isLeg.not().and(p.y.greaterThan(PIVOT)) : bool(false),
    le = select(
      above,
      select(
        act.equal(12),
        busy.mul(-0.22),
        select(
          act.equal(4),
          busy.mul(sin(t.mul(4)).mul(0.12).add(0.4)),
          effort.mul(effort).mul(select(act.equal(17), 0.4, 0.22)),
        ),
      ),
      0,
    ).toVar();
  const leans = (a: Act, by: Bit) => If(is(a).and(above), () => le.assign(busy.mul(by)));
  if (afoot) {
    leans('reap', sin(t.mul(2.7)).mul(0.06).add(0.72));
    leans('weed', 0.62);
    leans('scrub', sin(t.mul(6)).mul(0.12).add(0.62));
    leans('plunge', sin(t.mul(3.4)).mul(0.1).add(0.12));
    leans('sow', 0.08);
    leans('mow', 0.3);
    leans('rake', sin(t.mul(2.6)).mul(-0.1).add(0.24));
    leans(
      'pitch',
      ss(-0.2, 0.9, sin(t.mul(2.2)))
        .mul(-0.36)
        .add(0.34),
    );
    leans('sled', sin(t.mul(3)).mul(0.05).sub(0.14));
    leans('beat', sin(t.mul(BLOWS)).mul(0.05).add(0.1));
    leans('water', 0.2);
    leans('draw', sin(t.mul(3.6)).mul(0.08).add(0.25));
    leans('sweep', 0.16);
    leans('chop', float(0.42).sub(axe.mul(0.5)));
    leans('fell', float(0.16).add(axe.mul(-0.1)));
    leans('saw', sin(t.mul(5.4)).mul(0.07).add(0.32));
    leans('haul', sin(t.mul(2.8)).mul(0.14).add(0.42));
    leans('milk', 0.5);
    leans('groom', sin(t.mul(3.4)).mul(0.07).add(0.34));
    leans('steer', 0.16);
    leans('pray', 0.1);
    leans('row', cos(T0.mul(ROW)).mul(0.24).add(0.02));
    leans('scoop', sin(t.mul(2.6)).mul(-0.16).add(0.36));
    leans('bow', curtsy.mul(1.05));
    leans('duel', strike.mul(0.12).add(0.08));
  }
  const n = vec3(normalGeometry).toVar(),
    own = vec3(p).toVar();
  if (look === 'kit') If(limb.equal(DROPS), () => own.y.subAssign(fract(T0.mul(1.7).add(p.y.mul(9))).mul(0.3)));
  // wings beat in the air and lie along the back on the ground
  if (winged)
    If(limb.greaterThanEqual(WING).and(limb.lessThan(TAIL)), () => {
      const beat =
          look === 'moth'
            ? sin(T0.mul(17).add(M.w.mul(60)))
                .mul(1.05)
                .add(0.35)
            : mix(
                -1.35,
                sin(T0.mul(13).add(M.w.mul(60)))
                  .mul(0.85)
                  .mul(ss(-0.6, 0.2, sin(T0.mul(0.9).add(M.w.mul(90)))))
                  .add(0.15),
                ss(0.3, 1.2, speed),
              ),
        a = beat.mul(select(limb.equal(WING), 1, -1)).toVar();
      n.xy.assign(turned(n.xy, a));
      own.xy.assign(turned(own.xy.sub(hinge), a).add(hinge));
    });
  // first the lower half of a limb, then all of it
  const half = select(
      isLeg.or(limb.equal(ARM)).or(limb.equal(ARM + 1)),
      ss(0.016, -0.016, p.y.sub(joint.y)),
      select(limb.equal(TOOL).or(limb.equal(USED)), 1, 0),
    ).toVar(),
    bent = (a: Bit, by: Bit): Bit =>
      turned(turned(a.sub(joint), beyond.mul(by).negate()).add(joint).sub(hinge), be.negate()).add(hinge),
    hangs = isArm.and(limb.greaterThan(TOOL)).and(limb.notEqual(USED)).toVar();
  const q = vec3(own).toVar();
  If(hangs, () => {
    // goes where the hand goes, but stays upright
    const hand = vec2(AHEAD, hinge.y.sub(REACH)).toVar();
    q.zy.addAssign(bent(hand, 1).sub(hand));
  }).Else(() => {
    n.zy.assign(turned(n.zy, be.add(beyond.mul(half)).negate()));
    q.zy.assign(bent(own.zy, half));
  });
  // the head and the tail turn aside
  If(abs(aside).greaterThan(0.001), () => {
    n.xz.assign(turned(n.xz, aside));
    q.xz.assign(turned(q.xz.sub(vec2(0, limbs.y)), aside).add(vec2(0, limbs.y)));
  });
  n.zy.assign(turned(n.zy, le.negate()));
  q.zy.assign(turned(q.zy.sub(vec2(0, PIVOT)), le.negate()).add(vec2(0, PIVOT)));
  if (afoot)
    // shoulders turn against the hips, and the weight goes from one foot to the other
    If(isLeg.not(), () => {
      const twist = swing.mul(0.3).toVar(),
        sway = sin(stride).mul(min(speed, 1)).mul(0.055).toVar();
      n.xz.assign(turned(n.xz, twist));
      q.xz.assign(turned(q.xz, twist));
      q.xy.assign(turned(q.xy, sway));
      // breathing
      q.y.addAssign(
        sin(t.mul(1.9))
          .mul(0.006)
          .mul(ss(0.4, 0.8, p.y)),
      );
    });
  if (!afoot && !winged) {
    // galloping
    const pitch = cos(stride)
      .mul(effort)
      .mul(look === 'rabbit' ? 0.3 : hoofed ? 0.035 : 0.06);
    If(isLeg.not(), () => void q.zy.assign(turned(q.zy.sub(vec2(0, 0.2)), pitch).add(vec2(0, 0.2))));
  }
  q.y.addAssign(leap.mul(0.2));
  q.y.addAssign(
    (hoofed ? sin(stride).mul(sin(stride)) : abs(sin(stride))).mul(HOP[look] ?? 0.035).mul(min(speed, 1.5)),
  );
  // lying down, and sitting
  If(act.equal(2), () => {
    If(limb.equal(LEG).or(limb.equal(OTHER)), () => q.y.mulAssign(busy.mul(-0.8).add(1))).Else(() =>
      q.y.subAssign(busy.mul(LOW[look] ?? 0)),
    );
  });
  If(sits, () => q.y.subAssign(busy.mul(0.1)));
  if (afoot) {
    If(is('weed', 'scrub'), () => q.y.subAssign(busy.mul(0.13)));
    If(is('cheer'), () =>
      q.y.addAssign(
        abs(sin(t.mul(6)))
          .mul(0.09)
          .mul(busy),
      ),
    );
  }
  If(act.equal(12).or(is('sled')), () => q.y.subAssign(busy.mul(0.3)));
  // a skip in the step
  If(act.equal(16), () => q.y.addAssign(abs(sin(stride)).mul(min(speed, 1)).mul(0.07)));
  const nowhere = () => q.assign(vec3(0, 0.6, 0));
  if (look === 'kit') {
    // of all there is only the one is seen, and some parts of it only while it is used
    If(
      abs(limbs.w.sub(attribute('iT', 'vec3').x))
        .greaterThan(0.5)
        .or(limb.greaterThanEqual(USED).and(busy.lessThan(0.6).or(is('fish', 'water').not()))),
      nowhere,
    );
    lit.assign(0);
    tone.assign(vec3(attribute('aColor', 'vec3')));
    return place(q, spot(), n);
  }
  // put away: the lantern by day and when hands are full
  const held = U.night.lessThan(0.55).or(act.equal(4)).or(act.greaterThan(5));
  If(
    limb
      .equal(LANTERN)
      .or(limb.equal(LANTERN + 1))
      .and(held)
      // hands full of a lantern, or at work: no basket
      .or(
        look === 'dress'
          ? limb.equal(OTHER_HELD).and(held.not().or(act.equal(4)).or(act.greaterThan(17)).or(carries.greaterThan(0)))
          : bool(false),
      ),
    nowhere,
  );
  lit.assign(select(limb.equal(LANTERN), 1, 0));
  const tints = attribute('iT', 'vec3'),
    k = limbs.w;
  tone.assign(
    select(
      k.greaterThan(0.5),
      unpack(select(k.greaterThan(2.5), tints.z, select(k.greaterThan(1.5), tints.y, tints.x))).mul(
        attribute('aColor', 'vec3'),
      ),
      attribute('aColor', 'vec3'),
    ).mul(ss(0, 0.75, p.y).mul(0.3).add(0.8)),
  );
  return place(q, spot(), n);
};
/** Those with long legs swing them slowly, and not far: how much for their speed, and at most */
const CALM: Partial<Record<Shape, [number, number]>> = {
  horse: [0.24, 0.46],
  rider: [0.24, 0.46],
  stag: [0.3, 0.6],
  doe: [0.3, 0.6],
  cob: [0.26, 0.46],
  cow: [0.42, 0.42],
  goat: [0.42, 0.6],
};
const HOP: Partial<Record<Shape, number>> = {
    rabbit: 0.11,
    bird: 0,
    stork: 0.01,
    moth: 0,
    horse: 0.014,
    rider: 0.014,
    cob: 0.014,
    cow: 0.012,
    pig: 0.022,
  },
  EAT: Partial<Record<Shape, number>> = {
    hen: 1.5,
    duck: 1.2,
    stag: 1.55,
    doe: 1.55,
    horse: 1.45,
    cob: 1.4,
    cow: 1.15,
    goat: 1.4,
    pig: 0.6,
    stork: 1.7,
  };

const CAP = touch ? 90 : 240;
interface Crowd {
  mesh: T.InstancedMesh;
  move: T.InstancedBufferAttribute;
  tints: T.InstancedBufferAttribute;
  /** how many frames it has been there. In the first few it is drawn even if it is empty, so that its shader is ready. */
  age: number;
}
/** Those named one by one in `still`, `moving` and `crowd`, so each moves in a way of its own */
const OWN = new Set<Shape>([
  'blaze',
  'scaffold',
  'ladder',
  'cart',
  'coach',
  'boat',
  'hoist',
  'balloon',
  'hull',
  'ship',
  'snowman',
  'garland',
  'sledge',
  'wash',
  'kite',
  'rider',
  'bird',
  'moth',
  'hen',
  'duck',
  'stork',
  'sheep',
  'dog',
  'guard',
  'archer',
  'bard',
  'kit',
  'rabbit',
  'dress',
  'oak',
]);
/**
 * All who move alike share a material. Putting one together takes long enough to be seen as a halt when somebody new
 * comes into view.
 */
const alike = new Map<string, T.Material>();
const keyOf = (look: Shape) =>
  OWN.has(look)
    ? look
    : GLOWS.has(look)
      ? 'glows'
      : THINGS.has(look)
        ? 'thing'
        : JSON.stringify([ANIMALS.has(look), CALM[look], HOP[look], EAT[look], LOW[look]]);
const materialOf = (look: Shape) => {
  const key = keyOf(look);
  let m = alike.get(key);
  if (!m)
    alike.set(
      key,
      (m = patch({
        gloss: [0.1, 12, 1],
        snow: false,
        turns: look === 'oak',
        at: moving(look),
        color: () => tone,
        shines: () => (look === 'blaze' ? tone.mul(3.4) : vec3(5, 2.4, 0.5).mul(lit)),
      })),
    );
  return m;
};
function crowd(look: Shape): Crowd {
  const g = look === 'kit' ? kits() : FIGURES[look](),
    add = (name: string, n: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(CAP * n), n);
      a.setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    },
    move = add('iM', 4),
    tints = add('iT', 3);
  const mesh = new T.InstancedMesh(g, materialOf(look), CAP);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  // after the houses that hide them, before the ground they hide
  mesh.renderOrder = -2;
  scene.add(mesh);
  return { mesh, move, tints, age: 0 };
}
const crowds = {} as Partial<Record<Shape, Crowd>>;
/** Make ready for one more of those who live here, and then of those who may come. For a quiet moment: it takes a while. */
export function meetCreature() {
  const next =
    (['kit', ...beings.map((b) => b.look)] as Shape[]).find((look) => !crowds[look]) ??
    // of the rest, one for each way to move will do
    (Object.keys(FIGURES) as Look[]).find((look) => !alike.has(keyOf(look)));
  if (next) crowds[next] ??= crowd(next);
}

/** The real shadows are only redrawn when the village changes, so those who move have a soft one of their own */
const shade = new T.InstancedMesh(new T.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), new T.NodeMaterial(), CAP * 2);
Object.assign(shade.material, {
  transparent: true,
  depthWrite: false,
  fog: false,
  lights: false,
  polygonOffset: true,
  polygonOffsetFactor: -4,
  polygonOffsetUnits: -4,
  positionNode: Fn(() => place(positionGeometry))(),
  fragmentNode: vec4(0.06, 0.07, 0.05, ss(1, 0.25, length(positionGeometry.xz.mul(2))).mul(0.42)),
});
shade.frustumCulled = false;
shade.renderOrder = 1;
scene.add(shade);

/** What people say has no words: a few painted signs in a bubble */
const TALK = 40;
function signs() {
  const c = document.createElement('canvas');
  c.width = 128 * SAYS.length;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.lineWidth = 7;
  g.lineCap = g.lineJoin = 'round';
  SAYS.forEach((what, i) => {
    g.setTransform(1, 0, 0, 1, i * 128, 0);
    g.strokeStyle = '#2b2118';
    g.fillStyle = '#fbf3df';
    const p = new Path2D(
      what === 'cross'
        ? 'M64 8 78 24 98 14 98 34 120 40 106 56 118 74 96 78 90 96 72 88 60 120 52 88 32 96 30 78 8 72 22 56 10 38 32 34 34 14 52 24Z'
        : 'M20 14H108Q118 14 118 26V76Q118 88 108 88H72L58 114 52 88H20Q10 88 10 76V26Q10 14 20 14Z',
    );
    g.fill(p);
    g.stroke(p);
    g.fillStyle = g.strokeStyle = what === 'cross' ? '#b5432f' : what === 'heart' ? '#d0574a' : '#5c4a3a';
    if (what === 'chat')
      for (const x of [40, 64, 88]) {
        g.beginPath();
        g.arc(x, 52, 7.5, 0, 7);
        g.fill();
      }
    if (what === 'cross') g.stroke(new Path2D('M38 56C44 40 56 44 50 56S66 70 68 54M84 36V56M84 70V71'));
    if (what === 'heart')
      g.fill(new Path2D('M64 78C28 54 40 28 56 32 61 33 63 37 64 41 65 37 67 33 72 32 88 28 100 54 64 78Z'));
    if (what === 'tune') {
      g.stroke(new Path2D('M52 68V32L84 26V62'));
      for (const [x, y] of [
        [45, 69],
        [77, 63],
      ] as const) {
        g.beginPath();
        g.ellipse(x, y, 10, 8, -0.3, 0, 7);
        g.fill();
      }
    }
  });
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
const painting = signs(),
  say = spots(
    TALK,
    { aSay: 2 },
    (p) => {
      const what = attribute('aSay', 'vec2'),
        far = cameraViewMatrix.mul(vec4(p, 1)).z.negate();
      // at most 120 pixels high
      return { at: p, size: min(min(1, what.y.mul(5)).mul(0.5), far.mul(120).div(U.px)), pass: what.x };
    },
    (what, q) => {
      const c = texture(
        painting,
        vec2(
          q.x
            .mul(0.5)
            .add(0.5)
            .add(floor(what.add(0.5)))
            .div(SAYS.length),
          q.y.mul(0.5).add(0.5),
        ),
      )
        .level(0)
        .toVar();
      If(c.a.lessThan(0.05), () => void Discard());
      return vec4(c.rgb.mul(0.9), c.a);
    },
  );
say.mesh.renderOrder = 4;

const M = new T.Matrix4(),
  Q = new T.Quaternion(),
  L = new T.Quaternion(),
  E = new T.Euler(),
  V = new T.Vector3(),
  N = new T.Vector3(),
  Z = new T.Vector3(),
  UP = new T.Vector3(0, 1, 0),
  col = new T.Color();
const SMALL = new Set<Look>([
    'sheep',
    'horse',
    'hen',
    'stag',
    'doe',
    'rabbit',
    'dog',
    'cat',
    'cow',
    'cob',
    'pig',
    'goat',
  ]),
  WIDE: Partial<Record<Look, [number, number]>> = {
    sheep: [0.72, 1.05],
    rider: [0.8, 1.6],
    horse: [0.7, 1.5],
    cart: [1.1, 1.7],
    coach: [1.3, 2.4],
    balloon: [4.4, 4.4],
    hull: [1.5, 4.2],
    fir: [2, 2],
    oak: [2, 2],
    hen: [0.34, 0.42],
    duck: [0.36, 0.55],
    stag: [0.55, 1.15],
    doe: [0.55, 1.1],
    rabbit: [0.26, 0.4],
    dog: [0.3, 0.6],
    cat: [0.2, 0.42],
    cow: [0.85, 1.5],
    cob: [0.8, 1.55],
    pig: [0.52, 0.95],
    goat: [0.42, 0.85],
    plough: [0.4, 1.1],
    stack: [2.3, 2.3],
    heap: [1.7, 1.7],
    pyre: [2.6, 2.6],
    stall: [2.1, 1.5],
    bale: [1, 0.7],
    sledge: [0.5, 0.9],
    yule: [2.6, 2.6],
    booth: [2.2, 1.6],
    gifts: [1.1, 0.9],
    bird: [0.3, 0.3],
    moth: [0.12, 0.12],
    stork: [0.4, 0.6],
  };
const FAR = touch ? 80 : 120,
  /** what is held is too small to be seen from any further away */
  NEAR = 55,
  /** swings, flames and such belong to something that is always there, so they are seen as far away as that matters */
  farOf = (look: Look) => (THINGS.has(look) && !LITTLE.has(look) ? FIRES : FAR);
/** What the camera sees, to leave out everyone else */
const view = new T.Frustum(),
  ball = new T.Sphere(new T.Vector3(), 2.2);
/** Colours as the shader wants them. There are only a few, worn by many. */
const dyes = new Map<string, number>();
const dye = (t: string) => {
  let n = dyes.get(t);
  if (n === undefined) dyes.set(t, (n = pack(col.set(t))));
  return n;
};

/** Show everyone who is near enough to be seen */
export function drawCreatures() {
  const n: Partial<Record<Shape, number>> = {};
  let shadows = 0,
    bubbles = 0;
  cam.updateMatrixWorld();
  view.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem);
  for (const b of indoors.length ? [...beings, ...indoors] : beings) {
    if (b.here < 0.02) continue;
    // first a rough look, before their exact place is worked out
    const away = Math.hypot(b.x - cam.position.x, groundAt(b.x, b.z) - cam.position.y, b.z - cam.position.z);
    const far = farOf(b.look);
    if (away > far) continue;
    // they may be up on a roof or in a window
    const pose = b.pose?.(b, U.t.value);
    ball.center.set(b.x, (pose?.y ?? groundAt(b.x, b.z)) + 0.8 + (b.up ?? 0), b.z);
    ball.radius =
      b.look === 'balloon'
        ? 9
        : b.look === 'ship'
          ? 6
          : b.look === 'hull'
            ? 3.2
            : b.look === 'garland'
              ? 6
              : b.look === 'yule'
                ? 4
                : 2.2;
    if (!view.intersectsSphere(ball)) continue;
    const swims = b.look === 'duck',
      y = pose
        ? pose.y
        : swims
          ? Math.max(groundAt(b.x, b.z), samp(W, b.x, b.z), 0)
          : (b.level?.(b.x, b.z) ?? floorAt(b.x, b.z));
    V.set(pose?.x ?? b.x, y, pose?.z ?? b.z);
    const c = (crowds[b.look] ??= crowd(b.look)),
      i = n[b.look] ?? 0;
    if (i >= CAP) continue;
    n[b.look] = i + 1;
    const e = 0.25,
      // pops up a little too big before it settles, like the buildings do
      q = b.here - 1,
      // and shrinks away in the distance
      size = b.size * Math.max(0.001, 1 + 2.7 * q * q * q + 1.7 * q * q) * Math.min(1, (far - away) / 8 + 0.01);
    if (pose || swims || y > groundAt(b.x, b.z) + 0.05) N.copy(UP);
    else
      N.set(
        groundAt(b.x - e, b.z) - groundAt(b.x + e, b.z),
        2 * e,
        groundAt(b.x, b.z - e) - groundAt(b.x, b.z + e),
      ).normalize();
    // people stand upright, animals along the slope
    L.setFromUnitVectors(UP, SMALL.has(b.look) ? N : UP);
    const up = b.up ?? 0;
    V.y += up;
    // in bed: on the back, with the head behind
    const lies = b.act === 'sleep' && !b.route.length && !b.halt;
    M.compose(
      V,
      Q.setFromEuler(E.set(pose?.pitch ?? (lies ? -Math.PI / 2 : 0), pose?.a ?? b.a, 0, 'YXZ')).premultiply(L),
      Z.setScalar(size),
    );
    V.y -= up;
    c.mesh.setMatrixAt(i, M);
    const kit = b.look === 'rider' ? undefined : kitOf(b),
      hold = b.settled + (kit ? (kit === 'barrow' ? 6 : SHOULDERED.has(kit) ? 2 : 4) : 0),
      does = ACTS.indexOf(busyWith(b)) + (b.s % 97) / 100;
    c.move.setXYZW(i, b.step, b.v / b.size, hold, does);
    c.tints.setXYZ(i, dye(b.tints[0]), dye(b.tints[1]), dye(b.tints[2]));
    if (kit && away < NEAR && (n.kit ?? 0) < CAP) {
      const k = (crowds.kit ??= crowd('kit')),
        j = n.kit ?? 0;
      n.kit = j + 1;
      k.mesh.setMatrixAt(j, M);
      k.move.setXYZW(j, b.step, b.v / b.size, hold, does);
      k.tints.setXYZ(j, KITS.indexOf(kit) + 1, 0, 0);
    }
    if (b.say && bubbles < TALK) {
      say.at.setXYZ(bubbles, V.x, y + (b.look === 'rider' ? 2.05 : 1.5) * size, V.z);
      say.rest.aSay!.setXY(bubbles++, SAYS.indexOf(b.say.what), b.say.time);
    }
    if (shadows >= shade.instanceMatrix.count || (THINGS.has(b.look) && !SHADED.has(b.look))) continue;
    // on the ground under whoever is in the air
    if (pose) V.y = b.act === 'skate' ? y : Math.max(groundAt(V.x, V.z), Math.min(y, floorAt(V.x, V.z)));
    L.setFromUnitVectors(UP, N);
    const [wide, long] = WIDE[b.look] ?? [0.5, 0.5];
    M.compose(
      V.addScaledVector(N, 0.03),
      Q.setFromEuler(E.set(0, b.a, 0)).premultiply(L),
      Z.set(size * wide, size, size * long),
    );
    shade.setMatrixAt(shadows++, M);
  }
  say.geometry.instanceCount = bubbles;
  say.mesh.visible = bubbles > 0;
  say.at.needsUpdate = say.rest.aSay!.needsUpdate = true;
  shade.count = shadows;
  if (shadows) shade.instanceMatrix.needsUpdate = true;
  for (const [k, c] of Object.entries(crowds) as [Shape, Crowd][]) {
    c.mesh.count = n[k] ?? 0;
    // most kinds are nowhere to be seen, and even nothing takes a while to draw
    c.mesh.visible = c.mesh.count > 0 || c.age++ < 3;
    if (c.mesh.count) for (const a of [c.mesh.instanceMatrix, c.move, c.tints]) a.needsUpdate = true;
  }
}
