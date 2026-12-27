import {
  type Bit,
  If,
  abs,
  clamp,
  float,
  max,
  min,
  select,
  shared,
  sign,
  smoothstep,
  texture,
  vec2,
  vec4,
} from './tsl';

/** Numbers of the smoothing, so it can be tried by hand (see `ui/dev.ts`) */
export const EDGES = {
  /** how much a single point is blended with those around it. Much of it breaks up the thin lines of ink. */
  soft: shared(0.5),
  /** how much brighter one side must be than the other, of what is brightest, before it is an edge */
  least: shared(0.1),
};
/** How far it goes along an edge in each step, to find where it ends */
const STEPS = [1.5, 2, 2, 2, 4, 8];

/**
 * Edges smoothed in the finished picture alone (FXAA): each is followed both ways to where it takes a step, and the points
 * by the step take some of the colour from the other side. Nothing is remembered from the picture before, so nothing
 * trails behind what moves. How bright each point is lies in alpha.
 */
export function smoothed(from: Bit, u: Bit, px: Bit): Bit {
  const at = (q: Bit): Bit => texture(from, q).level(0),
    light = (x: number, y: number): Bit => at(u.add(vec2(x, y).mul(px))).a.toVar(),
    here = at(u).toVar(),
    m = here.a,
    n = light(0, -1),
    s = light(0, 1),
    w = light(-1, 0),
    e = light(1, 0),
    most = max(m, max(max(n, s), max(w, e))).toVar(),
    wide = most.sub(min(m, min(min(n, s), min(w, e)))).toVar(),
    out = here.rgb.toVar();
  If(wide.greaterThan(max(0.03, most.mul(EDGES.least))), () => {
    const nw = light(-1, -1),
      ne = light(1, -1),
      sw = light(-1, 1),
      se = light(1, 1),
      bent = (a: Bit, b: Bit, c: Bit) => abs(a.add(c).sub(b.mul(2))),
      flat = bent(nw, w, sw)
        .add(bent(n, m, s).mul(2))
        .add(bent(ne, e, se))
        .greaterThanEqual(
          bent(nw, n, ne)
            .add(bent(w, m, e).mul(2))
            .add(bent(sw, s, se)),
        )
        .toVar(),
      a = select(flat, n, w).toVar(),
      b = select(flat, s, e).toVar(),
      steep = max(abs(a.sub(m)), abs(b.sub(m))).toVar(),
      // to the side where it changes most
      side = select(abs(a.sub(m)).greaterThanEqual(abs(b.sub(m))), -1, 1).toVar(),
      mean = select(side.lessThan(0), a, b).add(m).mul(0.5).toVar(),
      across = select(flat, vec2(0, 1), vec2(1, 0)).mul(px).mul(side).toVar(),
      along = select(flat, vec2(1, 0), vec2(0, 1)).mul(px).toVar(),
      start = u.add(across.mul(0.5)).toVar(),
      far = steep.mul(0.25).toVar(),
      /** how many points it is to the end that way, and how bright it is there */
      reach = (way: number) => {
        const t = float(1).toVar(),
          off = at(start.add(along.mul(way)))
            .a.sub(mean)
            .toVar();
        for (const step of STEPS)
          If(abs(off).lessThan(far), () => {
            t.addAssign(step);
            off.assign(at(start.add(along.mul(t).mul(way))).a.sub(mean));
          });
        return [t, off] as const;
      },
      [t0, o0] = reach(-1),
      [t1, o1] = reach(1),
      end = select(t0.lessThan(t1), o0, o1),
      // only what lies on the inside of the step is changed
      turns = sign(end).notEqual(sign(m.sub(mean))),
      shift = select(turns, float(0.5).sub(min(t0, t1).div(t0.add(t1))), 0),
      // a point alone among others
      round = n.add(s).add(w).add(e).mul(2).add(nw).add(ne).add(sw).add(se).div(12),
      alone = smoothstep(0, 1, clamp(abs(round.sub(m)).div(wide), 0, 1)).toVar();
    out.assign(at(u.add(across.mul(max(shift, alone.mul(alone).mul(EDGES.soft))))).rgb);
  });
  return vec4(out, 1);
}
