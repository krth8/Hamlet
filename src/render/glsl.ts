import { C, CELLS, LANE, S, SIDE, TILE } from '../core/grid';
import { COARSE, NEAR } from '../core/wild';
import { U } from './stage';
import {
  type Bit,
  If,
  Loop,
  abs,
  bool,
  clamp,
  dot,
  floor,
  float,
  fract,
  func,
  int,
  ivec2,
  length,
  max,
  min,
  mix,
  select,
  ss,
  step,
  texture,
  textureLoad,
  uint,
  vec2,
  vec3,
  vec4,
} from './tsl';

/** Noise and terrain lookups shared by the shaders */

/**
 * A random number for a whole pair of numbers. Worked out in integers, because every graphics chip rounds fractions its own
 * way: neighbouring squares of noise would then not agree on the corners they share, and their edges show.
 */
export const h21: Bit = func('h21', 'float', { p: 'vec2' }, (p) => {
  const q = floor(p.add(0.5)).toVar(),
    h = uint(int(q.x))
      .mul(uint(0x9e3779b1))
      .add(uint(int(q.y)).mul(uint(0x85ebca77)))
      .toVar();
  h.assign(h.bitXor(h.shiftRight(uint(15))).mul(uint(0x2c1b3c6d)));
  h.assign(h.bitXor(h.shiftRight(uint(12))).mul(uint(0x297a2d39)));
  h.assign(h.bitXor(h.shiftRight(uint(15))));
  return float(h.shiftRight(uint(8))).div(16777216);
});
export const vn: Bit = func('vn', 'float', { p: 'vec2' }, (p) => {
  const i = floor(p).toVar(),
    a = fract(p).toVar(),
    // smooth enough for light to fall on, without a crease from one square to the next
    f = a
      .mul(a)
      .mul(a)
      .mul(a.mul(a.mul(6).sub(15)).add(10))
      .toVar();
  return mix(mix(h21(i), h21(i.add(vec2(1, 0))), f.x), mix(h21(i.add(vec2(0, 1))), h21(i.add(1)), f.x), f.y);
});
/** Round stones: how far from the middle of the nearest, from its edge, its own number, and the way out from the middle */
export const cob: Bit = func('cob', 'vec4', { p: 'vec2' }, (p) => {
  const i = floor(p).toVar(),
    f = fract(p).toVar(),
    a = float(9).toVar(),
    b = float(9).toVar(),
    id = vec2(0).toVar(),
    away = vec2(0).toVar();
  Loop({ start: int(-1), end: int(2), name: 'y' }, ({ y }: Bit) => {
    Loop({ start: int(-1), end: int(2), name: 'x' }, ({ x }: Bit) => {
      const g = vec2(float(x), float(y)).toVar(),
        c = i.add(g).toVar(),
        o = vec2(h21(c), h21(c.add(31)))
          .mul(0.8)
          .add(0.1)
          .toVar(),
        d = length(g.add(o).sub(f)).toVar();
      If(d.lessThan(a), () => {
        b.assign(a);
        a.assign(d);
        id.assign(c);
        away.assign(f.sub(g).sub(o));
      }).ElseIf(d.lessThan(b), () => {
        b.assign(d);
      });
    });
  });
  return vec4(b.sub(a), h21(id.add(5)), away);
});
/** Turned a little and made finer, so that the squares behind one layer of noise never line up with those of the next */
export const askew = (p: Bit, k = 1): Bit =>
  vec2(p.x.mul(0.8 * k).sub(p.y.mul(0.6 * k)), p.x.mul(0.6 * k).add(p.y.mul(0.8 * k)));
export const fb: Bit = func('fb', 'float', { p: 'vec2' }, (p) => {
  const a = askew(p, 2.03).toVar(),
    b = askew(a, 2.02).toVar();
  return vn(p)
    .mul(0.5)
    .add(vn(a.add(7)).mul(0.27))
    .add(vn(b.add(3)).mul(0.15))
    .add(vn(askew(b, 2.02)).mul(0.08));
});
/** Pushes a place aside, another way everywhere, so that what is painted there runs like wet paint */
export const run: Bit = func('run', 'vec2', { p: 'vec2' }, (p) => {
  const q = askew(p, 0.31).toVar();
  return vec2(vn(q), vn(q.yx.add(17))).sub(0.5);
});
export const grassC: Bit = func('grassC', 'vec3', { p: 'vec2' }, (p) => {
  const off = run(p).toVar(),
    b = fb(p.add(off.mul(1.8)).mul(0.7).add(20)).toVar();
  const c = mix(vec3(0.105, 0.21, 0.035), vec3(0.27, 0.36, 0.065), ss(0.3, 0.7, fb(askew(p, 0.16).add(off.mul(0.9)))));
  return mix(c, vec3(0.42, 0.38, 0.12), ss(0.56, 0.8, b).mul(0.45)).mul(b.mul(0.4).add(0.8));
});

const tileAt = (w: Bit): Bit => floor(w.add(S / 2).div(TILE));
const four = (at: (x: number, y: number) => Bit, f: Bit): Bit =>
  mix(mix(at(0, 0), at(1, 0), f.x), mix(at(0, 1), at(1, 1), f.x), f.y);
