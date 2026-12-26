import { SPIRE } from './castle';
import { B, CELLS, HOME, N, SIDE, at, edited, rim, samp, touched } from './grid';
import { noise, rng } from './math';
import { KEEP } from './uses';
import { clearVillage, reset, st, unpack } from './village';
import { type Land, brooks, setLand } from './wild';

/** Land where nobody has been yet, with its brooks */
export function newLand(w: Land) {
  setLand(w);
  const streams = brooks().map((b, i) => ({ ...b, s: w[1] * 7 + i }));
  clearVillage();
  unpack({ t: [], s: { ...st, streams }, w });
}

/** Untouched land, or with a hill and a pond in the middle to build around. */
export function startLand(hills: boolean) {
  setLand([0, 0]);
  reset();
  if (!hills) return;
  const from = ((SIDE - 1) / 2) * CELLS;
  for (let j = from; j < from + CELLS; j++)
    for (let i = from; i < from + CELLS; i++) {
      const x = at(i),
        z = at(j);
      const hill =
        6.2 * Math.exp(-((x + 9) ** 2 + (z + 11) ** 2) / 52) * (0.75 + 0.5 * noise(x * 0.3, z * 0.3)) +
        2.6 * Math.exp(-((x - 13) ** 2 + (z + 7) ** 2) / 40) -
        2.6 * Math.exp(-((x - 7) ** 2 + (z - 10) ** 2) / 20);
      B[j * N + i]! += hill * (1 - rim(x, z));
    }
  edited[HOME] = 1;
  touched(HOME);
}
function scatter(n: number) {
  const r = rng(11);
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * 44,
      z = (r() - 0.5) * 44;
    if (noise(x * 0.22 + 5, z * 0.22) < 0.5 || samp(B, x, z) < 0.6 || Math.hypot(x + 1, z - 3) < 5) continue;
    st.trees.push([x, z, 0.75 + r() * 0.6, r()]);
  }
}

export function demo() {
  startLand(true);
  clearVillage();
  st.streams.push({
    p: [
      [-8, -8],
      [-5, -5],
      [-4, -1],
      [-1, 1],
      [1, 4],
      [4, 6],
      [7, 9],
    ],
    s: 12,
  });
  st.paths.push({
    p: [
      [-13, 7],
      [-9, 4.5],
      [-5, 4.5],
      [-1.5, 2.6],
      [1.5, 0.5],
      [5, -1.5],
      [9, -2],
      [13, -5],
    ],
    s: 5,
  });
  st.houses.push(
    { x: -8, z: 7.6, w: 4.4, d: 3, a: 0.35, n: 2, s: 21, c: 0, k: 0, y: 0 },
    { x: 5.4, z: -4.9, w: 5, d: 3.2, a: -0.3, n: 1, s: 34, c: 2, k: 1, y: 0 },
    { x: 10.6, z: 0.6, w: 3.4, d: 2.8, a: 0.3, n: 2, s: 47, c: 1, k: 1, y: 0 },
    { x: 9.4, z: 10.4, w: 3.6, d: 4, a: 0.5, n: 1, s: 81, c: 0, k: 2, y: 0 },
    { x: -12.4, z: 3, w: 0, d: 0, y: 0, r: 1.35, a: 0, n: 2, s: 9, c: 3, k: 0, u: KEEP, top: SPIRE },
  );
  scatter(260);
}
