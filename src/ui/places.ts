import {
  M,
  S,
  ball,
  box,
  cone,
  dark,
  hull,
  light,
  line,
  log,
  on,
  peak,
  picture,
  poly,
  ring,
  rod,
  turned,
  type At,
} from './draw';
import { MADE } from './makers';
import { bush, door, fir, flag, flame, front, gabled, ground, pane, rect } from './pictures';

/** The places of core/trades, each by the one thing it is known by */
const RED = '#c4604a',
  GOLD = '#e8b550',
  LIT = '#f6cf72',
  BLUE = '#6f98ab',
  WATER = '#6fa9b8',
  STONE = '#c9bda4',
  CREAM = '#f3e8d0',
  WOOD = '#8a5a38',
  POLE = '#cdb68e',
  IRON = '#7f8990',
  INK = '#4d443d',
  COPPER = '#6fa58f',
  FIRE = '#e8954a',
  SLATE = '#7e8794';

const TAU = Math.PI * 2,
  /** Something flat and round that looks at us */
  plate = (x: number, y: number, z: number, r: number, c: string, ink = M, n = 24) =>
    poly(
      Array.from({ length: n }, (_, i): At => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r, z]),
      c,
      ink,
    ),
  /** a wheel with spokes, facing us */
  wheel = (x: number, y: number, z: number, r: number, n = 8, c = WOOD, hub = GOLD) => {
    plate(x, y, z, r, c, 3);
    plate(x, y, z, r * 0.78, CREAM);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      rod(
        [
          [x, y, z],
          [x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, z],
        ],
        c,
        3,
      );
    }
    plate(x, y, z + 0.02, r * 0.22, hub);
  },
  cask = (x: number, z: number, k = 1, y = 0) => {
    turned(
      x,
      z,
      [
        [0.42 * k, y],
        [0.54 * k, y + 0.5 * k],
        [0.42 * k, y + 1.05 * k],
      ],
      '#a5703f',
      '#c99c64',
    );
    for (const v of [0.28, 0.78]) line(ring(x, y + v * k, z, 0.52 * k).slice(18, 26), M, IRON);
  },
  smoke = (x: number, y: number, z: number, k = 1) => {
    ball([x + 0.35 * k, y + 1.15 * k, z], 0.42 * k, '#e9e2d4', M);
    ball([x + 0.05 * k, y + 0.6 * k, z], 0.34 * k, '#ddd5c6', M);
    ball([x, y + 0.15 * k, z], 0.24 * k, '#cfc6b6', M);
  };

