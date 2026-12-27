import {
  M,
  O,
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
  through,
  turned,
  type At,
} from './draw';

/** Everything that can be built, as it stands in the landscape */
const RED = '#c4604a',
  GOLD = '#e8b550',
  LIT = '#f6cf72',
  BLUE = '#6f98ab',
  WATER = '#6fa9b8',
  GRASS = '#86a34b',
  LEAF = '#6f9440',
  PINE = '#557f4a',
  STONE = '#c9bda4',
  CREAM = '#f3e8d0',
  WOOD = '#8a5a38',
  POLE = '#cdb68e',
  SOIL = '#94694a',
  IRON = '#7f8990',
  FIRE = '#e8954a';

type Wall = (u: number, v: number) => At;
export const rect = (s: Wall, u0: number, v0: number, u1: number, v1: number, c: string, ink = S) =>
    poly([s(u0, v0), s(u1, v0), s(u1, v1), s(u0, v1)], c, ink),
  front =
    (z: number): Wall =>
    (u, v) => [u, v, z],
  /** seen from the right, u runs from the near corner and back */
  right =
    (x: number): Wall =>
    (u, v) => [x, v, -u],
  door = (s: Wall, u: number, w: number, h: number, c: string, v = 0) =>
    poly(
      [
        s(u - w, v),
        s(u - w, v + h * 0.72),
        s(u - w * 0.6, v + h * 0.94),
        s(u, v + h),
        s(u + w * 0.6, v + h * 0.94),
      ].concat([s(u + w, v + h * 0.72), s(u + w, v)]),
      c,
      M,
    ),
  pane = (s: Wall, u: number, v: number, w: number, h: number, c = LIT) => {
    rect(s, u - w, v, u + w, v + h, c, M);
    line([s(u, v), s(u, v + h)]);
    line([s(u - w, v + h / 2), s(u + w, v + h / 2)]);
  },
  flag = (x: number, y: number, z: number, c = RED) => {
    line(
      [
        [x, y, z],
        [x, y + 0.85, z],
      ],
      M,
    );
    poly(
      [
        [x, y + 0.85, z],
        [x + 0.9, y + 0.6, z],
        [x, y + 0.32, z],
      ],
      c,
      M,
    );
  };

/** A cottage in one of the styles */
type Style = 0 | 1 | 2;
const cottage = (k: Style) => () => {
  const X = 1.75,
    Z = 1.35,
    H = 2.05,
    R = 3.75,
    F = front(Z),
    G = right(X),
    wall = [CREAM, STONE, '#a5694a'][k]!,
    tiles = [
      [RED, '#d07a5e', '#b9543f', '#cb6c53'],
      ['#8b93a0', '#9aa2ac', '#7e8794', '#939aa6'],
      ['#7c9a45', '#86a34b', '#7c9a45', '#8dab52'],
    ][k]!,
    shade = dark(wall, 0.26);
  box(-1.2, -0.55, 2.6, 4.35, -0.75, -0.15, k === 1 ? '#b7a98f' : STONE);
  rect(F, -X, 0, X, H, wall, O);
  poly([G(-Z, 0), G(Z, 0), G(Z, H), G(0, R - 0.15), G(-Z, H)], shade);
  if (k === 0) {
    rect(F, -X, 0, X, 0.45, STONE);
    rect(G, -Z, 0, Z, 0.45, dark(STONE));
    for (const u of [-1.66, 0.1, 1.66]) rect(F, u - 0.09, 0.45, u + 0.09, H, WOOD);
    for (const u of [-1.26, 1.26]) rect(G, u - 0.09, 0.45, u + 0.09, H, dark(WOOD));
    rect(G, -Z, H - 0.1, Z, H + 0.1, dark(WOOD));
  } else if (k === 1) {
    for (const [u, v] of [
      [-1.7, 0.25],
      [-1.7, 1.2],
      [0, 0.6],
      [1.35, 0.15],
      [0.05, 1.45],
    ] as const)
      rect(F, u, v, u + 0.42, v + 0.26, light(STONE));
    for (const [u, v] of [
      [-1.2, 0.3],
      [0.7, 0.15],
      [0.75, 1.2],
      [-0.25, 2.3],
    ] as const)
      rect(G, u, v, u + 0.4, v + 0.26, dark(STONE, 0.12));
  } else
    for (const v of [0.42, 0.84, 1.26, 1.68]) {
      line([F(-X, v), F(X, v)]);
      line([G(-Z, v), G(Z, v)]);
    }
  door(F, -0.8, 0.42, 1.5, k === 2 ? '#d9b36a' : '#4f7a78');
  pane(F, 0.9, 0.75, 0.42, 0.75);
  pane(G, 0, 0.75, 0.42, 0.8, '#e9b355');
  const [x0, x1, y, ze] = [-X - 0.25, X + 0.35, 1.72, Z + 0.4],
    T: Wall = (u, v) => [x0 + (x1 - x0) * u, y + (R - y) * v, ze * (1 - v)];
  poly(
    [
      [X, R, 0],
      [x1, R, 0],
      [x1, y, -ze],
      [X, y, -ze],
    ],
    '#54382a',
    M,
  );
  poly([T(1, 0), T(1, 1), [x1, y, -ze], [x1, y - 0.2, -ze], [x1, R - 0.27, 0], [x1, y - 0.2, ze]], WOOD, M);
  poly([T(0, 0), T(1, 0), [x1, y - 0.2, ze], [x0, y - 0.2, ze]], k === 2 ? SOIL : dark(tiles[2]!, 0.4), M);
  const rows = k === 2 ? 0 : 4;
  for (let i = 0; i < rows; i++) {
    const e = i % 2 ? [0, 0.12, 0.37, 0.62, 0.87, 1] : [0, 0.25, 0.5, 0.75, 1];
    e.slice(1).forEach((to, n) => rect(T, e[n]!, i / 4, to, (i + 1) / 4, tiles[(i * 3 + n * 2 + ((n * i) % 3)) % 4]!));
  }
  rect(T, 0, 0, 1, 1, rows ? 'none' : tiles[0]!, O);
  if (!rows)
    for (const [u, v] of [
      [0.12, 0.2],
      [0.42, 0.12],
      [0.75, 0.25],
      [0.25, 0.6],
      [0.58, 0.52],
      [0.85, 0.7],
    ] as const) {
      const [a, b, c] = T(u, v);
      line(
        [
          [a - 0.12, b + 0.22, c],
          [a, b, c],
          [a + 0.14, b + 0.24, c],
        ],
        M,
        '#4f6d2c',
      );
    }
};
/** A long house with its gable to us */
export function gabled(
  x: number,
  x1: number,
  z0: number,
  z1: number,
  h: number,
  top: number,
  wall: string,
  roof: string,
) {
  const w = (x1 - x) / 2,
    m = x + w,
    e = 0.28;
  poly(
    [
      [x1, 0, z1],
      [x1, 0, z0],
      [x1, h, z0],
      [x1, h, z1],
    ],
    dark(wall),
  );
  poly(
    [
      [x, 0, z1],
      [x1, 0, z1],
      [x1, h, z1],
      [m, top, z1],
      [x, h, z1],
    ],
    wall,
  );
  const down = ((top - h) / w) * e;
  poly(
    [
      [x1 + e, h - down, z1 + e],
      [x1 + e, h - down, z0 - e],
      [m, top + 0.12, z0 - e],
      [m, top + 0.12, z1 + e],
    ],
    roof,
  );
  poly(
    [
      [x - e, h - down, z1 + e],
      [m, top + 0.12, z1 + e],
      [m, top - 0.2, z1 + e],
      [x - e + 0.2, h - down - 0.12, z1 + e],
    ],
    light(roof),
    M,
  );
  poly(
    [
      [x1 + e, h - down, z1 + e],
      [m, top + 0.12, z1 + e],
      [m, top - 0.2, z1 + e],
      [x1 + e - 0.2, h - down - 0.12, z1 + e],
    ],
    light(roof),
    M,
  );
}

const barn = (k: Style) => () => {
  const [X, Z, H] = [1.6, 1.9, 1.65],
    c = ['#b8573f', STONE, LOG][k]!,
    F = front(Z);
  poly(
    [
      [X, 0, Z],
      [X, 0, -Z],
      [X, H, -Z],
      [X, H, Z],
    ],
    dark(c),
  );
  if (k === 0)
    for (const z of [1, 0, -1])
      line([
        [X, 0, z],
        [X, H, z],
      ]);
  poly([F(-X, 0), F(X, 0), F(X, H), F(1.15, 2.75), F(0, 3.4), F(-1.15, 2.75), F(-X, H)], c);
  if (k === 1)
    stones(F, [
      [-1.45, 0.3],
      [-1.35, 1.35],
      [0.95, 0.5],
      [0.85, 1.55],
      [-0.95, 2.05],
    ]);
  if (k === 2)
    for (const v of [0.4, 0.8, 1.2, 1.6]) {
      line([F(-X, v), F(X, v)]);
      line([
        [X, v, Z],
        [X, v, -Z],
      ]);
    }
  const rim: [number, number][] = [
    [X + 0.28, H - 0.25],
    [1.3, 2.88],
    [0, 3.65],
    [-1.3, 2.88],
    [-X - 0.28, H - 0.25],
  ];
  [0, 1].forEach((i) => {
    const [a, b] = [rim[i]!, rim[i + 1]!],
      half = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
    poly(
      [
        [...a, Z + 0.3],
        [...a, -Z - 0.25],
        [...b, -Z - 0.25],
        [...b, Z + 0.3],
      ],
      [
        ['#8f8272', '#b3a68e'],
        ['#7e8794', '#9aa2ac'],
        ['#7c9a45', '#8dab52'],
      ][k]![i]!,
    );
    line([
      [...half, Z + 0.3],
      [...half, -Z - 0.25],
    ]);
  });
  poly(
    [...rim.map((q): At => [...q, Z + 0.3]), ...rim.map(([x, y]): At => [x * 0.86, y - 0.27, Z + 0.3]).reverse()],
    CREAM,
  );
  rect(F, -0.8, 0, 0.8, 1.4, CREAM, M);
  line([F(-0.8, 0), F(0.8, 1.4)], M);
  line([F(0.8, 0), F(-0.8, 1.4)], M);
  rect(F, -0.36, 1.95, 0.36, 2.55, '#4b3226', M);
};

/** Around a tower, `a` from the middle of what we see */
const patch = (r: number, a: number, y: number, c: string, w = 0.42, h = 0.28) =>
  poly(
    [
      on(0, 0, r, a, y),
      on(0, 0, r, a + w / 2, y),
      on(0, 0, r, a + w, y),
      on(0, 0, r, a + w, y + h),
      on(0, 0, r, a + w / 2, y + h),
      on(0, 0, r, a, y + h),
    ],
    c,
    S,
  );
