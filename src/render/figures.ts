import * as T from 'three/webgpu';
import { CRANE, SEESAW, SWINGS } from '../core/fun';
import { hash } from '../core/math';
import { HOOP, TIERS } from '../life/toys';
import { BAR } from '../life/rugs';
import { KITS, type Kit, type Look } from '../life/being';

/**
 * The shapes of people and animals. All of them look carved with a knife: rings of a few corners, joined by flat
 * triangles that each have a shade of their own.
 */

/** Which part of the body something belongs to, and so how it moves. Known to the shader in creatures.ts. */
export const BODY = 0,
  LEG = 1,
  OTHER = 2,
  HEAD = 3,
  ARM = 4,
  OTHER_ARM = 5,
  /** in the right hand, and turned with it */
  TOOL = 6,
  /** in the left hand after dark. 8 is the top of it. */
  LANTERN = 7,
  WING = 9,
  OTHER_WING = 10,
  TAIL = 11,
  /** always in the hand, and always upright */
  HELD = 12,
  OTHER_HELD = 13,
  /** part of a tool that is only there while it is used */
  USED = 14,
  /** drops that fall from what is in the hand */
  DROPS = 15;
/** From the shoulder to the elbow and to the hand, straight down, and how far ahead the hand is */
export const ELBOW = 0.13,
  REACH = 0.27,
  AHEAD = 0.03,
  /** where the right hand of a grown-up is */
  HAND = [0.243, 0.44] as const;

type Corner = readonly [x: number, y: number, z: number];
type Mesh = T.Vector3[];
/** A colour, or the number of one of the tints of whoever it belongs to */
type Paint = string | 1 | 2 | 3;
/** What a part of the body is, and what it turns about */
type Joint = readonly [limb: number, y: number, z: number];

const v3 = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
/** Rings of as many corners each, one after the other, closed at both ends */
function rings(list: T.Vector3[][], flip = false): Mesh {
  const out: Mesh = [],
    tri = (a: T.Vector3, b: T.Vector3, c: T.Vector3) => {
      if (b.clone().sub(a).cross(c.clone().sub(a)).length() < 1e-7) return;
      if (flip) out.push(a, c, b);
      else out.push(a, b, c);
    },
    first = list[0]!,
    last = list[list.length - 1]!,
    n = first.length;
  for (let i = 0; i + 1 < list.length; i++)
    for (let k = 0; k < n; k++) {
      const m = (k + 1) % n,
        [a, b, c, d] = [list[i]![k]!, list[i]![m]!, list[i + 1]![m]!, list[i + 1]![k]!];
      if ((i + k) % 2) {
        tri(a, b, c);
        tri(a, c, d);
      } else {
        tri(a, b, d);
        tri(b, c, d);
      }
    }
  for (let k = 1; k + 1 < n; k++) {
    tri(first[0]!, first[k + 1]!, first[k]!);
    tri(last[0]!, last[k]!, last[k + 1]!);
  }
  return out;
}
type Ring = readonly [at: number, w: number, d?: number, x?: number, z?: number];
const round = (n: number, fn: (s: number, c: number) => T.Vector3) =>
  Array.from({ length: n }, (_, k) => {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    return fn(Math.sin(a), Math.cos(a));
  });
/** Standing up. Each ring: height, half its width and depth, and where its middle is */
const up = (list: Ring[], n = 6) =>
  rings(list.map(([y, w, d = w, x = 0, z = 0]) => round(n, (s, c) => v3(x + s * w, y, z + c * d))));
/** Lying along z. Each ring: how far forward, half its width and height, and how high up and far aside its middle is */
const lie = (list: Ring[], n = 6) =>
  rings(
    list.map(([z, w, h = w, y = 0, x = 0]) => round(n, (s, c) => v3(x + s * w, y + c * h, z))),
    true,
  );
function rod(a: Corner, b: Corner, thick: number, end = thick, n = 4): Mesh {
  const from = v3(...a),
    to = v3(...b).sub(from),
    q = new T.Quaternion().setFromUnitVectors(v3(0, 1, 0), to.clone().normalize());
  return up(
    [
      [0, thick],
      [to.length(), end],
    ],
    n,
  ).map((v) => v.clone().applyQuaternion(q).add(from));
}
/** A thin plate with these corners, in order around its front */
function plate(corners: Corner[], thick = 0.015): Mesh {
  const f = corners.map((c) => v3(...c)),
    n = f[1]!.clone().sub(f[0]!).cross(f[2]!.clone().sub(f[0]!)).normalize().multiplyScalar(thick);
  return rings([f.map((p) => p.clone().sub(n)), f.map((p) => p.clone().add(n))]);
}
const box = (x: number, y: number, z: number, w: number, h: number, d: number) =>
  plate(
    [
      [x - w / 2, y - h / 2, z],
      [x + w / 2, y - h / 2, z],
      [x + w / 2, y + h / 2, z],
      [x - w / 2, y + h / 2, z],
    ],
    d / 2,
  );
/** The same plate on the other side of the body */
const mirror = (side: number, corners: Corner[], thick?: number) => {
  const c = corners.map(([x, y, z]): Corner => [x * side, y, z]);
  return plate(side > 0 ? c : c.reverse(), thick);
};

const INK = '#2b2118',
  IRON = '#7d868b',
  WOOD = '#8f6a48',
  BOOT = '#4f3a2b',
  LINEN = '#efe4cb';

class Figure {
  private data = { position: [] as number[], normal: [] as number[], aColor: [] as number[], aLimb: [] as number[] };
  /** how far corners stray from where they should be */
  constructor(private rough = 0.006) {}
  add(g: Mesh, paint: Paint, [limb, y, z]: Joint = [BODY, 0, 0], rough = this.rough) {
    const { position, normal, aColor, aLimb } = this.data,
      c = new T.Color(typeof paint === 'string' ? paint : '#fff'),
      stray = (v: T.Vector3) => {
        const [a, b, d] = [v.x, v.y, v.z].map((q) => Math.round(q * 500) / 7) as [number, number, number],
          off = (p: number, q: number) => (hash(p, q) - 0.5) * 2 * rough;
        // feet stay on the ground
        return v3(v.x + off(a + d * 3, b), v.y + (v.y < 0.03 ? 0 : off(b + a * 3, d)), v.z + off(d + b * 3, a));
      };
    for (let i = 0; i < g.length; i += 3) {
      const p = [stray(g[i]!), stray(g[i + 1]!), stray(g[i + 2]!)],
        n = p[1]!.clone().sub(p[0]!).cross(p[2]!.clone().sub(p[0]!)).normalize(),
        shade = 1 + (hash(i + g.length, Math.round(n.x * 90)) - 0.5) * 0.14;
      for (const v of p) {
        position.push(v.x, v.y, v.z);
        normal.push(n.x, n.y, n.z);
        aColor.push(c.r * shade, c.g * shade, c.b * shade);
        aLimb.push(y, z, limb, typeof paint === 'string' ? 0 : paint);
      }
    }
    return this;
  }
  done() {
    const out = new T.BufferGeometry();
    for (const [k, v] of Object.entries(this.data))
      out.setAttribute(k, new T.Float32BufferAttribute(v, k === 'aLimb' ? 4 : 3));
    return out;
  }
}

/* ---- people ---- */
interface Build {
  /** length of the legs */
  leg: number;
  /** height and half the width of the hem of the coat, the waist and the shoulders */
  hem: [number, number];
  waist: [number, number];
  shoulder: [number, number];
  /** bottom of the head, how high it is and half its width */
  head: [number, number, number];
}
const GROWN: Build = {
    leg: 0.38,
    hem: [0.27, 0.2],
    waist: [0.48, 0.155],
    shoulder: [0.77, 0.19],
    head: [0.78, 0.34, 0.165],
  },
  STOUT: Build = { ...GROWN, waist: [0.48, 0.185], shoulder: [0.77, 0.21] },
  CHILD: Build = {
    leg: 0.36,
    hem: [0.25, 0.205],
    waist: [0.42, 0.155],
    shoulder: [0.65, 0.175],
    head: [0.66, 0.41, 0.205],
  };
interface Dress {
  coat: Paint;
  sleeve?: Paint;
  hair?: string;
  legs?: string;
  hat: 'cap' | 'straw' | 'scarf' | 'helm' | 'feather' | 'none';
  /** down to the feet */
  long?: boolean;
  apron?: string;
  beard?: boolean;
  /** in the colour of the hat */
  cape?: boolean;
  /** in a tabard, with a shield, and a spear to stand guard with */
  armed?: boolean;
  spear?: boolean;
  basket?: boolean;
  /** a bow in the left hand, or something to play on */
  bow?: boolean;
  lute?: boolean;
}
function person(b: Build, o: Dress, f = new Figure(), lift = 0): Figure {
  const n = 6,
    deep = 0.78,
    { coat, hair = '#6b4a32', legs = '#6d5a48' } = o,
    [hy, hr] = o.long ? [0.05, b.hem[1] * 1.22] : b.hem,
    [wy, wr] = b.waist,
    [sy, sr] = b.shoulder,
    [low, high, r] = b.head,
    joint = (limb: number, y: number): Joint => [limb, y + lift, 0],
    add = (g: Mesh, paint: Paint, j: Joint = [BODY, 0, 0], rough?: number) =>
      f.add(lift ? g.map((v) => v.clone().setY(v.y + lift)) : g, paint, j, rough),
    head = joint(HEAD, low);
  add(
    up([
      [hy, hr, hr * 0.86],
      [wy, wr, wr * deep],
      [sy - 0.07, sr, sr * 0.72],
      [sy, sr * 0.62, sr * 0.52],
    ]),
    coat,
  );
  add(
    up([
      [wy - 0.03, wr * 1.07, wr * deep * 1.1],
      [wy + 0.025, wr * 1.06, wr * deep * 1.08],
    ]),
    '#5d4330',
  );
  // neck, head and nose
  add(
    up([
      [low - 0.03, r * 0.42],
      [low + 0.05, r * 0.42],
    ]),
    3,
    head,
  );
  add(
    up([
      [low, r * 0.55, r * 0.6, 0, 0.012],
      [low + high * 0.3, r * 0.96, r],
      [low + high * 0.7, r, r * 0.98],
      [low + high, r * 0.6, r * 0.62],
    ]),
    3,
    head,
  );
  const face = r * 0.86,
    brow = low + high * 0.8;
  add(
    rings([
      [
        v3(-r * 0.17, low + high * 0.36, face * 0.96),
        v3(r * 0.17, low + high * 0.36, face * 0.96),
        v3(0, low + high * 0.62, face * 0.96),
      ],
      [
        v3(-0.008, low + high * 0.37, face + r * 0.36),
        v3(0.008, low + high * 0.37, face + r * 0.36),
        v3(0, low + high * 0.42, face + r * 0.32),
      ],
    ]),
    3,
    head,
    0,
  );
  for (const e of [-1, 1]) add(box(e * r * 0.42, low + high * 0.54, face + 0.006, 0.027, 0.042, 0.02), INK, head, 0);
  // hair, or the scarf over it
  const back = -r * 0.24;
  if (o.hat === 'scarf') {
    add(
      up([
        [low - 0.005, r * 0.8, r * 0.62, 0, back * 1.5],
        [low + high * 0.42, r * 1.1, r * 0.86, 0, back],
        [low + high * 0.78, r * 1.12, r * 1.02, 0, back * 0.75],
        [low + high * 1.08, r * 0.55, r * 0.55, 0, back * 0.6],
      ]),
      2,
      head,
    );
    add(rod([0, low + high * 0.2, -r * 0.85], [0, low - high * 0.3, -r * 1.5], r * 0.34, r * 0.06), 2, head);
  } else
    add(
      up([
        [low + high * 0.42, r * 1.02, r * 0.84, 0, back],
        [low + high * 0.74, r * 1.08, r * 0.96, 0, back * 0.8],
        [low + high * 1.05, r * 0.6, r * 0.6, 0, back * 0.4],
      ]),
      hair,
      head,
    );
  if (o.hat === 'none')
    // a tuft that will not lie down
    add(rod([r * 0.2, low + high, 0], [r * 0.5, low + high * 1.2, -r * 0.3], r * 0.28, 0.004), hair, head);
  if (o.hat === 'straw') {
    add(
      up(
        [
          [brow - 0.02, r * 2],
          [brow + 0.012, r * 1.9],
          [brow + 0.03, r * 1.02],
          [brow + high * 0.52, r * 0.62],
        ],
        7,
      ),
      2,
      head,
    );
    add(
      up(
        [
          [brow + 0.028, r * 1.09],
          [brow + 0.07, r * 1.03],
        ],
        7,
      ),
      '#a65f4e',
      head,
    );
  }
  if (o.hat === 'cap')
    add(
      up([
        [brow - 0.03, r * 1.1],
        [brow + 0.03, r * 1.28, r * 1.26],
        [brow + high * 0.3, r * 0.95, r * 0.95, r * 0.18, -0.02],
        [brow + high * 0.42, r * 0.2, r * 0.2, r * 0.55, -0.05],
      ]),
      2,
      head,
    );
  if (o.hat === 'helm') {
    add(
      up([
        [brow - 0.045, r * 1.55],
        [brow - 0.015, r * 1.5],
        [brow + 0.01, r * 1.1],
        [brow + high * 0.28, r * 0.72],
        [brow + high * 0.44, r * 0.08],
      ]),
      2,
      head,
    );
    add(box(0, low + high * 0.55, face + 0.03, 0.03, high * 0.4, 0.03), 2, head);
  }
  if (o.hat === 'feather') {
    add(
      up([
        [brow - 0.02, r * 1.55],
        [brow + 0.03, r * 1.75],
        [brow + 0.035, r * 1.05],
        [brow + high * 0.34, r * 0.95],
      ]),
      2,
      head,
    );
    add(
      plate(
        [
          [r * 0.9, brow + 0.05, 0],
          [r * 1.15, brow + 0.12, -r * 0.7],
          [r * 1.05, brow + 0.36, -r * 1.6],
          [r * 0.95, brow + 0.22, -r * 0.7],
        ],
        0.01,
      ),
      '#f3ead2',
      head,
    );
  }
  if (o.beard)
    add(
      up(
        [
          [low - high * 0.42, r * 0.1, r * 0.1, 0, r * 0.75],
          [low - 0.01, r * 0.62, r * 0.4, 0, r * 0.55],
          [low + high * 0.34, r * 0.88, r * 0.5, 0, r * 0.5],
        ],
        5,
      ),
      hair,
      head,
    );
  // something in front, and something behind
  const front = (q: number) => q * 0.9 * deep + 0.022;
  if (o.apron || o.armed) {
    const paint = o.apron ?? 1;
    add(
      plate(
        [
          [-hr * 0.52, hy + 0.04, front(hr * 1.05)],
          [hr * 0.52, hy + 0.04, front(hr * 1.05)],
          [wr * 0.62, wy, front(wr * 1.1)],
          [-wr * 0.62, wy, front(wr * 1.1)],
        ],
        0.012,
      ),
      paint,
    );
    add(
      plate(
        [
          [-wr * 0.55, wy, front(wr * 1.1)],
          [wr * 0.55, wy, front(wr * 1.1)],
          [wr * 0.42, sy - 0.13, front(sr * 0.92)],
          [-wr * 0.42, sy - 0.13, front(sr * 0.92)],
        ],
        0.012,
      ),
      paint,
    );
  }
  if (o.cape) {
    add(
      plate(
        [
          [sr * 0.8, sy - 0.02, -sr * 0.42],
          [-sr * 0.8, sy - 0.02, -sr * 0.42],
          [-hr * 1.35, hy + 0.02, -hr * 1.25],
          [hr * 1.35, hy + 0.02, -hr * 1.25],
        ],
        0.014,
      ),
      2,
    );
    add(
      up([
        [sy - 0.075, sr * 1.08, sr * 0.86],
        [sy + 0.015, sr * 0.7, sr * 0.62],
      ]),
      LINEN,
    );
  }
  // arms, in one piece with a joint at the elbow
  const top = sy - 0.06,
    hx = HAND[0],
    hand = top - REACH;
  for (const e of [1, -1]) {
    const arm = joint(e > 0 ? ARM : OTHER_ARM, top),
      part = (list: Ring[], paint: Paint) =>
        add(
          up(
            list.map(([y, w, d, x, z]) => [y, w, d, e * x!, z]),
            4,
          ),
          paint,
          arm,
          0.003,
        );
    part(
      [
        [hand + 0.05, 0.058, 0.058, hx - 0.006, 0.024],
        [top - ELBOW, 0.063, 0.063, (sr + hx) / 2 + 0.008, 0.01],
        [top - 0.01, 0.068, 0.068, sr + 0.004, 0],
        [top + 0.03, 0.04, 0.045, sr - 0.03, 0],
      ],
      o.sleeve ?? coat,
    );
    part(
      [
        [hand - 0.03, 0.03, 0.034, hx, AHEAD],
        [hand + 0.02, 0.044, 0.046, hx, AHEAD],
        [hand + 0.055, 0.036, 0.036, hx - 0.004, 0.026],
      ],
      3,
    );
  }
  // legs, with a joint at the knee
  if (!lift)
    for (const e of [1, -1]) {
      const l: Joint = [e > 0 ? LEG : OTHER, b.leg, 0],
        x = e * b.hem[1] * 0.42;
      f.add(
        up(
          [
            [0.06, 0.052, 0.054, x, -0.004],
            [b.leg * 0.5, 0.06, 0.062, x, 0.012],
            [b.leg + 0.04, 0.068, 0.07, x],
          ],
          5,
        ),
        legs,
        l,
        0.003,
      );
      f.add(
        up(
          [
            [0.055, 0.058, 0.06, x, -0.004],
            [0.12, 0.062, 0.064, x, 0],
          ],
          5,
        ),
        BOOT,
        l,
        0.003,
      );
      f.add(
        lie(
          [
            [-0.06, 0.056, 0.05, 0.05, x],
            [0.03, 0.062, 0.05, 0.05, x],
            [0.125, 0.048, 0.026, 0.028, x],
          ],
          4,
        ),
        BOOT,
        l,
        0,
      );
    }
  const right = joint(HELD, top),
    left = joint(OTHER_HELD, top);
  if (o.spear) {
    const x = hx + 0.02,
      z = 0.09;
    add(rod([x, 0.02, z], [x, 1.45, z], 0.016), WOOD, right, 0);
    add(
      up(
        [
          [1.44, 0.03, 0.012, x, z],
          [1.5, 0.05, 0.016, x, z],
          [1.68, 0.003, 0.003, x, z],
        ],
        4,
      ),
      '#c9d1d6',
      right,
      0,
    );
  }
  if (o.armed) {
    const s = hx + 0.07,
      c = hand + 0.05;
    add(
      mirror(-1, [
        [s, c - 0.22, 0.03],
        [s, c - 0.02, -0.12],
        [s, c + 0.18, -0.11],
        [s, c + 0.21, 0.03],
        [s, c + 0.18, 0.17],
        [s, c - 0.02, 0.18],
      ]),
      1,
      left,
      0,
    );
    add(
      mirror(-1, [
        [s + 0.02, c - 0.02, 0.03 - 0.04],
        [s + 0.02, c + 0.05, 0.03],
        [s + 0.02, c - 0.02, 0.03 + 0.04],
      ]),
      LINEN,
      left,
      0,
    );
  }
  if (o.bow) {
    const x = -hx,
      z = AHEAD + 0.03,
      bend: [number, number][] = [
        [-0.42, -0.14],
        [-0.25, -0.02],
        [0, 0.03],
        [0.25, -0.02],
        [0.42, -0.14],
      ];
    for (let i = 0; i < 4; i++) {
      const [[a, b], [c, d]] = [bend[i]!, bend[i + 1]!];
      add(rod([x, hand + a, z + b], [x, hand + c, z + d], 0.016, 0.016), '#8a5a35', left, 0);
    }
    add(rod([x, hand - 0.42, z - 0.14], [x, hand + 0.42, z - 0.14], 0.005), LINEN, left, 0);
    // a quiver on the back
    add(rod([0.1, wy - 0.02, -sr * 0.9], [-0.08, sy + 0.04, -sr * 0.95], 0.05, 0.06, 5), '#7a4f34');
    for (const e of [-0.03, 0, 0.03])
      add(rod([-0.08 + e, sy, -sr * 0.95], [-0.12 + e, sy + 0.16, -sr], 0.012, 0.022), LINEN);
  }
  if (o.lute) {
    const z = sr * 0.72 + 0.07,
      y = wy + 0.05;
    add(
      up(
        [
          [y - 0.15, 0.05, 0.03, 0.08, z],
          [y - 0.08, 0.12, 0.05, 0.07, z],
          [y + 0.02, 0.115, 0.05, 0.03, z],
          [y + 0.11, 0.03, 0.025, -0.03, z],
        ],
        7,
      ),
      '#c08a4a',
      [BODY, 0, 0],
      0,
    );
    add(rod([-0.02, y + 0.08, z + 0.02], [-0.26, y + 0.27, z + 0.02], 0.02, 0.018), '#6b4731', [BODY, 0, 0], 0);
    add(rod([-0.25, y + 0.26, z + 0.02], [-0.31, y + 0.27, z - 0.05], 0.022, 0.018), '#6b4731', [BODY, 0, 0], 0);
    add(box(0.055, y - 0.03, z + 0.052, 0.06, 0.06, 0.01), INK, [BODY, 0, 0], 0);
  }
  if (o.basket) {
    const x = -hx - 0.03;
    add(
      up([
        [hand - 0.2, 0.07, 0.06, x, AHEAD],
        [hand - 0.06, 0.105, 0.085, x, AHEAD],
      ]),
      '#c49a5e',
      left,
    );
    add(
      up(
        [
          [hand - 0.07, 0.08, 0.06, x, AHEAD],
          [hand - 0.02, 0.04, 0.03, x, AHEAD],
        ],
        5,
      ),
      '#b5573f',
      left,
    );
  }
  // the lantern
  add(
    up(
      [
        [hand - 0.21, 0.055],
        [hand - 0.08, 0.075],
      ].map(([y, w]) => [y!, w!, w!, -hx, AHEAD]),
      4,
    ),
    '#ffd27a',
    joint(LANTERN, top),
    0,
  );
  add(
    up(
      [
        [hand - 0.085, 0.095],
        [hand - 0.02, 0.012],
      ].map(([y, w]) => [y!, w!, w!, -hx, AHEAD]),
      4,
    ),
    '#39424a',
    joint(LANTERN + 1, top),
    0,
  );
  return f;
}

