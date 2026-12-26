/** Lights that come and go with what people do: a bonfire, a tree with candles, garlands over the street */
export interface Light {
  s: number;
  x: number;
  z: number;
  at(): [x: number, y: number, z: number];
  /** crackles and smokes */
  fire?: boolean;
}
const by = new Map<string, readonly Light[]>();
let all: Light[] = [];
/** Another number each time one of them has come or gone, for those who draw light and smoke */
export let flames = 0;
export const glow = (): readonly Light[] => all;
/** All the lights of one kind, instead of those it had */
export function shed(who: string, lights: readonly Light[]) {
  if (!lights.length && !by.has(who)) return;
  if (lights.length) by.set(who, lights);
  else by.delete(who);
  all = [...by.values()].flat();
  flames++;
}