function roundTower() {
  turned(
    0,
    0,
    [
      [1.45, 0],
      [1.32, 2.5],
    ],
    STONE,
  );
  patch(1.4, -1.25, 0.6, light(STONE));
  patch(1.4, -1.05, 1.75, light(STONE));
  patch(1.4, 0.85, 1.15, dark(STONE, 0.15));
  patch(1.4, 0.55, 1.95, dark(STONE, 0.15));
  const on1 = (a: number, y: number) => on(0, 0, 1.43, a, y);
  poly(
    [
      on1(-0.5, 0),
      on1(-0.5, 0.85),
      on1(-0.35, 1.12),
      on1(-0.2, 1.2),
      on1(-0.05, 1.12),
      on1(0.1, 0.85),
      on1(0.1, 0),
      on1(-0.2, 0),
    ],
    WOOD,
    M,
  );
  poly([on1(-0.38, 1.5), on1(-0.02, 1.5), on1(-0.02, 2), on1(-0.2, 2.2), on1(-0.38, 2)], LIT, M);
  turned(
    0,
    0,
    [
      [1.62, 2.5],
      [1.62, 3.15],
    ],
    light(STONE, 0.15),
  );
  for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) line([on(0, 0, 1.62, a, 2.82), on(0, 0, 1.62, a, 3.15)]);
  cone(0, 0, 1.95, 3.1, 5.1, BLUE);
  flag(0, 5.1, 0);
}
/** Teeth along the top of a wall, from the back */
function teeth(x0: number, x1: number, y: number, z0: number, z1: number, c: string) {
  const n = Math.max(2, Math.round((x1 - x0) / 0.85)),
    w = 0.44;
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0 - w) * i) / (n - 1);
    box(x, x + w, y, y + 0.45, z0, z1, c, M);
  }
}
/** Stones that stand out from the others in a wall */
const stones = (s: Wall, list: readonly (readonly [u: number, v: number])[], c = light(STONE)) => {
  for (const [u, v] of list) rect(s, u, v, u + 0.45, v + 0.28, c);
};
/** A gate comes by itself where a path goes through, so there is none here */
function castleWall() {
  const [X, Z, H] = [2.3, 0.6, 1.9];
  box(-X, X, 0, H, -Z, Z, STONE);
  teeth(-X, X, H, -Z, -Z + 0.3, STONE);
  teeth(-X, X, H, Z - 0.3, Z, STONE);
  stones(front(Z), [
    [-2, 0.35],
    [-1.35, 1.25],
    [-0.5, 0.65],
    [0.35, 1.3],
    [0.75, 0.25],
    [1.5, 0.95],
  ]);
}
function palisade() {
  for (const y of [0.7, 1.75])
    rod(
      [
        [-2.1, y, -0.35],
        [2.1, y, -0.35],
      ],
      WOOD,
      4,
    );
  for (let i = 0; i < 5; i++) {
    const x = -1.8 + i * 0.9,
      c = i % 2 ? '#a9794f' : '#b98a5e';
    turned(
      x,
      0,
      [
        [0.42, 0],
        [0.42, 2.3 + (i % 2) * 0.2],
      ],
      c,
    );
    cone(x, 0, 0.42, 2.3 + (i % 2) * 0.2, 3.1 + (i % 2) * 0.2, light(c));
  }
}
function keep() {
  const [X, H] = [1.35, 3.1];
  box(-X, X, 0, H, -X, X, STONE);
  box(-X - 0.2, X + 0.2, H, H + 0.4, -X - 0.2, X + 0.2, light(STONE, 0.15));
  const e = X + 0.2;
  teeth(-e, e, H + 0.4, -e, -e + 0.3, STONE);
  for (const z of [-0.15, 0.75]) box(e - 0.3, e, H + 0.4, H + 0.85, z - 0.22, z + 0.22, STONE, M);
  teeth(-e, e, H + 0.4, e - 0.3, e, STONE);
  const F = front(X),
    G = right(X);
  door(F, 0, 0.45, 1.3, WOOD);
  door(F, -0.55, 0.2, 0.7, LIT, 1.85);
  door(F, 0.55, 0.2, 0.7, LIT, 1.85);
  door(G, 0, 0.22, 0.75, '#e9b355', 1.7);
  for (const [u, v] of [
    [-1.2, 0.5],
    [0.75, 0.9],
    [-1.2, 1.35],
  ] as const)
    rect(F, u, v, u + 0.4, v + 0.25, light(STONE));
}
const PINEWOOD = '#b98a5e',
  LOG = '#a9794f';
/** A square house of logs, with a storey of upright boards on top that reaches out over it */
function blockhouse(X: number, h: number, wide: number, high: number) {
  const [F, G] = [front(X), right(X)];
  box(-X, X, 0, h, -X, X, LOG);
  for (let v = 0.42; v < h - 0.1; v += 0.42) {
    line([F(-X, v), F(X, v)]);
    line([G(-X, v), G(X, v)]);
  }
  door(F, 0, 0.42, 1.25, '#5c4a3a');
  box(-wide, wide, h, h + high, -wide, wide, PINEWOOD);
  const n = Math.round(wide * 3.4),
    [F2, G2] = [front(wide), right(wide)];
  for (let i = 1; i < n; i++) {
    const u = -wide + (2 * wide * i) / n;
    line([F2(u, h), F2(u, h + high)]);
    line([G2(u, h), G2(u, h + high)]);
  }
}
/** Tall and narrow, with roof above roof */
function woodTower() {
  blockhouse(1.05, 1.7, 1.15, 1.2);
  pane(front(1.15), 0, 2.05, 0.28, 0.5);
  peak(0, 0, 1.6, 2.9, 4.1, GRASS);
  box(-0.55, 0.55, 3.5, 4.3, -0.55, 0.55, PINEWOOD, M);
  peak(0, 0, 0.95, 4.3, 5.9, GRASS);
  flag(0, 5.9, 0);
}
/** Broad, with a gallery to look out from */
function woodKeep() {
  blockhouse(1.45, 1.9, 1.85, 1.1);
  for (const u of [-1, 0, 1]) rect(front(1.85), u - 0.2, 2.3, u + 0.2, 2.7, LIT, M);
  for (const u of [-0.7, 0.7]) rect(right(1.85), u - 0.2, 2.3, u + 0.2, 2.7, '#e9b355', M);
  peak(0, 0, 2.2, 3, 4.5, GRASS);
  flag(0, 4.5, 0);
}
/** Pointed logs along the top of a wall, from the back */
function points(x0: number, x1: number, y: number, z: number) {
  const n = Math.round((x1 - x0) / 0.5),
    w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * w,
      c = i % 2 ? LOG : PINEWOOD;
    poly(
      [
        [x, y, z],
        [x + w, y, z],
        [x + w, y + 0.45, z],
        [x + w / 2, y + 0.75, z],
        [x, y + 0.45, z],
      ],
      c,
      M,
    );
  }
}
/** A plain box with a flat roof, to build a castle of */
const boxed = (X: number, Z: number, H: number, wood: boolean, tower: boolean) => () => {
  const [F, G] = [front(Z), right(X)];
  box(-X, X, 0, H, -Z, Z, wood ? LOG : STONE);
  if (wood) {
    for (let v = 0.45; v < H - 0.1; v += 0.45) {
      line([F(-X, v), F(X, v)]);
      line([G(-Z, v), G(Z, v)]);
    }
    points(-X, X, H, Z);
  } else {
    const e = 0.14;
    box(-X - e, X + e, H, H + 0.3, -Z - e, Z + e, light(STONE, 0.15));
    teeth(-X - e, X + e, H + 0.3, -Z - e, -Z + 0.2, STONE);
    for (let z = -Z + 0.7; z < Z - 0.5; z += 0.85) box(X - 0.16, X + e, H + 0.3, H + 0.75, z, z + 0.44, STONE, M);
    teeth(-X - e, X + e, H + 0.3, Z - 0.2, Z + e, STONE);
    stones(
      F,
      tower
        ? [
            [-X + 0.12, 0.6],
            [X - 0.6, 1.5],
            [-X + 0.12, H - 0.8],
          ]
        : [
            [-X + 0.2, 0.35],
            [X - 0.75, 0.9],
            [-X + 0.2, H - 0.6],
          ],
    );
  }
  door(F, 0, tower ? 0.36 : 0.48, tower ? 1.05 : 1.2, wood ? '#5c4a3a' : WOOD);
  if (tower) {
    for (const v of [1.7, 2.8]) door(F, 0, 0.19, 0.65, LIT, v);
    flag(X * 0.6, H + 0.3, 0);
  } else for (const u of [-1.25, 1.25]) door(F, u, 0.2, 0.7, LIT, 0.95);
};
/** Something round under a dome */
const domed = (wood: boolean) => () => {
  const c = wood ? LOG : STONE,
    on1 = (a: number, y: number) => on(0, 0, 1.6, a, y);
  turned(
    0,
    0,
    [
      [1.6, 0],
      [1.6, 1.9],
    ],
    c,
  );
  for (const a of [-0.75, 0.55])
    poly([on1(a, 0.7), on1(a + 0.3, 0.7), on1(a + 0.3, 1.3), on1(a + 0.15, 1.5), on1(a, 1.3)], LIT, M);
  poly([on1(-0.3, 0), on1(0.1, 0), on1(0.1, 0.85), on1(-0.1, 1.1), on1(-0.3, 0.85)], WOOD, M);
  turned(
    0,
    0,
    [
      [1.8, 1.9],
      [1.8, 2.25],
    ],
    light(c, 0.15),
  );
  turned(
    0,
    0,
    [
      [1.6, 2.25],
      [1.5, 2.75],
      [1.2, 3.25],
      [0.75, 3.6],
      [0.2, 3.8],
    ],
    wood ? GRASS : BLUE,
  );
  turned(
    0,
    0,
    [
      [0.18, 3.75],
      [0.18, 4.2],
    ],
    '#e0a040',
  );
};
/** Long and tall, with a row of high windows under a steep roof */
const greatHall = (wood: boolean) => () => {
  const [X, Z, H] = [1.35, 2.1, 1.9],
    G = right(X);
  gabled(-X, X, -Z, Z, H, 3.7, wood ? LOG : STONE, wood ? GRASS : BLUE);
  for (const u of [-1.3, 0, 1.3]) door(G, u, 0.24, 1.05, '#e9b355', 0.55);
  door(front(Z), 0, 0.45, 1.25, wood ? '#5c4a3a' : WOOD);
  door(front(Z), 0, 0.22, 0.75, LIT, 1.85);
};
/** A block of what something is made of */
const cube = (of: 'frame' | 'stone' | 'wood') => () => {
  const X = 1.2,
    H = X * 2,
    sides = [front(X), right(X)];
  box(-X, X, 0, H, -X, X, { frame: CREAM, stone: STONE, wood: PINEWOOD }[of]);
  sides.forEach((s, i) => {
    const post = i ? dark(WOOD) : WOOD;
    if (of === 'frame') {
      for (const u of [-X, X - 0.3]) rect(s, u, 0, u + 0.3, H, post);
      for (const v of [0, H - 0.3]) rect(s, -X, v, X, v + 0.3, post);
      poly([s(-X + 0.3, 0.3), s(-X + 0.65, 0.3), s(X - 0.3, H - 0.3), s(X - 0.65, H - 0.3)], post, S);
    } else for (const v of of === 'stone' ? [0.8, 1.6] : [0.6, 1.2, 1.8]) line([s(-X, v), s(X, v)], M);
    if (of === 'stone')
      for (const [u, v] of [
        [-0.3, 0],
        [0.45, 0.8],
        [-0.3, 1.6],
      ] as const)
        line([s(u, v), s(u, v + 0.8)], M);
  });
};
function castle() {
  const tower = (x: number) => {
    turned(
      x,
      0,
      [
        [0.85, 0],
        [0.8, 2.9],
      ],
      STONE,
    );
    cone(x, 0, 1.15, 2.8, 4.7, BLUE);
    poly(
      [on(x, 0, 0.84, -0.35, 1.7), on(x, 0, 0.84, 0, 1.7), on(x, 0, 0.84, 0, 2.2), on(x, 0, 0.84, -0.35, 2.2)],
      LIT,
      M,
    );
  };
  tower(-1.65);
  flag(-1.65, 4.7, 0);
  box(-1.1, 1.1, 0, 2, -0.35, 0.35, light(STONE, 0.15));
  teeth(-0.9, 0.9, 2, 0.05, 0.35, STONE);
  door(front(0.35), 0, 0.55, 1.4, WOOD);
  tower(1.65);
}