/** Is the land here open for building, with fine heights of its own? */
export const open = (w: Bit): Bit => {
  const t = tileAt(w).toVar();
  return select(
    min(t.x, t.y).greaterThanEqual(0).and(max(t.x, t.y).lessThan(SIDE)),
    textureLoad(
      U.O,
      ivec2(
        clamp(t, 0, SIDE - 1)
          .mul(LANE)
          .add(LANE / 2),
      ),
    ).g.greaterThan(0.5),
    bool(false),
  );
};
/** Height of a corner of a tile. There is one beyond every edge as well. */
export const node = (t: Bit, i: Bit): Bit => textureLoad(U.H, ivec2(i.add(1))).depth(int(t)).r;
/** How much lower the ground is a step on than a step back, along x and z */
export const drop = (t: Bit, i: Bit): Bit =>
  vec2(
    node(t, i.sub(vec2(1, 0))).sub(node(t, i.add(vec2(1, 0)))),
    node(t, i.sub(vec2(0, 1))).sub(node(t, i.add(vec2(0, 1)))),
  );
/** Which tile some open land is in, and where in it, in cells */
export const inTile = (w: Bit): [t: Bit, u: Bit] => {
  const t = clamp(tileAt(w), 0, SIDE - 1).toVar();
  return [
    t.y.mul(SIDE).add(t.x),
    clamp(
      w
        .add(S / 2)
        .sub(t.mul(TILE))
        .div(C),
      0,
      CELLS - 0.001,
    ).toVar(),
  ];
};
/** Height of open land */
export const hAt = (w: Bit): Bit => {
  const [t, u] = inTile(w),
    i = floor(u).toVar();
  return four((x, y) => node(t, i.add(vec2(x, y))), u.sub(i).toVar());
};
/** Height of any land: three grids stacked in one texture, each three times coarser than the last, on the same corners as the land around the start area */
export const wAt = (w: Bit): Bit => {
  const r = max(abs(w.x), abs(w.y)).toVar(),
    o = select(r.lessThan(NEAR), float(0), select(r.lessThan(S / 2), float(1), float(2))).toVar(),
    s = select(r.lessThan(NEAR), float(1), select(r.lessThan(S / 2), float(COARSE), float(9))),
    u = clamp(w.div(s).add(NEAR), 0, NEAR * 2 - 0.001).toVar(),
    i = floor(u).toVar(),
    from = i.add(vec2(0, o.mul(NEAR * 2 + 1))).toVar();
  return four((x, y) => textureLoad(U.W, ivec2(from.add(vec2(x, y)))).r, u.sub(i).toVar());
};
/** Height of the ground anywhere: fine where it is open, coarse beyond */
export const landAt = (w: Bit): Bit => select(open(w), hAt(w), wAt(w));
/** Wear of the ground: path, shade, mud and how far a house is */
export const mAt = (w: Bit): Bit => {
  const t = clamp(tileAt(w), 0, SIDE - 1).toVar();
  return texture(
    U.M,
    w
      .add(S / 2)
      .sub(t.mul(TILE))
      .div(C)
      .add(0.5)
      .div(CELLS + 1),
  )
    .depth(int(t.y.mul(SIDE).add(t.x)))
    .level(0);
};
/** 1 where somebody has cleared the street of snow, 0 where it lies as it fell */
export const swept = (w: Bit): Bit => texture(U.O, w.div(S).add(0.5)).level(0).r;
/** Grass colour, as its root, with a noise beside it: from the painting around the camera */
export const painted = (w: Bit): Bit => texture(U.G, w.sub(U.gc).div(TILE).add(0.5)).level(0);
/** The same for all land there is, painted once and coarser: for what is further away */
export const afar = (w: Bit): Bit => texture(U.Gw, w.div(S).add(0.5)).level(0);
/** Grass wherever it is, from the fine painting to the coarse one without a seam: the root of its colour, and noise */
export const lawn = (p: Bit): Bit => {
  const g = abs(p.sub(U.gc)).toVar(),
    out = ss(20, 27.9, max(g.x, g.y)).toVar(),
    c = afar(p).toVar();
  If(out.lessThan(1), () => c.assign(mix(painted(p), c, out)));
  return c;
};

/** Rings that spread where rain falls on water: one at a time in each square, never twice in the same place */
export const drops: Bit = func('drops', 'float', { p: 'vec2' }, (p) => {
  const cell = floor(p).toVar(),
    t = U.t.mul(1.3).add(h21(cell).mul(7)).toVar(),
    turn = floor(t).toVar(),
    a = fract(t).toVar(),
    at = vec2(h21(cell.add(turn.mul(3))), h21(cell.add(turn.mul(5)).add(71)))
      .mul(0.4)
      .add(0.3),
    d = length(fract(p).sub(at)).toVar();
  return ss(0.07, 0.015, abs(d.sub(a.mul(0.3))))
    .mul(a.oneMinus())
    .mul(step(h21(cell.add(turn.mul(11)).add(5)), 0.7));
});