/* ---- on four legs ---- */
interface Beast {
  leg: number;
  /** half its width and height, and its length */
  w: number;
  h: number;
  l: number;
  /** how far up and ahead the head is, and how thick the neck is at both ends */
  neck: [number, number, number, number];
  /** length, and half its width and height */
  head: [number, number, number];
  /** out, up, ahead, and how thick */
  ear: [number, number, number, number];
  thin: number;
  /** up, back, and how thick at both ends */
  tail: [number, number, number, number];
  coat: Paint;
  face?: Paint;
  nose?: Paint;
  belly?: Paint;
  legs?: Paint;
  hoof?: string;
  brush?: Paint;
  wool?: boolean;
  mane?: string;
  horns?: Paint;
  saddle?: string;
  /** in patches over the coat */
  spots?: Paint;
  eye?: number;
  rough?: number;
}
function beast(o: Beast): { f: Figure; top: number } {
  const f = new Figure(o.rough ?? 0.007),
    { leg: L, w, h, l, coat } = o,
    face = o.face ?? coat,
    y = L + h * 0.75,
    head: Joint = [HEAD, y + h * 0.3, l * 0.38],
    body = (list: [number, number, number][]) => list.map(([z, a, b]): Ring => [z * l, a * w, b * h, y]);
  if (o.wool)
    f.add(
      lie(
        body([
          [-0.56, 0.45, 0.5],
          [-0.42, 0.95, 0.92],
          [-0.24, 1.06, 1.1],
          [-0.04, 0.96, 0.98],
          [0.16, 1.1, 1.12],
          [0.36, 0.98, 1],
          [0.5, 0.5, 0.55],
        ]),
        8,
      ),
      coat,
      undefined,
      0.024,
    );
  else {
    const skin = lie(
        body(
          o.spots
            ? [
                [-0.52, 0.5, 0.55],
                [-0.42, 0.92, 0.92],
                [-0.26, 0.97, 0.96],
                [-0.1, 0.98, 1],
                [0.06, 1, 1.02],
                [0.22, 0.98, 1.04],
                [0.4, 0.84, 0.98],
                [0.52, 0.4, 0.6],
              ]
            : [
                [-0.52, 0.5, 0.55],
                [-0.4, 0.92, 0.92],
                [-0.12, 0.95, 0.98],
                [0.2, 0.98, 1.05],
                [0.4, 0.86, 1],
                [0.52, 0.4, 0.6],
              ],
        ),
        o.spots ? 8 : 6,
      ),
      plain: Mesh = [],
      patch: Mesh = [];
    for (let i = 0; i < skin.length; i += 3) {
      const c = skin[i]!.clone()
          .add(skin[i + 1]!)
          .add(skin[i + 2]!)
          .divideScalar(3),
        on =
          o.spots &&
          Math.sin((c.z / l) * 11 + (c.x / w) * 1.9 + 0.6) + Math.sin(((c.y - y) / h) * 2.6 + 1.1) * 0.5 > 0.42;
      (on ? patch : plain).push(...skin.slice(i, i + 3));
    }
    f.add(plain, coat);
    if (patch.length) f.add(patch, o.spots!);
  }
  if (o.belly)
    f.add(
      lie(
        [
          [-0.36, 0.5],
          [-0.1, 0.72],
          [0.24, 0.72],
          [0.44, 0.4],
        ].map(([z, a]): Ring => [z! * l, a! * w, h * 0.4, y - h * 0.66]),
      ),
      o.belly,
    );
  const [hl, hw, hh] = o.head,
    ny = y + o.neck[0],
    nz = l * 0.4 + o.neck[1];
  f.add(rod([0, y + h * 0.12, l * 0.33], [0, ny, nz], o.neck[2], o.neck[3], 6), o.wool ? face : coat, head);
  f.add(
    lie([
      [nz - hl * 0.32, hw * 0.6, hh * 0.65, ny],
      [nz - hl * 0.08, hw, hh, ny + hh * 0.08],
      [nz + hl * 0.24, hw * 0.82, hh * 0.8, ny - hh * 0.04],
      [nz + hl * 0.52, hw * 0.52, hh * 0.52, ny - hh * 0.22],
    ]),
    face,
    head,
  );
  f.add(
    lie([
      [nz + hl * 0.5, hw * 0.56, hh * 0.54, ny - hh * 0.22],
      [nz + hl * 0.68, hw * 0.44, hh * 0.4, ny - hh * 0.24],
    ]),
    o.nose ?? face,
    head,
  );
  const size = o.eye ?? 1;
  for (const e of [-1, 1]) {
    f.add(box(e * hw * 0.86, ny + hh * 0.24, nz + hl * 0.14, 0.022 * size, 0.042 * size, 0.034 * size), INK, head, 0);
    const root: Corner = [e * hw * 0.6, ny + hh * 0.62, nz - hl * 0.12],
      [a, b, c, thick] = o.ear;
    f.add(rod(root, [root[0] + e * a, root[1] + b, root[2] + c], thick, 0.004, 3), face, head);
  }
  if (o.wool)
    f.add(
      up([
        [ny + hh * 0.35, hw * 1.05, hw * 1.1, 0, nz - hl * 0.1],
        [ny + hh * 1.05, hw * 0.95, hw * 0.9, 0, nz - hl * 0.14],
        [ny + hh * 1.4, hw * 0.4, hw * 0.4, 0, nz - hl * 0.14],
      ]),
      coat,
      head,
      0.014,
    );
  if (o.mane)
    f.add(
      plate(
        [
          [0, y + h * 0.9, l * 0.26],
          [0, y + h * 0.45, l * 0.4],
          [0, ny + hh * 0.5, nz - hl * 0.02],
          [0, ny + hh * 1.35, nz - hl * 0.1],
          [0, ny + hh * 0.6, nz - hl * 0.5],
        ],
        0.03,
      ),
      o.mane,
      head,
    );
  if (o.horns)
    for (const e of [-1, 1]) {
      const a: Corner = [e * hw * 0.4, ny + hh * 0.8, nz - hl * 0.1],
        b: Corner = [e * 0.17, a[1] + 0.2, a[2] - 0.08],
        tine = (from: Corner, to: Corner, thick: number) => f.add(rod(from, to, thick, 0.003), o.horns!, head);
      f.add(rod(a, b, 0.018, 0.014), o.horns, head);
      tine(b, [e * 0.15, b[1] + 0.2, b[2] + 0.04], 0.014);
      tine(b, [e * 0.3, b[1] + 0.12, b[2] + 0.02], 0.012);
      tine([a[0] * 1.5, a[1] + 0.09, a[2] - 0.03], [e * 0.13, a[1] + 0.17, a[2] + 0.12], 0.011);
    }
  for (const e of [1, -1])
    for (const z of [0.36, -0.38]) {
      const hip = L + 0.03,
        x = e * w * 0.6,
        at = z * l,
        t = o.thin,
        limb: Joint = [e * z > 0 ? LEG : OTHER, hip, at];
      // hind legs bend the other way
      f.add(
        up(
          [
            [0.03, t * 0.8, t * 0.85, x, at],
            [hip * 0.36, t * 0.8, t * 0.88, x, at + (z < 0 ? -0.03 : 0.004)],
            [hip * 0.5, t * 1.12, t * 1.3, x, at + (z < 0 ? -0.045 : 0.014)],
            [hip * 0.66, t * 1.08, t * 1.25, x, at + (z < 0 ? -0.02 : 0.01)],
            [L + h * 0.35, t * 1.5, t * 1.8, x, at],
          ],
          5,
        ),
        o.legs ?? coat,
        limb,
        0.003,
      );
      f.add(
        up(
          [
            [0, t * 1.15, t * 1.35, x, at + 0.01],
            [Math.min(0.055, L * 0.25), t * 0.95, t, x, at],
          ],
          4,
        ),
        o.hoof ?? '#4a382c',
        limb,
        0,
      );
    }
  const [ty, tz, a, b] = o.tail,
    from: Corner = [0, y + h * 0.5, -l * 0.48];
  f.add(rod(from, [0, from[1] + ty, from[2] - tz], a, b), o.brush ?? coat, [TAIL, from[1], from[2]]);
  if (o.saddle) {
    f.add(
      up([
        [y + h * 0.55, w * 1.04, l * 0.2],
        [y + h * 1.12, w * 0.72, l * 0.17],
      ]),
      o.saddle,
    );
    f.add(
      up([
        [y + h * 0.7, w * 1.07, l * 0.05],
        [y + h * 1.1, w * 0.78, l * 0.05],
      ]),
      '#5d4330',
    );
  }
  return { f, top: y + h };
}
const horse = () =>
  beast({
    leg: 0.48,
    w: 0.21,
    h: 0.23,
    l: 1.02,
    neck: [0.55, 0.16, 0.16, 0.09],
    head: [0.47, 0.105, 0.13],
    ear: [0, 0.14, 0, 0.032],
    thin: 0.046,
    tail: [-0.46, 0.09, 0.05, 0.07],
    coat: '#a07350',
    nose: '#c29a78',
    mane: '#4a3427',
    brush: '#4a3427',
    saddle: '#a5503f',
    legs: '#8f6443',
  });
function rider() {
  const { f, top } = horse();
  person(GROWN, { coat: 1, hat: 'cap' }, f, top - 0.36);
  for (const e of [1, -1]) {
    const x = 0.21;
    f.add(rod([e * 0.09, top + 0.02, 0], [e * (x + 0.07), top - 0.2, 0.14], 0.07, 0.055), '#6d5a48');
    f.add(rod([e * (x + 0.07), top - 0.2, 0.14], [e * (x + 0.08), top - 0.42, 0.06], 0.05, 0.045), '#6d5a48');
    f.add(
      lie(
        [
          [0, 0.04, 0.04, top - 0.45, e * (x + 0.08)],
          [0.17, 0.035, 0.025, top - 0.46, e * (x + 0.08)],
        ],
        4,
      ),
      BOOT,
    );
  }
  return f;
}
/** Heavier than a horse to ride, with a collar to pull by */
function cob() {
  const o = { leg: 0.47, h: 0.26, l: 1.06 },
    { f } = beast({
      ...o,
      w: 0.25,
      neck: [0.5, 0.2, 0.2, 0.115],
      head: [0.5, 0.115, 0.145],
      ear: [0, 0.13, 0, 0.034],
      thin: 0.06,
      tail: [-0.4, 0.08, 0.055, 0.07],
      coat: 1,
      nose: 2,
      mane: '#3f3028',
      brush: 3,
      legs: 2,
    });
  const y = o.leg + o.h * 0.75;
  for (let k = 0; k < 8; k++) {
    const at = (i: number): Corner => {
      const a = (i / 8) * Math.PI * 2;
      return [Math.sin(a) * 0.225, y + 0.1 + Math.cos(a) * 0.29, 0.42 - Math.cos(a) * 0.1];
    };
    f.add(rod(at(k), at(k + 1), 0.04), '#7a4a35', undefined, 0);
  }
  return f;
}
function cow() {
  const L = 0.42,
    h = 0.27,
    l = 1.08,
    { f } = beast({
      ...{ leg: L, w: 0.27, h, l },
      neck: [0.13, 0.2, 0.17, 0.11],
      head: [0.42, 0.12, 0.135],
      ear: [0.14, 0.015, -0.03, 0.042],
      thin: 0.05,
      tail: [-0.42, 0.05, 0.022, 0.04],
      coat: 1,
      spots: 2,
      nose: 3,
      brush: 2,
    });
  const y = L + h * 0.75,
    [ny, nz] = [y + 0.13, l * 0.4 + 0.2],
    head: Joint = [HEAD, y + h * 0.3, l * 0.38];
  for (const e of [-1, 1]) {
    const a: Corner = [e * 0.075, ny + 0.115, nz - 0.07],
      b: Corner = [e * 0.19, ny + 0.17, nz - 0.05];
    f.add(rod(a, b, 0.026, 0.02, 5), '#eadfc8', head, 0);
    f.add(rod(b, [e * 0.2, ny + 0.27, nz + 0.01], 0.02, 0.004, 5), '#cdbd9c', head, 0);
  }
  f.add(
    up([
      [L - 0.085, 0.05, 0.06, 0, -0.27],
      [L - 0.03, 0.11, 0.13, 0, -0.27],
      [L + 0.08, 0.12, 0.15, 0, -0.26],
    ]),
    3,
  );
  for (const [x, z] of [
    [-0.05, -0.32],
    [0.05, -0.32],
    [-0.05, -0.22],
    [0.05, -0.22],
  ] as const)
    f.add(rod([x, L - 0.05, z], [x, L - 0.12, z], 0.017, 0.012), 3, undefined, 0);
  return f;
}
function pig() {
  const L = 0.13,
    h = 0.175,
    { f } = beast({
      ...{ leg: L, w: 0.17, h, l: 0.7 },
      neck: [0.02, 0.09, 0.14, 0.125],
      head: [0.27, 0.11, 0.115],
      ear: [0.045, 0.05, 0.075, 0.045],
      thin: 0.036,
      tail: [0.05, 0.03, 0.016, 0.014],
      coat: 1,
      nose: 2,
      belly: 2,
      hoof: '#8d6f62',
      eye: 0.7,
    });
  // the snout ends flat, and the tail has a curl
  const y = L + h * 0.75,
    nz = 0.7 * 0.4 + 0.09 + 0.27 * 0.68,
    head: Joint = [HEAD, y + h * 0.3, 0.7 * 0.38];
  f.add(
    lie(
      [
        [nz - 0.03, 0.052, 0.046, y - 0.005],
        [nz + 0.022, 0.058, 0.05, y - 0.005],
      ],
      8,
    ),
    2,
    head,
    0,
  );
  for (const e of [-1, 1]) f.add(box(e * 0.02, y, nz + 0.024, 0.015, 0.024, 0.006), '#7a4b40', head, 0);
  const tail: Joint = [TAIL, y + h * 0.5, -0.33];
  f.add(rod([0, y + 0.13, -0.36], [0.035, y + 0.16, -0.385], 0.014), 1, tail, 0);
  f.add(rod([0.035, y + 0.16, -0.385], [0.02, y + 0.11, -0.4], 0.013, 0.008), 1, tail, 0);
  return f;
}
function goat() {
  const L = 0.27,
    h = 0.15,
    l = 0.6,
    { f } = beast({
      ...{ leg: L, w: 0.13, h, l },
      neck: [0.2, 0.11, 0.09, 0.062],
      head: [0.27, 0.066, 0.078],
      ear: [0.12, -0.02, 0, 0.03],
      thin: 0.028,
      tail: [0.09, 0.05, 0.03, 0.012],
      coat: 1,
      spots: 2,
      belly: 2,
      brush: 1,
      eye: 0.8,
    });
  const y = L + h * 0.75,
    [ny, nz] = [y + 0.2, l * 0.4 + 0.11],
    head: Joint = [HEAD, y + h * 0.3, l * 0.38];
  for (const e of [-1, 1]) {
    const a: Corner = [e * 0.028, ny + 0.06, nz - 0.02],
      b: Corner = [e * 0.045, ny + 0.17, nz - 0.07];
    f.add(rod(a, b, 0.02, 0.016, 5), 3, head, 0);
    f.add(rod(b, [e * 0.07, ny + 0.21, nz - 0.17], 0.016, 0.004, 5), 3, head, 0);
  }
  f.add(rod([0, ny - 0.045, nz + 0.12], [0, ny - 0.15, nz + 0.1], 0.026, 0.004), 2, head);
  return f;
}
const deer = (horns: boolean) =>
  beast({
    leg: 0.43,
    w: 0.15,
    h: 0.165,
    l: 0.74,
    neck: [0.45, 0.12, 0.105, 0.06],
    head: [0.31, 0.077, 0.088],
    ear: [0.12, 0.07, -0.02, 0.035],
    thin: 0.026,
    tail: [0.03, 0.07, 0.045, 0.01],
    coat: 1,
    belly: 2,
    nose: '#4a382c',
    brush: 2,
    horns: horns ? 3 : undefined,
  }).f;