const STEM = '#7a4f33';
export function fir(x: number, z: number, k = 1, c = PINE) {
  turned(
    x,
    z,
    [
      [0.2 * k, 0],
      [0.2 * k, 0.7 * k],
    ],
    STEM,
    undefined,
    M,
  );
  cone(x, z, 1.15 * k, 0.55 * k, 2.2 * k, c, O);
  cone(x, z, 0.92 * k, 1.35 * k, 2.95 * k, light(c, 0.08), O);
  cone(x, z, 0.66 * k, 2.2 * k, 3.7 * k, light(c, 0.16), O);
}
function leafy(x: number, z: number, c: string, k = 1) {
  turned(
    x,
    z,
    [
      [0.24 * k, 0],
      [0.19 * k, 1.4 * k],
    ],
    STEM,
    undefined,
    M,
  );
  ball([x + 0.62 * k, 1.75 * k, z - 0.1], 0.82 * k, dark(c, 0.08));
  ball([x - 0.6 * k, 1.8 * k, z], 0.85 * k, c);
  ball([x + 0.05 * k, 2.5 * k, z], 1 * k, light(c, 0.14));
}
export const bush = (x: number, z: number, k = 1, c = LEAF) => {
  ball([x + 0.65 * k, 0.5 * k, z], 0.62 * k, dark(c, 0.08));
  ball([x - 0.65 * k, 0.5 * k, z], 0.62 * k, c);
  ball([x, 0.75 * k, z + 0.1], 0.82 * k, light(c, 0.12));
};
function orchard() {
  leafy(0, 0, LEAF);
  for (const [x, y] of [
    [-0.95, 1.75],
    [-0.3, 2.75],
    [0.45, 2.3],
    [-0.25, 1.95],
    [0.95, 1.6],
  ] as const)
    ball([x, y, 0.9], 0.21, '#d9503f', S);
}

/** A square of ground */
export function ground(c = GRASS, side = SOIL, R = 1.8) {
  box(-R, R, -0.5, 0, -R, R, side);
  poly(
    [
      [-R, 0, R],
      [R, 0, R],
      [R, 0, -R],
      [-R, 0, -R],
    ],
    c,
  );
  return R;
}
const bend = (z: number) => 0.55 * Math.sin(z * 1.35 + 0.4);
/** From the back of the ground to the front of it */
function ribbon(wide: number, c: string, ink = M, y = 0) {
  const zs = Array.from({ length: 19 }, (_, i) => -1.8 + i * 0.2);
  poly([...zs.map((z): At => [bend(z) - wide, y, z]), ...zs.reverse().map((z): At => [bend(z) + wide, y, z])], c, ink);
}
const stream = (wide: number) => () => {
  ground();
  ribbon(wide + 0.18, '#b9a878');
  ribbon(wide, WATER);
  const x = bend(1.8);
  poly(
    [
      [x - wide, 0, 1.8],
      [x + wide, 0, 1.8],
      [x + wide, -0.3, 1.8],
      [x - wide, -0.3, 1.8],
    ],
    dark(WATER, 0.15),
    M,
  );
  for (const z of wide > 0.4 ? [-1.1, -0.2, 0.6, 1.25] : [-0.8, 0.5]) {
    const u = bend(z) + (z > 0 ? -0.35 : 0.3) * wide;
    line(
      [
        [u, 0, z - 0.25],
        [bend(z + 0.3) + (z > 0 ? -0.35 : 0.3) * wide, 0, z + 0.25],
      ],
      M,
      '#e3f1f0',
    );
  }
};
const GRAVEL = '#dcc08c';
const gravel = () => {
  ground();
  ribbon(0.72, GRAVEL);
  for (const [u, z] of [
    [-0.35, -1.4],
    [0.3, -0.95],
    [-0.2, -0.45],
    [0.35, 0],
    [-0.35, 0.4],
    [0.2, 0.85],
    [-0.3, 1.3],
    [0.35, 1.5],
  ] as const)
    ball([bend(z) + u, 0, z], 0.12, '#a98c5e', 0, 0.6);
};
const cobbles = () => {
  ground();
  ribbon(0.82, '#8f836f');
  for (let i = 0; i < 5; i++) {
    const [a, b] = [-1.74 + i * 0.7, -1.1 + i * 0.7],
      cuts = i % 2 ? [-0.74, -0.05, 0.74] : [-0.74, -0.3, 0.3, 0.74];
    cuts.slice(1).forEach((to, n) => {
      const from = cuts[n]! + 0.04;
      poly(
        [
          [bend(a) + from, 0.02, a],
          [bend(a) + to - 0.04, 0.02, a],
          [bend(b) + to - 0.04, 0.02, b],
          [bend(b) + from, 0.02, b],
        ],
        (i + n) % 2 ? light(STONE) : STONE,
        S,
      );
    });
  }
};
const boards = () => {
  ground();
  for (let i = 0; i < 6; i++) {
    const z = -1.75 + i * 0.6,
      x = bend(z + 0.25) * 0.7 + (i % 2) * 0.08;
    box(x - 0.9, x + 0.9, 0.02, 0.2, z, z + 0.46, i % 2 ? '#c09468' : '#b0845a', M);
  }
};

function stoneBridge() {
  const [L, Z, r, h, H, T] = [3, 0.85, 1.35, 1.35, 0.42, 0.28],
    top = (x: number) => 0.75 + 1.25 * Math.cos((x / L) * (Math.PI / 2)),
    xs = Array.from({ length: 25 }, (_, i) => -L + (i * L) / 12),
    arch = (z: number) =>
      Array.from({ length: 17 }, (_, i): At => {
        const a = Math.PI * (1 - i / 16);
        return [Math.cos(a) * r, Math.sin(a) * h, z];
      }),
    strip = (a: number, b: number, z: number, z1: number, c: string, ink = O) =>
      poly(
        [...xs.map((x): At => [x, top(x) + a, z]), ...[...xs].reverse().map((x): At => [x, top(x) + b, z1])],
        c,
        ink,
      );
  poly(
    [
      [-1.3, -1.3],
      [1.35, -1.3],
      [1.55, 0.2],
      [1.75, 1.5],
      [1.2, 2.1],
      [-0.5, 2.3],
      [-1.65, 1.9],
      [-1.7, 0.8],
    ].map(([x, z]): At => [x!, 0, z!]),
    WATER,
  );
  strip(0, H, -Z + T, -Z + T, dark(STONE, 0.18), M);
  strip(H, H, -Z + T, -Z, light(STONE, 0.45));
  strip(0, 0, Z - T, -Z + T, '#dccba2', M);
  through(arch(Z), () => {
    poly(arch(Z), '#6d6272', M);
    poly(
      [
        [-r, 0, -Z],
        [r, 0, -Z],
        [r, 0, Z],
        [-r, 0, Z],
      ],
      '#4f8a9d',
      M,
    );
    through(arch(-Z), () => poly(arch(-Z), '#a9c98a', M));
  });
  poly([...xs.map((x): At => [x, top(x) + H, Z]), [L, 0, Z], ...arch(Z).reverse(), [-L, 0, Z]], STONE);
  for (const [x, y] of [
    [-2.8, 0.3],
    [-2.3, 0.9],
    [1.9, 0.35],
    [1.5, 1.05],
    [2.4, 0.8],
  ] as const)
    rect(front(Z), x, y, x + 0.48, y + 0.26, light(STONE, 0.4));
  for (let i = 0; i < 7; i++) {
    const at = (n: number, k: number): At => {
      const a = Math.PI * (1 - n / 7);
      return [Math.cos(a) * (r + k), Math.sin(a) * (h + k), Z];
    };
    poly([at(i, 0), at(i + 1, 0), at(i + 1, 0.4), at(i, 0.4)], i % 2 ? '#e6d8b6' : '#d3c4a0', M);
  }
  strip(H, H, Z, Z - T, light(STONE, 0.5));
  poly(
    [
      [L, 0, Z],
      [L, 0, Z - T],
      [L, top(L) + H, Z - T],
      [L, top(L) + H, Z],
    ],
    dark(STONE),
    M,
  );
  for (const [x, z] of [
    [-0.7, 1.5],
    [0.6, 1.35],
  ] as const)
    line(
      [
        [x - 0.3, 0, z],
        [x + 0.3, 0, z],
      ],
      M,
      '#e3f1f0',
    );
}
function woodBridge() {
  poly(
    [
      [-1.6, 0, -1.7],
      [1.5, 0, -1.7],
      [1.8, 0, 0],
      [1.6, 0, 1.7],
      [-1.4, 0, 1.8],
      [-1.8, 0, 0.3],
    ],
    WATER,
  );
  line(
    [
      [-0.7, 0, 1.4],
      [0.1, 0, 1.4],
    ],
    M,
    '#e3f1f0',
  );
  const rail = (z: number) => {
    for (const y of [1.55, 2.1]) box(-2.6, 2.6, y, y + 0.2, z - 0.06, z + 0.06, POLE, M);
    for (const x of [-2.4, 0, 2.4]) box(x - 0.15, x + 0.15, 0.9, 2.45, z - 0.15, z + 0.15, '#b0845a', M);
  };
  for (const x of [-1.3, 1.3])
    for (const z of [-0.6, 0.65]) box(x - 0.15, x + 0.15, 0, 0.8, z - 0.15, z + 0.15, WOOD, M);
  rail(-0.8);
  box(-2.7, 2.7, 0.75, 1, -0.9, 0.9, '#c09468');
  for (let x = -2.15; x < 2.6; x += 0.54)
    line([
      [x, 0.75, 0.9],
      [x, 1, 0.9],
      [x, 1, -0.9],
    ]);
  rail(0.8);
}
/** From one cliff to another */
function hangBridge() {
  const y = (x: number) => 1.15 + 0.13 * x * x,
    hold = (x: number) => 1.95 + 0.26 * x * x,
    xs = Array.from({ length: 13 }, (_, i) => -1.8 + i * 0.3),
    ropes = (z: number) => {
      line(xs.map((x): At => [x, hold(x), z]));
      for (const x of xs.filter((_, i) => i % 3 === 0))
        line([
          [x, y(x), z],
          [x, hold(x), z],
        ]);
    },
    posts = (z: number) => {
      for (const x of [-1.95, 1.95]) box(x - 0.14, x + 0.14, 1.5, 3.05, z - 0.14, z + 0.14, '#b0845a', M);
    };
  for (const e of [-1, 1]) {
    const [a, b] = e < 0 ? [-2.9, -1.7] : [1.7, 2.9];
    box(a, b, 0, 1.55, -1.1, 1.1, STONE);
    box(a, b, 1.5, 1.72, -1.1, 1.1, '#a9c98a', M);
  }
  posts(-0.75);
  ropes(-0.75);
  for (let i = 0; i < 12; i++) {
    const [a, b] = [xs[i]!, xs[i + 1]!];
    poly(
      [
        [a, y(a), -0.75],
        [b - 0.05, y(b), -0.75],
        [b - 0.05, y(b), 0.75],
        [a, y(a), 0.75],
      ],
      i % 2 ? '#c09468' : '#b0845a',
      M,
    );
  }
  posts(0.75);
  ropes(0.75);
}

