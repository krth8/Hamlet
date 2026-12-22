import { B, C, N, S, samp } from './grid';
import { mix, noise, rng, ss } from './math';
import { clearVillage, st } from './village';

export function island(hills: boolean) {
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = i * C - S / 2,
        z = j * C - S / 2,
        r = Math.hypot(x, z) + (noise(x * 0.13 + 9, z * 0.13) - 0.5) * 9;
      let h = mix(1.1, -2.6, ss(16, 25, r)) + (noise(x * 0.2, z * 0.2 + 40) - 0.5) * 0.5;
      if (hills) {
        h +=
          6.2 * Math.exp(-((x + 9) ** 2 + (z + 11) ** 2) / 52) * (0.75 + 0.5 * noise(x * 0.3, z * 0.3)) +
          2.6 * Math.exp(-((x - 13) ** 2 + (z + 7) ** 2) / 40);
        h -= 2.6 * Math.exp(-((x - 7) ** 2 + (z - 10) ** 2) / 20);
      }
      B[j * N + i] = h;
    }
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
  island(true);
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
    { x: -8, z: 7.6, w: 4.4, d: 3, a: 0.35, n: 2, s: 21, c: 0, y: 0 },
    { x: 5.4, z: -4.9, w: 5, d: 3.2, a: -0.3, n: 1, s: 34, c: 1, y: 0 },
    { x: 10.6, z: 0.6, w: 3.4, d: 2.8, a: 0.3, n: 2, s: 47, c: 0, y: 0 },
    { x: -12.4, z: 3, w: 0, d: 0, y: 0, r: 1.35, a: 0, n: 2, s: 9, c: 3 },
  );
  scatter(260);
}
