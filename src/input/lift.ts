/**
 * How the camera gets over what is in its way: it begins to rise before it is there, goes over in one soft curve, and
 * comes down again slower than it went up. Heights in, a height out: nothing here knows what it is that is in the way.
 */
/** The higher of two, without a corner where one takes over from the other. `soft` is how far from each other that begins. */
export const over = (a: number, b: number, soft: number) => {
  const h = Math.max(0, soft - Math.abs(a - b));
  return Math.max(a, b) + (h * h) / (4 * soft);
};
const RING = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)] as const),
  AROUND = 2.5,
  /** how steep it may be before it matters that it is higher over there */
  EASY = 0.6;
/** The ground as the camera feels it: what is close by counts too */
export const swell = (ground: (x: number, z: number) => number, x: number, z: number) =>
  RING.reduce((y, [u, v]) => Math.max(y, ground(x + u * AROUND, z + v * AROUND) - AROUND * EASY), ground(x, z));
/** How far up it is now. `want` is where the camera would be, and `need` is where it has to be. */
export function rise(lift: number, want: number, need: number, dt: number, soft: number) {
  const to = over(want, need, soft) - want;
  return lift + (to - lift) * (1 - Math.exp(-dt * (to > lift ? 7 : 2.6)));
}