function picket() {
  const [X, Z] = [1.55, 0.75],
    post = (x: number, z: number) => {
      box(x - 0.2, x + 0.2, 0, 1.95, z - 0.2, z + 0.2, POLE);
      peak(x, z, 0.28, 1.95, 2.45, light(POLE));
    };
  post(X, -Z - 0.6);
  for (const y of [0.45, 1.1])
    poly(
      [
        [X, y, Z],
        [X, y, -Z - 0.6],
        [X, y + 0.22, -Z - 0.6],
        [X, y + 0.22, Z],
      ],
      dark(POLE),
      M,
    );
  for (const z of [-0.72, 0.08])
    poly(
      [
        [X + 0.05, 0, z + 0.3],
        [X + 0.05, 0, z - 0.3],
        [X + 0.05, 1.4, z - 0.3],
        [X + 0.05, 1.72, z],
        [X + 0.05, 1.4, z + 0.3],
      ],
      dark(CREAM, 0.24),
    );
  for (const y of [0.45, 1.1]) box(-X, X, y, y + 0.22, Z - 0.05, Z, POLE, M);
  for (const x of [-0.92, -0.08, 0.76])
    poly(
      [
        [x - 0.33, 0, Z + 0.1],
        [x + 0.33, 0, Z + 0.1],
        [x + 0.33, 1.4, Z + 0.1],
        [x, 1.72, Z + 0.1],
        [x - 0.33, 1.4, Z + 0.1],
      ],
      CREAM,
    );
  post(-X, Z);
  post(X, Z);
}
function poles() {
  const c = '#b5a48c';
  for (const x of [-1.5, 0.1, 1.7])
    rod(
      [
        [x, 0, -0.25],
        [x, 2.3, -0.25],
      ],
      dark(c, 0.15),
      4.5,
    );
  for (const x of [-2.4, -1.5, -0.6, 0.3])
    rod(
      [
        [x, 0.25, 0],
        [x + 2.3, 1.85, 0],
      ],
      x % 1 ? c : light(c),
      5.5,
    );
  for (const x of [-1.5, 0.1, 1.7])
    rod(
      [
        [x, 0, 0.25],
        [x, 2.4, 0.25],
      ],
      c,
      4.5,
    );
}
function stoneWall() {
  const [X, Z, H] = [2.1, 0.5, 1.5],
    F = front(Z);
  box(-X, X, 0, H, -Z, Z, STONE);
  [
    [-2.1, -1.2, 0, 1.1, 2.1],
    [-2.1, -0.6, 0.55, 2.1],
    [-2.1, -1.35, -0.2, 0.95, 2.1],
  ].forEach((cuts, i) =>
    cuts
      .slice(1)
      .forEach((to, n) => rect(F, cuts[n]!, i / 2, to, i / 2 + 0.5, [STONE, light(STONE), '#b7a98f'][(i + n) % 3]!, M)),
  );
  for (const v of [0.5, 1])
    line([
      [X, v, Z],
      [X, v, -Z],
    ]);
  for (let i = 0; i < 4; i++)
    box(
      -X - 0.08 + i * 1.07,
      -X + 0.92 + i * 1.07,
      H,
      H + 0.4,
      -Z - 0.06,
      Z + 0.06,
      i % 2 ? '#b7a98f' : light(STONE, 0.2),
      M,
    );
}
function field() {
  ground('#b88a58');
  for (const z of [-1.1, 0.05, 1.2])
    for (const x of [-1.15, 0, 1.15]) {
      for (const [e, h] of [
        [-0.3, 1.15],
        [0.3, 1.15],
        [0, 1.4],
      ] as const) {
        const u = x + e * 1.35;
        line(
          [
            [x + e * 0.4, 0, z],
            [u, h, z],
          ],
          M,
          '#9a7a2e',
        );
        poly(
          [
            [u, h - 0.15, z],
            [u - 0.2, h + 0.25, z],
            [u, h + 0.75, z],
            [u + 0.2, h + 0.25, z],
          ],
          e ? GOLD : light(GOLD),
          S,
        );
      }
    }
}
/* ---- animals, on their way to the right ---- */
interface Beast {
  /** length, height and width of the body, half of each, and how long the legs are */
  l: number;
  h: number;
  w: number;
  leg: number;
  thick: number;
  coat: string;
  legs?: string;
  /** where the head is from the front of the back, how large it is, and its muzzle */
  head: [x: number, y: number, r: number, long: number];
  face?: string;
  nose: string;
}
/** A body with rounded corners, seen from the side and the front */
const barrel = (o: Beast, grow = 1): At[] =>
  [-1, 1].flatMap((e) =>
    [-1, -0.86, 0.86, 1].flatMap((u) => {
      const k = Math.abs(u) === 1 ? 0.62 : 1;
      return [-1, -0.6, 0.6, 1].map((v): At => [
        u * o.l * grow,
        o.leg + o.h + v * o.h * k * grow,
        e * o.w * (Math.abs(v) === 1 ? 0.6 : 1) * k * grow,
      ]);
    }),
  );
function beast(o: Beast, more: (Y: number) => void = () => {}, last: (x: number, y: number) => void = () => {}) {
  const Y = o.leg + o.h * 2,
    leg = (x: number, z: number, c: string) =>
      rod(
        [
          [x, o.leg + 0.25, z],
          [x, 0, z],
        ],
        c,
        o.thick,
      ),
    legs = o.legs ?? o.coat;
  for (const x of [-o.l * 0.72, o.l * 0.72]) leg(x, -o.w * 0.62, dark(legs, 0.3));
  for (const x of [-o.l * 0.72, o.l * 0.72]) leg(x, o.w * 0.62, legs);
  hull(barrel(o), o.coat);
  more(Y);
  const [hx, hy, R, long] = o.head,
    x = o.l + hx,
    y = Y + hy,
    face = o.face ?? o.coat;
  // the neck, then the head and what is in front of it
  hull(
    [
      [o.l * 0.55, Y - 0.1, 0],
      [o.l * 0.95, Y - o.h * 1.1, 0],
      [x - R * 0.8, y + R * 0.55, 0],
      [x + R * 0.1, y - R * 0.7, 0],
    ],
    o.coat,
  );
  hull(
    [-1, 1].flatMap((e): At[] => [
      [x - R, y + R * 0.7, e * R * 0.55],
      [x - R * 0.9, y - R * 0.6, e * R * 0.6],
      [x + long * 0.55, y + R * 0.45, e * R * 0.5],
      [x + long * 0.6, y - R * 0.75, e * R * 0.5],
    ]),
    face,
  );
  hull(
    [-1, 1].flatMap((e): At[] => [
      [x + long * 0.5, y + R * 0.4, e * R * 0.52],
      [x + long * 0.55, y - R * 0.78, e * R * 0.52],
      [x + long, y + R * 0.15, e * R * 0.42],
      [x + long, y - R * 0.75, e * R * 0.42],
    ]),
    o.nose,
    M,
  );
  ball([x + long * 0.12, y + R * 0.2, R * 0.6], 0.1, '#2f2a35', 0);
  last(x, y);
}
const ear = (x: number, y: number, z: number, c: string, dx = -0.35, dy = 0.1, dz = 0.4) =>
  poly(
    [
      [x, y, z],
      [x + dx, y + dy + 0.12, z + dz],
      [x + dx * 0.4, y - 0.18, z + dz * 0.7],
    ],
    c,
    M,
  );
function sheep() {
  const wool = '#f3e8d0',
    dim = '#4f4440';
  for (const [x, z] of [
    [-0.75, -0.35],
    [0.7, -0.35],
    [-0.75, 0.4],
    [0.7, 0.4],
  ] as const)
    rod(
      [
        [x, 0.8, z],
        [x, 0, z],
      ],
      dim,
      5.5,
    );
  for (const [x, y, z, k] of [
    [-1.05, 1.35, 0, 0.62],
    [-0.55, 1.75, -0.1, 0.66],
    [0.2, 1.8, -0.1, 0.68],
    [0.85, 1.6, 0, 0.6],
    [-0.8, 1.05, 0.35, 0.55],
    [0.75, 1.05, 0.35, 0.55],
    [0, 1.1, 0.45, 0.62],
  ] as const)
    ball([x, y, z], k, wool, O);
  hull(
    barrel({ l: 1.15, h: 0.52, w: 0.5, leg: 0.95, thick: 1, coat: wool, head: [0, 0, 0, 0], nose: wool }, 1),
    wool,
    0,
  );
  for (const [x, y] of [
    [-0.7, 1.75],
    [-0.1, 1.35],
    [0.45, 1.8],
    [-0.75, 1.15],
  ] as const)
    line(
      [
        [x - 0.18, y, 0.7],
        [x, y - 0.13, 0.7],
        [x + 0.18, y, 0.7],
      ],
      S,
      dark(wool, 0.4),
    );
  hull(
    [-1, 1].flatMap((e): At[] => [
      [1.2, 2.2, e * 0.26 + 0.2],
      [1.15, 1.6, e * 0.24 + 0.2],
      [1.95, 1.75, e * 0.2 + 0.2],
      [1.9, 1.38, e * 0.18 + 0.2],
    ]),
    dim,
  );
  ear(1.3, 2.05, 0.45, dim);
  ball([1.18, 2.28, 0.2], 0.34, wool, M);
  ball([1.5, 1.9, 0.46], 0.09, wool, 0);
}
function cow() {
  const coat = '#f1e6d2',
    spot = '#8a5638';
  beast(
    {
      ...{ l: 1.6, h: 0.68, w: 0.56, leg: 0.95, thick: 7, coat },
      head: [0.35, 0.05, 0.42, 0.7],
      nose: '#e2ab98',
    },
    () => {
      const patch = (p: [number, number][]) =>
        poly(
          p.map(([x, y]): At => [x, y, 0.58]),
          spot,
          S,
        );
      patch([
        [-1.5, 2.05],
        [-1.55, 1.3],
        [-1.05, 1.12],
        [-0.72, 1.5],
        [-0.85, 2.18],
      ]);
      patch([
        [0.05, 2.2],
        [-0.12, 1.7],
        [0.35, 1.38],
        [0.85, 1.62],
        [0.8, 2.2],
      ]);
      line(
        [
          [-1.62, 2, 0.1],
          [-1.85, 1.7, 0.15],
          [-1.82, 1.05, 0.2],
        ],
        M + 1,
      );
      ball([-0.75, 0.92, 0.35], 0.3, '#e6b3a2', M);
    },
    (x, y) => {
      for (const e of [-1, 1])
        rod(
          [
            [x - 0.2, y + 0.3, e * 0.2],
            [x - 0.2, y + 0.62, e * 0.42],
            [x - 0.02, y + 0.85, e * 0.42],
          ],
          '#efe3c8',
          3.4,
        );
      ear(x - 0.25, y + 0.18, 0.3, spot);
    },
  );
}
function pig() {
  const coat = '#eab6a2';
  beast(
    {
      ...{ l: 1.45, h: 0.68, w: 0.62, leg: 0.42, thick: 7, coat },
      head: [0.12, -0.45, 0.52, 0.72],
      nose: '#d98f80',
    },
    () => {
      line(
        [
          [-1.5, 1.4, 0.1],
          [-1.85, 1.62, 0.1],
          [-1.78, 1.32, 0.1],
          [-2.02, 1.45, 0.1],
        ],
        M + 0.6,
      );
      // been in the mud
      poly(
        [
          [-1.3, 0.62, 0.62],
          [-0.3, 0.5, 0.64],
          [0.9, 0.6, 0.62],
          [0.2, 0.86, 0.64],
          [-0.7, 0.8, 0.64],
        ],
        '#a87f63',
        0,
      );
    },
    (x, y) => {
      ear(x - 0.25, y + 0.45, 0.3, '#d98f80', 0.25, -0.35, 0.3);
      for (const z of [0.02, 0.22]) ball([x + 0.74, y - 0.18, z], 0.055, '#8d4d42', 0);
    },
  );
}
function cob() {
  const coat = '#9a6a46',
    mane = '#4a362b';
  beast(
    {
      ...{ l: 1.35, h: 0.58, w: 0.5, leg: 1.2, thick: 7, coat, legs: '#ead9bd' },
      head: [0.42, 0.85, 0.36, 0.72],
      nose: '#ead9bd',
    },
    () => {
      hull(
        [
          [-1.3, 2.2, 0],
          [-1.45, 2.05, 0],
          [-1.95, 1.1, 0.1],
          [-1.6, 0.95, 0.1],
        ],
        mane,
        M,
      );
    },
    (x, y) => {
      poly(
        [
          [x - 0.05, y + 0.42, 0.1],
          [x - 0.4, y + 0.42, 0.1],
          [x - 0.95, y - 0.55, 0.2],
          [x - 1.1, y - 0.95, 0.3],
          [x - 0.72, y - 0.6, 0.3],
          [x - 0.3, y + 0.05, 0.2],
        ],
        mane,
        M,
      );
      ear(x - 0.15, y + 0.2, 0.16, coat, -0.02, 0.45, 0.05);
      // the collar
      rod(
        [
          [1.0, 2.55, 0.1],
          [1.3, 2.05, 0.45],
          [1.35, 1.45, 0.3],
        ],
        '#a5503f',
        6,
      );
    },
  );
}
function graves() {
  ground();
  const c = '#c3beb0',
    slab = (x: number, z: number) => {
      box(x - 0.4, 0, z, 0.8, 0.85, 0.22, c);
      poly(
        Array.from({ length: 7 }, (_, i): At => {
          const a = (i / 6) * Math.PI;
          return [x + Math.cos(a) * 0.4, 0.85 + Math.sin(a) * 0.4, z + 0.22];
        }),
        c,
      );
      line(
        [
          [x - 0.18, 0.72, z + 0.23],
          [x + 0.18, 0.72, z + 0.23],
        ],
        S,
      );
    };
  slab(-1, -1);
  box(0.75, 0, -1, 0.26, 1.75, 0.22, '#aeb0a8');
  box(0.45, 1.05, -1, 0.86, 0.26, 0.22, '#aeb0a8');
  slab(0.75, 0.55);
  for (const [x, z, k] of [
    [-1, 0.75, '#e8a9b6'],
    [-0.7, 0.95, '#f1cd62'],
    [-1.25, 1.05, '#f7efe0'],
  ] as const)
    ball([x, 0.24, z], 0.2, k, S);
}
function blooms() {
  ground();
  for (const [x, z, h, c] of [
    [-1.1, -0.9, 1.3, '#f1cd62'],
    [0.3, -1.1, 1.15, '#e8a9b6'],
    [1.2, -0.4, 1.35, '#f7efe0'],
    [-0.4, 0, 1.45, '#d26a58'],
    [-1.2, 0.8, 1.05, '#b9a4d6'],
    [0.7, 0.7, 1.2, '#f1cd62'],
  ] as const) {
    line(
      [
        [x, 0, z],
        [x, h, z],
      ],
      O,
      '#5f7f38',
    );
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + 0.3;
      ball([x + Math.cos(a) * 0.24, h + Math.sin(a) * 0.24, z], 0.2, c, S);
    }
    ball([x, h, z + 0.05], 0.15, c === '#f1cd62' ? '#b9763f' : '#f1cd62', S);
  }
}
function garden() {
  ground('#a5744c');
  for (const z of [-1.15, 0]) {
    for (const x of [-1.15, 0, 1.15]) {
      ball([x - 0.24, 0.2, z], 0.36, '#6c9a52', S);
      ball([x + 0.24, 0.2, z], 0.36, '#5f8a4a', S);
      ball([x, 0.34, z + 0.1], 0.36, '#b5d187', M);
    }
  }
  for (const x of [-1.15, 0, 1.15]) {
    for (const e of [-0.3, 0, 0.3])
      line(
        [
          [x, 0.3, 1.15],
          [x + e, 0.95 - Math.abs(e) * 0.6, 1.15],
        ],
        O,
        '#547530',
      );
    poly(
      [
        [x - 0.27, 0.3, 1.15],
        [x + 0.27, 0.3, 1.15],
        [x + 0.16, 0, 1.25],
        [x - 0.16, 0, 1.25],
      ],
      FIRE,
      M,
    );
  }
}

