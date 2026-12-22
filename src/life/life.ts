import type { Answer } from '../world/rules';
import { live, type Being } from './being';
import { forgetFlocks, sheep, startle } from './sheep';

/** Everyone in the landscape. Nothing here is saved: the village says who there should be. */
export let beings: Being[] = [];

/** The village changed, so some may move in and others leave */
export function settle({ herds, things }: Answer) {
  const old = new Map(beings.filter((b) => !b.leaving).map((b) => [b.id, b]));
  forgetFlocks();
  const now = sheep(herds, things, old),
    ids = new Set(now.map((b) => b.id)),
    gone = beings.filter((b) => b.leaving || !ids.has(b.id));
  for (const b of gone) b.leaving = true;
  beings = [...now, ...gone];
}
export function stepLife(dt: number) {
  beings = live(beings, dt);
}
/** A tap on the ground */
export const poke = (x: number, z: number) => startle(beings, x, z);