function carousel() {
  turned(
    0,
    0,
    [
      [2, 0],
      [2, 0.4],
    ],
    RED,
    '#dcbf8a',
  );
  rod(
    [
      [0, 0.4, -1.3],
      [0, 2.4, -1.3],
    ],
    GOLD,
    3,
  );
  turned(
    0,
    0,
    [
      [0.4, 0.4],
      [0.4, 2.4],
    ],
    CREAM,
  );
  for (const [x, z, y, c] of [
    [-1.35, 0.6, 1.1, BLUE],
    [1.2, 0.8, 1.35, CREAM],
  ] as const) {
    rod(
      [
        [x, 0.4, z],
        [x, 2.5, z],
      ],
      GOLD,
      3,
    );
    hull(
      [
        [x - 0.45, y, z],
        [x - 0.4, y + 0.3, z],
        [x + 0.4, y + 0.34, z],
        [x + 0.45, y, z],
      ],
      c,
      M,
    );
    poly(
      [
        [x + 0.2, y + 0.15, z],
        [x + 0.42, y + 0.72, z],
        [x + 0.72, y + 0.55, z],
        [x + 0.5, y + 0.1, z],
      ],
      c,
      M,
    );
    line(
      [
        [x - 0.35, y, z],
        [x - 0.55, y - 0.35, z],
      ],
      M,
    );
    line(
      [
        [x + 0.35, y, z],
        [x + 0.6, y - 0.25, z],
      ],
      M,
    );
  }
  cone(0, 0, 2.3, 2.4, 4, RED);
  const tip: At = [0, 4, 0];
  for (const a of [-1.1, -0.25, 0.6]) poly([on(0, 0, 2.3, a, 2.4), on(0, 0, 2.3, a + 0.42, 2.4), tip], CREAM, M);
  flag(0, 3.95, 0, GOLD);
}
function fountain() {
  turned(
    0,
    0,
    [
      [1.9, 0],
      [1.9, 0.65],
    ],
    STONE,
    light(STONE),
  );
  poly(ring(0, 0.62, 0, 1.6), WATER, M);
  turned(
    0,
    0,
    [
      [0.3, 0.6],
      [0.24, 1.7],
    ],
    STONE,
  );
  turned(
    0,
    0,
    [
      [0.35, 1.6],
      [1, 2],
    ],
    STONE,
    WATER,
  );
  turned(
    0,
    0,
    [
      [0.16, 2],
      [0.14, 2.7],
    ],
    STONE,
  );
  for (const e of [-1, 1]) {
    line(
      [
        [0, 2.9, 0],
        [e * 0.45, 3.3, 0],
        [e * 0.75, 2.8, 0],
        [e * 0.85, 2.05, 0],
      ],
      3.4,
      '#8fc6d2',
    );
    line(
      [
        [e * 0.95, 1.95, 0],
        [e * 1.25, 1.5, 0],
        [e * 1.35, 0.7, 0],
      ],
      3.4,
      '#8fc6d2',
    );
  }
  ball([0, 2.95, 0], 0.26, '#cfe8ea', M);
}
function pavilion() {
  turned(
    0,
    0,
    [
      [1.95, 0],
      [1.95, 0.5],
    ],
    STONE,
    '#d8b98a',
  );
  for (const a of [2.4, 3.9]) rod([on(0, 0, 1.65, a, 0.5), on(0, 0, 1.65, a, 2.3)], CREAM, 5);
  // a note is in the air
  rod(
    [
      [0.2, 1, 0],
      [0.2, 1.95, 0],
    ],
    INK,
    2,
  );
  ball([0, 1, 0], 0.24, INK, 0, 0.8);
  for (const a of [-1.2, -0.45, 0.35, 1.1]) rod([on(0, 0, 1.75, a, 0.5), on(0, 0, 1.75, a, 2.35)], CREAM, 5);
  turned(
    0,
    0,
    [
      [2.2, 2.3],
      [1.7, 3],
      [0.5, 3.5],
    ],
    COPPER,
  );
  cone(0, 0, 0.5, 3.5, 4.2, GOLD);
}
function skittles() {
  for (const [x, z] of [
    [0, -1.2],
    [-0.75, -0.5],
    [0.75, -0.5],
    [0, 0.3],
  ] as const) {
    turned(
      x,
      z,
      [
        [0.24, 0],
        [0.42, 0.7],
        [0.18, 1.5],
        [0.28, 1.85],
        [0.12, 2.15],
      ],
      CREAM,
    );
    line(ring(x, 1.42, z, 0.19).slice(18, 27), 3.4, RED);
  }
  ball([1.15, 0.62, 1.4], 0.72, WOOD);
  for (const [x, y] of [
    [0.95, 0.9],
    [1.2, 1],
    [1.12, 0.72],
  ] as const)
    ball([x, y, 2.05], 0.07, INK, 0);
}
function balloon() {
  for (const e of [-0.42, 0.42])
    line(
      [
        [e, 0.85, 0],
        [e * 1.6, 2.1, 0],
      ],
      M,
    );
  box(-0.5, 0.5, 0, 0.85, -0.4, 0.4, '#b98d56');
  const at = (k: number): At[] =>
    (
      [
        [0.35, 1.8],
        [1.05, 2.4],
        [1.6, 3.2],
        [1.65, 4],
        [1.2, 4.75],
        [0.3, 5.15],
      ] as const
    ).map(([x, y]) => [x * k, y, 0]);
  poly([...at(-1), ...at(1).reverse()], RED);
  poly([...at(-0.6), ...at(0.6).reverse()], CREAM, M);
  poly([...at(-0.2), ...at(0.2).reverse()], GOLD, M);
}
function maze() {
  box(-2, 2, -0.3, 0, -2, 2, '#dcc08c');
  const G = '#6f9440',
    hedge = (x0: number, x1: number, z0: number, z1: number) => box(x0, x1, 0, 0.8, z0, z1, G, M);
  hedge(-2, 2, -2, -1.65);
  hedge(-2, -1.65, -1.65, 2);
  hedge(-0.9, 1, -1, -0.65);
  hedge(-0.9, -0.55, -0.65, 1);
  hedge(0.65, 1, -0.65, 0.35);
  hedge(1.65, 2, -1.65, 2);
  hedge(-0.2, 1, 0.9, 1.25);
  hedge(-1.65, -0.45, 1.65, 2);
  hedge(0.45, 1.65, 1.65, 2);
}
function bath() {
  turned(
    0,
    0,
    [
      [1.9, 0],
      [2, 0.95],
    ],
    '#a5703f',
    '#c99c64',
  );
  for (const y of [0.25, 0.7]) line(ring(0, y, 0, 1.97).slice(16, 28), 3, IRON);
  poly(ring(0, 0.9, 0, 1.7), WATER, M);
  ball([-0.4, 1.3, 0.1], 0.46, '#efc7a2');
  poly(
    [
      [-0.85, 1.45, 0.4],
      [-0.6, 1.85, 0.4],
      [-0.15, 1.85, 0.4],
      [0.05, 1.45, 0.4],
    ],
    CREAM,
    M,
  );
  for (const x of [-1.1, 0.4, 1.3])
    line(
      [
        [x, 1.9, 0],
        [x + 0.2, 2.3, 0],
        [x - 0.05, 2.7, 0],
        [x + 0.15, 3.15, 0],
      ],
      3.4,
      '#9fb8bd',
    );
}
function windmill() {
  turned(
    0,
    0,
    [
      [1.15, 0],
      [0.72, 2.9],
    ],
    CREAM,
  );
  door(front(1.1), 0, 0.3, 0.95, BLUE);
  cone(0, 0, 0.95, 2.85, 4, BLUE);
  const c: At = [0, 3, 1.1];
  for (let i = 0; i < 4; i++) {
    const a = 0.5 + (i * TAU) / 4,
      [s, k] = [Math.sin(a), Math.cos(a)],
      at = (r: number, w: number): At => [c[0] + k * r - s * w, c[1] + s * r + k * w, c[2]];
    poly([at(0.5, 0.05), at(2.3, 0.05), at(2.3, 0.6), at(0.5, 0.6)], '#fbf3df', M);
    line([at(1.4, 0.05), at(1.4, 0.6)]);
    rod([c, at(2.35, 0)], WOOD, 4);
  }
  ball(c, 0.2, GOLD, M);
}
function watermill() {
  gabled(-2, 0.7, -1.6, 0.5, 1.7, 3, STONE, SLATE);
  door(front(0.5), -1.1, 0.32, 1.1, WOOD);
  box(-2.1, 2.3, -0.4, 0, 0.5, 1.7, WATER, M);
  wheel(0.95, 1.15, 1.2, 1.35, 8, WOOD, IRON);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    rod(
      [
        [0.95 + Math.cos(a) * 1.35, 1.15 + Math.sin(a) * 1.35, 1.2],
        [0.95 + Math.cos(a) * 1.62, 1.15 + Math.sin(a) * 1.62, 1.2],
      ],
      WOOD,
      5,
    );
  }
}
/** What is above stands out over what is below */
function storehouse() {
  for (const x of [-1, 1])
    turned(
      x,
      0.9,
      [
        [0.36, 0],
        [0.2, 0.5],
        [0.5, 0.56],
        [0.5, 0.72],
      ],
      STONE,
    );
  box(-1.15, 1.15, 0.72, 1.9, -1, 1, WOOD);
  door(front(1), 0, 0.32, 0.95, RED, 0.74);
  box(-1.65, 1.65, 1.9, 2.9, -1.4, 1.4, '#b17d55');
  for (const x of [-1, 0, 1]) rect(front(1.4), x - 0.2, 2.15, x + 0.2, 2.65, '#4b3226', M);
  poly(
    [
      [1.95, 2.8, 1.75],
      [1.95, 2.8, -1.75],
      [1.95, 4.1, 0],
    ],
    WOOD,
  );
  poly(
    [
      [-1.95, 2.8, 1.75],
      [1.95, 2.8, 1.75],
      [1.95, 4.1, 0],
      [-1.95, 4.1, 0],
    ],
    '#7c9a45',
  );
}
function hunter() {
  // antlers over a bow
  for (const e of [-1, 1]) {
    line(
      [
        [e * 0.25, 1.75, 0],
        [e * 0.95, 2.35, 0],
        [e * 1.25, 3.1, 0],
        [e * 1.05, 3.9, 0],
      ],
      8.5,
    );
    line(
      [
        [e * 0.95, 2.35, 0],
        [e * 1.75, 2.75, 0],
      ],
      8.5,
    );
    line(
      [
        [e * 1.25, 3.1, 0],
        [e * 1.95, 3.6, 0],
      ],
      8.5,
    );
    line(
      [
        [e * 0.25, 1.75, 0],
        [e * 0.95, 2.35, 0],
        [e * 1.25, 3.1, 0],
        [e * 1.05, 3.9, 0],
      ],
      5,
      '#ecdcb8',
    );
    line(
      [
        [e * 0.95, 2.35, 0],
        [e * 1.75, 2.75, 0],
      ],
      5,
      '#ecdcb8',
    );
    line(
      [
        [e * 1.25, 3.1, 0],
        [e * 1.95, 3.6, 0],
      ],
      5,
      '#ecdcb8',
    );
  }
  poly(
    [
      [-0.4, 1.7, 0],
      [-1.05, 2, 0],
      [-0.95, 1.5, 0],
      [-0.45, 1.35, 0],
    ],
    '#a5714a',
    M,
  );
  poly(
    [
      [0.4, 1.7, 0],
      [1.05, 2, 0],
      [0.95, 1.5, 0],
      [0.45, 1.35, 0],
    ],
    '#a5714a',
    M,
  );
  poly(
    [
      [-0.5, 1.85, 0.1],
      [0.5, 1.85, 0.1],
      [0.55, 1.2, 0.1],
      [0.32, 0.2, 0.1],
      [-0.32, 0.2, 0.1],
      [-0.55, 1.2, 0.1],
    ],
    '#b98056',
  );
  ball([0, 0.3, 0.15], 0.24, INK, M, 0.8);
  for (const e of [-1, 1]) ball([e * 0.3, 1.25, 0.2], 0.09, INK, 0);
}
function brewery() {
  cask(-0.75, -0.5, 2.1);
  // and a mug of it
  turned(
    1.15,
    0.9,
    [
      [0.7, 0],
      [0.62, 1.4],
    ],
    GOLD,
  );
  line(
    [
      [1.75, 1.15, 0.9],
      [2.35, 1.05, 0.9],
      [2.3, 0.4, 0.9],
      [1.8, 0.3, 0.9],
    ],
    7.5,
  );
  line(
    [
      [1.75, 1.15, 0.9],
      [2.35, 1.05, 0.9],
      [2.3, 0.4, 0.9],
      [1.8, 0.3, 0.9],
    ],
    4,
    POLE,
  );
  for (const [x, y, r] of [
    [0.7, 1.45, 0.34],
    [1.5, 1.45, 0.36],
    [1.1, 1.6, 0.42],
  ] as const)
    ball([x, y, 1], r, '#fbf3df', M);
}
function market() {
  box(-1.9, 1.9, 0, 0.9, -0.3, 0.9, '#b17d55');
  for (const [x, c] of [
    [-1.4, RED],
    [-0.85, RED],
    [-0.2, GOLD],
    [0.35, GOLD],
    [1, '#8fa957'],
    [1.5, '#8fa957'],
  ] as const)
    ball([x, 1.08, 0.5], 0.3, c, M);
  for (const x of [-1.85, 1.85])
    rod(
      [
        [x, 0, 0.9],
        [x, 2.5, 0.9],
      ],
      WOOD,
      4,
    );
  for (let i = 0; i < 6; i++) {
    const [a, b] = [-2.1 + i * 0.7, -1.4 + i * 0.7];
    poly(
      [
        [a, 2.3, 1.3],
        [b, 2.3, 1.3],
        [b, 3.2, -0.4],
        [a, 3.2, -0.4],
      ],
      i % 2 ? CREAM : RED,
      M,
    );
    poly(
      [
        [a, 2.3, 1.3],
        [b, 2.3, 1.3],
        [b - 0.1, 2, 1.3],
        [(a + b) / 2, 1.9, 1.3],
        [a + 0.1, 2, 1.3],
      ],
      i % 2 ? CREAM : RED,
      M,
    );
  }
}
function herbs() {
  const G = '#7d9a45',
    leaf = (x: number, y: number, a: number, k: number, c = G) => {
      const [s, o] = [Math.sin(a) * k, Math.cos(a) * k];
      poly(
        [
          [x, y, 0],
          [x + s * 0.4 - o * 0.28, y + o * 0.4 + s * 0.28, 0],
          [x + s, y + o, 0],
          [x + s * 0.4 + o * 0.28, y + o * 0.4 - s * 0.28, 0],
        ],
        c,
        M,
      );
    };
  rod(
    [
      [0, 1.1, 0],
      [0, 3.4, 0],
    ],
    G,
    3,
  );
  for (const [y, k] of [
    [1.6, 1.15],
    [2.2, 1],
    [2.8, 0.8],
  ] as const) {
    leaf(0, y, -1.05, k);
    leaf(0, y, 1.05, k);
  }
  leaf(0, 3.2, 0, 0.9, '#a98fd0');
  leaf(0, 3.15, -0.6, 0.7, '#b9a4d6');
  leaf(0, 3.15, 0.6, 0.7, '#b9a4d6');
  turned(
    0,
    0.3,
    [
      [0.6, 0],
      [0.95, 0.5],
      [0.95, 1.2],
      [0.8, 1.35],
    ],
    '#7a5a8a',
    '#4b3226',
  );
}
function doctor() {
  turned(
    0,
    0,
    [
      [0.6, 0],
      [0.5, 0.25],
      [0.75, 0.6],
      [1.45, 1.7],
    ],
    GOLD,
    '#8a6a3a',
  );
  rod(
    [
      [0, 1.6, 0],
      [1.25, 3.6, 0],
    ],
    CREAM,
    9,
  );
  ball([1.3, 3.65, 0], 0.32, CREAM, M);
  poly(
    [
      on(0, 0, 1.45, -1.55, 1.7),
      ...[-1.1, -0.6, 0, 0.6, 1.1].map((a) => on(0, 0, 1.45, a, 1.7)),
      on(0, 0, 1.45, 1.55, 1.7),
      on(0, 0, 1.1, 0.8, 1.15),
      on(0, 0, 1.1, -0.8, 1.15),
    ],
    GOLD,
    M,
  );
}
function hospital() {
  // a bed that is made, and a flower by it
  box(-1.9, 1.7, 0.5, 0.8, -0.9, 0.9, WOOD);
  for (const [x, z] of [
    [-1.8, 0.8],
    [1.6, 0.8],
  ] as const)
    rod(
      [
        [x, 0, z],
        [x, 0.6, z],
      ],
      WOOD,
      5,
    );
  box(-1.85, 1.6, 0.8, 1.15, -0.85, 0.85, CREAM);
  hull(
    [
      [-1.75, 1.15, -0.6],
      [-1.75, 1.15, 0.6],
      [-0.95, 1.15, 0.6],
      [-0.95, 1.15, -0.6],
      [-1.6, 1.5, 0.45],
      [-1.1, 1.45, 0.45],
      [-1.6, 1.5, -0.45],
    ],
    '#fffaf0',
    M,
  );
  box(-0.6, 1.65, 0.75, 1.25, -0.9, 0.92, '#9db59b');
  box(-2.1, -1.85, 0, 2.3, -0.95, 0.95, WOOD);
  box(1.65, 1.9, 0, 1.5, -0.95, 0.95, WOOD);
  // a heart above
  const x = 0.35;
  poly(
    [
      [x, 2, 0],
      [x - 0.75, 2.75, 0],
      [x - 0.7, 3.2, 0],
      [x - 0.38, 3.35, 0],
      [x, 3.05, 0],
      [x + 0.38, 3.35, 0],
      [x + 0.7, 3.2, 0],
      [x + 0.75, 2.75, 0],
    ],
    RED,
  );
}
function mine() {
  hull(
    [
      [-2.1, 0, 0],
      [2.1, 0, 0],
      [1.8, 1.7, -0.3],
      [0.9, 2.9, -0.8],
      [-0.7, 3.1, -0.8],
      [-1.7, 1.9, -0.3],
    ],
    '#9c9285',
  );
  for (const l of [
    [
      [-1.6, 1.2],
      [-1.25, 1.7],
      [-1.3, 2.2],
    ],
    [
      [1.4, 1.3],
      [1.2, 2],
    ],
    [
      [-0.3, 2.95],
      [0.1, 2.45],
    ],
  ] as const)
    line(l.map(([x, y]): At => [x!, y!, 0]));
  rect(front(0.05), -0.95, 0, 0.95, 1.75, '#2b2118', M);
  for (const e of [-1, 1])
    rod(
      [
        [e * 0.98, 0, 0.1],
        [e * 0.88, 1.8, 0.1],
      ],
      WOOD,
      7,
    );
  rod(
    [
      [-1.25, 1.85, 0.12],
      [1.25, 1.85, 0.12],
    ],
    WOOD,
    8,
  );
  // a load of red ore on its way out
  hull(
    [
      [-0.75, 0.95, 1.1],
      [0.75, 0.95, 1.1],
      [0.5, 0.3, 1.1],
      [-0.5, 0.3, 1.1],
    ],
    IRON,
  );
  for (const [x, y] of [
    [-0.45, 1.08],
    [0.42, 1.08],
    [0, 1.25],
  ] as const)
    ball([x, y, 1.1], 0.3, '#b8683f', M);
  for (const e of [-0.35, 0.35]) plate(e, 0.2, 1.2, 0.2, INK);
}
function charcoal() {
  for (const x of [-1.5, -0.9]) log([x, 0.3, 1], 0.3, 0.6, 'z', WOOD, '#ecd0a0');
  turned(
    0.4,
    0,
    [
      [1.75, 0],
      [1.65, 0.7],
      [1.2, 1.5],
      [0.45, 2],
    ],
    '#57504a',
    FIRE,
  );
  for (const a of [-0.95, -0.2, 0.55]) ball(on(0.4, 0, 1.76, a, 0.3), 0.14, FIRE, M);
  smoke(0.4, 2.2, 0, 1.1);
}
function smelter() {
  turned(
    0,
    0,
    [
      [1.4, 0],
      [0.75, 3],
    ],
    '#8b8078',
    FIRE,
  );
  for (const y of [1.2, 2.2]) line(ring(0, y, 0, 1.4 - y * 0.215).slice(16, 28), 4, INK);
  poly(
    [
      [-0.5, 0, 1.4],
      [-0.5, 0.65, 1.3],
      [0, 0.95, 1.25],
      [0.5, 0.65, 1.3],
      [0.5, 0, 1.4],
    ],
    FIRE,
  );
  poly(
    [
      [-0.25, 0, 1.45],
      [-0.2, 0.4, 1.4],
      [0, 0.6, 1.35],
      [0.2, 0.4, 1.4],
      [0.25, 0, 1.45],
    ],
    LIT,
    0,
  );
  flame(0, 3, 0, 0.9);
  box(1.3, 2.4, 0, 0.35, 0.8, 1.4, IRON, M);
  box(1.45, 2.25, 0.35, 0.68, 0.85, 1.35, light(IRON), M);
}
function school() {
  gabled(-1.6, 1.6, -1.6, 0.9, 1.7, 2.9, RED, SLATE);
  const F = front(0.9);
  door(F, 0, 0.38, 1.25, BLUE);
  for (const x of [-1.05, 1.05]) pane(F, x, 0.55, 0.28, 0.75);
  for (const x of [-0.45, 0.45])
    rod(
      [
        [x, 2.8, 0.5],
        [x, 3.75, 0.5],
      ],
      CREAM,
      4,
    );
  turned(
    0,
    0.5,
    [
      [0.42, 2.95],
      [0.32, 3.2],
      [0.15, 3.6],
    ],
    GOLD,
  );
  peak(0, 0.5, 0.75, 3.7, 4.5, SLATE);
}
function library() {
  const book = (x0: number, x1: number, y: number, c: string) => {
    box(x0, x1, y, y + 0.62, -0.9, 0.9, c);
    rect(front(0.92), x0 + 0.1, y + 0.13, x1, y + 0.49, '#fbf3df', M);
    line([
      [x0 + 0.1, y + 0.31, 0.93],
      [x1, y + 0.31, 0.93],
    ]);
  };
  book(-1.7, 1.5, 0, RED);
  book(-1.4, 1.7, 0.62, COPPER);
  book(-1.6, 1.2, 1.24, GOLD);
  // one lies open on top
  for (const e of [-1, 1])
    poly(
      [
        [0, 2.1, 0.9],
        [e * 1.3, 2.4, 0.9],
        [e * 1.3, 2.95, -0.8],
        [0, 2.65, -0.8],
      ],
      '#fbf3df',
    );
  for (const e of [-1, 1])
    for (const k of [0.3, 0.55])
      line([
        [e * 0.25, 2.18 + k * 0.5, 0.9 - k * 1.7],
        [e * 1.1, 2.36 + k * 0.5, 0.9 - k * 1.7],
      ]);
}
function barracks() {
  for (const e of [-1, 1]) {
    rod(
      [
        [e * -1.5, 0, -0.2],
        [e * 1.35, 3.6, -0.2],
      ],
      POLE,
      5,
    );
    poly(
      [
        [e * 1.2, 3.55, -0.2],
        [e * 1.75, 4.15, -0.2],
        [e * 1.55, 3.35, -0.2],
      ],
      IRON,
      M,
    );
  }
  poly(
    [
      [-1.15, 3, 0],
      [0, 3.3, 0],
      [1.15, 3, 0],
      [1.1, 1.7, 0],
      [0.6, 0.85, 0],
      [0, 0.4, 0],
      [-0.6, 0.85, 0],
      [-1.1, 1.7, 0],
    ],
    RED,
  );
  poly(
    [
      [0, 3.3, 0],
      [1.15, 3, 0],
      [1.1, 1.7, 0],
      [0, 1.7, 0],
    ],
    CREAM,
    M,
  );
  poly(
    [
      [-1.1, 1.7, 0],
      [0, 1.7, 0],
      [0, 0.4, 0],
      [-0.6, 0.85, 0],
    ],
    CREAM,
    M,
  );
  ball([0, 1.75, 0.1], 0.3, GOLD, M);
}
function lookout() {
  for (const [x, z] of [
    [-0.95, -0.95],
    [0.95, -0.95],
    [-0.95, 0.95],
    [0.95, 0.95],
  ] as const)
    rod(
      [
        [x, 0, z],
        [x * 0.65, 2.5, z * 0.65],
      ],
      WOOD,
      5,
    );
  for (const y of [0.7, 1.7])
    rod(
      [
        [-0.95 + y * 0.13, y, 0.95 - y * 0.13],
        [0.95 - y * 0.13, y, 0.95 - y * 0.13],
      ],
      WOOD,
      3,
    );
  line(
    [
      [-0.86, 0.7, 0.86],
      [0.73, 1.7, 0.73],
    ],
    M,
  );
  box(-0.95, 0.95, 2.45, 3.1, -0.95, 0.95, '#b17d55');
  for (const x of [-0.8, 0.8])
    rod(
      [
        [x, 3.1, 0.8],
        [x, 3.8, 0.8],
      ],
      WOOD,
      4,
    );
  peak(0, 0, 1.25, 3.75, 4.8, RED);
  flag(0, 4.75, 0, GOLD);
}
function harbour() {
  ground(WATER, dark(WATER, 0.2), 2);
  // a ship under full sail
  hull(
    [
      [-1.6, 0.85, 0],
      [-1.2, 0.05, 0.3],
      [1, 0.05, 0.3],
      [1.8, 1.05, 0],
      [-1.5, 0.85, 0.5],
      [1.2, 0.75, 0.45],
      [-1.5, 0.85, -0.5],
    ],
    '#b17d55',
  );
  line(
    [
      [-1.4, 0.62, 0.5],
      [1.45, 0.6, 0.35],
    ],
    M,
  );
  rod(
    [
      [0, 0.7, 0],
      [0, 4, 0],
    ],
    WOOD,
    5,
  );
  poly(
    [
      [-1.35, 3.5, 0.1],
      [1.05, 3.5, 0.1],
      [1.45, 2.4, 0.4],
      [1.15, 1.3, 0.2],
      [-1.4, 1.3, 0.2],
      [-1.05, 2.4, 0.4],
    ],
    CREAM,
  );
  for (const x of [-0.65, 0.25])
    poly(
      [
        [x - 0.1, 3.5, 0.12],
        [x + 0.35, 3.5, 0.12],
        [x + 0.7, 2.4, 0.42],
        [x + 0.35, 1.3, 0.22],
        [x - 0.1, 1.3, 0.22],
        [x + 0.22, 2.4, 0.42],
      ],
      RED,
      M,
    );
  flag(0, 3.85, 0, BLUE);
}
function boatyard() {
  // ribs that stand up from a keel, half of them with planks
  for (const x of [-1.1, 1.1])
    rod(
      [
        [x, 0, -0.6],
        [x, 0.45, 0],
        [x, 0, 0.6],
      ],
      WOOD,
      4,
    );
  const X = [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5],
    wide = [0.65, 0.95, 1.05, 1, 0.8, 0.4],
    rib = (i: number, e: number): At[] => [
      [X[i]!, 0.5, 0],
      [X[i]! + 0.02, 0.6, e * wide[i]! * 0.6],
      [X[i]! + 0.04, 1.1, e * wide[i]! * 0.95],
      [X[i]! + 0.06, 1.85 + Math.abs(i - 2.5) * 0.06, e * wide[i]!],
    ];
  for (let i = 0; i < 6; i++) rod(rib(i, -1), POLE, 4);
  rod(
    [
      [-1.9, 0.75, 0],
      [-1.6, 0.5, 0],
      [1.5, 0.5, 0],
      [2.1, 1.1, 0],
      [2.25, 2.2, 0],
    ],
    WOOD,
    6,
  );
  for (let i = 0; i < 6; i++) rod(rib(i, 1), POLE, 4);
  for (const k of [1, 2])
    poly(
      [
        ...X.map((_, i) => rib(i, 1)[k]!),
        ...X.map((_, i) => rib(5 - i, 1)[k + 1]!).map(([x, y, z]): At => [x, k === 2 ? y - 0.35 : y - 0.05, z]),
      ],
      k === 1 ? '#c98a4a' : '#b17d55',
      M,
    );
  // and a mallet
  rod(
    [
      [0.4, 2.35, 0.9],
      [1.5, 3.3, 0.9],
    ],
    POLE,
    5,
  );
  hull(
    [
      [-0.05, 2.45, 0.9],
      [0.45, 1.9, 0.9],
      [0.85, 2.3, 0.9],
      [0.35, 2.85, 0.9],
    ],
    WOOD,
  );
}
function cartwright() {
  wheel(-0.2, 1.8, 0, 1.75, 10, '#a5714a', RED);
  rod(
    [
      [0.9, 0, 1],
      [1.9, 2.3, 0.6],
    ],
    POLE,
    5,
  );
  hull(
    [
      [1.5, 2.5, 0.6],
      [1.75, 2.1, 0.6],
      [2.5, 2.4, 0.6],
      [2.25, 2.85, 0.6],
    ],
    IRON,
  );
}
/** A cart that is loaded to the brim, and a shaft that waits for its horse */
function carter() {
  rod(
    [
      [-0.9, 0.95, 0.75],
      [3.1, 0.75, 0.75],
    ],
    WOOD,
    5,
  );
  box(-1.9, 1.5, 0.95, 1.75, -0.8, 0.8, '#b17d55');
  for (const x of [-1.05, 0.65])
    line(
      [
        [x, 0.95, 0.81],
        [x, 1.75, 0.81],
      ],
      M,
    );
  ball([-1.15, 2.15, 0.1], 0.72, POLE);
  ball([0.75, 2.1, 0.1], 0.68, '#d8c39a');
  ball([-0.2, 2.7, 0.1], 0.7, '#e2cfa8');
  line(
    [
      [-0.5, 3.2, 0.7],
      [-0.15, 3.05, 0.8],
      [0.2, 3.25, 0.7],
    ],
    M,
    RED,
  );
  wheel(-0.2, 0.95, 1.1, 1.05, 8, '#8a5a38', RED);
}
/** A mill by running water, for what is missing where there is none */
function brook() {
  ground();
  poly(
    [
      [-0.5, 0.02, -1.8],
      [0.3, 0.02, -1.8],
      [0.9, 0.02, -0.4],
      [0.6, 0.02, 0.6],
      [1.1, 0.02, 1.8],
      [-0.4, 0.02, 1.8],
      [-0.7, 0.02, 0.6],
      [-0.3, 0.02, -0.4],
    ],
    WATER,
    M,
  );
  bush(-1.3, -1.1, 0.5);
  fir(1.4, -1.2, 0.4);
}

