import { rng } from '../src/core/math';

declare const process: { env: Record<string, string | undefined> };
/** Chance is the same every time, so that a failure can be looked into. LUCK=7 npm test tries another life. */
Math.random = rng(+(process.env.LUCK ?? 1));