/* ---- on two legs ---- */
interface Fowl {
  leg: number;
  y: number;
  w: number;
  h: number;
  l: number;
  head: number;
  neck: [number, number, number];
  coat: Paint;
  hood?: Paint;
  wing: Paint;
  beak: Paint;
  /** broad and flat instead of pointed */
  bill?: boolean;
  tail?: Paint;
  comb?: Paint;
  /** how far wings that can fly reach */
  span?: number;
  lift?: number;
  /** a bill as long as that of a stork */
  spear?: boolean;
}
function fowl(o: Fowl): Figure {
  const f = new Figure(0.004),
    { leg: L, y, w, h, l, coat, hood = coat } = o,
    head: Joint = [HEAD, y + h * 0.3, l * 0.3];
  f.add(
    lie([
      [-0.5 * l, w * 0.3, h * 0.3, y + h * (o.lift ?? 0.5)],
      [-0.28 * l, w * 0.85, h * 0.85, y + h * 0.1],
      [0.08 * l, w, h, y],
      [0.36 * l, w * 0.72, h * 0.8, y + h * 0.12],
      [0.48 * l, w * 0.25, h * 0.35, y + h * 0.2],
    ]),
    coat,
  );
  if (o.tail)
    f.add(
      plate(
        [
          [0, y + h * 0.3, -l * 0.35],
          [0, y + h * 1.1, -l * 0.32],
          [0, y + h * 1.95, -l * 0.62],
          [0, y + h * 1.2, -l * 0.8],
        ],
        0.03,
      ),
      o.tail,
    );
  const r = o.head,
    ny = y + o.neck[0],
    nz = l * 0.34 + o.neck[1];
  f.add(rod([0, y + h * 0.2, l * 0.28], [0, ny, nz], o.neck[2], r * 0.62, 6), hood, head);
  f.add(
    lie([
      [nz - r, r * 0.5, r * 0.5, ny],
      [nz - r * 0.1, r, r, ny + r * 0.1],
      [nz + r * 0.8, r * 0.6, r * 0.6, ny],
    ]),
    hood,
    head,
  );
  f.add(
    lie(
      [
        [nz + r * 0.7, r * (o.bill ? 0.55 : 0.38), r * 0.32, ny - r * 0.05],
        [
          nz + r * (o.spear ? 5 : o.bill ? 1.9 : 1.6),
          r * (o.bill ? 0.5 : 0.05),
          r * (o.bill ? 0.12 : 0.05),
          ny - r * 0.15,
        ],
      ],
      4,
    ),
    o.beak,
    head,
    0,
  );
  for (const e of [-1, 1])
    f.add(box(e * r * 0.88, ny + r * 0.25, nz + r * 0.2, 0.014, r * 0.34, r * 0.3), INK, head, 0);
  if (o.comb) {
    f.add(
      plate(
        [
          [0, ny + r * 0.7, nz - r * 0.8],
          [0, ny + r * 1.9, nz - r * 0.3],
          [0, ny + r * 1.4, nz + r * 0.1],
          [0, ny + r * 1.8, nz + r * 0.5],
          [0, ny + r * 0.7, nz + r * 0.7],
        ],
        0.012,
      ),
      o.comb,
      head,
    );
    f.add(
      plate(
        [
          [0, ny - r * 0.3, nz + r * 0.8],
          [0, ny - r * 1.4, nz + r * 0.9],
          [0, ny - r * 0.6, nz + r * 0.3],
        ],
        0.012,
      ),
      o.comb,
      head,
    );
  }
  for (const e of [1, -1]) {
    if (o.span)
      f.add(
        mirror(
          e,
          [
            [w * 0.6, y + h * 0.5, l * 0.24],
            [w + o.span * 0.55, y + h * 0.62, l * 0.22],
            [w + o.span, y + h * 0.5, -l * 0.2],
            [w * 0.6, y + h * 0.45, -l * 0.3],
          ],
          0.007,
        ),
        o.wing,
        // wings turn about a point beside the middle, not ahead of it
        [e > 0 ? WING : OTHER_WING, y + h * 0.5, e * w * 0.6],
        0,
      );
    else
      f.add(
        mirror(
          e,
          [
            [w * 1.02, y + h * 0.4, l * 0.22],
            [w * 1.12, y - h * 0.25, l * 0.05],
            [w * 0.9, y + h * 0.1, -l * 0.45],
            [w * 0.9, y + h * 0.55, -l * 0.2],
          ],
          0.012,
        ),
        o.wing,
      );
    if (!L) continue;
    const limb: Joint = [e > 0 ? LEG : OTHER, L + 0.02, 0],
      x = e * w * 0.45;
    f.add(
      up(
        [
          [0.008, 0.01, 0.01, x],
          [(L + 0.02) / 2, 0.011, 0.012, x, -0.004],
          [L + h * 0.25, 0.018, 0.02, x],
        ],
        4,
      ),
      o.beak,
      limb,
      0,
    );
    f.add(
      plate(
        [
          [x - h * 0.3, 0.01, h * 0.55],
          [x + h * 0.3, 0.01, h * 0.55],
          [x, 0.01, -h * 0.3],
        ],
        0.007,
      ),
      o.beak,
      limb,
      0,
    );
  }
  return f;
}
function moth() {
  const f = new Figure(0);
  f.add(
    lie(
      [
        [-0.06, 0.003, 0.003, 0.02],
        [0, 0.011, 0.011, 0.02],
        [0.05, 0.007, 0.007, 0.02],
      ],
      4,
    ),
    2,
  );
  for (const e of [1, -1]) {
    const limb: Joint = [e > 0 ? WING : OTHER_WING, 0.02, 0];
    f.add(
      mirror(
        e,
        [
          [0.007, 0.02, 0.02],
          [0.09, 0.02, 0.09],
          [0.13, 0.02, 0.05],
          [0.085, 0.02, 0],
          [0.007, 0.02, -0.007],
        ],
        0.003,
      ),
      1,
      limb,
    );
    f.add(
      mirror(
        e,
        [
          [0.007, 0.02, 0],
          [0.07, 0.02, -0.007],
          [0.085, 0.02, -0.055],
          [0.035, 0.02, -0.077],
        ],
        0.003,
      ),
      1,
      limb,
    );
  }
  return f;
}

/* ---- things that move, hanging from or turning about a point ---- */
function swing() {
  const f = new Figure(0),
    { rope } = SWINGS;
  for (const e of [-1, 1]) f.add(rod([e * 0.21, 0.04, 0], [e * 0.21, -rope, 0], 0.013), '#d2bd8c');
  f.add(box(0, -rope, 0, 0.54, 0.045, 0.22), '#a5503f');
  return f;
}
function seesaw() {
  const f = new Figure(0),
    { half } = SEESAW;
  f.add(box(0, 0.02, 0, 0.27, 0.06, half * 2), '#b58a5c');
  for (const e of [-1, 1]) {
    f.add(box(0, 0.06, e * (half - 0.14), 0.29, 0.035, 0.26), '#a5503f');
    f.add(rod([0, 0.04, e * (half - 0.42)], [0, 0.24, e * (half - 0.42)], 0.018), WOOD);
    f.add(rod([-0.11, 0.23, e * (half - 0.42)], [0.11, 0.23, e * (half - 0.42)], 0.018), WOOD);
  }
  return f;
}
/** From the wreath of the maypole to a hand */
function ribbon() {
  const f = new Figure(0),
    n = 9,
    long = 3.2;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n],
      sag = (t: number) => -0.5 * t * (1 - t);
    f.add(
      plate(
        [
          [-0.035, -a * long + sag(a), 0],
          [0.035, -a * long + sag(a), 0],
          [0.035, -b * long + sag(b), 0],
          [-0.035, -b * long + sag(b), 0],
        ],
        0.004,
      ),
      1,
    );
  }
  return f;
}
function blaze() {
  const f = new Figure(0.012);
  for (const [x, z, high, w, paint] of [
    [0, -0.02, 0.86, 0.15, '#f0661c'],
    [0.14, 0.06, 0.58, 0.115, '#e8501a'],
    [-0.13, 0.08, 0.52, 0.11, '#ee5f1a'],
    [-0.04, -0.16, 0.6, 0.12, '#e8501a'],
    [0.02, 0.15, 0.4, 0.1, '#ffb53a'],
    [0.05, 0.04, 0.5, 0.1, '#ffc552'],
  ] as const)
    f.add(
      up(
        [
          [0.02, w * 0.6, w * 0.6, x * 0.7, z * 0.7],
          [high * 0.3, w, w, x, z],
          [high * 0.65, w * 0.55, w * 0.55, x * 0.7, z * 0.7],
          [high, 0.004, 0.004, x * 0.3, z * 0.3],
        ],
        5,
      ),
      paint,
    );
  return f;
}
/** Three balls, a face and a hat. The limb of each part tells when it comes, and `y` what it grows up from. */
function snowman() {
  const f = new Figure(0.012),
    snow = '#dfeaf7',
    part = (tier: number, y: number): Joint => [tier, y, 0];
  let y = 0;
  const mid: number[] = [];
  TIERS.forEach((big, i) => {
    const at = y + big * 0.88;
    mid.push(at);
    f.add(
      up(
        [-0.92, -0.55, 0, 0.55, 0.92].map((k): Ring => [at + k * big, big * Math.sqrt(1 - k * k) * 1.03]),
        8,
      ),
      snow,
      part(i, y),
    );
    y = at + big * 0.72;
  });
  const [, belly, head] = mid as [number, number, number],
    face = part(3, head);
  f.add(rod([0, head, 0.12], [0, head - 0.015, 0.27], 0.026, 0.004, 5), '#e07a2c', face, 0);
  for (const e of [-1, 1]) {
    f.add(box(e * 0.052, head + 0.045, 0.133, 0.03, 0.03, 0.02), INK, face, 0);
    f.add(rod([e * 0.16, belly + 0.04, 0], [e * 0.4, belly + 0.17, 0.05], 0.013, 0.008), WOOD, face, 0);
    f.add(rod([e * 0.33, belly + 0.132, 0.035], [e * 0.36, belly + 0.23, 0.02], 0.008, 0.005), WOOD, face, 0);
  }
  for (const k of [-0.05, 0.05]) f.add(box(0, belly + k, 0.2, 0.028, 0.028, 0.02), INK, face, 0);
  // a scarf, and somebody's old hat
  f.add(
    up([
      [head - 0.15, 0.125],
      [head - 0.125, 0.15],
      [head - 0.09, 0.14],
    ]),
    1,
    face,
  );
  f.add(box(0.075, head - 0.215, 0.15, 0.06, 0.17, 0.02), 1, face);
  f.add(
    up([
      [head + 0.1, 0.17],
      [head + 0.115, 0.165],
    ]),
    '#4b3d33',
    face,
  );
  f.add(
    up([
      [head + 0.11, 0.105],
      [head + 0.25, 0.09],
      [head + 0.265, 0.07],
    ]),
    '#54443a',
    face,
  );
  return f;
}
/** Seen from the front with its tail down. `y` of the tail is how far along it is, for it to wave. */
function kite() {
  const f = new Figure(0),
    [high, low, wide] = [0.3, -0.42, 0.27],
    half = (e: number, top: Paint, bottom: Paint) => {
      f.add(
        mirror(
          e,
          [
            [0, 0.08, 0.03],
            [wide, 0.08, 0],
            [0, high, 0],
          ],
          0.006,
        ),
        top,
      );
      f.add(
        mirror(
          e,
          [
            [0, low, 0],
            [wide, 0.08, 0],
            [0, 0.08, 0.03],
          ],
          0.006,
        ),
        bottom,
      );
    };
  half(1, 1, 2);
  half(-1, 2, 1);
  f.add(rod([0, low, -0.012], [0, high, -0.012], 0.009), WOOD);
  f.add(rod([-wide, 0.08, -0.012], [wide, 0.08, -0.012], 0.009), WOOD);
  for (let i = 0; i < 6; i++) {
    const [a, b] = [low - i * 0.15, low - (i + 1) * 0.15];
    f.add(rod([0, a, 0], [0, b, 0], 0.006), LINEN);
    if (i % 2)
      f.add(
        plate(
          [
            [-0.07, b - 0.03, 0],
            [0.07, b + 0.03, 0],
            [0.07, b - 0.03, 0],
            [-0.07, b + 0.03, 0],
          ],
          0.006,
        ),
        i % 4 === 1 ? 1 : 2,
      );
  }
  return f;
}
/** In black, with a white collar and a stole */
function priest() {
  const f = person(GROWN, { coat: 1, hat: 'none', long: true, hair: '#b3aa9c' }),
    low = 0.78;
  f.add(
    up([
      [low - 0.025, 0.1, 0.09],
      [low + 0.03, 0.095, 0.09],
    ]),
    '#f6f0e2',
    [HEAD, low, 0],
  );
  for (const e of [-1, 1]) {
    f.add(
      mirror(
        e,
        [
          [0.035, 0.2, 0.235],
          [0.095, 0.2, 0.225],
          [0.1, 0.72, 0.135],
          [0.05, 0.74, 0.15],
        ],
        0.012,
      ),
      '#efe4cb',
    );
    f.add(box(e * 0.065, 0.27, 0.238, 0.03, 0.06, 0.02), '#c99b45');
  }
  return f;
}
/** In white down to the feet, with flowers in the hair and in the hands */
function bride() {
  const f = person(GROWN, { coat: '#f8f2e6', hat: 'none', long: true, hair: '#8a5a38', cape: true }),
    [low, high, w] = GROWN.head,
    head: Joint = [HEAD, low, 0];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283,
      [x, z] = [Math.sin(a) * w * 1.08, Math.cos(a) * w * 1.02 - 0.02],
      y = low + high * 0.86;
    f.add(
      up(
        [
          [y - 0.025, 0.02, 0.02, x, z],
          [y + 0.01, 0.042, 0.042, x, z],
          [y + 0.04, 0.02, 0.02, x, z],
        ],
        5,
      ),
      ['#f0a9b8', '#fdf6e8', '#f3cf6b'][i % 3]!,
      head,
    );
  }
  f.add(
    plate(
      [
        [w * 0.8, low + high * 0.95, -w * 0.75],
        [-w * 0.8, low + high * 0.95, -w * 0.75],
        [-w * 1.5, low - 0.42, -w * 1.75],
        [w * 1.5, low - 0.42, -w * 1.75],
      ],
      0.008,
    ),
    '#fffaf0',
    head,
  );
  return f;
}
function groom() {
  const f = person(GROWN, { coat: '#3f5f7d', sleeve: '#f3ead6', hat: 'feather', cape: false, legs: '#4c4038' });
  // a flower for the day
  f.add(
    up(
      [
        [0.64, 0.02, 0.02, 0.09, 0.135],
        [0.66, 0.042, 0.03, 0.09, 0.15],
        [0.69, 0.02, 0.02, 0.09, 0.14],
      ],
      5,
    ),
    '#f0a9b8',
  );
  return f;
}
/** All in black, with a tall hat and a coil of rope over the shoulder */
function sweep() {
  const f = person(GROWN, { coat: 1, hat: 'none', hair: '#3a302a', legs: '#2f2c2d' }),
    [low, high, w] = GROWN.head,
    head: Joint = [HEAD, low, 0],
    y = low + high * 0.84;
  f.add(
    up(
      [
        [y, w * 1.6],
        [y + 0.025, w * 1.6],
        [y + 0.03, w * 0.98],
        [y + 0.27, w * 1.06],
      ],
      7,
    ),
    2,
    head,
  );
  f.add(
    up(
      [
        [y + 0.03, w * 1.03],
        [y + 0.075, w * 1.04],
      ],
      7,
    ),
    '#8d3f35',
    head,
  );
  f.add(rod([-0.17, 0.72, 0.1], [0.17, 0.42, 0.13], 0.028), '#c2a273');
  f.add(rod([-0.17, 0.72, -0.1], [0.17, 0.42, -0.12], 0.028), '#c2a273');
  return f;
}
/** A handful in the air */
function petals(one: Paint = 1, other: Paint = '#fff6ea', big = 1) {
  const f = new Figure(0);
  for (let i = 0; i < 14; i++) {
    const a = hash(i, 1) * 6.283,
      d = hash(i, 2) * 0.3,
      [x, y, z] = [Math.sin(a) * d, (hash(i, 3) - 0.5) * 0.4, Math.cos(a) * d],
      t = hash(i, 4) * 3,
      s = (0.024 + hash(i, 5) * 0.014) * big;
    f.add(
      plate(
        [
          [x - s, y + Math.sin(t) * s, z - s],
          [x + s, y - Math.sin(t) * s, z - s],
          [x + s, y - Math.cos(t) * s, z + s],
          [x - s, y + Math.cos(t) * s, z + s],
        ],
        0.003,
      ),
      i % 4 ? one : other,
    );
  }
  return f;
}
function soot() {
  const f = new Figure(0.03);
  for (const [x, y, z, w] of [
    [0, 0, 0, 0.2],
    [0.16, 0.08, 0.05, 0.13],
    [-0.12, 0.12, -0.08, 0.14],
    [0.02, 0.2, 0.06, 0.1],
  ] as const)
    f.add(
      up([
        [y - w, w * 0.4, w * 0.4, x, z],
        [y - w * 0.3, w, w, x, z],
        [y + w * 0.4, w * 0.9, w * 0.9, x, z],
        [y + w, w * 0.35, w * 0.35, x, z],
      ]),
      1,
    );
  return f;
}
/** Sticks, more or less in a ring, on top of a ridge */
function nest() {
  const f = new Figure(0.012);
  f.add(
    up(
      [
        [-0.12, 0.2],
        [0.05, 0.36],
        [0.16, 0.4],
        [0.17, 0.27],
      ],
      9,
    ),
    '#8a6c49',
  );
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4,
      d = 0.33 + hash(i, 6) * 0.08,
      y = 0.02 + hash(i, 7) * 0.16,
      l = 0.2 + hash(i, 8) * 0.14,
      t = a + 1.57 + (hash(i, 9) - 0.5) * 0.7;
    f.add(
      rod(
        [Math.sin(a) * d - Math.sin(t) * l, y, Math.cos(a) * d - Math.cos(t) * l],
        [Math.sin(a) * d + Math.sin(t) * l, y + (hash(i, 3) - 0.4) * 0.12, Math.cos(a) * d + Math.cos(t) * l],
        0.014,
        0.009,
        3,
      ),
      ['#7a5d3e', '#a08055', '#6b5238', '#b99a68'][i % 4]!,
    );
  }
  return f;
}
/** With a seal, on the board in generators/things */
function sheet() {
  const f = new Figure(0);
  f.add(box(0.02, 0.92, 0, 0.32, 0.44, 0.012), 1);
  for (let i = 0; i < 5; i++)
    f.add(box(0.02 - (i === 4 ? 0.05 : 0), 1.05 - i * 0.055, 0.009, i === 4 ? 0.12 : 0.23, 0.014, 0.006), '#6a5846');
  f.add(
    up(
      [
        [0.72, 0.02, 0.008, 0.1, 0.014],
        [0.755, 0.04, 0.012, 0.1, 0.014],
        [0.79, 0.02, 0.008, 0.1, 0.014],
      ],
      6,
    ),
    2,
  );
  return f;
}
/** A bar on two pairs of legs, for a rug to hang over */
function rack() {
  const f = new Figure(0);
  f.add(rod([-0.68, BAR - 0.03, 0], [0.68, BAR - 0.03, 0], 0.026), '#9a7850');
  for (const e of [-0.6, 0.6])
    for (const d of [-0.24, 0.24]) f.add(rod([e, BAR + 0.02, 0], [e, 0, d], 0.026, 0.03), '#86663f');
  return f;
}
/** Over the bar, which is where it turns: long towards whoever beats it, and with a border and fringes */
function rug() {
  const CREAM = '#e9d2a2';
  const f = new Figure(0.004),
    cloth = (z: number, low: number) => {
      f.add(box(0, -low, z, 0.94, low + 0.02, 0.03), 1);
      const out = z + Math.sign(z) * 0.018;
      for (const y of [-low + 0.05, -0.12]) f.add(box(0, y, out, 0.94, 0.05, 0.008), CREAM);
      for (const e of [-0.42, 0.42]) f.add(box(e, -low + 0.05, out, 0.05, low - 0.12, 0.008), CREAM);
      for (let i = 0; i < 9; i++) f.add(box(-0.42 + i * 0.105, -low - 0.06, z, 0.03, 0.07, 0.014), '#efe3c4');
    };
  cloth(0.045, 0.8);
  cloth(-0.045, 0.5);
  f.add(box(0, 0, 0, 0.94, 0.03, 0.12), 1);
  // a lozenge in the middle
  f.add(box(0, -0.5, 0.064, 0.2, 0.2, 0.008), CREAM);
  f.add(box(0, -0.45, 0.07, 0.1, 0.1, 0.008), 1);
  return f;
}
/* ---- hay ---- */
/** Cut grass in a row along z, thrown together by the scythe */
function swath() {
  const f = new Figure(0.03);
  for (let i = 0; i < 9; i++) {
    const z = (i / 8 - 0.5) * 1.75,
      w = 0.2 + hash(i, 1) * 0.1,
      x = (hash(i, 2) - 0.5) * 0.16,
      h = 0.1 + hash(i, 3) * 0.06;
    f.add(
      up(
        [
          [-0.05, w * 1.15, 0.2, x, z],
          [h * 0.6, w * 0.85, 0.17, x, z],
          [h, w * 0.3, 0.08, x, z],
        ],
        6,
      ),
      1,
    );
    // straws that stick out
    for (const e of [-1, 1]) {
      const a = (hash(i, 5 + e) - 0.5) * 1.6;
      f.add(
        rod([x, h * 0.4, z], [x + e * (w + 0.12), 0.05, z + a * 0.25], 0.014, 0.004, 3),
        i % 2 ? 1 : '#e0cd86',
        undefined,
        0,
      );
    }
  }
  return f;
}
/** Hay built up around a pole, with tufts that hang down all around it. The top has a colour of its own, for snow. */
function stack() {
  const f = new Figure(0.03);
  f.add(rod([0, 0, 0], [0.02, 2.2, 0], 0.035, 0.022), '#8f6a48', undefined, 0);
  f.add(
    up(
      [
        [-0.05, 0.86],
        [0.35, 1.0],
        [0.8, 0.92],
        [1.2, 0.68],
        [1.5, 0.42],
      ],
      12,
    ),
    1,
  );
  f.add(
    up(
      [
        [1.36, 0.6],
        [1.62, 0.36],
        [1.92, 0.07],
      ],
      10,
    ),
    2,
  );
  for (let i = 0; i < 40; i++) {
    const a = i * 2.399,
      y = 0.22 + (i / 40) * 1.15,
      w = y < 0.4 ? 1 : y < 0.85 ? 0.97 : 0.97 - (y - 0.85) * 0.72,
      long = 0.24 + hash(i, 3) * 0.16;
    f.add(
      rod(
        [Math.sin(a) * w * 0.9, y + 0.1, Math.cos(a) * w * 0.9],
        [Math.sin(a) * (w + 0.09), y - long, Math.cos(a) * (w + 0.09)],
        0.075,
        0.012,
        3,
      ),
      ['#ecd88f', '#cbb066', '#e0c97c'][i % 3]!,
    );
  }
  return f;
}
/* ---- autumn leaves ---- */
/** A soft heap, with leaves of three colours all over it and some around it */
function heap() {
  const f = new Figure(0.04);
  f.add(
    up(
      [
        [-0.05, 0.78],
        [0.16, 0.66],
        [0.36, 0.42],
        [0.48, 0.14],
      ],
      11,
    ),
    1,
  );
  for (let i = 0; i < 95; i++) {
    const a = i * 2.399,
      d = Math.sqrt((i + 0.5) / 95) * 1.02,
      y = Math.max(0.015, d < 0.42 ? 0.48 - d * 0.32 : 0.36 - (d - 0.42) * 0.82) + 0.012,
      [x, z] = [Math.sin(a) * d, Math.cos(a) * d],
      s = 0.055 + hash(i, 2) * 0.035,
      t = hash(i, 3) * 6.283,
      tip = (k: number, far: number): Corner => [
        x + Math.sin(t + k) * s * far,
        y + (hash(i, k * 3 + 5) - 0.35) * 0.07,
        z + Math.cos(t + k) * s * far,
      ];
    f.add(
      plate([tip(0, 1.3), tip(1.57, 0.75), tip(3.14, 1.1), tip(4.71, 0.75)], 0.004),
      ([1, 2, 3, '#e0b04a'] as const)[i % 4]!,
      undefined,
      0,
    );
  }
  return f;
}
/* ---- midsummer ---- */
/** Long logs that lean on each other, with sticks and branches in between */
function pyre() {
  const f = new Figure(0.012);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283 + hash(i, 1) * 0.2,
      d = 0.95 + hash(i, 2) * 0.25,
      high = 1.5 + hash(i, 3) * 0.55,
      w = 0.055 + hash(i, 4) * 0.035;
    f.add(
      rod([Math.sin(a) * d, -0.03, Math.cos(a) * d], [-Math.sin(a) * 0.16, high, -Math.cos(a) * 0.16], w, w * 0.7, 6),
      ['#7f5c40', '#6d5040', '#8f6a48', '#5e4636'][i % 4]!,
    );
  }
  for (let i = 0; i < 22; i++) {
    const a = i * 2.399,
      d = 0.75 + hash(i, 6) * 0.5,
      y = 0.05 + hash(i, 7) * 0.5;
    f.add(
      rod(
        [Math.sin(a) * d, y, Math.cos(a) * d],
        [Math.sin(a + 1.5) * d * 0.8, y + 0.25 + hash(i, 8) * 0.4, Math.cos(a + 1.5) * d * 0.8],
        0.024,
        0.01,
        3,
      ),
      i % 2 ? '#8c7350' : '#5b4a38',
      undefined,
      0,
    );
  }
  // stones around it
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * 6.283,
      s = 0.13 + hash(i, 9) * 0.05;
    f.add(
      up(
        [
          [-0.04, s, s, Math.sin(a) * 1.38, Math.cos(a) * 1.38],
          [s * 0.6, s * 0.9, s * 0.9, Math.sin(a) * 1.38, Math.cos(a) * 1.38],
          [s * 1.1, s * 0.4, s * 0.4, Math.sin(a) * 1.38, Math.cos(a) * 1.38],
        ],
        6,
      ),
      i % 2 ? '#a8a297' : '#8f8b84',
    );
  }
  return f;
}
/* ---- the harvest market ---- */
/** A pumpkin with ribs and a stalk */
function pumpkin(f: Figure, x: number, y: number, z: number, s: number, paint: Paint) {
  const n = 14,
    ring = (h: number, w: number) =>
      round(n, (a, b) => {
        const k = Math.round((Math.atan2(a, b) / 6.283) * n - 0.5),
          e = w * (k % 2 ? 1 : 0.88);
        return v3(x + a * e, y + h * s, z + b * e);
      });
  f.add(
    rings([ring(0, 0.45 * s), ring(0.25, 0.92 * s), ring(0.62, s), ring(1, 0.84 * s), ring(1.2, 0.3 * s)]),
    paint,
    undefined,
    0,
  );
  f.add(rod([x, y + 1.12 * s, z], [x + 0.14 * s, y + 1.55 * s, z], 0.13 * s, 0.08 * s, 5), '#6f7f3c', undefined, 0);
}
const ORANGE = ['#e07f2e', '#d96b24', '#e89a3c', '#cf8a3a'] as const;
function pumpkins() {
  const f = new Figure(0.006);
  for (const [i, [x, y, z, s]] of (
    [
      [0, 0, 0, 0.27],
      [0.48, 0, 0.1, 0.2],
      [-0.42, 0, 0.16, 0.22],
      [0.12, 0, 0.46, 0.16],
      [-0.12, 0, -0.44, 0.19],
      [0.36, 0, -0.32, 0.15],
      [-0.2, 0.25, 0.12, 0.14],
    ] as const
  ).entries())
    pumpkin(f, x, y, z, s, ORANGE[i % 4]!);
  return f;
}
/** Straw tied up in a block, with an apple crate on top */
function bale() {
  const f = new Figure(0.02);
  f.add(box(0, 0.22, 0, 0.95, 0.44, 0.52), '#dcc06a');
  for (const e of [-0.24, 0.24]) f.add(box(e, 0.225, 0, 0.03, 0.46, 0.545), '#a9834a', undefined, 0);
  for (let i = 0; i < 26; i++) {
    const [x, y] = [(hash(i, 1) - 0.5) * 0.9, 0.05 + hash(i, 2) * 0.38],
      e = i % 2 ? 1 : -1;
    f.add(
      rod([x, y, e * 0.25], [x + (hash(i, 3) - 0.5) * 0.16, y - 0.05, e * 0.33], 0.012, 0.004, 3),
      '#ecd58a',
      undefined,
      0,
    );
  }
  pumpkin(f, 0.22, 0.43, 0.02, 0.15, ORANGE[0]);
  pumpkin(f, -0.2, 0.43, -0.03, 0.12, ORANGE[2]);
  return f;
}
/** An apple */
const apple = (f: Figure, x: number, y: number, z: number, paint: Paint, s = 0.055) =>
  f.add(
    up(
      [
        [y, s * 0.6, s * 0.6, x, z],
        [y + s, s, s, x, z],
        [y + s * 1.8, s * 0.5, s * 0.5, x, z],
      ],
      6,
    ),
    paint,
    undefined,
    0.003,
  );
