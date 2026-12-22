import { C, CELLS, S, SIDE, TILE } from '../core/grid';
import { COARSE, NEAR } from '../core/wild';
import { U } from './stage';
import {
  type Bit,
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
  max,
  min,
  mix,
  select,
  ss,
  texture,
  textureLoad,
  vec2,
  vec3,
} from './tsl';

/** Noise and terrain lookups shared by the shaders */
export const h21: Bit = func('h21', 'float', { p: 'vec2' }, (p) => {
  const q = fract(p.mul(vec2(123.34, 456.21))).toVar();
  q.addAssign(dot(q, q.add(45.32)));
  return fract(q.x.mul(q.y));
});
export const vn: Bit = func('vn', 'float', { p: 'vec2' }, (p) => {
  const i = floor(p).toVar(),
    a = fract(p).toVar(),
    f = a.mul(a).mul(a.mul(-2).add(3)).toVar();
  return mix(mix(h21(i), h21(i.add(vec2(1, 0))), f.x), mix(h21(i.add(vec2(0, 1))), h21(i.add(1)), f.x), f.y);
});
export const fb: Bit = func('fb', 'float', { p: 'vec2' }, (p) =>
  vn(p)
    .mul(0.5)
    .add(vn(p.mul(2.03).add(7)).mul(0.27))
    .add(vn(p.mul(4.1).add(3)).mul(0.15))
    .add(vn(p.mul(8.3)).mul(0.08)),
);
export const grassC: Bit = func('grassC', 'vec3', { p: 'vec2' }, (p) => {
  const b = fb(p.mul(0.7).add(20)).toVar();
  const c = mix(vec3(0.105, 0.21, 0.035), vec3(0.27, 0.36, 0.065), ss(0.3, 0.7, fb(p.mul(0.16))));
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
    textureLoad(U.O, ivec2(clamp(t, 0, SIDE - 1))).r.greaterThan(0.5),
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
/** Grass colour, as its root, with a noise beside it: from the painting around the camera */
export const painted = (w: Bit): Bit => texture(U.G, w.sub(U.gc).div(TILE).add(0.5)).level(0);