export const flame = (x: number, y: number, z: number, k: number) => {
  const at = (c: string, q: number, ink: number) =>
    poly(
      [
        [0, 0],
        [0.42, 0.2],
        [0.45, 0.65],
        [0.2, 0.95],
        [0.08, 1.6],
        [-0.22, 1.05],
        [-0.45, 0.7],
        [-0.42, 0.2],
      ].map(([u, v]): At => [x + u! * k * q, y + v! * k * q, z]),
      c,
      ink,
    );
  at(FIRE, 1, M);
  at('#fbdc7c', 0.55, 0);
};
function tent(x = 0, z = 0, k = 1) {
  const [X, Z, R] = [1.5, 1.7, 2.5],
    f = (u: number, v: number, w = Z): At => [x + u * k, v * k, z + w * k];
  poly([f(X, 0), f(X, 0, -Z), f(0, R, -Z), f(0, R)], GOLD);
  poly([f(X * 0.66, R * 0.34), f(X * 0.66, R * 0.34, -Z), f(X * 0.33, R * 0.67, -Z), f(X * 0.33, R * 0.67)], CREAM, S);
  poly([f(-X, 0), f(X, 0), f(0, R)], '#5a3b2a');
  poly([f(-X, 0), f(-0.75, 0), f(-0.28, 0.95), f(0, R)], light(GOLD), M);
  poly([f(X, 0), f(0.75, 0), f(0.28, 0.95), f(0, R)], light(GOLD, 0.2), M);
  line([f(0, R), f(0, 3.25)], M);
  poly([f(0, 3.25), f(0.8, 3.02), f(0, 2.78)], RED, M);
}
function campsite() {
  tent(-0.7, -0.8, 1.1);
  rod(
    [
      [0.6, 0.1, 2],
      [2, 0.1, 1.7],
    ],
    WOOD,
    5,
  );
  rod(
    [
      [0.75, 0.1, 1.5],
      [1.9, 0.1, 2.2],
    ],
    '#a06a42',
    5,
  );
  flame(1.3, 0.15, 1.9, 0.95);
}
function playground() {
  const [X, Y] = [1.7, 2.9],
    legs = (x: number) => {
      rod(
        [
          [x, 0, -0.9],
          [x, Y, 0],
        ],
        dark(POLE, 0.15),
        5,
      );
      rod(
        [
          [x, 0, 0.9],
          [x, Y, 0],
        ],
        POLE,
        5,
      );
    };
  legs(-X);
  rod(
    [
      [-X, Y, 0],
      [X, Y, 0],
    ],
    POLE,
    6,
  );
  for (const x of [-0.55, 0.55])
    line(
      [
        [x, Y, 0],
        [x, 0.95, 0.75],
      ],
      M,
    );
  box(-0.75, 0.75, 0.85, 1.02, 0.5, 1, RED, M);
  legs(X);
}
function picnic() {
  const R = 1.9;
  poly(
    [
      [-R, 0, R],
      [R, 0, R],
      [R, 0, -R],
      [-R, 0, -R],
    ],
    RED,
  );
  for (let i = 0; i < 4; i++)
    for (let n = 0; n < 4; n++)
      if ((i + n) % 2) {
        const [x, z] = [-R + (i * R) / 2, -R + (n * R) / 2];
        poly(
          [
            [x, 0, z],
            [x + R / 2, 0, z],
            [x + R / 2, 0, z + R / 2],
            [x, 0, z + R / 2],
          ],
          CREAM,
          0,
        );
      }
  poly(
    [
      [-R, 0, R],
      [R, 0, R],
      [R, 0, -R],
      [-R, 0, -R],
    ],
    'none',
  );
  box(-0.95, 0.75, 0, 1, -0.9, 0.3, '#c49a5e');
  for (const y of [0.33, 0.66])
    line([
      [-0.95, y, 0.3],
      [0.75, y, 0.3],
      [0.75, y, -0.9],
    ]);
  rod(
    Array.from({ length: 11 }, (_, i): At => [
      -0.1 - Math.cos((i / 10) * Math.PI) * 0.75,
      1 + Math.sin((i / 10) * Math.PI) * 0.95,
      -0.3,
    ]),
    '#a87a45',
    4,
  );
  ball([1.2, 0.3, 0.9], 0.32, '#d9503f', M);
}
function jetty() {
  ground(WATER, dark(WATER, 0.2), 1.9);
  for (const [x, z] of [
    [-1.3, 0.9],
    [-0.7, -1.3],
    [1, -1.5],
    [1.3, 0.3],
  ] as const)
    line(
      [
        [x - 0.3, 0, z],
        [x + 0.3, 0, z],
      ],
      M,
      '#e3f1f0',
    );
  for (const z of [-0.6, 1]) box(0.55, 0.85, 0, 0.7, z - 0.15, z + 0.15, WOOD, M);
  box(-0.75, 0.75, 0.6, 0.85, -1.9, 1.3, '#c09468');
  for (let z = -1.4; z < 1.2; z += 0.5)
    line([
      [-0.75, 0.85, z],
      [0.75, 0.85, z],
      [0.75, 0.6, z],
    ]);
  for (const x of [-0.62, 0.62]) box(x - 0.15, x + 0.15, 0, 1.6, 1.05, 1.35, '#b0845a', M);
}
function archery() {
  const face = (r: number, z: number): At[] =>
    Array.from({ length: 25 }, (_, i) => [Math.cos((i / 24) * 6.2832) * r, 2 + Math.sin((i / 24) * 6.2832) * r, z]);
  rod(
    [
      [0, 2.6, -0.3],
      [0.2, 0, -1.6],
    ],
    WOOD,
    5,
  );
  for (const x of [-1, 1])
    rod(
      [
        [x * 0.6, 2.4, -0.2],
        [x * 1.25, 0, 0.25],
      ],
      POLE,
      5,
    );
  hull([...face(1.5, -0.2), ...face(1.5, 0.25)], '#c49a5e');
  poly(face(1.5, 0.25), CREAM, M);
  poly(face(1, 0.25), RED, M);
  poly(face(0.45, 0.25), GOLD, M);
  line(
    [
      [0.05, 2.05, 0.25],
      [-0.75, 2.5, 2],
    ],
    O,
  );
  poly(
    [
      [-0.6, 2.42, 1.65],
      [-0.62, 2.75, 2],
      [-0.9, 2.62, 2.35],
      [-0.75, 2.5, 2],
      [-1, 2.3, 2.2],
      [-0.8, 2.2, 1.85],
    ],
    CREAM,
    S,
  );
}
function maypole() {
  const n = 8,
    foot = (i: number): At => {
      const a = (i / n) * 6.2832 + 0.35;
      return [Math.sin(a) * 1.75, 0, Math.cos(a) * 1.75];
    },
    band = (i: number) => {
      const [x, , z] = foot(i),
        c = [RED, LIT, BLUE][i % 3]!;
      rod(
        [
          [x * 0.2, 3.35, z * 0.2],
          [x * 0.55, 1.75, z * 0.55],
          [x, 0.25, z],
        ],
        c,
        4,
      );
    },
    order = Array.from({ length: n }, (_, i) => i).sort(
      (a, b) => foot(a)[2] + foot(a)[0] * 0.67 - foot(b)[2] - foot(b)[0] * 0.67,
    );
  order.slice(0, n / 2).forEach(band);
  rod(
    [
      [0, 0, 0],
      [0, 4.1, 0],
    ],
    CREAM,
    7,
  );
  order.slice(n / 2).forEach(band);
  poly(ring(0, 3.4, 0, 0.95), LEAF);
  poly(ring(0, 3.4, 0, 0.5), dark(LEAF), M);
  rod(
    [
      [0, 3.4, 0],
      [0, 4.1, 0],
    ],
    CREAM,
    7,
  );
  ball([0, 4.3, 0], 0.28, GOLD, M);
}
/** A striped cloth roof that slopes towards us */
export function awning(x0: number, x1: number, y0: number, z0: number, y1: number, z1: number) {
  const n = 5,
    w = (x1 - x0) / n;
  poly(
    [
      [x1, y0, z0],
      [x1, y1, z1],
      [x1, y1 - 0.1, z0],
    ],
    dark(RED),
  );
  for (let i = 0; i < n; i++) {
    const [a, b, c] = [x0 + i * w, x0 + (i + 1) * w, i % 2 ? CREAM : RED];
    poly(
      [
        [a, y1, z1],
        [b, y1, z1],
        [b, y0, z0],
        [a, y0, z0],
      ],
      c,
      M,
    );
    poly(
      [
        [a, y1, z1],
        [a, y1 - 0.3, z1],
        [a + w * 0.25, y1 - 0.46, z1],
        [a + w * 0.75, y1 - 0.46, z1],
        [b, y1 - 0.3, z1],
        [b, y1, z1],
      ],
      dark(c, 0.12),
      M,
    );
  }
}