/** Low and wide and full of water, with apples afloat */
function tub() {
  const f = new Figure(0.003);
  f.add(
    up(
      [
        [0, 0.36],
        [0.3, 0.44],
      ],
      12,
    ),
    '#a8794c',
  );
  for (const y of [0.05, 0.21])
    f.add(
      up(
        [
          [y, 0.385 + y * 0.24],
          [y + 0.035, 0.392 + y * 0.24],
        ],
        12,
      ),
      IRON,
      undefined,
      0,
    );
  f.add(
    up(
      [
        [0.295, 0.4],
        [0.306, 0.4],
      ],
      12,
    ),
    '#7fb2c4',
    undefined,
    0,
  );
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399,
      d = Math.sqrt(i / 9) * 0.36;
    apple(f, Math.sin(a) * d, 0.27, Math.cos(a) * d, ['#c8402e', '#d9a03a', '#b7352a', '#9fae48'][i % 4]!);
  }
  return f;
}
/** A counter with goods on it under a striped roof, and a string of pennants. It looks towards +z. */
function stall() {
  const f = new Figure(0.005),
    wood = '#9a7347';
  for (const x of [-0.92, 0.92])
    for (const z of [-0.42, 0.42]) f.add(rod([x, 0, z], [x, z > 0 ? 1.62 : 1.95, z], 0.034, 0.03), '#86663f');
  f.add(box(0, 0.56, 0.12, 1.9, 0.05, 0.62), '#b98d5c');
  f.add(box(0, 0.28, 0.4, 1.8, 0.5, 0.03), wood);
  for (let i = 0; i < 6; i++) f.add(box(-0.76 + i * 0.304, 0.28, 0.42, 0.018, 0.5, 0.012), '#6f5236', undefined, 0);
  // the roof, in stripes that hang down a little in front
  for (let i = 0; i < 8; i++) {
    const [a, b] = [-1.06 + i * 0.265, -1.06 + (i + 1) * 0.265],
      paint: Paint = i % 2 ? '#f4ead2' : 1;
    f.add(
      plate(
        [
          [a, 1.6, 0.6],
          [b, 1.6, 0.6],
          [b, 2.0, -0.55],
          [a, 2.0, -0.55],
        ],
        0.014,
      ),
      paint,
      undefined,
      0,
    );
    f.add(
      plate(
        [
          [a, 1.62, 0.605],
          [(a + b) / 2, 1.42, 0.62],
          [b, 1.62, 0.605],
        ],
        0.008,
      ),
      paint,
      undefined,
      0,
    );
  }
  // two crates tilted forward, and pumpkins between them
  for (const e of [-1, 1]) {
    const x = e * 0.6;
    f.add(box(x, 0.65, 0.12, 0.5, 0.13, 0.46), '#c29a66');
    f.add(box(x, 0.65, 0.355, 0.52, 0.16, 0.02), wood);
    for (let k = 0; k < 15; k++)
      apple(
        f,
        x - 0.18 + (k % 5) * 0.09,
        0.69 + (k % 2) * 0.012,
        -0.02 + Math.floor(k / 5) * 0.13,
        e < 0 ? 2 : (['#c8402e', '#d9a03a', '#b7352a'] as const)[k % 3]!,
        0.05,
      );
  }
  pumpkin(f, -0.1, 0.585, 0.16, 0.16, ORANGE[0]);
  pumpkin(f, 0.17, 0.585, 0.2, 0.11, ORANGE[2]);
  // a sheaf at one post and a few pumpkins at the foot of the other
  const tied = (y: number, w: number): Ring => [y, w, w, -1.05, 0.5];
  f.add(up([tied(0, 0.17), tied(0.4, 0.09)], 8), '#dcbc72', undefined, 0.012);
  f.add(up([tied(0.38, 0.095), tied(0.44, 0.095)], 8), '#a9834a');
  f.add(up([tied(0.43, 0.09), tied(0.74, 0.2), tied(0.86, 0.12)], 8), '#e4c67c', undefined, 0.02);
  pumpkin(f, 1.02, 0, 0.62, 0.19, ORANGE[1]);
  pumpkin(f, 0.72, 0, 0.72, 0.13, ORANGE[3]);
  return f;
}
/* ---- by the water ---- */
/** Whoever lies on it looks along +z */
function towel() {
  const f = new Figure(0.004);
  for (let i = 0; i < 7; i++) f.add(box(0, 0.025, -0.6 + i * 0.2, 0.62, 0.02, 0.2), i % 2 ? 2 : 1);
  return f;
}
/* ---- winter ---- */
const WHITE = '#dfe9f6',
  /** the limb of what glows, see GLOWS in render/creatures */
  LIT: Joint = [1, 0, 0],
  FLAME = '#ffd98a';
/** Snow thrown aside from the street */
function drift() {
  const f = new Figure(0.045);
  for (const [x, z, w, h] of [
    [0, 0, 0.52, 0.36],
    [0.1, 0.5, 0.4, 0.26],
    [-0.08, -0.48, 0.42, 0.24],
    [0.22, -0.12, 0.34, 0.2],
  ] as const)
    f.add(
      up(
        [
          [-0.06, w, w * 1.1, x, z],
          [h * 0.45, w * 0.84, w * 0.94, x, z],
          [h * 0.85, w * 0.5, w * 0.58, x, z],
          [h, w * 0.18, w * 0.2, x, z],
        ],
        9,
      ),
      WHITE,
    );
  // lumps off the shovel
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399,
      d = 0.5 + hash(i, 1) * 0.35,
      s = 0.05 + hash(i, 2) * 0.05,
      [x, z] = [Math.sin(a) * d * 0.8, Math.cos(a) * d * 1.2];
    f.add(
      up(
        [
          [-0.02, s, s, x, z],
          [s, s * 1.05, s * 0.95, x, z],
          [s * 1.7, s * 0.4, s * 0.4, x, z],
        ],
        5,
      ),
      WHITE,
      undefined,
      0.01,
    );
  }
  return f;
}
/** Two runners that turn up in front, and boards across. The rope goes to a hand ahead of it, and `y` is how far along. */
function sledge() {
  const f = new Figure(0.002);
  for (const e of [-0.16, 0.16]) {
    const run: Corner[] = [
      [e, 0.02, -0.42],
      [e, 0.015, 0.28],
      [e, 0.06, 0.4],
      [e, 0.15, 0.45],
    ];
    for (let i = 0; i < 3; i++) f.add(rod(run[i]!, run[i + 1]!, 0.021), '#6f5236');
    for (const z of [-0.3, 0, 0.26]) f.add(rod([e, 0.02, z], [e * 0.9, 0.14, z], 0.016), '#8c6a43');
  }
  for (const x of [-0.14, -0.047, 0.047, 0.14]) f.add(box(x, 0.15, -0.05, 0.082, 0.022, 0.74), 1);
  f.add(rod([-0.17, 0.15, 0.45], [0.17, 0.15, 0.45], 0.018), '#8c6a43');
  const n = 5,
    at = (i: number): Corner => [0, 0.15 + 0.3 * (i / n) - 0.09 * Math.sin((i / n) * 3.14), 0.45 + 0.42 * (i / n)];
  for (let i = 0; i < n; i++) f.add(rod(at(i), at(i + 1), 0.009, 0.009, 3), '#cdb98f', [0, (i + 0.5) / n, 0], 0);
  return f;
}
/**
 * Fir on a cord with berries, bows and stars of straw, and one lantern with a candle in the middle. Each part sits where
 * it hangs from, and `y` is how far along it is, see render/creatures.
 */