/** Rows of scales that lie over each other, on a string with leaves */
function hops() {
  const G = '#b7c665';
  rod(
    [
      [0, 4.3, 0],
      [0, 3.2, 0],
    ],
    '#7d9a4e',
    5,
  );
  for (const e of [-1, 1])
    poly(
      [
        [0, 3.7, 0],
        [e * 0.6, 4.3, 0],
        [e * 1.5, 4.35, 0],
        [e * 1.25, 3.7, 0],
        [e * 1.6, 3.2, 0],
        [e * 0.7, 3.2, 0],
      ],
      e < 0 ? '#8fb055' : '#7d9a4e',
      M,
    );
  const scale = (x: number, y: number, k: number, c: string) =>
    poly(
      [
        [x - 0.5 * k, y + 0.5, 0],
        [x + 0.5 * k, y + 0.5, 0],
        [x + 0.46 * k, y - 0.1, 0],
        [x, y - 0.55, 0],
        [x - 0.46 * k, y - 0.1, 0],
      ],
      c,
      M,
    );
  scale(0, 0.25, 0.9, dark(G, 0.12));
  for (const [y, n, k] of [
    [0.75, 2, 1],
    [1.35, 3, 1],
    [1.95, 3, 1.05],
    [2.55, 2, 1.1],
    [3, 1, 1.3],
  ] as const)
    for (let i = 0; i < n; i++) scale((i - (n - 1) / 2) * 0.82, y, k, (i + n) % 2 ? light(G, 0.25) : G);
}
/** A square kiln with a white cap, and the long house beside it */
function malthouse() {
  gabled(-2.3, 0.4, -1.4, 0.6, 1.5, 2.7, '#e2c98f', '#5f7f9e');
  door(front(0.6), -0.95, 0.34, 1, RED);
  box(0.2, 1.9, 0, 1.9, -1, 0.9, '#d9bf84');
  peak(1.05, -0.05, 1, 1.9, 3.6, '#5f7f9e');
  box(0.8, 1.3, 3.2, 3.75, -0.3, 0.2, CREAM, M);
  peak(1.05, -0.05, 0.36, 3.75, 4.15, '#5f7f9e', M);
  rect(front(0.9), 0.75, 0, 1.35, 0.8, INK);
  flame(1.05, 0.05, 1, 0.45);
}
/** Straw wound round and round, and somebody on the way home to it */
function apiary() {
  box(-1.7, 1.7, 0, 0.3, -1.2, 1.2, WOOD);
  turned(
    0,
    0,
    [
      [1.35, 0.3],
      [1.42, 0.9],
      [1.25, 1.7],
      [0.85, 2.4],
      [0.3, 2.8],
    ],
    '#e6bb5c',
    '#e6bb5c',
  );
  for (const [y, r] of [
    [0.8, 1.42],
    [1.3, 1.36],
    [1.8, 1.2],
    [2.25, 0.95],
  ] as const)
    line(
      ring(0, y, 0, r)
        .slice(0, 15)
        .concat(ring(0, y, 0, r).slice(27))
        .slice(0, 15),
      S,
    );
  plate(0.05, 0.75, 1.45, 0.3, INK, 0);
  // the bee
  const [x, y, z] = [1.75, 2.75, 1];
  for (const e of [-0.15, 0.25]) ball([x + e, y + 0.42, z], 0.28, '#f4f7f4', S, 1.2);
  ball([x, y, z], 0.42, GOLD, M, 0.75);
  for (const e of [-0.1, 0.14])
    line(
      [
        [x + e, y + 0.28, z + 0.3],
        [x + e, y - 0.28, z + 0.3],
      ],
      3.4,
    );
}
function vineyard() {
  const C = ['#7d4f86', '#6d4478', '#8f6099'];
  rod(
    [
      [0, 3.2, 0],
      [0.15, 4.1, 0],
    ],
    WOOD,
    6,
  );
  poly(
    [
      [0.1, 3.5, -0.1],
      [0.5, 4.4, -0.1],
      [1.1, 4, -0.1],
      [1.9, 4.2, -0.1],
      [1.7, 3.5, -0.1],
      [2, 2.9, -0.1],
      [1.2, 2.9, -0.1],
    ],
    '#7f9a4c',
    M,
  );
  for (const [y, n] of [
    [0.35, 1],
    [0.95, 2],
    [1.55, 3],
    [2.15, 4],
    [2.75, 3],
  ] as const)
    for (let i = 0; i < n; i++) ball([(i - (n - 1) / 2) * 0.72, y, (i % 2) * 0.1], 0.45, C[(i + n) % 3]!, M);
}
/** A bottle, and a glass of it */
function winery() {
  turned(
    -0.7,
    0,
    [
      [0.62, 0],
      [0.62, 2.1],
      [0.24, 2.8],
      [0.24, 3.7],
    ],
    '#5f7a4c',
    '#b98a5c',
  );
  poly(
    [
      [-1.22, 0.55, 0.62],
      [-0.18, 0.55, 0.62],
      [-0.18, 1.6, 0.62],
      [-1.22, 1.6, 0.62],
    ],
    CREAM,
    M,
  );
  ball([-0.7, 1.08, 0.64], 0.22, '#8c3f52', 0);
  turned(
    1.05,
    0.4,
    [
      [0.5, 0],
      [0.09, 0.12],
      [0.09, 0.95],
      [0.6, 1.35],
      [0.62, 1.9],
    ],
    '#8c3f52',
    '#a5556a',
    M,
  );
  turned(
    1.05,
    0.4,
    [
      [0.62, 1.9],
      [0.5, 2.4],
    ],
    '#eef2ea',
    '#f8f8f0',
    M,
  );
}
/** A whole cheese with a piece cut out of it */
function creamery() {
  const Y = '#edc55c',
    R = 1.9,
    p = (a: number, y: number): At => [Math.cos(a) * R, y, Math.sin(a) * R],
    from = 1.75,
    to = 0.45 + TAU,
    top = Array.from({ length: 31 }, (_, i) => p(from + ((to - from) * i) / 30, 1.5));
  turned(
    0,
    0,
    [
      [R, 0],
      [R, 1.5],
    ],
    Y,
    light(Y),
  );
  // the notch: what is seen of the inside, and the plate below it
  poly(
    [
      [0, 1.5, 0],
      ...Array.from({ length: 9 }, (_, i) => p(0.45 + (1.3 * i) / 8, 1.5)),
      ...Array.from({ length: 9 }, (_, i) => p(1.75 - (1.3 * i) / 8, 0)),
    ],
    CREAM,
    0,
  );
  poly([[0, 1.5, 0], p(1.75, 1.5), p(1.75, 0), [0, 0, 0]], light(Y, 0.6), M);
  poly([[0, 1.5, 0], p(0.45, 1.5), p(0.45, 0), [0, 0, 0]], light(Y, 0.45), M);
  poly([[0, 1.5, 0], ...top], light(Y), M);
  for (const [k, y, r] of [
    [0.35, 0.95, 0.17],
    [0.7, 0.5, 0.2],
    [0.75, 1.1, 0.12],
  ] as const)
    ball([Math.cos(0.45) * R * k, y, Math.sin(0.45) * R * k], r, dark(Y, 0.2), S);
}
/** A step dug into orange ground, with a spade in it */
function claypit() {
  const C = '#cf8448';
  box(-1.9, 1.9, 0, 0.5, -1.7, 1.7, C);
  box(-1.9, 1.9, 0.5, 1.5, -1.7, -0.3, C);
  poly(
    [
      [-1.9, 1.5, -0.3],
      [1.9, 1.5, -0.3],
      [1.9, 1.5, -1.7],
      [-1.9, 1.5, -1.7],
    ],
    '#8fae58',
  );
  for (const [x, z, r] of [
    [-1.2, 0.8, 0.5],
    [-0.5, 1.1, 0.38],
    [-0.8, 0.9, 0.42],
  ] as const)
    ball([x, 0.75, z], r, light(C, 0.15), M, 0.8);
  rod(
    [
      [0.75, 1.2, 0.9],
      [1.25, 3.5, 0.3],
    ],
    POLE,
    6,
  );
  rod(
    [
      [0.95, 3.6, 0.3],
      [1.6, 3.4, 0.3],
    ],
    POLE,
    6,
  );
  hull(
    [
      [0.3, 1.25, 0.9],
      [1.05, 1.1, 0.9],
      [0.85, 0.35, 1.05],
      [0.3, 0.5, 1.05],
    ],
    IRON,
    M,
  );
}
/** Staves that still spread like petals over the only hoop so far */
function cooper() {
  const n = 9;
  turned(
    0,
    0,
    [
      [0.95, 0],
      [1.05, 1],
    ],
    '#a5703f',
    INK,
  );
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n - 0.5) * 3,
      e = 0.155,
      q = 1.62;
    poly(
      [
        on(0, 0, 0.98, a - e, 0),
        on(0, 0, 0.98, a + e, 0),
        on(0, 0, 1.1, a + e, 1.2),
        on(0, 0, q, a + e * 0.9, 2.7),
        on(0, 0, q, a - e * 0.9, 2.7),
        on(0, 0, 1.1, a - e, 1.2),
      ],
      i % 2 ? '#b98351' : '#cc9a66',
      M,
    );
  }
  for (const y of [0.35, 1]) line(ring(0, y, 0, 1.08).slice(0, 15), 7);
  for (const y of [0.35, 1]) line(ring(0, y, 0, 1.08).slice(0, 15), 4, IRON);
  // and a mallet
  rod(
    [
      [1.6, 0.2, 1.3],
      [2.5, 1.6, 1.3],
    ],
    POLE,
    5,
  );
  hull(
    [
      [2.05, 1.7, 1.3],
      [2.75, 1.25, 1.3],
      [3, 1.7, 1.3],
      [2.3, 2.15, 1.3],
    ],
    WOOD,
    M,
  );
}
/** Halfway through a log */
function sawmill() {
  const at = (r: number, a: number): At => [0.35 + Math.cos(a) * r, 1.5 + Math.sin(a) * r, 0];
  poly(
    Array.from({ length: 56 }, (_, i) => at(i % 4 < 1 ? 1.95 : 1.62, -(i / 56) * TAU)),
    '#c3cbd0',
    M,
  );
  plate(0.35, 1.5, 0.02, 0.5, RED, M);
  plate(0.35, 1.5, 0.03, 0.14, INK, 0);
  log([0, 0.55, 0.75], 0.62, 2.1, 'x', '#a5764a', '#e6c793');
  for (const x of [-1.5, -0.9]) ball([x, 0.1, 1.6], 0.24, '#ecd29a', M);
}
/** A clock in a tower between two gables */
function townhall() {
  const B = '#b8665a';
  gabled(-2.3, 2.3, -1.4, 0, 1.7, 2.7, B, SLATE);
  for (const u of [-1.6, 1.6]) rect(front(0), u - 0.28, 0.55, u + 0.28, 1.35, LIT);
  box(-0.85, 0.85, 0, 3.5, -0.9, 0.6, B);
  box(-0.98, 0.98, 3.4, 3.6, -1.03, 0.73, CREAM, M);
  peak(0, -0.15, 0.95, 3.6, 5.5, COPPER);
  plate(0, 2.65, 0.62, 0.62, CREAM, M);
  line(
    [
      [0, 3.05, 0.65],
      [0, 2.65, 0.65],
      [0.3, 2.5, 0.65],
    ],
    3,
  );
  door(front(0.62), 0, 0.36, 1.25, '#5f7a6a');
  ball([0, 5.55, -0.15], 0.17, GOLD, M);
}
/** A letter, sealed with red */
function post() {
  const z = 0;
  poly(
    [
      [-2.1, 0, z],
      [2.1, 0, z],
      [2.1, 2.9, z],
      [-2.1, 2.9, z],
    ],
    '#f6ecd2',
  );
  for (const e of [-1, 1])
    line(
      [
        [e * 2.1, 0, z],
        [e * 0.5, 1.45, z],
      ],
      M,
    );
  poly(
    [
      [-2.1, 2.9, z],
      [2.1, 2.9, z],
      [0, 1.15, z],
    ],
    '#e8d5a8',
  );
  ball([0, 1.3, 0.05], 0.48, RED, M);
  plate(0, 1.3, 0.5, 0.2, light(RED), S);
}
/** What it is there for, and what puts it out */
function firehouse() {
  flame(-0.75, 0.9, -0.6, 1.7);
  turned(
    0.85,
    0.6,
    [
      [0.72, 0],
      [1.02, 1.5],
    ],
    '#c8503f',
    WATER,
  );
  line(ring(0.85, 0.45, 0.6, 0.82).slice(0, 15), M, GOLD);
  const arch = Array.from({ length: 13 }, (_, i): At => [
    0.85 - Math.cos((i / 12) * Math.PI) * 1,
    1.5 + Math.sin((i / 12) * Math.PI) * 1.05,
    0.6,
  ]);
  line(arch, 6);
  line(arch, 3, POLE);
  for (const [x, y] of [
    [-0.45, 0.6],
    [-0.15, 1.25],
  ] as const)
    ball([x, y, 1], 0.17, WATER, S, 1.3);
}
/** A shirt on a line over a tub of suds */
function washhouse() {
  for (const x of [-2, 2])
    rod(
      [
        [x, 0, -0.4],
        [x, 3.9, -0.4],
      ],
      WOOD,
      5,
    );
  line(
    [
      [-2, 3.75, -0.4],
      [0, 3.6, -0.4],
      [2, 3.75, -0.4],
    ],
    S,
  );
  poly(
    [
      [-0.6, 3.6, -0.3],
      [-0.25, 3.35, -0.3],
      [0.25, 3.35, -0.3],
      [0.6, 3.6, -0.3],
      [1.55, 3, -0.3],
      [1.2, 2.4, -0.3],
      [0.75, 2.65, -0.3],
      [0.75, 1.3, -0.3],
      [-0.75, 1.3, -0.3],
      [-0.75, 2.65, -0.3],
      [-1.2, 2.4, -0.3],
      [-1.55, 3, -0.3],
    ],
    '#fbf6ea',
  );
  turned(
    0,
    0.7,
    [
      [1.05, 0],
      [1.25, 0.95],
    ],
    '#b17d55',
    WATER,
  );
  line(ring(0, 0.45, 0.7, 1.16).slice(0, 15), M, IRON);
  for (const [x, y, r] of [
    [-0.75, 1.1, 0.34],
    [-0.2, 1.2, 0.42],
    [0.45, 1.1, 0.36],
    [0.95, 1.05, 0.24],
  ] as const)
    ball([x, y, 0.9], r, '#f4fafa', M);
}

