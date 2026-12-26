import { MENU } from '../src/core/catalog';
import * as F from '../src/core/fun';
import { B, N, at, edited, openTile, tilesNear, touched } from '../src/core/grid';
import { startLand } from '../src/core/scenes';
import { rebuildGround } from '../src/core/terrain';
import * as T from '../src/core/trades';
import type { Fun, Pt } from '../src/core/types';
import * as U from '../src/core/uses';
import { clearVillage, st } from '../src/core/village';
import { COWS, FIELD, GARDEN, HORSES, ORCHARD, PIGS, SHEEP } from '../src/core/yards';
import { buildParts, forgetChunks } from '../src/generators/build';
import { forgetBeings, settle } from '../src/life/life';
import { harbour } from '../src/world/waters';

/** where the lake begins, and how far the streets reach to each side */
const LAKE = 62,
  WIDE = 92,
  STREETS = [-105, -63, -21, 21, 54];
/** A whole town on level land by a lake: one of everything there is, two shops, farms, and so many homes in between */
export function raiseTown(homes: number, stops = 0) {
  forgetChunks();
  clearVillage();
  forgetBeings();
  startLand(false);
  tilesNear(0, 0, 150, (t) => {
    openTile(t);
    edited[t] = 1;
  });
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const [x, z] = [at(i), at(j)];
      if (Math.abs(x) < 139 && Math.abs(z) < 139) B[j * N + i] = z > LAKE ? Math.max(-2, 0.9 - (z - LAKE) * 0.45) : 0.9;
    }
  tilesNear(0, 0, 150, touched);
  const line = (a: Pt, b: Pt, s: number) =>
    st.paths.push({
      p: Array.from({ length: 21 }, (_, i): Pt => [a[0] + ((b[0] - a[0]) * i) / 20, a[1] + ((b[1] - a[1]) * i) / 20]),
      s,
    });
  STREETS.forEach((z, i) => line([z === 54 ? -98 : -130, z], [z === 54 ? 98 : 130, z], 5 + i));
  [-WIDE, 0, WIDE].forEach((x, i) => line([x, -105], [x, 54], 20 + i));

  let seed = 100;
  const sides = STREETS.flatMap((z) => (z === 54 ? [-1] : [1, -1]).map((e) => ({ z, e, x: 3 - WIDE }))),
    lots: [w: number, put: (x: number, z: number, e: number) => void][] = [],
    turn = (e: number) => (e > 0 ? Math.PI : 0),
    house = (u: number, d = 4) =>
      lots.push([
        5,
        (x, z, e) =>
          st.houses.push({
            x,
            z: z + e * (d / 2 + 2.6),
            w: 5,
            d,
            a: turn(e),
            n: 2,
            s: (seed += 7),
            c: 0,
            k: 0,
            y: 0,
            u,
          }),
      ]);
  for (const k of [...Object.values(MENU).flat(), ...Array<number>(stops).fill(T.STOP)]) {
    if (k === T.WATERMILL || k === T.CARTER || F.ashore({ k })) continue;
    const [a, b, ahead = 0] = F.landOf({ k }),
      [w, d] = b === undefined ? [a * 2, a * 2] : [a, b];
    lots.push([
      w + 1,
      (x, z, e) => st.fun.push({ x, z: z + e * (d / 2 + ahead + 2.2), a: turn(e), s: (seed += 7), k }),
    ]);
  }
  for (const u of [
    U.SHOP,
    U.SHOP,
    U.PUB,
    U.BAKERY,
    U.SMITHY,
    U.WEAVER,
    U.POTTER,
    U.JOINER,
    U.FLORIST,
    U.FISHER,
    U.CHAPEL,
    U.INN,
  ])
    house(u, 4.4);
  const land = (w: number, d: number, more: object, barn = false) =>
    lots.push([
      w,
      (x, z, e) => {
        const [l, r] = [x - w / 2 + (barn ? 8 : 0), x + w / 2],
          [a, b] = [z + e * 2.4, z + e * (2.4 + d)];
        if (barn)
          st.houses.push({
            x: l - 4.4,
            z: z + e * 5,
            w: 6.4,
            d: 4,
            a: turn(e),
            n: 1,
            s: (seed += 7),
            c: 0,
            k: 0,
            y: 0,
            u: U.BARN,
          });
        st.yards.push({
          p: [
            [l, a],
            [r, a],
            [r, b],
            [l, b],
            [l, a + e],
          ],
          s: (seed += 7),
          ...more,
        });
      },
    ]);
  for (const f of [SHEEP, COWS, PIGS, HORSES]) land(22, 13, { f }, true);
  for (const k of [FIELD, FIELD, FIELD, GARDEN, GARDEN, ORCHARD]) land(13, 10, { k });
  for (let i = 0; i < homes; i++) house(U.HOME);
  lots.push([13.4, (x, z, e) => st.fun.push({ x, z: z + e * 6, a: turn(e), s: (seed += 7), k: T.CARTER })]);
  // everything spread about, with homes in between
  lots
    .map((l, i) => [(i * 0.618) % 1, l] as const)
    .sort((a, b) => a[0] - b[0])
    .forEach(([, [w, put]], i) => {
      for (let q = 0; q < sides.length; q++) {
        const s = sides[(i + q) % sides.length]!;
        let x = s.x + w / 2;
        // the street across
        if (x - w / 2 < 3 && x + w / 2 > -3) x = 3 + w / 2;
        if (x + w / 2 > WIDE - 3) continue;
        s.x = x + w / 2 + 1.5;
        return put(x, s.z, s.e);
      }
      throw new Error('no room left in the town');
    });
  rebuildGround();
  for (const [k, x] of [
    [F.JETTY, -70],
    [F.FISHERY, -40],
    [T.HARBOUR, 30],
    [T.BOATYARD, 65],
  ] as const) {
    let m: Pick<Fun, 'x' | 'z' | 'a'> | null = null;
    for (let q = 0; q < 60 && !m; q++)
      m = k === F.JETTY ? F.moor(x + (q % 8), LAKE + q / 20) : harbour(x + (q % 8), LAKE + q / 20, k);
    if (!m) throw new Error('no shore for ' + k);
    st.fun.push({ ...m, k, s: (seed += 7) });
    line([m.x, 54], F.from(m, 0, -4.4), seed);
  }
  for (let i = 0; i < 90; i++) st.trees.push([-125 + (i % 6) * 5, -90 + Math.floor(i / 6) * 9, 1, (i * 0.37) % 1]);
  for (const x of [-60, -30, 30, 60])
    for (const z of STREETS.slice(0, 4)) st.lamps.push({ x, z: z + 1.6, s: (seed += 7) });
  rebuildGround();
  buildParts();
  settle();
}
