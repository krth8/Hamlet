import { M, S, TAU, box, dark, light, line, on, picture, poly, ring, rod, turned, type At } from './draw';
import { flame } from './pictures';

/** The places of core/makers, each by the one thing it is known by. The others are in places.ts. */
const RED = '#c4604a',
  GOLD = '#e8b550',
  CREAM = '#f3e8d0',
  WOOD = '#8a5a38',
  POLE = '#cdb68e',
  BLUE = '#6f98ab';
type Flat = [x: number, y: number];
const flat = (l: Flat[], z: number, c: string, ink?: number) =>
  poly(
    l.map(([x, y]): At => [x, y, z]),
    c,
    ink,
  );
const both = (l: Flat[]): Flat[] => [...l, ...[...l].reverse().map(([x, y]): Flat => [-x, y])];

/** A hide, stretched out in a frame */
function tannery() {
  for (const x of [-1.9, 1.9])
    rod(
      [
        [x, 0, 0],
        [x, 4.3, 0],
      ],
      WOOD,
      6,
    );
  for (const y of [0.5, 3.9])
    rod(
      [
        [-2.3, y, 0],
        [2.3, y, 0],
      ],
      WOOD,
      6,
    );
  const legs: Flat[] = [
    [1.15, 3.2],
    [1.2, 1.15],
  ];
  for (const e of [-1, 1])
    for (const [x, y] of legs)
      line(
        [
          [e * x, y, 0.1],
          [e * 1.9, y > 2 ? 3.7 : 0.7, 0.1],
        ],
        M,
      );
  flat(
    both([
      [0.25, 3.8],
      [0.42, 3.35],
      [1.05, 3.5],
      [1.3, 3.15],
      [0.85, 2.75],
      [0.95, 2],
      [0.85, 1.6],
      [1.35, 1.25],
      [1.15, 0.9],
      [0.45, 1.1],
      [0.12, 0.62],
    ]),
    0.15,
    '#c98a52',
  );
  flat(
    both([
      [0.16, 3.1],
      [0.5, 2.6],
      [0.45, 1.8],
      [0.14, 1.45],
    ]),
    0.18,
    '#e0ac74',
    0,
  );
}
/** One good boot */
function shoemaker() {
  const B = '#a4603c',
    z = 0.4,
    boot: Flat[] = [
      [-1.15, 0.4],
      [-1.2, 1.4],
      [-1, 2.4],
      [-1.15, 3.7],
      [0.45, 3.7],
      [0.42, 2.2],
      [0.85, 1.65],
      [1.75, 1.4],
      [2.15, 0.95],
      [2.1, 0.4],
    ];
  box(-0.9, 2.55, 0.3, 0.6, -0.7, -0.35, '#4d3a30', M);
  flat(
    boot.map(([x, y]): Flat => [x + 0.35, y + 0.18]),
    -0.4,
    dark(B),
  );
  flat(boot, z, B);
  box(-1.25, 2.2, 0.12, 0.42, -0.4, z + 0.05, '#4d3a30', M);
  box(-1.25, -0.4, -0.25, 0.15, -0.4, z + 0.05, '#4d3a30', M);
  box(-1.3, 0.6, 3.35, 3.95, -0.4, z + 0.06, '#e3c08a');
  for (const y of [1.95, 2.4, 2.85])
    line(
      [
        [-0.1, y + 0.1, z + 0.08],
        [0.42, y - 0.1, z + 0.08],
      ],
      3,
      CREAM,
    );
  line(
    [
      [0.55, 1.75, z + 0.08],
      [0.75, 1.1, z + 0.08],
      [0.7, 0.5, z + 0.08],
    ],
    M,
  );
}
/** A reel of thread with the needle in it */
function tailor() {
  const T = '#b0587a';
  turned(
    0,
    0,
    [
      [1.35, 0],
      [1.35, 0.4],
    ],
    POLE,
    light(POLE),
  );
  turned(
    0,
    0,
    [
      [0.95, 0.4],
      [1.12, 1.6],
      [0.95, 2.8],
    ],
    T,
  );
  for (let i = 0; i < 5; i++)
    line(
      Array.from({ length: 13 }, (_, k) => on(0, 0, 1.03, (k / 6 - 1) * 1.5, 0.75 + i * 0.44)),
      S,
      dark(T, 0.5),
    );
  turned(
    0,
    0,
    [
      [1.35, 2.8],
      [1.35, 3.2],
    ],
    POLE,
    light(POLE),
  );
  plateau(3.2, 0.35);
  rod(
    [
      [-1.9, 0.35, 1.4],
      [1.9, 3.3, 1.4],
    ],
    '#dfe6e8',
    3.4,
  );
  line(
    [
      [1.75, 3.2, 1.4],
      [2.3, 2.6, 1.4],
      [1.9, 1.7, 1.4],
      [2.35, 0.9, 1.4],
      [1.9, 0.1, 1.4],
    ],
    3,
    T,
  );
}
/** the hole in the middle of the reel */
const plateau = (y: number, r: number) => poly(ring(0, y, 0, r), '#5a4334', M);
/** A thick candle that has been lit for a while */
function chandler() {
  turned(
    0,
    0,
    [
      [1.5, 0],
      [1.85, 0.4],
    ],
    '#b98a4c',
    '#dcb36c',
  );
  turned(
    0,
    0,
    [
      [0.95, 0.35],
      [0.95, 3],
    ],
    CREAM,
    '#f9e6b0',
  );
  for (const [a, y] of [
    [-0.9, 1.9],
    [-0.35, 1.2],
    [0.3, 2.1],
    [0.8, 1.6],
  ] as const) {
    line([on(0, 0, 1, a, 2.95), on(0, 0, 1, a, y)], 8);
    line([on(0, 0, 1, a, 2.95), on(0, 0, 1, a, y)], 5, '#fffaf0');
  }
  line(
    [
      [0, 3, 0],
      [0, 3.4, 0],
    ],
    3,
  );
  flame(0, 3.2, 0, 1.25);
}
/** Glass in three colours, and the light in it */
function glassworks() {
  const shine = (x: number, z: number, r: number, y0: number, y1: number) =>
    line([on(x, z, r, -0.8, y0), on(x, z, r, -0.8, y1)], 3.4, '#f4fbf4');
  turned(
    -1.15,
    -0.5,
    [
      [0.62, 0],
      [0.95, 0.9],
      [0.75, 1.7],
      [0.26, 2.3],
      [0.26, 3.3],
      [0.5, 3.6],
    ],
    '#4f93b0',
    '#8cc4d6',
  );
  shine(-1.15, -0.5, 0.78, 0.7, 1.5);
  turned(
    1.15,
    -0.2,
    [
      [0.6, 0],
      [0.12, 0.2],
      [0.12, 1.1],
      [0.7, 1.6],
      [0.82, 2.6],
    ],
    '#d08a3c',
    '#f0bd72',
  );
  shine(1.15, -0.2, 0.66, 1.7, 2.35);
  turned(
    0.05,
    0.9,
    [
      [0.5, 0],
      [0.85, 0.55],
      [0.62, 1.15],
      [0.42, 1.35],
      [0.6, 1.6],
    ],
    '#5f9d6c',
    '#9ccb9c',
  );
  shine(0.05, 0.9, 0.7, 0.4, 0.9);
}
/** One that laughs, and one that weeps */
function theatre() {
  const mask = (x: number, y: number, z: number, c: string, glad: boolean) => {
    const at = (u: number, v: number): At => [x + u, y + v, z];
    poly(
      [
        [-1.15, 1.2],
        [0, 1.4],
        [1.15, 1.2],
        [1.2, 0.1],
        [0.8, -0.95],
        [0, -1.5],
        [-0.8, -0.95],
        [-1.2, 0.1],
      ].map(([u, v]) => at(u!, v!)),
      c,
    );
    for (const e of [-1, 1])
      poly(
        Array.from({ length: 13 }, (_, i) => {
          const a = (i / 12) * Math.PI;
          return at(e * 0.52 + Math.cos(a) * 0.32, 0.35 + Math.sin(a) * (glad ? 0.32 : -0.26));
        }),
        '#3f3633',
        S,
      );
    const k = glad ? 1 : -1,
      low = glad ? -0.35 : -0.95;
    poly(
      [
        ...Array.from({ length: 13 }, (_, i) => {
          const a = (i / 12) * Math.PI;
          return at(Math.cos(a) * 0.68, low - Math.sin(a) * 0.62 * k);
        }),
      ],
      '#7c2f2b',
      M,
    );
  };
  for (const [e, c] of [
    [-1, RED],
    [1, GOLD],
  ] as const)
    line(
      [
        [e * 1.6, 2.7, 0],
        [e * 2.3, 1.6, 0],
        [e * 1.9, 0.7, 0],
        [e * 2.3, -0.2, 0],
      ],
      6,
      c,
    );
  mask(0.85, 2.7, -0.4, BLUE, false);
  mask(-0.75, 1.6, 0.4, CREAM, true);
}
export const MADE = {
  tannery: picture(tannery, 0, 6),
  shoemaker: picture(shoemaker, 14, 12),
  tailor: picture(tailor, 0, 20),
  chandler: picture(chandler, 0, 20),
  glassworks: picture(glassworks, 0, 14),
  theatre: picture(theatre, 0, 0),
};