function lantern() {
  turned(
    0,
    0,
    [
      [0.5, 0],
      [0.5, 0.3],
    ],
    STONE,
    light(STONE),
  );
  rod(
    [
      [0, 0.3, 0],
      [0, 1.4, 0],
    ],
    WOOD,
    7,
  );
  box(-0.55, 0.55, 1.35, 1.5, -0.55, 0.55, '#5b5148', M);
  box(-0.45, 0.45, 1.5, 2.55, -0.45, 0.45, LIT);
  line(
    [
      [0, 1.5, 0.45],
      [0, 2.55, 0.45],
    ],
    M,
  );
  line(
    [
      [0.45, 1.5, 0],
      [0.45, 2.55, 0],
    ],
    M,
  );
  peak(0, 0, 0.72, 2.55, 3.3, '#6b6158');
  ball([0, 3.4, 0], 0.13, GOLD, M);
}
function stoneLantern() {
  box(-0.85, 0.85, 0, 0.35, -0.85, 0.85, STONE);
  box(-0.38, 0.38, 0.35, 1.5, -0.38, 0.38, STONE);
  box(-0.8, 0.8, 1.5, 1.8, -0.8, 0.8, light(STONE, 0.15));
  box(-0.52, 0.52, 1.8, 2.75, -0.52, 0.52, STONE);
  rect(front(0.52), -0.3, 1.98, 0.3, 2.6, LIT, M);
  rect(right(0.52), -0.3, 1.98, 0.3, 2.6, '#e9b355', M);
  peak(0, 0, 1.15, 2.7, 3.75, '#b7a98f');
  ball([0, 3.8, 0], 0.2, STONE, M);
}
function brazier() {
  for (const a of [2.4, -2.4, 0]) rod([on(0, 0, 0.35, a, 1.6), on(0, 0, 1.15, a, 0)], IRON, 4.5);
  flame(0.1, 2, -0.1, 1.35);
  turned(
    0,
    0,
    [
      [0.55, 1.3],
      [1, 2.3],
    ],
    '#6f757a',
  );
  line(
    Array.from({ length: 9 }, (_, i) => on(0, 0, 0.78, -1.5 + i * 0.375, 1.8)),
    M,
  );
  for (const a of [-0.8, 0, 0.8]) line([on(0, 0, 0.55, a, 1.3), on(0, 0, 1, a, 2.3)], M);
}

function hills() {
  const hill = (x: number, z: number, r: number, h: number, c: string, snow: boolean) => {
    const tip: At = [x, h, z],
      at = (u: number, v: number, k: number): At => [x + u * r * (1 - k), h * k, z + v * r * (1 - k)];
    poly([at(1, 1, 0), at(1, -1, 0), tip], dark(c));
    poly([at(-1, 1, 0), at(1, 1, 0), tip], c);
    if (!snow) return;
    poly([at(1, 1, 0.58), at(1, 0.3, 0.5), at(1, -0.3, 0.64), at(1, -1, 0.56), tip], dark('#fbf6e8', 0.2), M);
    poly([at(-1, 1, 0.56), at(-0.4, 1, 0.64), at(0, 1, 0.5), at(0.5, 1, 0.65), at(1, 1, 0.58), tip], '#fbf6e8', M);
  };
  hill(-0.5, -0.8, 1.7, 3.6, '#a9a59c', true);
  hill(1.5, 0.1, 1.25, 2.1, GRASS, false);
  hill(-1.1, 1, 1, 1.4, light(GRASS, 0.2), false);
}

/* what people do in a house */
function mug() {
  rod(
    [
      [0.75, 1.75, 0],
      [1.5, 1.7, 0],
      [1.6, 1, 0],
      [1.4, 0.5, 0],
      [0.8, 0.45, 0],
    ],
    light(GOLD, 0.2),
    6,
  );
  turned(
    0,
    0,
    [
      [0.95, 0],
      [0.95, 2.1],
    ],
    GOLD,
  );
  for (const a of [-0.85, -0.2, 0.45]) line([on(0, 0, 0.95, a, 0.3), on(0, 0, 0.95, a, 1.75)], M);
  for (const [x, y, z, r] of [
    [0.55, 2.3, -0.3, 0.5],
    [-0.35, 2.4, -0.3, 0.55],
    [0.65, 2.15, 0.4, 0.45],
    [-0.6, 2.1, 0.4, 0.45],
    [0.05, 2.25, 0.7, 0.5],
  ] as const)
    ball([x, y, z], r, '#fdf6e4', M);
}
function shop() {
  box(-1.8, 1.8, 0, 2.7, -1.2, 0.2, CREAM);
  rect(front(0.2), -1.4, 0.9, 1.4, 2.3, '#5a4636', M);
  box(-1.8, 1.8, 0, 0.95, 0.2, 1, WOOD);
  for (const x of [-0.9, 0, 0.9])
    line([
      [x, 0, 1],
      [x, 0.95, 1],
    ]);
  for (const [x, c] of [
    [-1.25, '#d9503f'],
    [-0.65, '#d9503f'],
    [0.1, LIT],
    [0.7, LIT],
    [1.3, '#8fb45c'],
  ] as const)
    ball([x, 1.2, 0.65], 0.32, c, M);
  awning(-2, 2, 3.2, 0, 2.45, 1.5);
}
/** What one goes to the shop for */
function basket() {
  turned(
    0,
    0,
    [
      [1.15, 0],
      [1.5, 0.7],
      [1.62, 1.35],
    ],
    '#b98550',
    '#6d4a30',
  );
  for (const y of [0.45, 0.9]) line(ring(0, y, 0, y < 0.6 ? 1.38 : 1.55).slice(0, 15), M);
  for (let i = 0; i < 6; i++) {
    const a = -1.2 + i * 0.48;
    line([on(0, 0, 1.2, a, 0.05), on(0, 0, 1.61, a, 1.3)]);
  }
  // a loaf stands up behind a cheese and apples
  hull(
    [...ring(-0.75, 1.3, -0.2, 0.36), ...ring(-1.05, 2.75, -0.2, 0.3), ...ring(-1.08, 2.95, -0.2, 0.14)],
    '#d79a50',
    M,
  );
  for (const y of [1.8, 2.2, 2.6])
    line(
      [
        [-1.15, y, 0.1],
        [-0.72, y + 0.2, 0.1],
      ],
      M,
    );
  ball([1, 1.6, -0.1], 0.42, '#8fb45c', M);
  ball([0.45, 1.65, 0.5], 0.44, '#d9503f', M);
  ball([-0.35, 1.6, 0.75], 0.42, LIT, M);
  rod(
    Array.from({ length: 13 }, (_, i): At => {
      const a = (i / 12) * Math.PI;
      return [Math.cos(a) * 1.6, 1.35 + Math.sin(a) * 2, 0];
    }),
    '#a06c3e',
    5,
  );
}
function loaf() {
  const skin = (a: number, b: number, k = 1): At => [
      Math.cos(a) * Math.cos(b) * 2.1 * k,
      0.75 + Math.sin(b) * 0.95 * k,
      Math.sin(a) * Math.cos(b) * 1.05 * k,
    ],
    all: At[] = [];
  for (let a = 0; a < 6.3; a += 0.3) for (let b = -0.7; b < 1.6; b += 0.25) all.push(skin(a, b));
  hull(all, dark('#cf8f45', 0.15));
  hull(
    all.map(([x, y, z]): At => [x * 0.93 - 0.08, 0.35 + y * 0.82, z * 0.9 + 0.02]),
    '#dba257',
    0,
  );
  for (const x of [-1.05, -0.35, 0.35, 1.05]) {
    const y = 0.75 + 0.95 * Math.sqrt(1 - (x / 2.1) ** 2);
    poly(
      [
        [x - 0.2, y - 0.12, 0.55],
        [x + 0.2, y + 0.02, 0],
        [x + 0.35, y - 0.08, -0.4],
        [x + 0.05, y + 0.02, 0.05],
      ].map(([a, b, c]): At => [a!, b!, c!]),
      '#f7dfae',
      M,
    );
  }
}
function anvil() {
  turned(
    0,
    0,
    [
      [1.05, 0],
      [0.95, 0.85],
    ],
    '#a9794f',
    '#d9b98a',
  );
  box(-0.75, 0.75, 0.85, 1.1, -0.45, 0.45, IRON);
  box(-0.42, 0.42, 1.1, 1.6, -0.28, 0.28, IRON);
  hull(
    [
      [-0.95, 1.65, 0.4],
      [-0.95, 1.65, -0.4],
      [-0.95, 2.2, 0.4],
      [-0.95, 2.2, -0.4],
      [-2.1, 2.15, 0],
    ],
    light(IRON, 0.15),
  );
  box(-1, 1.35, 1.6, 2.2, -0.45, 0.45, IRON);
  rod(
    [
      [0.1, 2.35, 0.1],
      [1.5, 3.2, 0.1],
    ],
    WOOD,
    5,
  );
  box(-0.45, 0.3, 2.2, 2.65, -0.2, 0.35, '#6b7278');
}
const mill = (k: Style) => () => {
  turned(
    0,
    0,
    [
      [1.25, 0],
      [0.85, 3],
    ],
    [CREAM, STONE, LOG][k]!,
  );
  if (k === 1)
    for (const [a, y] of [
      [-1.1, 0.5],
      [-0.75, 1.5],
      [0.35, 1.1],
      [0.6, 0.3],
    ] as const)
      patch(1.12, a, y, light(STONE));
  if (k === 2)
    for (const y of [0.5, 1, 1.5, 2, 2.5])
      line([-1.4, -0.9, -0.4, 0.1, 0.6, 1.1, 1.5].map((a) => on(0, 0, 1.26 - y * 0.133, a, y)));
  door(front(1.15), -0.1, 0.35, 1.1, WOOD);
  cone(0, 0, 1.15, 2.9, 4, [RED, '#7e8794', '#7c9a45'][k]!);
  const z = 1.15,
    [cx, cy] = [0, 2.85];
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + 0.5,
      at = (u: number, v: number): At => [
        cx + Math.cos(a) * u - Math.sin(a) * v,
        cy + Math.sin(a) * u + Math.cos(a) * v,
        z,
      ];
    poly([at(0.45, 0), at(2.4, 0), at(2.4, 0.65), at(0.45, 0.65)], '#efe1bd', M);
    for (const u of [0.95, 1.45, 1.95]) line([at(u, 0), at(u, 0.65)]);
    line([at(0, 0), at(2.45, 0)], O);
  }
  ball([cx, cy, z + 0.05], 0.22, WOOD, M);
};
function fish() {
  const z = 0.1;
  poly(
    [
      [1.2, 1.2, z],
      [2.3, 2.1, z],
      [2.05, 1.2, z],
      [2.3, 0.3, z],
    ],
    dark(BLUE, 0.15),
  );
  poly(
    [
      [-0.4, 1.85, z],
      [0.2, 2.45, z],
      [0.75, 1.65, z],
    ],
    dark(BLUE, 0.15),
  );
  const body = (k: number): At[] =>
    Array.from({ length: 25 }, (_, i) => [
      -0.2 + Math.cos((i / 24) * 6.2832) * 1.75,
      1.2 + Math.sin((i / 24) * 6.2832) * 0.82 * k,
      z,
    ]);
  poly(body(1), BLUE);
  poly([...body(1).slice(12), [1.55, 1.2, z], [0.5, 0.92, z], [-0.9, 0.95, z]], '#dfe6dc', 0);
  poly(body(1), 'none');
  line(
    [
      [-1.05, 1.8, z],
      [-0.75, 1.25, z],
      [-1, 0.6, z],
    ],
    M,
  );
  for (const x of [-0.2, 0.5])
    line(
      [
        [x, 1.55, z],
        [x + 0.22, 1.25, z],
        [x, 0.95, z],
      ],
      M,
    );
  ball([-1.4, 1.4, z + 0.05], 0.17, '#2b2118', 0);
}
const chapel = (k: Style) => () => {
  const wall = [CREAM, STONE, LOG][k]!,
    top = [BLUE, '#7e8794', '#7c9a45'][k]!;
  gabled(-1.2, 1.2, -2, 0.5, 1.6, 2.9, wall, top);
  const G = right(1.2);
  for (const u of [-0.1, 0.8, 1.6]) door(G, u, 0.2, 0.9, '#e9b355', 0.4);
  box(-0.75, 0.75, 0, 3.2, 0.3, 1.6, wall);
  if (k === 1)
    stones(front(1.6), [
      [-0.65, 0.25],
      [0.15, 1.55],
      [-0.6, 1.5],
      [0.2, 2.8],
    ]);
  if (k === 2)
    for (const v of [0.45, 0.9, 1.35, 1.8, 2.25, 2.7]) {
      line([front(1.6)(-0.75, v), front(1.6)(0.75, v)]);
      line([
        [0.75, v, 1.6],
        [0.75, v, 0.5],
      ]);
    }
  door(front(1.6), 0, 0.42, 1.25, WOOD);
  door(front(1.6), 0, 0.24, 0.75, LIT, 2);
  peak(0, 0.95, 0.95, 3.2, 5, top, O, 0.85);
  line(
    [
      [0, 5, 0.95],
      [0, 5.9, 0.95],
    ],
    O,
    '#b98a3f',
  );
  line(
    [
      [-0.32, 5.55, 0.95],
      [0.32, 5.55, 0.95],
    ],
    O,
    '#b98a3f',
  );
};
function flowers() {
  const bloom = (x: number, y: number, z: number, r: number, c: string) => {
    for (let i = 0; i < 5; i++)
      ball([x + Math.cos(i * 1.257 + 0.3) * r, y + Math.sin(i * 1.257 + 0.3) * r, z], r * 0.72, c, S);
    ball([x, y, z + 0.1], r * 0.55, LIT, S);
  };
  for (const [x, y] of [
    [-0.95, 2.4],
    [0.95, 2.3],
    [0, 3],
  ] as const)
    rod(
      [
        [0, 1.2, 0],
        [x, y, 0],
      ],
      LEAF,
      3,
    );
  bloom(0.95, 2.4, -0.1, 0.45, '#b983c9');
  bloom(-0.95, 2.5, 0, 0.45, GOLD);
  bloom(0, 3.1, 0.1, 0.52, '#e8788a');
  turned(
    0,
    0,
    [
      [0.6, 0],
      [0.85, 1.1],
    ],
    '#c97b5c',
  );
  turned(
    0,
    0,
    [
      [1, 1.1],
      [1, 1.45],
    ],
    light('#c97b5c', 0.2),
    '#6b4a36',
  );
  ball([-0.4, 1.6, 0.4], 0.32, LEAF, M);
  ball([0.4, 1.6, 0.4], 0.32, LEAF, M);
}
function cloth() {
  log([0, 0.62, -0.68], 0.62, 1.7, 'x', LIT, CREAM);
  log([0, 0.62, 0.62], 0.62, 1.7, 'x', BLUE, CREAM);
  log([0, 1.7, -0.02], 0.62, 1.7, 'x', RED, CREAM);
  for (const x of [-0.9, 0.1])
    line(
      [
        [x, 2.05, 0.5],
        [x, 1.7, 0.6],
        [x, 1.35, 0.5],
      ],
      O,
      CREAM,
    );
}
function pot() {
  const c = '#c97b5c';
  for (const s of [-1, 1])
    rod([on(0, 0, 0.55, s * 1.57, 2.75), on(0, 0, 1.35, s * 1.57, 2.6), on(0, 0, 1.1, s * 1.57, 1.8)], c, 5);
  turned(
    0,
    0,
    [
      [0.6, 0],
      [1.15, 0.8],
      [1.2, 1.4],
      [0.95, 2],
      [0.5, 2.5],
      [0.5, 2.85],
    ],
    c,
  );
  turned(
    0,
    0,
    [
      [0.68, 2.85],
      [0.68, 3.1],
    ],
    light(c, 0.2),
    '#5c4034',
  );
  turned(
    0,
    0,
    [
      [1.18, 1],
      [1.21, 1.4],
    ],
    CREAM,
    undefined,
    M,
  );
}
function saw() {
  log([0, 0.8, -0.7], 0.8, 0.8, 'z', '#a9794f', '#e2c493');
  const z = 0.15,
    teeth: At[] = Array.from({ length: 17 }, (_, i) => [1.9 - i * 0.26, 1.25 + (i % 2) * 0.2 + i * 0.03, z]);
  poly([...teeth, [-2.3, 2.1, z], [1.9, 2.5, z]], '#c6ced0');
  poly(
    [
      [1.7, 1.1, z],
      [2.5, 1.2, z],
      [2.75, 1.9, z],
      [2.5, 2.65, z],
      [1.75, 2.6, z],
    ],
    '#b0683d',
  );
  poly(
    [
      [2, 1.5, z],
      [2.35, 1.55, z],
      [2.4, 2.2, z],
      [2.05, 2.2, z],
    ],
    '#f1e6c9',
    M,
  );
  log([0, 0.8, 0.95], 0.8, 0.75, 'z', '#a9794f', '#e2c493');
}