/** A wheel on a signpost, and a bench under a roof behind it */
function stop() {
  for (const x of [-2.1, 0.7])
    rod(
      [
        [x, 0, -0.6],
        [x, 2.5, -0.6],
      ],
      WOOD,
      5,
    );
  poly(
    [
      [-2.1, 0.7, -0.62],
      [0.7, 0.7, -0.62],
      [0.7, 1.9, -0.62],
      [-2.1, 1.9, -0.62],
    ],
    BLUE,
  );
  box(-1.9, 0.5, 0.66, 0.84, -0.55, -0.05, '#b17d55', M);
  for (const x of [-1.6, 0.2]) box(x - 0.1, x + 0.1, 0, 0.66, -0.5, -0.1, '#8f6038', M);
  poly(
    [
      [-2.6, 2.4, 0.2],
      [1.2, 2.4, 0.2],
      [0.85, 3.25, -0.7],
      [-2.25, 3.25, -0.7],
    ],
    RED,
  );
  rod(
    [
      [1.7, 0, 0.7],
      [1.7, 3, 0.7],
    ],
    '#6e4f35',
    6,
  );
  ball([1.7, 3.05, 0.75], 1.02, GOLD, M);
  ball([1.7, 3.05, 0.95], 0.72, CREAM, M);
  for (let i = 0; i < 3; i++) {
    const [c, s] = [Math.cos((i * Math.PI) / 3) * 0.7, Math.sin((i * Math.PI) / 3) * 0.7];
    line(
      [
        [1.7 - c, 3.05 - s, 1.7],
        [1.7 + c, 3.05 + s, 1.7],
      ],
      M,
    );
  }
  ball([1.7, 3.05, 1.75], 0.2, RED, S);
}

