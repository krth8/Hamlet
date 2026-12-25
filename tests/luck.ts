import { afterEach } from 'vitest';
import { rng } from '../src/core/math';

declare const process: { env: Record<string, string | undefined> };
/** Chance is the same every time, so that a failure can be looked into. LUCK=7 npm test tries another life. */
Math.random = rng(+(process.env.LUCK ?? 1));

/** The tests never wait for anything, and vitest gives up on a file it has not heard from in a minute: let it speak. */
afterEach(() => new Promise<void>((done) => setTimeout(done, 0)));