/** A boat, its catch and the net it was caught in */
function fishery() {
  ground(WATER, dark(WATER, 0.2), 2);
  for (const [x, z] of [
    [-1.5, 1.5],
    [1.4, 1.2],
    [1.3, -1.5],
  ] as const)
    line(
      [
        [x - 0.3, 0, z],
        [x + 0.3, 0, z],
      ],
      M,
      '#e3f1f0',
    );
  const rim: At[] = [
      [-1.75, 0.95, 0],
      [-1, 0.75, -0.72],
      [0.4, 0.72, -0.75],
      [1.3, 0.85, -0.45],
      [1.9, 1.15, 0],
      [1.3, 0.85, 0.45],
      [0.4, 0.72, 0.75],
      [-1, 0.75, 0.72],
    ],
    foot: At[] = [
      [-1.35, 0, 0],
      [-0.8, 0, -0.45],
      [0.9, 0, -0.4],
      [1.3, 0, 0],
      [0.9, 0, 0.4],
      [-0.8, 0, 0.45],
    ];
  hull([...rim, ...foot], '#b8604a');
  poly(rim, '#e0bf8c', M);
  poly(
    rim.map(([x, y, z]): At => [x * 0.82, y, z * 0.76]),
    '#7d5638',
    S,
  );
  // a fish as large as the catch deserves
  const fish = (x: number, y: number, k: number, c: string) => {
    poly(
      [
        [x - 0.95 * k, y + 0.42 * k, 0.1],
        [x - 0.95 * k, y - 0.42 * k, 0.1],
        [x - 0.45 * k, y, 0.1],
      ],
      dark(c),
      M,
    );
    poly(
      [
        [x - 0.6 * k, y, 0.1],
        [x - 0.2 * k, y + 0.36 * k, 0.1],
        [x + 0.35 * k, y + 0.38 * k, 0.1],
        [x + 0.85 * k, y, 0.1],
        [x + 0.35 * k, y - 0.36 * k, 0.1],
        [x - 0.2 * k, y - 0.3 * k, 0.1],
      ],
      c,
      M,
    );
    ball([x + 0.45 * k, y + 0.1 * k, 0.12], 0.075 * k, '#2b2118', 0);
  };
  fish(0.1, 2.15, 1.35, '#8fb9c9');
}
function logging() {
  for (const [x, y] of [
    [-0.95, 0.62],
    [0.95, 0.62],
    [0, 1.72],
  ] as const)
    log([x, y, 0], 0.62, 1.5, 'z', '#8f6140', '#e8c993');
  // the axe stands in the topmost
  rod(
    [
      [0.15, 2.3, 0.7],
      [1.75, 3.55, 0.7],
    ],
    '#c08a55',
    6,
  );
  poly(
    [
      [-0.25, 2.15, 0.72],
      [0.42, 1.85, 0.72],
      [0.72, 2.6, 0.72],
      [0.2, 3.1, 0.72],
      [-0.12, 2.72, 0.72],
    ],
    '#c6ced0',
    M,
  );
}
function quarry() {
  box(-1.9, 0.3, 0, 1.15, -0.9, 0.5, STONE);
  box(0.45, 1.9, 0, 0.95, -0.7, 0.6, '#b9ad97');
  box(-1.35, 0.75, 1.15, 2.1, -0.75, 0.4, light(STONE, 0.1));
  // and a pick leans on them
  rod(
    [
      [0.75, 0, 1.5],
      [0.35, 2.7, 0.75],
    ],
    '#b07a48',
    6,
  );
  poly(
    [
      [-0.95, 2.15, 0.8],
      [-0.3, 2.72, 0.8],
      [0.35, 2.95, 0.8],
      [1, 2.8, 0.8],
      [1.6, 2.35, 0.8],
      [0.98, 2.5, 0.8],
      [0.35, 2.58, 0.8],
      [-0.25, 2.42, 0.8],
    ],
    IRON,
    M,
  );
}

/** Land, and deep water beside it */
function shore() {
  box(-2, 0.1, -0.7, 0.35, -1.7, 1.7, SOIL);
  poly(
    [
      [-2, 0.36, 1.7],
      [0.1, 0.36, 1.7],
      [0.1, 0.36, -1.7],
      [-2, 0.36, -1.7],
    ],
    GRASS,
    M,
  );
  box(0.1, 2.3, -0.7, -0.05, -1.7, 1.7, WATER);
  for (const [x, z] of [
    [0.8, 1],
    [1.6, 0.1],
    [0.9, -0.8],
  ] as const)
    line(
      [
        [x - 0.35, -0.04, z],
        [x, -0.04, z - 0.14],
        [x + 0.35, -0.04, z],
      ],
      M,
      '#e3f1f0',
    );
}
/** A hillside as steep as a wall */
function cliff() {
  box(-1.9, 1.9, -0.5, 0, -1.9, 1.9, GRASS);
  box(-1.9, 1.9, 0, 2.5, -1.9, -0.1, '#b9ad97');
  box(-1.9, 1.9, 2.5, 2.85, -1.9, -0.1, GRASS);
  for (const p of [
    [
      [-1.2, 2.4],
      [-0.9, 1.5],
      [-1.2, 0.7],
    ],
    [
      [0.1, 2.4],
      [-0.1, 1.7],
      [0.35, 1.1],
      [0.1, 0.2],
    ],
    [
      [1.2, 2.3],
      [0.95, 1.4],
      [1.25, 0.8],
    ],
  ] as const)
    line(p.map(([x, y]): At => [x!, y!, -0.08]));
  box(0.7, 1.4, 0, 0.5, 0.5, 1.1, STONE, M);
  box(-1.2, -0.7, 0, 0.36, 0.6, 1, STONE, M);
}
/** A house held level on a hillside, where it does not reach the ground */
function steep() {
  poly(
    [
      [-2, 0, 1.4],
      [2, 0, 1.4],
      [2, 2.6, 1.4],
      [-2, 0.3, 1.4],
    ],
    SOIL,
  );
  poly(
    [
      [-2, 0.3, 1.4],
      [2, 2.6, 1.4],
      [2, 2.6, -1.4],
      [-2, 0.3, -1.4],
    ],
    GRASS,
  );
  poly(
    [
      [2, 0, 1.4],
      [2, 0, -1.4],
      [2, 2.6, -1.4],
      [2, 2.6, 1.4],
    ],
    dark(SOIL),
  );
}
/** Water with land on both sides of it */
function banks() {
  box(-2.3, 2.3, -0.7, -0.35, -1.5, 1.5, WATER);
  box(-2.3, -1, -0.7, 0.35, -1.5, 1.5, GRASS);
  box(1, 2.3, -0.7, 0.35, -1.5, 1.5, GRASS);
  for (const x of [-1.6, 1.6]) {
    rod(
      [
        [x, 0.35, 0],
        [x, 1.6, 0],
      ],
      SOIL,
      3,
    );
    ball([x, 1.65, 0], 0.3, RED, M);
  }
}
function meadow() {
  ground();
  for (const [x, z, c] of [
    [-0.9, 0.9, '#f6cf72'],
    [0.7, 0.3, '#e8a9b6'],
    [-0.2, -0.9, '#fbf6e8'],
  ] as const) {
    rod(
      [
        [x, 0, z],
        [x, 0.75, z],
      ],
      LEAF,
      2,
    );
    ball([x, 0.9, z], 0.3, c, M);
  }
}

