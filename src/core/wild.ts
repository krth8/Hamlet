import { mix, noise, ss } from './math';

/** Half the size of the finest ring of wild land around the start area */
export const NEAR = 84;
/** Distance between corners of the land beyond that ring */
export const COARSE = 56 / 18;

const fbm = (x: number, z: number) =>
  noise(x, z) * 0.55 + noise(x * 2.1 + 5, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 9) * 0.15;
/** 0 in the valley around the start area, 1 in the mountains */
export const alpine = (x: number, z: number) =>
  ss(130, 330, Math.hypot(x, z) + (noise(x * 0.012 + 3, z * 0.012) - 0.5) * 150);

/**
 * Height of the untouched landscape at any point. It is a pure function, so land can be generated anywhere, at any
 * detail and in any order, and always fits together. Water stands at 0.
 */
export function wild(x: number, z: number): number {
  const r = Math.hypot(x, z),
    far = alpine(x, z);
  let h = 1.5 + (fbm(x * 0.021 + 40, z * 0.021) - 0.42) * 11;
  // lakes in the hollows
  h -= 6 * ss(0.6, 0.76, noise(x * 0.017 + 71, z * 0.017 + 13)) * (1 - far);
  // a river wherever slow noise crosses its middle value
  const line = Math.abs(
    noise(x * 0.0105 + 21.3, z * 0.0105 + 8.7) * 0.8 + noise(x * 0.034, z * 0.034 + 50) * 0.2 - 0.5,
  );
  h = mix(h, -1.3, (1 - ss(0.012, 0.075, line)) * (1 - far));
  if (far > 0) {
    const ridge = 1 - Math.abs(noise(x * 0.0085 + 11, z * 0.0085) * 2 - 1),
      rough = 1 - Math.abs(noise(x * 0.027, z * 0.027 + 31) * 2 - 1);
    h += far * (6 + 62 * ridge ** 2 * (0.65 + 0.35 * rough) + 7 * rough + 4 * fbm(x * 0.08, z * 0.08));
  }
  // calm meadow to start building on
  return mix(h, 1.1 + (noise(x * 0.2, z * 0.2 + 40) - 0.5) * 0.5, 1 - ss(15, 40, r));
}

/** How wooded a place is, 0 to 1 */
export const wooded = (x: number, z: number) =>
  ss(0.44, 0.6, noise(x * 0.028 + 90, z * 0.028 + 4) * 0.7 + noise(x * 0.09, z * 0.09 + 60) * 0.3 + 0.1 * alpine(x, z));

/** Heights over a square, `cells` + 1 nodes a side */
export function wildGrid(cx: number, cz: number, size: number, cells: number) {
  const n = cells + 1,
    out = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) out[j * n + i] = wild(cx + (i / cells - 0.5) * size, cz + (j / cells - 0.5) * size);
  return out;
}
