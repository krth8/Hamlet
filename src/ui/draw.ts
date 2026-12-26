/**
 * Small pictures of things that stand in space: solids are given in three dimensions, x to the right, y up and z
 * towards us, and drawn back to front as flat shapes with ink around them. Light comes from the upper left.
 */
export type At = [x: number, y: number, z: number];
type Flat = [x: number, y: number];
interface Mark {
  d: Flat[];
  shut: boolean;
  fill: string;
  ink: number;
  stroke?: string;
}
export const TAU = Math.PI * 2;
/** How thick lines are around a thing, between its parts, and within those, on a picture 128 wide */
export const [O, M, S] = [3.1, 2, 1.4];

const parts = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const blend = (a: string, b: string, k: number) => {
  const to = parts(b);
  return (
    '#' +
    parts(a)
      .map((v, i) =>
        Math.round(v + (to[i]! - v) * k)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};
export const dark = (c: string, k = 0.3) => blend(c, '#3d3358', k),
  light = (c: string, k = 0.35) => blend(c, '#fff3d0', k);

let marks: Mark[] = [],
  turn = 0,
  tilt = 0,
  lens = 17,
  hole: Flat[] | null = null;

const flat = ([x, y, z]: At): Flat => {
  const near = x * Math.sin(turn) + z * Math.cos(turn),
    k = lens / (lens - near * Math.cos(tilt) - y * Math.sin(tilt));
  return [(x * Math.cos(turn) - z * Math.sin(turn)) * k, -(y * Math.cos(tilt) - near * Math.sin(tilt)) * k];
};
const side = (a: Flat, b: Flat, p: Flat) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
/** What is left of a shape within a round hole */
function cut(shape: Flat[], by: Flat[]) {
  const way = Math.sign(by.reduce((s, p, i) => s + side(by[0]!, p, by[(i + 1) % by.length]!), 0));
  let out = shape;
  by.forEach((a, i) => {
    const b = by[(i + 1) % by.length]!,
      from = out;
    out = [];
    from.forEach((p, n) => {
      const q = from[(n + 1) % from.length]!,
        [u, v] = [side(a, b, p) * way, side(a, b, q) * way];
      if (u >= 0) out.push(p);
      if (u * v < 0) out.push([p[0] + ((q[0] - p[0]) * u) / (u - v), p[1] + ((q[1] - p[1]) * u) / (u - v)]);
    });
  });
  return out;
}
const put = (d: Flat[], fill: string, ink: number, shut = true, stroke?: string) => {
  if (hole && shut) d = cut(d, hole);
  if (d.length) marks.push({ d, fill, ink, shut, stroke });
};

export const poly = (p: At[], fill: string, ink = O) => put(p.map(flat), fill, ink),
  line = (p: At[], ink = S, stroke?: string) => put(p.map(flat), 'none', ink, false, stroke);
/** Only what is seen through an opening */
export function through(p: At[], draw: () => void) {
  const was = hole;
  hole = was ? cut(p.map(flat), was) : p.map(flat);
  draw();
  hole = was;
}
/** The outline of a solid without hollows, from points all over it */
export function hull(p: At[], fill: string, ink = O) {
  const s = p.map(flat).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    half = (list: Flat[]) => {
      const h: Flat[] = [];
      for (const q of list) {
        while (h.length > 1 && side(h[h.length - 2]!, h[h.length - 1]!, q) <= 0) h.pop();
        h.push(q);
      }
      return h.slice(0, -1);
    };
  put([...half(s), ...half(s.reverse())], fill, ink);
}
/** A round stick */
export const rod = (p: At[], fill: string, wide = 5) => {
  line(p, wide + 3.4);
  line(p, wide, fill);
};
export function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: string, ink = O) {
  poly(
    [
      [x1, y0, z1],
      [x1, y0, z0],
      [x1, y1, z0],
      [x1, y1, z1],
    ],
    dark(c),
    ink,
  );
  poly(
    [
      [x0, y1, z1],
      [x1, y1, z1],
      [x1, y1, z0],
      [x0, y1, z0],
    ],
    light(c),
    ink,
  );
  poly(
    [
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ],
    c,
    ink,
  );
}
/** A roof with four sides that meet in a point */
export function peak(x: number, z: number, wide: number, y0: number, y1: number, c: string, ink = O, deep = wide) {
  const tip: At = [x, y1, z];
  poly([[x + wide, y0, z + deep], [x + wide, y0, z - deep], tip], dark(c), ink);
  poly([[x - wide, y0, z + deep], [x + wide, y0, z + deep], tip], c, ink);
}
const arc = (x: number, y: number, z: number, r: number, from: number, to: number, n = 18): At[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = turn + from + ((to - from) * i) / (n || 1);
    return [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
  });
export const ring = (x: number, y: number, z: number, r: number) => arc(x, y, z, r, 0, TAU, 28);
const Q = Math.PI / 2;
/** Something turned on a wheel: how wide it is at each height, from below. Open or shut on top. */
export function turned(x: number, z: number, shape: [r: number, y: number][], c: string, top?: string, ink = O) {
  const face = (from: number): At[] => [
    ...shape.flatMap(([r, y], i) => (i ? [arc(x, y, z, r, from, from, 0)[0]!] : [])).reverse(),
    ...arc(x, shape[0]![1], z, shape[0]![0], from, Q),
    ...shape.slice(1).map(([r, y]) => arc(x, y, z, r, Q, Q, 0)[0]!),
    ...arc(x, shape[shape.length - 1]![1], z, shape[shape.length - 1]![0], Q, from),
  ];
  poly(face(-Q), c, 0);
  poly(face(0.55), dark(c), 0);
  poly(face(-Q), 'none', ink);
  const [r, y] = shape[shape.length - 1]!;
  if (top) poly(ring(x, y, z, r), top, ink);
}
export function cone(x: number, z: number, r: number, y0: number, y1: number, c: string, ink = O) {
  const tip: At = [x, y1, z];
  poly([...arc(x, y0, z, r, -Q - 0.1, Q + 0.1), tip], c, 0);
  poly([...arc(x, y0, z, r, 0.45, Q + 0.1), tip], dark(c), 0);
  poly([...arc(x, y0, z, r, -Q - 0.1, Q + 0.1), tip], 'none', ink);
}
/** A point on something round as a tower, `a` around from the middle of what we see */
export const on = (x: number, z: number, r: number, a: number, y: number): At => arc(x, y, z, r, a, a, 0)[0]!;
export function ball([x, y, z]: At, r: number, c: string, ink = O, high = 1) {
  const [u, v] = flat([x, y, z]),
    k = (Math.abs(flat([x, y + 1, z])[1] - v) / Math.cos(tilt)) * r,
    round = (q: number, du = 0, dv = 0): Flat[] =>
      Array.from({ length: 24 }, (_, i) => [
        u + (Math.cos((i / 24) * TAU) * q + du) * k,
        v + (Math.sin((i / 24) * TAU) * q + dv) * k * high,
      ]);
  if (ink >= M) {
    put(round(1), dark(c, 0.26), 0);
    put(round(0.8, -0.13, -0.13), c, 0);
    put(round(1), 'none', ink);
  } else put(round(1), c, ink);
}
/** A roll or a log that lies along x or z, with its end towards us */
export function log(p: At, r: number, long: number, along: 'x' | 'z', c: string, end: string) {
  const rim = (at: number, q = r): At[] =>
    Array.from({ length: 21 }, (_, i) => {
      const [u, v] = [Math.cos((i / 20) * TAU) * q, Math.sin((i / 20) * TAU) * q];
      return along === 'x' ? [p[0] + at, p[1] + v, p[2] + u] : [p[0] + u, p[1] + v, p[2] + at];
    });
  hull([...rim(-long), ...rim(long)], along === 'x' ? c : dark(c, 0.2));
  poly(rim(long), along === 'x' ? dark(end, 0.15) : end, M);
  line(rim(long, r * 0.5));
}

/** Draw something, seen from a little to its right and above, and fill a 32-unit square with it */
export function picture(draw: () => void, right = 34, above = 23, far = 17): string {
  marks = [];
  hole = null;
  [turn, tilt, lens] = [(right * Math.PI) / 180, (above * Math.PI) / 180, far];
  draw();
  const all = marks.flatMap((m) => m.d),
    [x0, x1] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))],
    [y0, y1] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))],
    k = 30 / Math.max(x1 - x0, y1 - y0),
    at = ([x, y]: Flat) =>
      `${+(16 + (x - (x0 + x1) / 2) * k).toFixed(2)} ${+(16 + (y - (y0 + y1) / 2) * k).toFixed(2)}`;
  return marks
    .map(
      ({ d, fill, ink, shut, stroke }) =>
        `<path d="M${d.map(at).join('L')}${shut ? 'Z' : ''}" fill="${fill}" ` +
        (ink ? `stroke-width="${ink / 4}"${stroke ? ` stroke="${stroke}"` : ''}/>` : 'stroke="none"/>'),
    )
    .join('');
}