/** Houses known by their outline, and all else left out. Each has its gable to us, `deep` steps long. */
const Z1 = 1.25,
  shaped = (gable: [number, number][], wall: string, slopes: [number, number, string][], deep = 2.7) => {
    const [x, y] = gable.reduce((m, p) => (p[0] > m[0] || (p[0] === m[0] && p[1] > m[1]) ? p : m));
    poly(
      [
        [x, 0, Z1],
        [x, 0, Z1 - deep],
        [x, y, Z1 - deep],
        [x, y, Z1],
      ],
      dark(wall),
    );
    poly(
      gable.map(([a, b]): At => [a, b, Z1]),
      wall,
    );
    // from the eaves up to the ridge
    for (const [i, j, c] of slopes) {
      const [a, b] = [gable[i]!, gable[j]!];
      poly(
        [
          [a[0], a[1], Z1 + 0.2],
          [a[0], a[1], Z1 - deep - 0.15],
          [b[0], b[1], Z1 - deep - 0.15],
          [b[0], b[1], Z1 + 0.2],
        ],
        c,
      );
      for (const k of [0.33, 0.67]) {
        const [u, v] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
        line([
          [u, v, Z1 + 0.2],
          [u, v, Z1 - deep - 0.15],
        ]);
      }
    }
  },
  F1 = front(Z1);
function catslide() {
  ground();
  shaped(
    [
      [-1.5, 0],
      [1.7, 0],
      [2, 0.55],
      [-0.4, 3.1],
      [-1.75, 1.75],
      [-1.5, 1.7],
    ],
    CREAM,
    [[2, 3, RED]],
  );
  rod(
    [
      [2, 0.55, Z1],
      [-0.4, 3.15, Z1],
      [-1.8, 1.7, Z1],
    ],
    WOOD,
    4,
  );
  door(F1, -0.85, 0.36, 1.25, '#4f7a78');
  pane(F1, 0.35, 0.45, 0.32, 0.6);
  pane(F1, -0.4, 1.65, 0.28, 0.6);
}
function stepped() {
  ground();
  poly(
    [
      [1.5, 0, Z1],
      [1.5, 0, -1.4],
      [1.5, 1.6, -1.4],
      [1.5, 1.6, Z1],
    ],
    dark(STONE),
  );
  poly(
    [
      [1.65, 1.5, Z1],
      [1.65, 1.5, -1.5],
      [0, 3.1, -1.5],
      [0, 3.1, Z1],
    ],
    RED,
  );
  poly(
    [
      [-1.5, 0],
      [1.5, 0],
      [1.5, 1.95],
      [1.12, 1.95],
      [1.12, 2.4],
      [0.75, 2.4],
      [0.75, 2.85],
      [0.38, 2.85],
      [0.38, 3.35],
      [-0.38, 3.35],
      [-0.38, 2.85],
      [-0.75, 2.85],
      [-0.75, 2.4],
      [-1.12, 2.4],
      [-1.12, 1.95],
      [-1.5, 1.95],
    ].map(([a, b]): At => [a!, b!, Z1]),
    STONE,
  );
  door(F1, -0.65, 0.36, 1.25, '#8c4a36');
  pane(F1, 0.6, 0.55, 0.32, 0.6);
  pane(F1, 0, 1.75, 0.3, 0.65);
}
function turreted() {
  ground();
  shaped(
    [
      [-0.9, 0],
      [1.9, 0],
      [1.9, 1.5],
      [2.1, 1.35],
      [0.5, 3],
      [-0.9, 1.5],
    ],
    CREAM,
    [[3, 4, '#7f8990']],
    2.4,
  );
  door(F1, 0.4, 0.36, 1.25, '#4f7a78');
  pane(F1, 1.35, 0.55, 0.28, 0.6);
  turned(
    -1.15,
    0.9,
    [
      [0.8, 0],
      [0.8, 2.4],
    ],
    STONE,
  );
  cone(-1.15, 0.9, 1.08, 2.4, 4.2, RED);
  pane((u, v) => on(-1.15, 0.9, 0.8, u, v), 0, 1.35, 0.3, 0.6);
}
function gambrelled() {
  ground();
  shaped(
    [
      [-1.5, 0],
      [1.5, 0],
      [1.75, 1.15],
      [1.2, 2.45],
      [0, 3.15],
      [-1.2, 2.45],
      [-1.75, 1.15],
      [-1.5, 1.15],
    ],
    '#c39a68',
    [
      [2, 3, '#94694a'],
      [3, 4, '#a87a56'],
    ],
  );
  rod(
    [
      [1.75, 1.15, Z1],
      [1.2, 2.45, Z1],
      [0, 3.2, Z1],
      [-1.2, 2.45, Z1],
      [-1.75, 1.15, Z1],
    ],
    WOOD,
    4,
  );
  door(F1, -0.65, 0.36, 1.2, '#4f7a78');
  pane(F1, 0.65, 0.5, 0.3, 0.55);
  for (const u of [-0.55, 0.55]) pane(F1, u, 1.6, 0.28, 0.6);
}
/** Rooms on posts over a walk along the street. With `rail` it is a gallery instead, with a door to every room. */
const onPosts = (wall: string, roof: string, rail: boolean) => () => {
  const X = 1.9;
  ground();
  box(-X, X, 0, rail ? 2.7 : 1.4, -1.4, 0.2, rail ? wall : STONE);
  door(front(0.2), 0, 0.36, 1.15, '#8c4a36');
  if (rail) for (const u of [-1.2, 0, 1.2]) door(front(0.2), u, 0.3, 1.05, RED, 1.5);
  else box(-X, X, 1.35, 2.7, -1.4, Z1, wall);
  if (rail) box(-X, X, 1.35, 1.5, 0.2, Z1, WOOD, M);
  else for (const u of [-1.2, 0, 1.2]) pane(F1, u, 1.75, 0.34, 0.62);
  for (const u of [-X + 0.1, -0.65, 0.65, X - 0.1])
    rod(
      [
        [u, 0, Z1],
        [u, rail ? 2.7 : 1.35, Z1],
      ],
      WOOD,
      4,
    );
  if (rail) {
    rod(
      [
        [-X, 1.95, Z1],
        [X, 1.95, Z1],
      ],
      POLE,
      3,
    );
    for (let u = -X + 0.3; u < X; u += 0.3)
      line([
        [u, 1.5, Z1],
        [u, 1.95, Z1],
      ]);
  }
  poly(
    [
      [X + 0.15, 2.6, Z1 + 0.25],
      [X + 0.15, 2.6, -1.6],
      [X + 0.15, 3.85, -0.1],
    ],
    dark(wall),
  );
  poly(
    [
      [-X - 0.2, 2.55, Z1 + 0.3],
      [X + 0.2, 2.55, Z1 + 0.3],
      [X + 0.2, 3.9, -0.1],
      [-X - 0.2, 3.9, -0.1],
    ],
    roof,
  );
  for (const k of [0.33, 0.67])
    line([
      [-X - 0.2, 2.55 + 1.35 * k, Z1 + 0.3 - 1.65 * k],
      [X + 0.2, 2.55 + 1.35 * k, Z1 + 0.3 - 1.65 * k],
    ]);
};

export const PICTURES = {
  catslide: picture(catslide, 30, 18),
  stepped: picture(stepped, 30, 18),
  turreted: picture(turreted, 26, 18),
  gambrelled: picture(gambrelled, 30, 18),
  arcade: picture(onPosts(CREAM, RED, false), 26, 18),
  inn: picture(onPosts('#8fb3a8', RED, true), 26, 18),
  shore: picture(shore, 24, 30),
  cliff: picture(cliff, 30, 22),
  meadow: picture(meadow, 36, 34),
  steep: picture(steep, 24, 16),
  banks: picture(banks, 30, 26),
  hills: picture(hills),
  stream: picture(stream(0.6), 40, 42),
  brook: picture(stream(0.32), 40, 42),
  river: picture(stream(1.05), 40, 42),
  stoneBridge: picture(stoneBridge, 24, 25),
  woodBridge: picture(woodBridge, 28, 25),
  hangBridge: picture(hangBridge, 28, 25),
  gravel: picture(gravel, 40, 42),
  cobbles: picture(cobbles, 40, 42),
  boards: picture(boards, 40, 42),
  timbered: picture(cottage(0)),
  stony: picture(cottage(1)),
  logged: picture(cottage(2)),
  barn: picture(barn(0), 33),
  stoneBarn: picture(barn(1), 33),
  logBarn: picture(barn(2), 33),
  castle: picture(castle, 22, 18),
  wall: picture(castleWall, 28),
  palisade: picture(palisade, 26, 20),
  tower: picture(roundTower, 30, 20),
  keep: picture(keep, 33, 22),
  squareTower: picture(boxed(1.05, 1.05, 3.9, false, true), 30, 18),
  logTower: picture(boxed(1.05, 1.05, 3.9, true, true), 30, 18),
  block: picture(boxed(1.9, 1.35, 2.2, false, false), 30, 22),
  logBlock: picture(boxed(1.9, 1.35, 2.2, true, false), 30, 22),
  hall: picture(greatHall(false), 38, 22),
  logHall: picture(greatHall(true), 38, 22),
  domed: picture(domed(false), 32, 20),
  logDomed: picture(domed(true), 32, 20),
  woodTower: picture(woodTower, 30, 18),
  woodKeep: picture(woodKeep, 32, 18),
  ofFrame: picture(cube('frame'), 34, 28),
  ofStone: picture(cube('stone'), 34, 28),
  ofWood: picture(cube('wood'), 34, 28),
  picket: picture(picket, 36, 22),
  blooms: picture(blooms, 34, 24),
  graves: picture(graves, 34, 24),
  sheep: picture(sheep, 30, 12),
  cow: picture(cow, 32, 12),
  pig: picture(pig, 32, 12),
  cob: picture(cob, 30, 10),
  poles: picture(poles, 24, 18),
  stones: picture(stoneWall, 30),
  field: picture(field, 36, 28),
  orchard: picture(orchard, 20, 15),
  garden: picture(garden, 36, 38),
  fishery: picture(fishery, 32, 24),
  logging: picture(logging, 34, 20),
  quarry: picture(quarry, 32, 24),
  tent: picture(tent, 38, 24),
  campsite: picture(campsite, 32, 24),
  playground: picture(playground, 30, 18),
  picnic: picture(picnic, 38, 38),
  jetty: picture(jetty, 40, 38),
  archery: picture(archery, 30, 12),
  maypole: picture(maypole, 30, 18),
  lantern: picture(lantern, 34, 14),
  stoneLantern: picture(stoneLantern, 34, 18),
  brazier: picture(brazier, 30, 16),
  mixed: picture(
    () => {
      fir(-1.05, -0.4, 1);
      leafy(1.1, 0.4, GRASS, 0.95);
    },
    20,
    14,
  ),
  pines: picture(
    () => {
      fir(0.95, -0.7, 0.85);
      fir(-0.55, 0.3, 1.1);
    },
    20,
    14,
  ),
  leafy: picture(() => leafy(0, 0, LEAF), 20, 14),
  autumn: picture(() => leafy(0, 0, '#dd9446'), 20, 14),
  blossom: picture(() => leafy(0, 0, '#eeb0be'), 20, 14),
  bushes: picture(
    () => {
      bush(0.9, -0.7, 0.85, PINE);
      bush(-0.5, 0.5);
    },
    20,
    18,
  ),
  forest: picture(
    () => {
      fir(-0.1, -1.6, 1.15);
      fir(1.6, -0.5, 0.95);
      leafy(-1.7, -0.2, LEAF, 0.95);
      fir(0.3, 0.6, 0.85, '#668f4c');
      bush(-0.9, 1.4, 0.6);
      bush(1.7, 1.1, 0.6);
    },
    14,
    20,
  ),
  mug: picture(mug, 20, 20),
  shop: picture(shop, 28, 18),
  basket: picture(basket, 0, 24),
  loaf: picture(loaf, 24, 25),
  anvil: picture(anvil, 24, 18),
  mill: picture(mill(0), 24, 14),
  stoneMill: picture(mill(1), 24, 14),
  logMill: picture(mill(2), 24, 14),
  fish: picture(fish, 18, 8),
  chapel: picture(chapel(0), 32, 18),
  stoneChapel: picture(chapel(1), 32, 18),
  logChapel: picture(chapel(2), 32, 18),
  flowers: picture(flowers, 10, 14),
  cloth: picture(cloth, 36, 22),
  pot: picture(pot, 0, 16),
  saw: picture(saw, 26, 20),
};