function garland() {
  const f = new Figure(0),
    n = 34,
    iron = '#3a3b40';
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      e = i % 2 ? 1 : -1,
      on: Joint = [0, t, 0];
    f.add(rod([0, 0.012, -0.19], [0, 0.012, 0.19], 0.026, 0.026, 4), '#3f6240', on);
    for (const k of [-0.1, 0.02, 0.12])
      f.add(rod([0, 0.012, k], [e * 0.085, -0.07, k + 0.05], 0.026, 0.005, 3), '#4c7449', on);
    for (const k of [0, 1, 2])
      if (hash(i, k) > 0.35) {
        const [x, y, z] = [e * (0.02 + k * 0.016), -0.03 - hash(k, i) * 0.03, (k - 1) * 0.08];
        f.add(rod([x, y, z], [x, y - 0.034, z], 0.02, 0.013, 5), '#b5382c', on);
      }
    // away from the lantern: a red bow or a star of straw now and then
    if (Math.abs(t - 0.5) < 0.06) continue;
    if (i % 6 === 3)
      for (const k of [-1, 1]) {
        f.add(rod([0, 0, 0], [k * 0.11, 0.045, 0.02], 0.016, 0.05, 4), '#b5432f', on);
        f.add(rod([0, 0, 0], [k * 0.05, -0.15, 0.02], 0.012, 0.024, 4), '#b5432f', on);
      }
    if (i % 6 === 0) {
      f.add(rod([0, 0, 0], [0, -0.12, 0], 0.005, 0.005, 3), '#cdb98f', on);
      for (let k = 0; k < 4; k++) {
        const [c, d] = [Math.cos((k * Math.PI) / 4) * 0.085, Math.sin((k * Math.PI) / 4) * 0.085];
        f.add(rod([-c, -0.18 - d, k * 0.004], [c, -0.18 + d, k * 0.004], 0.009, 0.009, 4), '#e3c479', on);
      }
    }
  }
  const mid: Joint = [0, 0.5, 0];
  f.add(rod([0, 0, 0], [0, -0.14, 0], 0.009, 0.009, 4), iron, mid);
  f.add(
    up(
      [
        [-0.25, 0.17],
        [-0.13, 0.025],
      ],
      4,
    ),
    iron,
    mid,
  );
  f.add(box(0, -0.38, 0, 0.18, 0.26, 0.18), FLAME, [LIT[0], 0.5, 0]);
  for (const x of [-0.095, 0.095])
    for (const z of [-0.095, 0.095]) f.add(box(x, -0.38, z, 0.025, 0.28, 0.025), iron, mid);
  f.add(box(0, -0.53, 0, 0.24, 0.035, 0.24), iron, mid);
  return f;
}
/** A tall fir with snow on its boughs, candles, balls, a star, and parcels at its foot */
function yule() {
  const f = new Figure(0.012),
    tiers = 6;
  f.add(rod([0, -0.1, 0], [0, 0.7, 0], 0.13, 0.11, 7), '#6a4a33', undefined, 0);
  for (let i = 0; i < tiers; i++) {
    const y = 0.45 + i * 0.56,
      w = 1.2 - i * 0.175,
      high = 0.95;
    // boughs end in points, every other one a little lower
    const n = 16,
      ring = (h: number, out: number, jag: number) =>
        round(n, (s, c) => {
          const k = Math.round((Math.atan2(s, c) / 6.283) * n - 0.5),
            q = k % 2 ? out : out * (1 - jag);
          return v3(s * q, y + h + (k % 2 ? -0.09 : 0) * jag * 4, c * q);
        });
    f.add(rings([ring(0, w, 0.2), ring(high * 0.5, w * 0.5, 0.1), ring(high, 0.03, 0)]), i % 2 ? '#3f6b46' : '#38623f');
    // snow lies on the tips
    for (let k = 0; k < n; k++) {
      if (!(k % 2) || hash(i, k) > 0.7) continue;
      const a = ((k + 0.5) / n) * 6.283,
        long = 0.3 + hash(i, k + 5) * 0.22,
        /** out from the trunk and to the side, right on top of the bough */
        on = (far: number, side: number): Corner => {
          const d = w * far;
          return [
            Math.sin(a) * d + Math.cos(a) * side,
            y - 0.05 + (1 - far) * high + 0.02,
            Math.cos(a) * d - Math.sin(a) * side,
          ];
        };
      f.add(plate([on(1.03, 0), on(0.9, 0.09), on(1 - long, 0.03), on(1 - long, -0.03), on(0.9, -0.09)], 0.03), WHITE);
    }
    const many = 9 - i;
    for (let k = 0; k < many; k++) {
      const a = ((k + (i % 2 ? 0.25 : 0.75)) / many) * 6.283,
        [s, c] = [Math.sin(a), Math.cos(a)],
        [x, z] = [s * w * 0.93, c * w * 0.93];
      if (k % 2) {
        // a ball under the bough
        f.add(
          up(
            [
              [y - 0.15, 0.03, 0.03, x, z],
              [y - 0.08, 0.068, 0.068, x, z],
              [y - 0.01, 0.03, 0.03, x, z],
            ],
            7,
          ),
          ['#c23b2e', '#e2b14a', '#c23b2e', '#e8e3d6'][(i + k) % 4]!,
          undefined,
          0,
        );
      } else {
        f.add(rod([x, y + 0.03, z], [x, y + 0.14, z], 0.02, 0.02, 5), '#f6eeda', undefined, 0);
        f.add(
          up(
            [
              [y + 0.135, 0.012, 0.012, x, z],
              [y + 0.175, 0.034, 0.034, x, z],
              [y + 0.25, 0.004, 0.004, x, z],
            ],
            5,
          ),
          FLAME,
          LIT,
          0,
        );
      }
    }
  }
  // the star, flat and seen from both sides
  const top = 0.45 + (tiers - 1) * 0.56 + 1.12;
  for (const turn of [0, 1.571]) {
    const arm = (k: number, d: number): Corner => {
      const a = (k / 10) * 6.283;
      return [Math.sin(a) * d * Math.cos(turn), top + Math.cos(a) * d, Math.sin(a) * d * Math.sin(turn)];
    };
    for (let k = 0; k < 10; k += 2)
      f.add(plate([arm(k, 0.24), arm(k + 1, 0.1), arm(k + 9, 0.1)], 0.012), FLAME, LIT, 0);
    for (let k = 1; k < 10; k += 2) f.add(plate([arm(k, 0.1), arm(k + 2, 0.1), [0, top, 0]], 0.012), FLAME, LIT, 0);
  }
  return f;
}
/** A parcel with a ribbon both ways */
function parcel(
  f: Figure,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  paint: Paint,
  tie: string,
) {
  f.add(box(x, y + h / 2, z, w, h, d), paint, undefined, 0.002);
  f.add(box(x, y + h / 2 + 0.004, z, w * 1.02, h * 1.01, 0.04), tie, undefined, 0);
  f.add(box(x, y + h / 2 + 0.004, z, 0.04, h * 1.01, d * 1.02), tie, undefined, 0);
  for (const e of [-1, 1]) f.add(rod([x, y + h, z], [x + e * 0.08, y + h + 0.06, z], 0.014, 0.026), tie, undefined, 0);
}
function gifts() {
  const f = new Figure(0.003);
  parcel(f, 0, 0, 0, 0.5, 0.34, 0.42, '#a8392f', '#f1dfae');
  parcel(f, 0.46, 0, 0.12, 0.32, 0.24, 0.34, '#3f6b4a', '#e6c25e');
  parcel(f, -0.42, 0, 0.1, 0.3, 0.3, 0.3, '#456a7c', '#f1dfae');
  parcel(f, 0.04, 0.35, 0.02, 0.3, 0.2, 0.26, '#d9a94f', '#a8392f');
  parcel(f, -0.12, 0, 0.42, 0.26, 0.16, 0.22, '#e8dcc0', '#a8392f');
  return f;
}
/** An iron basket on three legs, with embers in it */
function brazier() {
  const f = new Figure(0.004);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094;
    f.add(
      rod([Math.sin(a) * 0.34, 0, Math.cos(a) * 0.34], [Math.sin(a) * 0.2, 0.52, Math.cos(a) * 0.2], 0.022),
      '#3a3b40',
    );
  }
  for (const [y, w] of [
    [0.4, 0.2],
    [0.72, 0.33],
  ] as const)
    f.add(
      up(
        [
          [y, w],
          [y + 0.035, w + 0.01],
        ],
        10,
      ),
      '#3a3b40',
    );
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * 6.283;
    f.add(
      rod([Math.sin(a) * 0.2, 0.42, Math.cos(a) * 0.2], [Math.sin(a) * 0.33, 0.74, Math.cos(a) * 0.33], 0.015),
      '#3a3b40',
    );
  }
  f.add(
    up(
      [
        [0.44, 0.18],
        [0.62, 0.26],
        [0.7, 0.12],
      ],
      9,
    ),
    '#e2672c',
    LIT,
    0.03,
  );
  for (let k = 0; k < 4; k++) {
    const a = k * 1.571 + 0.4;
    f.add(
      rod([Math.sin(a) * 0.24, 0.62, Math.cos(a) * 0.24], [-Math.sin(a) * 0.1, 0.84, -Math.cos(a) * 0.1], 0.04),
      '#5b4536',
    );
  }
  return f;
}
/** A small hut with snow on its roof, a lantern and fir twigs. Hearts of gingerbread hang in it. It looks towards +z. */
function booth() {
  const f = new Figure(0.005),
    wood = '#8a633f',
    dark = '#6f4e33';
  for (const x of [-0.92, 0.92])
    for (const z of [-0.5, 0.42]) f.add(rod([x, 0, z], [x, z > 0 ? 1.66 : 1.7, z], 0.04, 0.036), dark);
  // boards at the back and the sides
  for (let i = 0; i < 7; i++) f.add(box(-0.78 + i * 0.26, 0.85, -0.52, 0.245, 1.7, 0.03), i % 2 ? wood : '#7d5939');
  for (const e of [-0.94, 0.94])
    for (let i = 0; i < 3; i++) f.add(box(e, 0.42, -0.36 + i * 0.27, 0.03, 0.84, 0.25), i % 2 ? wood : '#7d5939');
  f.add(box(0, 0.6, 0.16, 1.9, 0.05, 0.6), '#b98d5c');
  // a cloth over the front, with a border
  f.add(box(0, 0.36, 0.44, 1.84, 0.46, 0.03), 1);
  for (let i = 0; i < 9; i++)
    f.add(
      plate(
        [
          [-0.92 + i * 0.2044, 0.6, 0.465],
          [-0.82 + i * 0.2044, 0.47, 0.468],
          [-0.72 + i * 0.2044, 0.6, 0.465],
        ].reverse() as unknown as Corner[],
        0.006,
      ),
      '#f4ead2',
      undefined,
      0,
    );
  // the roof, and a thick cover of snow
  for (const e of [-1, 1]) {
    const side = (y: number, out: number, thick: number, paint: Paint, rough: number) =>
      f.add(
        plate(
          e > 0
            ? [
                [-1.08, y, out],
                [1.08, y, out],
                [1.08, y + 0.5, -0.05],
                [-1.08, y + 0.5, -0.05],
              ]
            : [
                [1.08, y, -out - 0.1],
                [-1.08, y, -out - 0.1],
                [-1.08, y + 0.5, -0.05],
                [1.08, y + 0.5, -0.05],
              ],
          thick,
        ),
        paint,
        undefined,
        rough,
      );
    side(1.62, 0.74, 0.025, dark, 0);
    side(1.7, 0.72, 0.05, WHITE, 0.03);
  }
  for (let i = 0; i < 12; i++) {
    const x = -1.02 + i * 0.185;
    // icicles
    if (hash(i, 8) < 0.6)
      f.add(rod([x, 1.62, 0.74], [x, 1.5 - hash(i, 9) * 0.1, 0.74], 0.018, 0.003, 4), '#cfe2f2', undefined, 0);
  }
  // twigs along the front
  for (let i = 0; i < 18; i++) {
    const x = -0.94 + i * 0.11;
    f.add(rod([x, 1.56, 0.5], [x + 0.09, 1.47 - (i % 3) * 0.02, 0.54], 0.035, 0.006, 4), i % 2 ? '#3f6b46' : '#4c7a50');
  }
  // gingerbread hearts on strings
  for (let i = 0; i < 5; i++) {
    const x = -0.6 + i * 0.3 + (i > 2 ? 0.05 : 0),
      y = 1.24 - (i % 2) * 0.08;
    f.add(rod([x, 1.55, 0.36], [x, y + 0.08, 0.36], 0.005), '#efe6d2', undefined, 0);
    f.add(
      plate(
        [
          [x, y - 0.1, 0.36],
          [x + 0.1, y + 0.03, 0.36],
          [x + 0.05, y + 0.09, 0.36],
          [x, y + 0.055, 0.36],
          [x - 0.05, y + 0.09, 0.36],
          [x - 0.1, y + 0.03, 0.36],
        ],
        0.014,
      ),
      i % 2 ? 2 : '#9a5f35',
      undefined,
      0,
    );
  }
  // on the counter: candles, a tray of buns and something in jars
  for (let i = 0; i < 5; i++) {
    const [x, z, h] = [-0.74 + i * 0.1, 0.12 + (i % 2) * 0.12, 0.12 + hash(i, 4) * 0.08];
    f.add(
      rod([x, 0.62, z], [x, 0.62 + h, z], 0.028, 0.026, 6),
      ['#f3ead6', '#b5432f', '#f3ead6'][i % 3]!,
      undefined,
      0,
    );
    f.add(rod([x, 0.62 + h, z], [x, 0.7 + h, z], 0.02, 0.003, 5), FLAME, LIT, 0);
  }
  f.add(box(0.05, 0.645, 0.18, 0.6, 0.04, 0.4), '#c29a66');
  for (let k = 0; k < 12; k++) {
    const [x, z] = [-0.16 + (k % 4) * 0.14, 0.06 + Math.floor(k / 4) * 0.12];
    f.add(
      up(
        [
          [0.66, 0.05, 0.045, x, z],
          [0.69, 0.056, 0.05, x, z],
          [0.72, 0.025, 0.02, x, z],
        ],
        6,
      ),
      k % 3 ? 2 : '#d9a45e',
      undefined,
      0,
    );
  }
  for (let i = 0; i < 3; i++) {
    const x = 0.5 + i * 0.16;
    f.add(
      up(
        [
          [0.625, 0.06, 0.06, x, 0.16],
          [0.75, 0.062, 0.062, x, 0.16],
          [0.79, 0.04, 0.04, x, 0.16],
        ],
        7,
      ),
      ['#a8392f', '#d9a94f', '#6d7f45'][i]!,
      undefined,
      0,
    );
  }
  // the lantern
  f.add(rod([0.82, 1.58, 0.5], [0.82, 1.46, 0.52], 0.01), '#3a3b40', undefined, 0);
  f.add(box(0.82, 1.38, 0.52, 0.1, 0.13, 0.1), FLAME, LIT, 0);
  for (const y of [1.305, 1.455]) f.add(box(0.82, y, 0.52, 0.13, 0.025, 0.13), '#3a3b40', undefined, 0);
  return f;
}
/** Off a barrel. It rolls along z. */
function hoop() {
  const f = new Figure(0),
    n = 12,
    at = (i: number): Corner => [0, Math.cos((i / n) * 6.2832) * HOOP, Math.sin((i / n) * 6.2832) * HOOP];
  for (let i = 0; i < n; i++) f.add(rod(at(i), at(i + 1), 0.016, 0.016, 4), i % 4 ? 1 : '#cfa574');
  return f;
}
/** Hangs from its yoke, one unit wide */
function bell() {
  const f = new Figure(0);
  f.add(
    up(
      [
        [-0.92, 0.5],
        [-0.84, 0.47],
        [-0.55, 0.31],
        [-0.25, 0.25],
        [-0.13, 0.12],
      ],
      9,
    ),
    1,
  );
  f.add(rod([0, 0, 0], [0, -0.15, 0], 0.05), 2);
  f.add(rod([0, -0.8, 0], [0, -1.02, 0], 0.05, 0.09, 6), 2);
  return f;
}
/** Flowers that somebody has laid down */
function posy() {
  const f = new Figure(0.004);
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 0.9,
      l = 0.2 + hash(i, 3) * 0.07,
      tip: Corner = [Math.sin(a) * l, 0.06 + hash(i, 5) * 0.05, Math.cos(a) * l];
    f.add(rod([-Math.sin(a) * 0.08, 0.03, -0.12], tip, 0.008), '#6f9145');
    f.add(
      up(
        [
          [tip[1] - 0.02, 0.018, 0.018, tip[0], tip[2]],
          [tip[1] + 0.012, 0.046, 0.046, tip[0], tip[2]],
          [tip[1] + 0.035, 0.022, 0.022, tip[0], tip[2]],
        ],
        5,
      ),
      i % 3 ? 1 : 2,
    );
  }
  f.add(rod([-0.045, 0.035, -0.03], [0.045, 0.035, -0.03], 0.022), '#e8dcc0');
  return f;
}
/** What hangs on a line that runs along z: a shirt, a sheet, a pair of hose or a dress. The limb tells which it is. */
function wash() {
  const f = new Figure(0.004),
    /** from the top down: height, half the width, and where its middle is */
    cloth = (n: number, paint: Paint, rows: [number, number, number?][]) => {
      for (let i = 0; i + 1 < rows.length; i++) {
        const [y, w, m = 0] = rows[i]!,
          [v, u, k = m] = rows[i + 1]!;
        f.add(
          plate(
            [
              [0, y, m - w],
              [0, y, m + w],
              [0, v, k + u],
              [0, v, k - u],
            ],
            0.012,
          ),
          paint,
          [n, 0, 0],
          0,
        );
      }
    },
    pegs = (n: number, w: number) => {
      for (const e of [-1, 1]) f.add(rod([0, 0.05, e * w], [0, -0.05, e * w], 0.016), '#b98f5d', [n, 0, 0], 0);
    };
  cloth(1, 1, [
    [0, 0.13],
    [-0.12, 0.17],
    [-0.3, 0.155],
    [-0.5, 0.185],
  ]);
  for (const e of [-1, 1])
    cloth(1, 1, [
      [-0.02, 0.04, e * 0.14],
      [-0.16, 0.055, e * 0.22],
      [-0.33, 0.05, e * 0.26],
    ]);
  cloth(2, 1, [
    [0, 0.29],
    [-0.2, 0.285],
    [-0.42, 0.29],
    [-0.62, 0.28],
  ]);
  cloth(2, '#fff', [
    [-0.62, 0.28],
    [-0.68, 0.28],
  ]);
  cloth(3, 1, [
    [0, 0.14],
    [-0.12, 0.155],
  ]);
  for (const e of [-1, 1])
    cloth(3, 1, [
      [-0.12, 0.07, e * 0.08],
      [-0.35, 0.055, e * 0.09],
      [-0.58, 0.045, e * 0.1],
    ]);
  cloth(4, 1, [
    [0, 0.11],
    [-0.2, 0.095],
    [-0.45, 0.17],
    [-0.7, 0.23],
  ]);
  cloth(4, '#efe4cb', [
    [-0.18, 0.1],
    [-0.23, 0.1],
  ]);
  pegs(1, 0.1);
  pegs(2, 0.24);
  pegs(3, 0.1);
  pegs(4, 0.08);
  return f;
}
/** A line one unit long, that hangs a little */
function string() {
  const f = new Figure(0),
    n = 8,
    at = (i: number): Corner => [0, -0.28 * (i / n) * (1 - i / n), i / n];
  for (let i = 0; i < n; i++) f.add(rod(at(i), at(i + 1), 0.0019, 0.0019, 3), 1);
  return f;
}
/** One bay of a scaffold, one unit tall. What has limb 1 is measured from its floor and does not stretch. */
function scaffold() {
  const f = new Figure(0.004),
    [w, d] = [0.625, 0.34],
    deck: Joint = [1, 0, 0],
    POLE = '#a07a4e';
  for (const x of [-w, w]) for (const z of [-d, d]) f.add(rod([x, 0, z], [x, 1, z], 0.032, 0.03, 5), POLE);
  // the brace goes one way or the other on its own side
  f.add(rod([-w, 0.04, d + 0.03], [w, 0.92, d + 0.03], 0.02), '#8c6a43', undefined, 0);
  for (const z of [-d, d]) f.add(rod([-w - 0.08, -0.05, z], [w + 0.08, -0.05, z], 0.024), POLE, deck, 0);
  for (const [i, c] of ['#c2a06c', '#b4905c', '#cbac7a'].entries())
    f.add(box(0.01 * (i - 1), -0.005, (i - 1) * 0.23, w * 2 + 0.06, 0.035, 0.21), c, deck, 0);
  for (const x of [-w, w]) f.add(rod([x, -0.02, d], [x, 0.56, d], 0.028, 0.024, 5), POLE, deck);
  f.add(rod([-w - 0.06, 0.5, d], [w + 0.06, 0.5, d], 0.02), POLE, deck, 0);
  return f;
}
/** Two wheels, a bed with low sides, a seat and the shafts for a horse. The middle is on the ground under the axle. */
function cart() {
  const f = new Figure(0.004),
    R = 0.31,
    DARK = '#6e4f35';
  for (const e of [-1, 1]) {
    const x = e * 0.42,
      turn: Joint = [1, R, 0],
      n = 10,
      at = (k: number, q: number): Corner => {
        const a = (k / n) * Math.PI * 2;
        return [x, R + Math.cos(a) * q, Math.sin(a) * q];
      };
    for (let k = 0; k < n; k++) f.add(rod(at(k, R - 0.025), at(k + 1, R - 0.025), 0.034), DARK, turn, 0);
    for (let k = 0; k < n; k += 2) f.add(rod(at(k, 0.04), at(k, R - 0.03), 0.018), '#a5805a', turn, 0);
    f.add(rod([x - e * 0.05, R, 0], [x + e * 0.05, R, 0], 0.062, 0.05, 6), IRON, turn, 0);
    // the shafts run along the sides of the horse
    f.add(rod([e * 0.25, 0.42, 0.5], [e * 0.29, 0.6, 1.72], 0.028, 0.022), '#9a7347');
    f.add(box(e * 0.33, 0.55, -0.02, 0.035, 0.2, 1.2), '#a87e52');
    f.add(box(e * 0.33, 0.67, -0.02, 0.05, 0.035, 1.24), WOOD);
  }
  f.add(rod([-0.42, R, 0], [0.42, R, 0], 0.03), DARK);
  for (let i = 0; i < 4; i++) f.add(box((i - 1.5) * 0.165, 0.435, 0, 0.155, 0.04, 1.2), i % 2 ? '#b08a5c' : '#a27c50');
  for (const z of [-0.62, 0.58]) f.add(box(0, 0.55, z, 0.68, 0.2, 0.035), '#a87e52');
  // the seat, and behind it what the merchant always has along
  f.add(box(0, 0.69, 0.42, 0.7, 0.04, 0.22), WOOD);
  f.add(
    up(
      [
        [0.45, 0.1],
        [0.55, 0.125],
        [0.68, 0.1],
        [0.72, 0.055],
        [0.78, 0.07],
      ],
      7,
    ).map((v) => v.clone().add(v3(-0.18, 0, 0.17))),
    '#b8694f',
  );
  f.add(
    up(
      [
        [0.45, 0.085],
        [0.6, 0.11],
        [0.7, 0.06],
        [0.75, 0.075],
      ],
      7,
    ).map((v) => v.clone().add(v3(0.05, 0, 0.2))),
    '#6f94a4',
  );
  f.add(
    lie(
      [
        [-0.1, 0.07],
        [0.1, 0.07],
      ],
      7,
    ).map((v) => v.clone().add(v3(0.22, 0.53, 0.17))),
    '#c9a14a',
  );
  return f;
}
/** Four wheels, two benches across, the seat of the driver in front, and a striped roof on posts */
function coach() {
  const f = new Figure(0.004),
    R = 0.33,
    DARK = '#6e4f35',
    HIGH = 1.82;
  for (const z of [-0.62, 0.55])
    for (const e of [-1, 1]) {
      const x = e * 0.5,
        turn: Joint = [1, R, z],
        n = 12,
        at = (k: number, q: number): Corner => {
          const a = (k / n) * Math.PI * 2;
          return [x, R + Math.cos(a) * q, z + Math.sin(a) * q];
        };
      for (let k = 0; k < n; k++) f.add(rod(at(k, R - 0.025), at(k + 1, R - 0.025), 0.034), DARK, turn, 0);
      for (let k = 0; k < n; k += 2) f.add(rod(at(k, 0.04), at(k, R - 0.03), 0.018), '#d9a94f', turn, 0);
      f.add(rod([x - e * 0.05, R, z], [x + e * 0.05, R, z], 0.062, 0.05, 6), IRON, turn, 0);
    }
  for (const z of [-0.62, 0.55]) f.add(rod([-0.5, R, z], [0.5, R, z], 0.03), DARK);
  for (let i = 0; i < 4; i++)
    f.add(box((i - 1.5) * 0.19, 0.48, -0.05, 0.18, 0.05, 1.86), i % 2 ? '#b08a5c' : '#a27c50');
  for (const e of [-1, 1]) {
    // low sides in the colour of the line, open where one steps in
    f.add(box(e * 0.39, 0.64, -0.62, 0.04, 0.28, 0.72), 1);
    f.add(box(e * 0.39, 0.64, 0.5, 0.04, 0.28, 0.76), 1);
    f.add(box(e * 0.39, 0.8, -0.62, 0.06, 0.035, 0.74), '#e8c877');
    f.add(box(e * 0.39, 0.8, 0.5, 0.06, 0.035, 0.78), '#e8c877');
    f.add(box(e * 0.47, 0.3, -0.12, 0.16, 0.03, 0.24), DARK);
    for (const z of [-0.96, 0.32]) f.add(rod([e * 0.38, 0.5, z], [e * 0.38, HIGH, z], 0.024, 0.022, 5), WOOD);
    f.add(rod([e * 0.25, 0.46, 0.88], [e * 0.29, 0.6, 2.35], 0.028, 0.022), '#9a7347');
  }
  f.add(box(0, 0.64, -0.99, 0.78, 0.28, 0.04), 1);
  f.add(box(0, 0.64, 0.9, 0.78, 0.28, 0.04), 1);
  // the benches, and what one leans on
  for (const [z, y] of [
    [-0.68, 0.77],
    [-0.12, 0.77],
    [0.56, 0.85],
  ] as const) {
    f.add(box(0, y, z, 0.72, 0.045, 0.26), WOOD);
    f.add(box(0, y + 0.18, z - 0.16, 0.72, 0.13, 0.03), '#a87e52');
  }
  // stripes across, a little lower at the edges
  for (let i = 0; i < 8; i++) {
    const z = -1.08 + i * 0.21,
      paint = i % 2 ? '#f4ecdb' : 1;
    f.add(box(0, HIGH + 0.07, z, 0.5, 0.04, 0.21), paint);
    for (const e of [-1, 1]) {
      f.add(box(e * 0.36, HIGH + 0.035, z, 0.26, 0.04, 0.21), paint);
      f.add(box(e * 0.48, HIGH - 0.05, z, 0.025, 0.14, 0.2), paint);
    }
  }
  // a lantern for the evening
  f.add(box(0.44, 1.0, 0.96, 0.1, 0.15, 0.1), '#e8b550');
  f.add(box(0.44, 1.1, 0.96, 0.13, 0.04, 0.13), DARK);
  return f;
}
/** What is on it, in the colour of what that is */
function sacks() {
  const f = new Figure(0.012);
  for (const [x, y, z, s] of [
    [-0.16, 0.45, -0.42, 1],
    [0.15, 0.45, -0.38, 1.05],
    [-0.14, 0.45, -0.12, 0.95],
    [0.16, 0.45, -0.08, 0.9],
    [0, 0.68, -0.27, 0.95],
  ] as const) {
    const at = (m: Mesh) =>
      m.map((v) =>
        v
          .clone()
          .multiplyScalar(s)
          .add(v3(x, y, z)),
      );
    f.add(
      at(
        up(
          [
            [0, 0.11],
            [0.08, 0.15],
            [0.2, 0.13],
            [0.27, 0.045],
          ],
          7,
        ),
      ),
      1,
    );
    f.add(
      at(
        up(
          [
            [0.26, 0.04],
            [0.34, 0.075],
          ],
          6,
        ),
      ),
      1,
    );
    f.add(
      at(
        up(
          [
            [0.25, 0.052],
            [0.28, 0.052],
          ],
          6,
        ),
      ),
      '#8a6a45',
    );
  }
  return f;
}
function crates() {
  const f = new Figure(0.004);
  for (const [x, z, y] of [
    [-0.15, -0.42, 0.45],
    [0.16, -0.42, 0.45],
    [-0.15, -0.12, 0.45],
    [0.16, -0.1, 0.45],
    [0.01, -0.27, 0.71],
  ] as const) {
    f.add(box(x, y + 0.09, z, 0.28, 0.18, 0.26), '#c29a66');
    for (const h of [0.04, 0.14]) f.add(box(x, y + h, z, 0.3, 0.045, 0.28), '#a27c50');
    for (let k = 0; k < 4; k++) {
      const c = v3(x + ((k % 2) - 0.5) * 0.13, y + 0.15, z + ((k >> 1) - 0.5) * 0.12);
      f.add(
        up(
          [
            [0, 0.05],
            [0.05, 0.07],
            [0.1, 0.035],
          ],
          6,
        ).map((v) => v.clone().add(c)),
        1,
        undefined,
        0.008,
      );
    }
  }
  return f;
}
/** Small barrels on end and one on top, their lids in the colour of the first tint */
function kegs() {
  const f = new Figure(0.004);
  for (const [x, z, y] of [
    [-0.16, -0.42, 0.45],
    [0.16, -0.4, 0.45],
    [-0.15, -0.1, 0.45],
    [0.17, -0.08, 0.45],
    [0.01, -0.26, 0.76],
  ] as const) {
    const ring = (l: [number, number][]) => up(l, 9).map((v) => v.clone().add(v3(x, y, z)));
    f.add(
      ring([
        [0, 0.11],
        [0.15, 0.145],
        [0.3, 0.11],
      ]),
      '#a5764a',
    );
    for (const h of [0.06, 0.21])
      f.add(
        ring([
          [h, 0.139],
          [h + 0.03, 0.139],
        ]),
        '#6d655d',
      );
    f.add(
      ring([
        [0.29, 0.1],
        [0.312, 0.1],
      ]),
      1,
    );
  }
  return f;
}
/** Whole cheeses, in the colour of the first tint */
function wheels() {
  const f = new Figure(0.004);
  f.add(box(0, 0.47, -0.24, 0.62, 0.03, 0.66), '#d8c39a');
  for (const [x, z, y] of [
    [-0.15, -0.4, 0],
    [0.15, -0.38, 0],
    [-0.14, -0.1, 0],
    [0.16, -0.08, 0],
    [-0.13, -0.38, 1],
    [0.14, -0.24, 1],
    [-0.12, -0.12, 1],
    [0, -0.28, 2],
  ] as const) {
    const at = 0.485 + y * 0.105;
    f.add(
      up(
        [
          [at, 0.13, 0.13, x, z],
          [at + 0.025, 0.145, 0.145, x, z],
          [at + 0.075, 0.145, 0.145, x, z],
          [at + 0.1, 0.13, 0.13, x, z],
        ],
        9,
      ),
      1,
    );
  }
  return f;
}
/** With the horse ahead of it and two handles behind */
function plough() {
  const f = new Figure(0.003),
    wood = '#a27c50';
  f.add(rod([0, 0.34, -0.3], [0, 0.42, 0.85], 0.034, 0.028), wood);
  for (const e of [-1, 1]) {
    f.add(rod([e * 0.05, 0.1, 0.02], [e * 0.2, 0.6, -0.72], 0.024, 0.019), wood);
    // the traces, to the collar
    f.add(rod([e * 0.02, 0.42, 0.84], [e * 0.24, 0.6, 1.95], 0.011), '#6b4a35', undefined, 0);
  }
  f.add(rod([-0.13, 0.42, -0.42], [0.13, 0.42, -0.42], 0.015), WOOD);
  f.add(rod([0, 0.42, 0.5], [0, 0.02, 0.44], 0.018, 0.012), IRON);
  f.add(
    plate(
      [
        [0.02, 0, 0.3],
        [0.17, 0.05, -0.12],
        [0.2, 0.27, -0.2],
        [0.03, 0.29, 0.02],
      ],
      0.013,
    ),
    '#9aa3a7',
  );
  f.add(box(0, 0.05, 0, 0.05, 0.09, 0.4), WOOD);
  return f;
}
/** Trunks on top of one another, and what they are like after the saw */
function logs() {
  const f = new Figure(0.004);
  for (const [x, y] of [
    [-0.2, 0.55],
    [0.02, 0.56],
    [0.23, 0.55],
    [-0.09, 0.74],
    [0.13, 0.75],
    [0.02, 0.92],
  ] as const) {
    const z = -0.05 + x * 0.3,
      long = 0.62 - Math.abs(x) * 0.2;
    f.add(rod([x, y, z - long], [x, y, z + long], 0.105, 0.098, 7), 1);
    for (const e of [-1, 1])
      f.add(rod([x, y, z + e * long], [x, y, z + e * (long + 0.012)], 0.084, 0.084, 7), '#ecd0a0', undefined, 0);
  }
  return f;
}
function blocks() {
  const f = new Figure(0.012);
  for (const [x, y, z, w, d] of [
    [-0.16, 0.58, -0.38, 0.3, 0.36],
    [0.16, 0.57, -0.36, 0.29, 0.4],
    [-0.15, 0.58, 0.03, 0.29, 0.38],
    [0.17, 0.57, 0.05, 0.3, 0.33],
    [0.01, 0.82, -0.2, 0.36, 0.38],
  ] as const)
    f.add(box(x, y, z, w, 0.25, d), 1);
  return f;
}
/** A rowing boat with its bow towards +z, floating at 0, and two oars. Its floor is over the water, which is not seen in it. */
function boat() {
  const f = new Figure(0.004),
    /** half the width, how deep and how high, from stern to bow */
    ribs = [
      [-1.05, 0.3, -0.02, 0.36],
      [-0.6, 0.43, -0.14, 0.29],
      [0, 0.47, -0.16, 0.27],
      [0.6, 0.38, -0.12, 0.31],
      [1, 0.17, -0.02, 0.41],
      [1.2, 0.025, 0.08, 0.5],
    ] as const,
    /** across: the rim, the side and the keel */
    line = ([z, w, low, high]: readonly [number, number, number, number], k: number, wide = 1): T.Vector3[] => [
      v3(-w * wide, high, z),
      v3(-w * 0.8 * wide, (low + high) / 2 - k, z),
      v3(-w * 0.35 * wide, low, z),
      v3(w * 0.35 * wide, low, z),
      v3(w * 0.8 * wide, (low + high) / 2 - k, z),
      v3(w * wide, high, z),
    ],
    skin = (from: T.Vector3[][], out: boolean): Mesh => {
      const m: Mesh = [];
      for (let i = 0; i + 1 < from.length; i++)
        for (let k = 0; k < 5; k++) {
          const [a, b, c, d] = [from[i]![k]!, from[i]![k + 1]!, from[i + 1]![k + 1]!, from[i + 1]![k]!];
          m.push(...(out ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
        }
      return m;
    };
  const hull = ribs.map((q) => line(q, 0.03)),
    inside = ribs.map((q) => line([q[0] * 0.97, q[1] * 0.9, Math.max(q[2] + 0.05, 0.075), q[3] - 0.005], 0.02));
  f.add(skin(hull, true), 1);
  f.add(skin(inside, false), '#b48a5c');
  // the flat stern
  const s = hull[0]!;
  f.add([s[0]!, s[4]!, s[1]!, s[0]!, s[5]!, s[4]!, s[1]!, s[3]!, s[2]!, s[1]!, s[4]!, s[3]!], 1);
  const t = inside[0]!;
  f.add([t[0]!, t[1]!, t[4]!, t[0]!, t[4]!, t[5]!, t[1]!, t[2]!, t[3]!, t[1]!, t[3]!, t[4]!], '#a57c50');
  for (const e of [-1, 1])
    for (let i = 0; i + 1 < ribs.length; i++) {
      const [a, b] = [ribs[i]!, ribs[i + 1]!];
      f.add(rod([e * a[1], a[3], a[0]], [e * b[1], b[3], b[0]], 0.03, 0.03), '#efe0bd', undefined, 0);
    }
  f.add(box(0, 0.36, -1.05, 0.58, 0.05, 0.05), '#efe0bd');
  // to sit on
  for (const [z, w] of [
    [-0.72, 0.68],
    [0.05, 0.82],
    [0.72, 0.55],
  ] as const)
    f.add(box(0, 0.16, z, w, 0.035, 0.2), '#9a7347');
  for (const [i, e] of [1, -1].entries()) {
    const j: Joint = [i + 1, 0.31, 0.46],
      at = (q: number): Corner => [e * q, 0.31, 0];
    f.add(rod(at(0.12), at(1.3), 0.02, 0.018), '#c9a673', j, 0);
    f.add(box(e * 1.42, 0.31, 0, 0.34, 0.02, 0.12), '#efe0bd', j, 0);
    f.add(rod([e * 0.46, 0.25, 0], [e * 0.46, 0.35, 0], 0.03), '#6e4f35');
  }
  return f;
}
function trout() {
  const f = new Figure(0.002);
  f.add(
    lie(
      [
        [-0.14, 0.012, 0.03],
        [-0.02, 0.035, 0.06],
        [0.1, 0.04, 0.065],
        [0.2, 0.012, 0.02],
      ],
      6,
    ),
    '#8fb3c0',
    undefined,
    0,
  );
  f.add(
    plate(
      [
        [0, 0, -0.12],
        [0, 0.08, -0.24],
        [0, 0, -0.2],
        [0, -0.08, -0.24],
      ],
      0.008,
    ),
    '#6f97a6',
    undefined,
    0,
  );
  return f;
}
/** Cut through the ice */
function hole() {
  const f = new Figure(0);
  f.add(
    up(
      [
        [-0.05, 0.33],
        [0.045, 0.3],
      ],
      9,
    ),
    '#eef6f8',
  );
  f.add(
    up(
      [
        [0, 0.24],
        [0.055, 0.24],
      ],
      9,
    ),
    '#2f5566',
  );
  return f;
}
/** Trees while they fall and while they grow up again, as those in generators/trees */
function fir() {
  const f = new Figure(0.01);
  f.add(rod([0, -0.1, 0], [0, 0.85, 0], 0.13, 0.11, 6), '#6a4a33', undefined, 0);
  for (let i = 0; i < 4; i++) {
    const y = 1.1 + i * 0.62,
      w = (1.75 - i * 0.38) / 2;
    f.add(
      up(
        [
          [y - 0.575, w],
          [y + 0.575, 0.012],
        ],
        9,
      ),
      1,
    );
  }
  return f;
}
function oak() {
  const f = new Figure(0.03);
  f.add(rod([0, -0.1, 0], [0, 1.35, 0], 0.15, 0.12, 6), '#6f5038', undefined, 0);
  for (const [x, y, z, w, h] of [
    [0, 1.9, 0, 0.92, 0.8],
    [0.58, 1.75, 0.1, 0.56, 0.5],
    [-0.35, 1.65, 0.5, 0.56, 0.5],
    [-0.25, 1.95, -0.52, 0.56, 0.5],
  ] as const)
    f.add(
      up(
        [
          [y - h * 0.95, w * 0.32, w * 0.32, x, z],
          [y - h * 0.55, w * 0.85, w * 0.85, x, z],
          [y + h * 0.05, w, w, x, z],
          [y + h * 0.6, w * 0.78, w * 0.78, x, z],
          [y + h * 0.97, w * 0.28, w * 0.28, x, z],
        ],
        8,
      ),
      1,
    );
  return f;
}
function stump() {
  const f = new Figure(0.01);
  f.add(
    up(
      [
        [-0.1, 0.24],
        [0.06, 0.18],
        [0.24, 0.155],
      ],
      8,
    ),
    '#7f5c40',
  );
  f.add(
    up(
      [
        [0.235, 0.135],
        [0.25, 0.13],
      ],
      8,
    ),
    '#ecd0a0',
    undefined,
    0,
  );
  return f;
}
/** One that is felled and has lost its branches. It lies along z from its foot. */
function trunk() {
  const f = new Figure(0.008);
  f.add(rod([0, 0.13, 0.1], [0, 0.11, 2.3], 0.135, 0.09, 7), '#8a6446');
  f.add(rod([0, 0.13, 0.085], [0, 0.13, 0.1], 0.11, 0.11, 7), '#ecd0a0', undefined, 0);
  f.add(rod([0, 0.11, 2.3], [0, 0.11, 2.315], 0.072, 0.072, 7), '#ecd0a0', undefined, 0);
  for (const [z, e] of [
    [0.8, 1],
    [1.25, -1],
    [1.7, 1],
  ] as const)
    f.add(rod([e * 0.06, 0.15, z], [e * 0.22, 0.24, z + 0.1], 0.035, 0.025, 5), '#7a573c');
  return f;
}
/** The arm of a crane, turning about 0. A rope hangs from its end, with a block of stone in a sling. */
function hoist() {
  const f = new Figure(0.004),
    { boom: b, high: y } = CRANE;
  f.add(rod([0, y - 0.12, -0.5], [0, y + 0.1, b + 0.08], 0.075, 0.055, 6), '#8a6a4c');
  f.add(rod([0, y - 0.95, 0], [0, y - 0.02, b * 0.55], 0.05, 0.045, 5), '#6b5140');
  f.add(rod([-0.04, y + 0.02, b], [0.04, y + 0.02, b], 0.09, 0.09, 8), '#4d443d');
  f.add(box(0, y - 0.16, -0.5, 0.26, 0.3, 0.26), '#a39a86');
  // stretched by the shader, so it is as long as one unit here
  f.add(rod([0, y - 1, b], [0, y, b], 0.018), '#d2bd8c', [1, y, 0], 0);
  f.add(rod([0, y - 0.1, b], [0.06, y - 0.18, b], 0.022), '#4d443d', [2, y, 0], 0);
  const j: Joint = [3, y, 0];
  f.add(box(0, y - 0.4, b, 0.5, 0.34, 0.4), '#d0c5ae', j, 0.02);
  for (const e of [-1, 1]) f.add(rod([e * 0.27, y - 0.26, b], [0, y, b], 0.016), '#d2bd8c', j, 0);
  f.add(box(0, y - 0.4, b, 0.52, 0.36, 0.07), '#b89f6c', j, 0);
  return f;
}
/** A wooden horse in the middle of a leap, on the pole that carries it around. Its middle is at 0. */
function pony() {
  const f = new Figure(0.004),
    gold = '#dcae55';
  f.add(rod([0, -0.95, 0], [0, 1.95, 0], 0.035, 0.035, 6), gold);
  f.add(
    lie([
      [-0.44, 0.09, 0.1, 0.02],
      [-0.3, 0.18, 0.2],
      [0.05, 0.165, 0.18, -0.01],
      [0.32, 0.17, 0.2, 0.02],
      [0.44, 0.08, 0.1, 0.06],
    ]),
    1,
  );
  f.add(rod([0, 0.08, 0.34], [0, 0.5, 0.58], 0.13, 0.085, 6), 1);
  f.add(
    lie([
      [0.48, 0.07, 0.08, 0.56],
      [0.62, 0.085, 0.1, 0.55],
      [0.86, 0.055, 0.06, 0.47],
    ]),
    1,
  );
  for (const e of [-1, 1]) {
    f.add(rod([e * 0.05, 0.62, 0.54], [e * 0.06, 0.74, 0.52], 0.028, 0.004), 1);
    // the front legs are drawn up, and the hind ones stretched out behind
    f.add(rod([e * 0.1, -0.08, 0.3], [e * 0.11, -0.22, 0.56], 0.06, 0.045, 5), 1);
    f.add(rod([e * 0.11, -0.22, 0.56], [e * 0.11, -0.44, 0.44], 0.045, 0.03, 5), 1);
    f.add(rod([e * 0.1, -0.08, -0.32], [e * 0.11, -0.34, -0.42], 0.075, 0.045, 5), 1);
    f.add(rod([e * 0.11, -0.34, -0.42], [e * 0.11, -0.52, -0.7], 0.045, 0.03, 5), 1);
    f.add(rod([e * 0.19, 0.08, 0.02], [e * 0.2, -0.24, 0.05], 0.012), '#5d4330');
    f.add(rod([e * 0.09, 0.4, 0.56], [e * 0.1, 0.24, 0.1], 0.01), '#5d4330');
  }
  // mane, tail, saddle and what it wears on its chest
  for (let i = 0; i < 5; i++)
    f.add(rod([0, 0.2 + i * 0.09, 0.3 + i * 0.05], [0, 0.22 + i * 0.1, 0.18 + i * 0.05], 0.05, 0.02), gold);
  f.add(rod([0, 0.08, -0.42], [0, -0.2, -0.68], 0.05, 0.075, 5), gold);
  f.add(box(0, 0.19, 0, 0.36, 0.05, 0.42), '#a5503f');
  f.add(box(0, 0.24, -0.17, 0.26, 0.1, 0.06), '#a5503f');
  f.add(box(0, 0.05, 0, 0.375, 0.24, 0.14), '#6f94ad');
  return f;
}
/**
 * A ship as long as a house: the keel, ribs and planks, each with how far the work has to be for it to be there. `sails`
 * makes it ready for the sea.
 */
function vessel(sails: boolean) {
  const f = new Figure(sails ? 0.003 : 0.006),
    /** along it: half the width, the bottom and the rim */
    ribs = [
      [-2.1, 0.5, 0.42, 1.32],
      [-1.55, 0.72, 0.16, 1.16],
      [-0.8, 0.84, 0.04, 1.04],
      [0, 0.88, 0, 1],
      [0.8, 0.8, 0.04, 1.06],
      [1.5, 0.52, 0.2, 1.24],
      [2.1, 0.06, 0.5, 1.5],
    ] as const,
    curve = [
      [0.06, 0],
      [0.5, 0.16],
      [0.84, 0.46],
      [0.98, 0.76],
      [1, 1],
    ] as const,
    at = (i: number, k: number, e: number, wide = 1) => {
      const [z, w, low, high] = ribs[i]!,
        [q, y] = curve[k]!;
      return v3(e * w * q * wide, low + (high - low) * y, z);
    },
    when = (n: number): Joint => [sails ? 0 : n, 0, 0],
    wood = '#8a5f3e';
  for (let i = 0; i + 1 < ribs.length; i++) {
    const [a, b] = [ribs[i]!, ribs[i + 1]!];
    f.add(rod([0, a[2] - 0.05, a[0]], [0, b[2] - 0.05, b[0]], 0.07, 0.07, 5), wood, when(0), 0);
    if (i)
      for (const e of [-1, 1])
        for (let k = 0; k + 1 < curve.length; k++) {
          const [p, q] = [at(i, k, e, 0.95), at(i, k + 1, e, 0.95)];
          f.add(rod([p.x, p.y, p.z], [q.x, q.y, q.z], 0.045, 0.045, 5), '#b98d5e', when(0.1 + i * 0.045), 0);
        }
    for (const e of [-1, 1])
      for (let k = 0; k + 1 < curve.length; k++) {
        const [p, q, s, t] = [at(i, k, e), at(i + 1, k, e), at(i + 1, k + 1, e), at(i, k + 1, e)],
          paint = k === 3 ? '#efe0bd' : k === 1 && sails ? wood : 1;
        // both sides of it are seen as long as there is no deck
        f.add([p, q, s, p, s, t], paint, when(0.4 + k * 0.12 + i * 0.015), 0);
        f.add([p, s, q, p, t, s], '#a57c50', when(0.4 + k * 0.12 + i * 0.015), 0);
      }
    for (const e of [-1, 1]) {
      const [p, q] = [at(i, 4, e), at(i + 1, 4, e)];
      f.add(rod([p.x, p.y, p.z], [q.x, q.y, q.z], 0.05, 0.05, 5), wood, when(0.92), 0);
    }
  }
  // the stern
  for (let k = 0; k + 1 < curve.length; k++) {
    const [a, b, c, d] = [at(0, k, -1), at(0, k, 1), at(0, k + 1, 1), at(0, k + 1, -1)];
    f.add([a, c, b, a, d, c, a, b, c, a, c, d], k > 2 ? '#efe0bd' : 1, when(0.42 + k * 0.12), 0);
  }
  if (!sails) return f;
  f.add(box(0, 0.82, 0.1, 1.42, 0.05, 2.6), '#c9a673');
  f.add(box(0, 1.06, -1.6, 1.16, 0.06, 0.95), '#c9a673');
  f.add(rod([0, 0.3, 0.25], [0, 5, 0.25], 0.085, 0.05, 7), wood);
  f.add(rod([-1.35, 4.2, 0.36], [1.35, 4.2, 0.36], 0.05, 0.05, 6), wood);
  f.add(rod([0, 1.4, 2], [0, 1.95, 2.95], 0.055, 0.03, 5), wood);
  // rolled up along the yard, and what is let out of it
  f.add(rod([-1.25, 4.1, 0.42], [1.25, 4.1, 0.42], 0.1, 0.1, 6), '#f1e5ca');
  const sail: Joint = [1, 4.12, 0.4],
    n = 7,
    cloth = (a: number, b: number) => {
      const x = (a / n - 0.5) * 2.4 * (1 + b * 0.06),
        belly = Math.sin(Math.min(1, b * 1.05) * 2.7) * 0.42 * (1 - (a / n - 0.5) ** 2 * 2.2);
      return v3(x, 4.12 - b * 2.3, 0.4 + belly);
    };
  for (let a = 0; a < n; a++)
    for (let b = 0; b < 5; b++) {
      const [p, q, s, t] = [cloth(a, b / 5), cloth(a + 1, b / 5), cloth(a + 1, (b + 1) / 5), cloth(a, (b + 1) / 5)];
      f.add([p, s, q, p, t, s, p, q, s, p, s, t], a % 2 ? '#c4685a' : '#f1e5ca', sail, 0);
    }
  for (const e of [-1, 1]) {
    f.add(rod([e * 0.78, 1, -0.5], [0, 4.7, 0.22], 0.014), '#8a7550');
    f.add(rod([e * 0.78, 1, 0.1], [0, 4.7, 0.22], 0.014), '#8a7550');
  }
  f.add(rod([0, 1.95, 2.95], [0, 4.85, 0.25], 0.014), '#8a7550');
  f.add(rod([0, 1.35, -2.05], [0, 4.85, 0.25], 0.014), '#8a7550');
  f.add(
    [v3(0, 5.02, 0.2), v3(0, 5.3, 0.2), v3(0, 5.14, -0.55), v3(0, 5.02, 0.2), v3(0, 5.14, -0.55), v3(0, 5.3, 0.2)],
    '#6f94ad',
  );
  f.add(rod([0, 4.9, 0.25], [0, 5.32, 0.25], 0.03), wood);
  // what it carries
  f.add(box(-0.3, 1, -0.55, 0.42, 0.36, 0.42), '#b08a58');
  f.add(box(0.28, 0.98, -0.5, 0.36, 0.3, 0.36), '#a07a4c');
  f.add(rod([0.25, 0.85, 1.05], [0.25, 1.24, 1.05], 0.17, 0.17, 8), '#9b7148');
  return f;
}
/** What is bowled at, standing on its foot */
function pin() {
  const f = new Figure(0);
  f.add(
    up([
      [0, 0.055],
      [0.16, 0.085],
      [0.34, 0.06],
      [0.42, 0.035],
    ]),
    '#f1e5ca',
  );
  f.add(
    up([
      [0.41, 0.04],
      [0.49, 0.07],
      [0.57, 0.035],
    ]),
    1,
  );
  return f;
}
/** Striped, with a basket under it that people stand in. The floor of the basket is a little over the ground. */
function balloon() {
  const f = new Figure(0),
    n = 16,
    line: [r: number, y: number][] = [
      [0.55, 3.4],
      [0.95, 3.85],
      [1.5, 4.5],
      [2.05, 5.4],
      [2.42, 6.35],
      [2.5, 7.1],
      [2.3, 7.95],
      [1.8, 8.65],
      [1.05, 9.1],
      [0.05, 9.28],
    ],
    paints = ['#c4685a', '#f1e5ca', '#d9a94f', '#f1e5ca'];
  for (let k = 0; k < n; k++) {
    const at = (a: number, [r, y]: [number, number]) => {
        const t = (a / n) * Math.PI * 2;
        return v3(Math.sin(t) * r, y, Math.cos(t) * r);
      },
      skin: Mesh = [];
    for (let i = 0; i + 1 < line.length; i++) {
      // each strip bulges a little
      const wide = (q: [number, number]): [number, number] => [q[0] * 1.03, q[1]],
        [a, m, b] = [at(k, line[i]!), at(k + 0.5, wide(line[i]!)), at(k + 1, line[i]!)],
        [c, o, d] = [at(k, line[i + 1]!), at(k + 0.5, wide(line[i + 1]!)), at(k + 1, line[i + 1]!)];
      skin.push(a, m, o, a, o, c, m, b, d, m, d, o);
    }
    f.add(skin, paints[k % 4]!);
  }
  f.add(
    up(
      [
        [3.3, 0.5],
        [3.45, 0.62],
      ],
      n,
    ),
    '#a5503f',
  );
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      f.add(rod([x * 0.5, 1.25, z * 0.5], [x * 0.42, 3.4, z * 0.42], 0.018), '#d2bd8c');
      f.add(rod([x * 0.56, 0.36, z * 0.56], [x * 0.56, 1.28, z * 0.56], 0.045), '#8f6a42');
    }
  const weave = ['#b98d56', '#a87d49', '#c99c64'];
  for (let i = 0; i < 6; i++)
    for (const e of [-1, 1]) {
      const y = 0.43 + i * 0.15;
      f.add(box(0, y, e * 0.56, 1.14, 0.14, 0.05), weave[i % 3]!);
      f.add(box(e * 0.56, y, 0, 0.05, 0.14, 1.14), weave[(i + 1) % 3]!);
    }
  f.add(box(0, 0.38, 0, 1.14, 0.06, 1.14), '#8f6a42');
  for (const e of [-1, 1]) {
    f.add(box(0, 1.3, e * 0.57, 1.24, 0.09, 0.1), '#8f6a42');
    f.add(box(e * 0.57, 1.3, 0, 0.1, 0.09, 1.24), '#8f6a42');
    f.add(
      up(
        [
          [0.72, 0.03],
          [0.76, 0.12],
          [0.95, 0.12],
          [1.05, 0.03],
        ].map(([y, w]): Ring => [y!, w!, w!, e * 0.68, 0.3]),
      ),
      '#d8c39a',
    );
  }
  f.add(
    up([
      [2.35, 0.09],
      [2.5, 0.15],
      [2.85, 0.07],
      [3.05, 0.005],
    ]),
    '#f6a83a',
  );
  f.add(box(0, 2.3, 0, 0.3, 0.08, 0.3), IRON);
  // from the basket to the ground
  f.add(rod([0, -1, 0], [0, 0, 0], 0.02), '#d2bd8c', [1, 0, 0], 0);
  return f;
}
function ladder() {
  const f = new Figure(0);
  for (const x of [-0.15, 0.15]) f.add(rod([x, 0, 0.16], [x, 1.12, 0.1], 0.022), '#9a7347');
  for (let i = 0; i < 5; i++) f.add(rod([-0.17, 0.1 + i * 0.2, 0.15], [0.17, 0.1 + i * 0.2, 0.15], 0.016), '#b58d5c');
  return f;
}
function arrow() {
  const f = new Figure(0);
  f.add(rod([0, 0, -0.3], [0, 0, 0.26], 0.011), '#c4a273');
  f.add(rod([0, 0, 0.25], [0, 0, 0.33], 0.02, 0.002), IRON);
  for (const e of [0, 1]) f.add(box(0, 0, -0.26, e ? 0.075 : 0.012, e ? 0.012 : 0.075, 0.12), LINEN);
  return f;
}

export const FIGURES: Record<Look, () => T.BufferGeometry> = {
  cap: () => person(GROWN, { coat: 1, hat: 'cap' }).done(),
  hat: () => person(GROWN, { coat: 1, sleeve: '#e9dcc0', hat: 'straw', legs: '#6b5744' }).done(),
  dress: () => person(GROWN, { coat: 1, hat: 'scarf', long: true, apron: LINEN, basket: true }).done(),
  merchant: () => person(STOUT, { coat: 1, hat: 'feather', cape: true, hair: '#3a2a20' }).done(),
  smith: () =>
    person(STOUT, { coat: 1, hat: 'none', beard: true, hair: '#8c4a2e', apron: '#6b4731', legs: '#4c4038' }).done(),
  priest: () => priest().done(),
  bride: () => bride().done(),
  groom: () => groom().done(),
  sweep: () => sweep().done(),
  petals: () => petals().done(),
  soot: () => soot().done(),
  nest: () => nest().done(),
  sheet: () => sheet().done(),
  hoop: () => hoop().done(),
  rack: () => rack().done(),
  rug: () => rug().done(),
  swath: () => swath().done(),
  stack: () => stack().done(),
  heap: () => heap().done(),
  litter: () => petals(1, 2, 1.5).done(),
  pyre: () => pyre().done(),
  stall: () => stall().done(),
  pumpkins: () => pumpkins().done(),
  bale: () => bale().done(),
  tub: () => tub().done(),
  towel: () => towel().done(),
  drift: () => drift().done(),
  sledge: () => sledge().done(),
  garland: () => garland().done(),
  yule: () => yule().done(),
  booth: () => booth().done(),
  brazier: () => brazier().done(),
  gifts: () => gifts().done(),
  stork: () =>
    fowl({
      leg: 0.34,
      y: 0.43,
      w: 0.1,
      h: 0.095,
      l: 0.42,
      head: 0.05,
      neck: [0.27, 0.07, 0.05],
      coat: 1,
      wing: 2,
      beak: 3,
      span: 0.55,
      lift: 0.3,
      spear: true,
    }).done(),
  bell: () => bell().done(),
  posy: () => posy().done(),
  wash: () => wash().done(),
  archer: () => person(GROWN, { coat: 1, hat: 'feather', bow: true }).done(),
  bard: () => person(GROWN, { coat: 1, hat: 'feather', cape: true, lute: true }).done(),
  swing: () => swing().done(),
  seesaw: () => seesaw().done(),
  ribbon: () => ribbon().done(),
  arrow: () => arrow().done(),
  ball: () =>
    new Figure(0)
      .add(
        up([
          [-0.055, 0.02],
          [-0.03, 0.05],
          [0.03, 0.05],
          [0.055, 0.02],
        ]),
        1,
      )
      .done(),
  blaze: () => blaze().done(),
  snowman: () => snowman().done(),
  kite: () => kite().done(),
  string: () => string().done(),
  scaffold: () => scaffold().done(),
  ladder: () => ladder().done(),
  pony: () => pony().done(),
  pin: () => pin().done(),
  balloon: () => balloon().done(),
  ship: () => vessel(true).done(),
  hull: () => vessel(false).done(),
  cart: () => cart().done(),
  coach: () => coach().done(),
  sacks: () => sacks().done(),
  crates: () => crates().done(),
  logs: () => logs().done(),
  blocks: () => blocks().done(),
  boat: () => boat().done(),
  trout: () => trout().done(),
  hole: () => hole().done(),
  fir: () => fir().done(),
  oak: () => oak().done(),
  stump: () => stump().done(),
  trunk: () => trunk().done(),
  hoist: () => hoist().done(),
  child: () => person(CHILD, { coat: 1, hat: 'cap' }).done(),
  tot: () => person(CHILD, { coat: 1, hat: 'none', hair: '#a9743f' }).done(),
  guard: () => person(GROWN, { coat: '#77818a', hat: 'helm', armed: true, spear: true, legs: '#565d63' }).done(),
  knight: () => person(GROWN, { coat: '#77818a', hat: 'helm', armed: true, cape: true, legs: '#565d63' }).done(),
  horse: () => horse().f.done(),
  rider: () => rider().done(),
  cow: () => cow().done(),
  pig: () => pig().done(),
  goat: () => goat().done(),
  cob: () => cob().done(),
  wheels: () => wheels().done(),
  kegs: () => kegs().done(),
  plough: () => plough().done(),
  stag: () => deer(true).done(),
  doe: () => deer(false).done(),
  sheep: () =>
    beast({
      leg: 0.21,
      w: 0.22,
      h: 0.205,
      l: 0.66,
      wool: true,
      neck: [0.17, 0.1, 0.095, 0.085],
      head: [0.31, 0.09, 0.098],
      ear: [0.11, -0.02, -0.02, 0.035],
      thin: 0.03,
      tail: [-0.06, 0.07, 0.05, 0.03],
      coat: 1,
      face: 2,
      legs: 2,
      brush: 1,
      eye: 0.8,
    }).f.done(),
  dog: () =>
    beast({
      leg: 0.17,
      w: 0.092,
      h: 0.1,
      l: 0.46,
      neck: [0.15, 0.05, 0.075, 0.06],
      head: [0.23, 0.068, 0.07],
      ear: [0.035, -0.07, -0.01, 0.034],
      thin: 0.024,
      tail: [0.15, 0.13, 0.028, 0.012],
      coat: 1,
      belly: 2,
      brush: 2,
      nose: INK,
      eye: 0.8,
      rough: 0.004,
    }).f.done(),
  cat: () =>
    beast({
      leg: 0.105,
      w: 0.055,
      h: 0.062,
      l: 0.31,
      neck: [0.085, 0.03, 0.045, 0.042],
      head: [0.125, 0.056, 0.054],
      ear: [0.012, 0.055, 0, 0.026],
      thin: 0.015,
      tail: [0.24, 0.05, 0.016, 0.013],
      coat: 1,
      belly: 2,
      brush: 1,
      nose: 2,
      hoof: '#efe4cb',
      eye: 0.6,
      rough: 0.003,
    }).f.done(),
  rabbit: () =>
    beast({
      leg: 0.06,
      w: 0.08,
      h: 0.088,
      l: 0.24,
      neck: [0.105, 0.02, 0.055, 0.05],
      head: [0.15, 0.056, 0.06],
      ear: [0.018, 0.12, -0.045, 0.022],
      thin: 0.018,
      tail: [0.03, 0.03, 0.034, 0.02],
      coat: 1,
      brush: 2,
      nose: 2,
      hoof: '#a08565',
      eye: 0.6,
      rough: 0.003,
    }).f.done(),
  hen: () =>
    fowl({
      leg: 0.077,
      y: 0.155,
      w: 0.108,
      h: 0.1,
      l: 0.3,
      head: 0.055,
      neck: [0.175, 0.03, 0.068],
      coat: 1,
      wing: 1,
      tail: 1,
      beak: 3,
      comb: 2,
    }).done(),
  duck: () =>
    fowl({
      leg: 0,
      y: 0.05,
      w: 0.12,
      h: 0.092,
      l: 0.42,
      head: 0.064,
      neck: [0.19, 0.03, 0.054],
      coat: 1,
      hood: 2,
      wing: 1,
      beak: 3,
      bill: true,
      lift: 0.7,
    }).done(),
  bird: () =>
    fowl({
      leg: 0.035,
      y: 0.075,
      w: 0.052,
      h: 0.05,
      l: 0.22,
      head: 0.046,
      neck: [0.07, 0.015, 0.036],
      coat: 1,
      wing: 2,
      beak: 3,
      span: 0.26,
      lift: 0.3,
    }).done(),
  moth: () => moth().done(),
};

/* ---- what is held in the right hand ---- */
const STICK = '#9a7450',
  WICKER = '#c49a5e';
/** Drawn as if the arm hung straight down, with the hand here. A tool leans forward by an angle: 0 is straight ahead. */
const [HX, HY] = HAND,
  out = (angle: number, far: number, x = 0): Corner => [
    HX + x,
    HY + Math.sin(angle) * far,
    AHEAD + Math.cos(angle) * far,
  ],
  pail = (list: [y: number, w: number][], n = 7) =>
    up(
      list.map(([y, w]): Ring => [HY + y, w, w, HX, AHEAD]),
      n,
    );
type Add = (g: Mesh, paint: string, limb?: number) => void;
const fork = (add: Add) => {
  add(rod(out(-0.55, -0.5), out(-0.55, 0.6), 0.017), STICK);
  for (const x of [-0.07, 0, 0.07]) {
    add(rod(out(-0.55, 0.58), out(-0.5, 0.66, x), 0.011), IRON);
    add(rod(out(-0.5, 0.65, x), out(-0.45, 0.92, x), 0.011, 0.004), IRON);
  }
};
const KIT: Record<Kit, (add: Add) => void> = {
  hoe(add) {
    add(rod(out(0, -0.26), out(0, 0.7), 0.018), STICK);
    add(box(HX, HY - 0.07, AHEAD + 0.68, 0.14, 0.17, 0.03), IRON);
  },
  hammer(add) {
    add(rod(out(0, -0.06), out(0, 0.27), 0.019), STICK);
    add(box(HX, HY, AHEAD + 0.28, 0.075, 0.18, 0.08), IRON);
  },
  rod(add) {
    add(rod(out(-0.35, -0.2), out(-0.35, 0.75), 0.017, 0.011), STICK);
    add(rod(out(-0.35, 0.74), out(-0.25, 1.65), 0.011, 0.005), STICK);
    // the line hangs down when the arm is held out
    const [x, y, z] = out(-0.25, 1.64);
    add(rod([x, y, z], [x, y - 0.72, z - 1], 0.004), LINEN, USED);
    add(rod([x, y - 0.68, z - 0.95], [x, y - 0.72, z - 1], 0.03, 0.01), '#c4553f', USED);
  },
  axe(add) {
    add(rod(out(0, -0.24), out(0, 0.44), 0.019), STICK);
    add(
      plate(
        [
          [HX, HY + 0.05, AHEAD + 0.35],
          [HX, HY - 0.13, AHEAD + 0.3],
          [HX, HY - 0.13, AHEAD + 0.5],
          [HX, HY + 0.05, AHEAD + 0.43],
        ],
        0.022,
      ),
      IRON,
    );
  },
  sickle(add) {
    add(rod(out(0, -0.05), out(0, 0.1), 0.022), STICK);
    const bow: [number, number][] = [
      [0, 0.1],
      [0.09, 0.22],
      [0.07, 0.36],
      [-0.06, 0.44],
      [-0.19, 0.41],
    ];
    for (let i = 0; i < 4; i++)
      add(
        rod(
          out(0, bow[i]![1], bow[i]![0]),
          out(0, bow[i + 1]![1], bow[i + 1]![0]),
          0.022 - i * 0.003,
          0.016 - i * 0.004,
        ),
        '#aab4bb',
      );
  },
  broom(add) {
    add(rod(out(-1.57, -0.52), out(-1.57, 0.28), 0.016), STICK);
    add(
      pail([
        [-0.43, 0.095],
        [-0.3, 0.06],
        [-0.22, 0.026],
      ]),
      '#cfa75c',
    );
  },
  shovel(add) {
    add(rod(out(-1.25, -0.4), out(-1.25, 0.5), 0.018), STICK);
    const [a, b, c] = [out(-1.25, 0.46), out(-1.25, 0.72), 0.1];
    add(
      plate(
        [
          [HX - c, a[1], a[2]],
          [HX + c, a[1], a[2]],
          [HX + c, b[1], b[2]],
          [HX - c, b[1], b[2]],
        ],
        0.014,
      ),
      '#a98a62',
    );
  },
  pole(add) {
    add(rod(out(-0.4, -0.35), out(-0.4, 1.35), 0.016), STICK);
    add(rod(out(-0.4, 1.33), out(-0.4, 1.42), 0.03), '#39424a');
    add(rod(out(-0.4, 1.42), out(-0.4, 1.56), 0.035, 0.004), '#ffb53a');
  },
  sword(add) {
    add(rod(out(-0.2, -0.07), out(-0.2, 0.07), 0.018), '#6b4731');
    add(rod(out(-0.2, 0.07, -0.08), out(-0.2, 0.07, 0.08), 0.017), '#e0b257');
    add(rod(out(-0.2, 0.07), out(-0.2, 0.62), 0.026, 0.02), '#c9d1d6');
    add(rod(out(-0.2, 0.62), out(-0.2, 0.7), 0.02, 0.002), '#c9d1d6');
  },
  bucket(add) {
    add(
      pail([
        [-0.27, 0.075],
        [-0.09, 0.105],
      ]),
      '#a8845f',
    );
    add(
      pail([
        [-0.17, 0.101],
        [-0.145, 0.105],
      ]),
      IRON,
    );
    add(
      pail([
        [-0.1, 0.085],
        [-0.084, 0.085],
      ]),
      '#7fb2c4',
    );
    for (const e of [-1, 1]) add(rod([HX + e * 0.1, HY - 0.1, AHEAD], [HX, HY + 0.01, AHEAD], 0.008), IRON);
  },
  can(add) {
    add(
      pail([
        [-0.25, 0.082],
        [-0.1, 0.07],
      ]),
      '#7d9aa3',
    );
    for (const e of [-1, 1]) add(rod([HX, HY - 0.1, AHEAD + e * 0.06], [HX, HY + 0.01, AHEAD], 0.009), '#66828b');
    const tip: Corner = [HX, HY - 0.1, AHEAD + 0.27];
    add(rod([HX, HY - 0.21, AHEAD + 0.06], tip, 0.018, 0.014), '#66828b');
    add(rod(tip, [HX, HY - 0.085, AHEAD + 0.3], 0.02, 0.04), '#66828b');
    for (let i = 0; i < 7; i++) {
      const x = HX + (hash(i, 4) - 0.5) * 0.12,
        z = AHEAD + 0.31 + hash(i, 5) * 0.1,
        y = HY - 0.12 - (i / 7) * 0.34;
      add(rod([x, y, z], [x, y - 0.045, z], 0.009, 0.004), '#a9d3df', DROPS);
    }
  },
  basket(add) {
    add(
      pail([
        [-0.24, 0.075],
        [-0.09, 0.12],
      ]),
      WICKER,
    );
    for (const [x, z] of [
      [-0.045, 0.03],
      [0.05, 0.02],
      [0, -0.05],
    ] as const)
      add(
        up(
          [
            [HY - 0.11, 0.03, 0.03, HX + x, AHEAD + z],
            [HY - 0.07, 0.045, 0.045, HX + x, AHEAD + z],
            [HY - 0.035, 0.02, 0.02, HX + x, AHEAD + z],
          ],
          5,
        ),
        x ? '#d9604e' : '#e2a04e',
      );
    for (const e of [-1, 1]) add(rod([HX + e * 0.11, HY - 0.1, AHEAD], [HX, HY + 0.01, AHEAD], 0.012), '#a67d45');
  },
  // three on a string
  fish(add) {
    add(rod([HX, HY + 0.02, AHEAD], [HX, HY - 0.08, AHEAD], 0.007), LINEN);
    for (const [x, z, a] of [
      [-0.05, 0, 0.02],
      [0.045, 0.02, -0.02],
      [0, -0.05, 0],
    ] as const) {
      const c = x > 0 ? '#a9c3c9' : x < 0 ? '#7fa5b4' : '#94b4c0',
        [X, Z] = [HX + x, AHEAD + z];
      add(
        up(
          [
            [HY - 0.34, 0.012, 0.016, X + a, Z],
            [HY - 0.24, 0.026, 0.045, X + a, Z],
            [HY - 0.13, 0.028, 0.05, X, Z],
            [HY - 0.06, 0.01, 0.018, X, Z],
          ],
          6,
        ),
        c,
      );
      add(rod([X + a, HY - 0.33, Z], [X + a, HY - 0.4, Z], 0.012, 0.042), c);
    }
  },
  pick(add) {
    add(rod(out(0, -0.24), out(0, 0.5), 0.02), STICK);
    const tip: [number, number][] = [
      [-0.3, 0.38],
      [-0.15, 0.455],
      [0, 0.48],
      [0.15, 0.455],
      [0.3, 0.38],
    ];
    for (let i = 0; i < 4; i++) {
      const at = ([h, far]: [number, number]): Corner => [HX, HY + h, AHEAD + far];
      add(rod(at(tip[i]!), at(tip[i + 1]!), i ? 0.026 : 0.006, i < 3 ? 0.026 : 0.006), IRON);
    }
  },
  saw(add) {
    add(rod(out(0.5, -0.05), out(-0.7, 0.1), 0.02), '#a05c3a');
    add(
      plate(
        [
          [HX, HY + 0.05, AHEAD + 0.06],
          [HX, HY - 0.08, AHEAD + 0.08],
          [HX, HY - 0.05, AHEAD + 0.75],
          [HX, HY + 0.02, AHEAD + 0.75],
        ],
        0.008,
      ),
      '#c3ccd0',
    );
  },
  // over the shoulder, and more of it behind than ahead
  timber(add) {
    add(rod(out(0, -0.75), out(0, 0.95), 0.1, 0.075, 7), '#8a6446');
    add(rod(out(0, -0.765), out(0, -0.75), 0.082, 0.082, 7), '#ecd0a0');
    add(rod(out(0, 0.95), out(0, 0.965), 0.06, 0.06, 7), '#ecd0a0');
  },
  sack(add) {
    // across the shoulder, tied at one end
    add(rod(out(0, 0.02), out(0, 0.2), 0.07, 0.15, 7), '#d8c39a');
    add(rod(out(0, 0.2), out(0, 0.52), 0.15, 0.145, 7), '#d8c39a');
    add(rod(out(0, 0.52), out(0, 0.64), 0.145, 0.07, 7), '#cdb488');
    add(rod(out(0, -0.06), out(0, 0.03), 0.075, 0.04, 6), '#b89f6c');
  },
  game(add) {
    // a hare and a bird, tied together by the feet
    for (const [x, c, d] of [
      [-0.05, '#9a7a56', '#e6d9bc'],
      [0.06, '#4f6f5a', '#b8573f'],
    ] as const) {
      add(rod([HX, HY, AHEAD], [HX + x, HY - 0.12, AHEAD], 0.012), '#d2bd8c');
      add(rod([HX + x, HY - 0.1, AHEAD], [HX + x, HY - 0.22, AHEAD], 0.03, 0.06, 6), c);
      add(rod([HX + x, HY - 0.22, AHEAD], [HX + x, HY - 0.34, AHEAD], 0.06, 0.03, 6), c);
      add(rod([HX + x, HY - 0.33, AHEAD], [HX + x, HY - 0.41, AHEAD + 0.03], 0.035, 0.012, 5), d);
    }
  },
  sheaf(add) {
    // over the shoulder, with the ears behind
    add(rod(out(0, -0.16), out(0, 0.14), 0.13, 0.06, 7), '#dcbc72');
    add(rod(out(0, 0.12), out(0, 0.18), 0.075, 0.075, 7), '#a9834a');
    add(rod(out(0, 0.17), out(0, 0.5), 0.065, 0.15, 7), '#e4c67c');
    add(rod(out(0, 0.5), out(0, 0.66), 0.17, 0.1, 7), '#cfa551');
  },
  // of bent willow, like a leaf
  beater(add) {
    add(rod(out(0, -0.06), out(0, 0.3), 0.014), STICK);
    for (const e of [-1, 1]) {
      const bow: [number, number][] = [
        [0, 0.28],
        [0.1, 0.38],
        [0.09, 0.52],
        [0, 0.6],
      ];
      for (let i = 0; i < 3; i++)
        add(rod(out(0, bow[i]![1], bow[i]![0] * e), out(0, bow[i + 1]![1], bow[i + 1]![0] * e), 0.012), '#b98d55');
    }
    add(rod(out(0, 0.3), out(0, 0.58), 0.008), '#b98d55');
  },
  scythe(add) {
    add(rod(out(-0.95, -0.6), out(-0.95, 0.62), 0.018), STICK);
    // a grip for each hand
    add(rod(out(-0.95, -0.32), out(-0.95, -0.32, -0.12), 0.015), STICK);
    const [, y, z] = out(-0.95, 0.62),
      bow: [number, number, number][] = [
        [0.02, 0, 0.05],
        [-0.22, 0.1, 0.042],
        [-0.46, 0.1, 0.03],
        [-0.68, 0, 0.004],
      ];
    for (let i = 0; i < 3; i++) {
      const [a, b] = [bow[i]!, bow[i + 1]!];
      add(rod([HX + a[0], y, z + a[1]], [HX + b[0], y, z + b[1]], a[2], b[2], 4), '#b4bec4');
    }
  },
  rake(add) {
    add(rod(out(-0.95, -0.55), out(-0.95, 0.72), 0.016), STICK);
    const [, y, z] = out(-0.95, 0.72);
    add(rod([HX - 0.24, y, z], [HX + 0.24, y, z], 0.02), '#8f6a48');
    for (let i = 0; i < 8; i++)
      add(rod([HX - 0.22 + i * 0.063, y, z], [HX - 0.22 + i * 0.063, y - 0.07, z - 0.06], 0.009, 0.005, 3), '#a98255');
  },
  fork(add) {
    fork(add);
  },
  // with as much hay as it can take
  forkful(add) {
    fork(add);
    for (const [a, far, x, w] of [
      [-0.55, 0.72, 0, 0.21],
      [-0.48, 0.9, 0.09, 0.17],
      [-0.5, 0.86, -0.12, 0.18],
      [-0.3, 0.78, 0.02, 0.17],
    ] as const) {
      const [X, Y, Z] = out(a, far, x);
      add(
        up(
          [
            [Y - w * 0.7, w * 0.6, w * 0.6, X, Z],
            [Y, w, w, X, Z],
            [Y + w * 0.7, w * 0.5, w * 0.5, X, Z],
          ],
          7,
        ),
        x ? '#cdb768' : '#dcc67c',
      );
    }
  },
  // held against the hip
  pumpkin(add) {
    add(
      pail(
        [
          [-0.16, 0.06],
          [-0.1, 0.135],
          [0, 0.15],
          [0.08, 0.12],
          [0.12, 0.04],
        ],
        11,
      ),
      '#e07f2e',
    );
    add(rod([HX, HY + 0.1, AHEAD], [HX + 0.02, HY + 0.18, AHEAD], 0.02, 0.013), '#6f7f3c');
  },
  bag(add) {
    add(box(HX, HY - 0.2, AHEAD, 0.1, 0.17, 0.27), '#6b4334');
    add(box(HX, HY - 0.1, AHEAD, 0.075, 0.05, 0.22), '#7d5240');
    add(rod([HX, HY - 0.09, AHEAD - 0.07], [HX, HY + 0.01, AHEAD], 0.012), IRON);
    add(rod([HX, HY - 0.09, AHEAD + 0.07], [HX, HY + 0.01, AHEAD], 0.012), IRON);
    add(box(HX, HY - 0.15, AHEAD, 0.11, 0.05, 0.05), '#e8b550');
  },
  barrow(add) {
    const wood = '#a87e52';
    for (const e of [-1, 1]) {
      add(rod([e * HX, HY, AHEAD - 0.08], [e * 0.13, 0.2, 1.02], 0.02), STICK, BODY);
      add(rod([e * 0.19, 0.32, 0.38], [e * 0.21, 0.02, 0.3], 0.02), STICK, BODY);
      add(box(e * 0.19, 0.45, 0.62, 0.03, 0.2, 0.52), wood, BODY);
    }
    add(box(0, 0.36, 0.62, 0.38, 0.03, 0.52), '#9a7347', BODY);
    for (const z of [0.37, 0.87]) add(box(0, 0.45, z, 0.38, 0.2, 0.03), wood, BODY);
    add(rod([-0.025, 0.17, 1.02], [0.025, 0.17, 1.02], 0.17, 0.17, 10), '#6e4f35', BODY);
    add(rod([-0.03, 0.17, 1.02], [0.03, 0.17, 1.02], 0.11, 0.11, 8), wood, BODY);
    for (const [x, y, z, s] of [
      [-0.08, 0.5, 0.52, 0.2],
      [0.09, 0.5, 0.56, 0.19],
      [0, 0.51, 0.74, 0.21],
      [0.01, 0.63, 0.6, 0.17],
    ] as const)
      add(box(x, y, z, s, s * 0.8, s), x > 0.05 ? '#b9ad97' : '#cfc4ad', BODY);
  },
  // sat upon, with a pail in front. Whoever sits comes down by a tenth.
  stool(add) {
    add(
      up(
        [
          [0.3, 0.15],
          [0.345, 0.16],
        ],
        8,
      ),
      STICK,
      BODY,
    );
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094 + 0.5;
      add(
        rod([Math.sin(a) * 0.15, 0.1, Math.cos(a) * 0.15], [Math.sin(a) * 0.08, 0.31, Math.cos(a) * 0.08], 0.017),
        STICK,
        BODY,
      );
    }
    const at = (list: [number, number][]) =>
      up(
        list.map(([y, w]): Ring => [0.1 + y, w, w, 0, 0.5]),
        9,
      );
    add(
      at([
        [0, 0.1],
        [0.2, 0.135],
      ]),
      '#a8845f',
      BODY,
    );
    add(
      at([
        [0.13, 0.126],
        [0.155, 0.131],
      ]),
      IRON,
      BODY,
    );
    add(
      at([
        [0.19, 0.115],
        [0.205, 0.115],
      ]),
      '#fbf6ea',
      BODY,
    );
  },
  // open in both hands
  book(add) {
    for (const e of [-1, 1]) {
      add(
        mirror(e, [
          [0, 0.56, 0.31],
          [0.13, 0.575, 0.31],
          [0.13, 0.68, 0.42],
          [0, 0.665, 0.42],
        ]),
        '#7a4238',
        BODY,
      );
      add(
        mirror(
          e,
          [
            [0.005, 0.585, 0.315],
            [0.115, 0.6, 0.315],
            [0.115, 0.69, 0.41],
            [0.005, 0.675, 0.41],
          ],
          0.01,
        ),
        '#f6efdc',
        BODY,
      );
    }
  },
  // a round one of stiff wire, on a long rod
  brush(add) {
    add(rod(out(-1.5, -0.62), out(-1.5, 0.35), 0.012), '#5a4c40');
    const [x, y, z] = out(-1.5, -0.64);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283;
      add(
        rod([x, y, z], [x + Math.cos(a) * 0.13, y + (i % 2 ? 0.05 : -0.03), z + Math.sin(a) * 0.13], 0.011, 0.006, 3),
        '#3b3633',
      );
    }
    add(rod([x, y - 0.04, z], [x, y + 0.05, z], 0.035, 0.03, 5), '#3b3633');
  },
  stick(add) {
    add(rod(out(-0.5, -0.05), out(-0.5, 0.36), 0.012), STICK);
  },
  flowers(add) {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9,
        d = i ? 0.06 : 0,
        [x, z, y] = [HX + Math.sin(a) * d, AHEAD + 0.03 + Math.cos(a) * d, HY + 0.17 + hash(i, 2) * 0.05];
      add(rod([HX, HY - 0.08, AHEAD], [x, y, z], 0.008), '#6f9145');
      add(
        up(
          [
            [y - 0.015, 0.018, 0.018, x, z],
            [y + 0.015, 0.045, 0.045, x, z],
            [y + 0.04, 0.02, 0.02, x, z],
          ],
          5,
        ),
        ['#e8788a', '#f5efe4', '#f3c14e'][i % 3]!,
      );
    }
  },
  // a parcel under the arm, tied with a ribbon
  gift(add) {
    add(box(HX, HY + 0.02, AHEAD + 0.05, 0.17, 0.15, 0.24), '#b5432f');
    add(box(HX, HY + 0.02, AHEAD + 0.05, 0.176, 0.156, 0.04), '#f1dfae');
    add(box(HX, HY + 0.02, AHEAD + 0.05, 0.035, 0.156, 0.246), '#f1dfae');
    for (const e of [-1, 1])
      add(rod([HX, HY + 0.1, AHEAD + 0.05], [HX + e * 0.05, HY + 0.14, AHEAD + 0.05], 0.012, 0.018), '#f1dfae');
  },
  crook(add) {
    add(rod([HX, HY - 0.42, AHEAD], [HX, HY + 0.62, AHEAD], 0.017, 0.015), STICK);
    const bow: Corner[] = [
      [HX, HY + 0.61, AHEAD],
      [HX, HY + 0.71, AHEAD + 0.03],
      [HX, HY + 0.75, AHEAD + 0.1],
      [HX, HY + 0.69, AHEAD + 0.16],
      [HX, HY + 0.62, AHEAD + 0.13],
    ];
    for (let i = 0; i < 4; i++) add(rod(bow[i]!, bow[i + 1]!, 0.017, 0.016), '#b58a5e');
  },
};
const HANGING = new Set<Kit>(['gift', 'bucket', 'can', 'basket', 'fish', 'crook', 'flowers', 'game', 'bag', 'pumpkin']);
/** Everything that can be held, in one shape. Which of them it is comes last in `aLimb`, and all others are hidden. */
export function kits() {
  const f = new Figure(0),
    parts: number[] = [];
  let n = 0;
  KITS.forEach((k, i) => {
    KIT[k]((g, paint, limb = HANGING.has(k) ? HELD : TOOL) => {
      f.add(g, paint, [limb, GROWN.shoulder[0] - 0.06, 0], 0);
      for (let v = 0; v < g.length; v++) parts.push(i + 1);
      n += g.length;
    });
  });
  const g = f.done(),
    limb = g.getAttribute('aLimb');
  for (let v = 0; v < n; v++) limb.setW(v, parts[v]!);
  return g;
}