export const PLACES = {
  ...MADE,
  stop: picture(stop, 12, 12),
  carousel: picture(carousel, 20, 16),
  fountain: picture(fountain, 20, 24),
  pavilion: picture(pavilion, 20, 16),
  skittles: picture(skittles, 20, 18),
  balloon: picture(balloon, 20, 8),
  maze: picture(maze, 32, 46),
  bath: picture(bath, 10, 26),
  windmill: picture(windmill, 14, 8),
  watermill: picture(watermill, 24, 16),
  storehouse: picture(storehouse, 28, 12),
  hunter: picture(hunter, 0, 0),
  brewery: picture(brewery, 14, 16),
  market: picture(market, 18, 16),
  herbs: picture(herbs, 0, 10),
  doctor: picture(doctor, 0, 14),
  hospital: picture(hospital, 24, 20),
  mine: picture(mine, 10, 10),
  charcoal: picture(charcoal, 16, 16),
  smelter: picture(smelter, 14, 12),
  school: picture(school, 28, 14),
  library: picture(library, 22, 24),
  barracks: picture(barracks, 0, 0),
  lookout: picture(lookout, 28, 12),
  harbour: picture(harbour, 24, 14),
  boatyard: picture(boatyard, 22, 16),
  cartwright: picture(cartwright, 14, 8),
  carter: picture(carter, 22, 14),
  brook: picture(brook, 40, 42),
  hops: picture(hops, 0, 0),
  malthouse: picture(malthouse, 22, 14),
  apiary: picture(apiary, 0, 14),
  vineyard: picture(vineyard, 0, 0),
  winery: picture(winery, 0, 12),
  creamery: picture(creamery, 0, 34),
  claypit: picture(claypit, 26, 24),
  cooper: picture(cooper, 0, 20),
  sawmill: picture(sawmill, 16, 12),
  townhall: picture(townhall, 14, 8),
  post: picture(post, 0, 0),
  firehouse: picture(firehouse, 0, 14),
  washhouse: picture(washhouse, 0, 14),
};
