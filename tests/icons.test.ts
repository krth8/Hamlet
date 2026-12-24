import { expect, it } from 'vitest';
import { PICTURES } from '../src/ui/pictures';
import { PLACES } from '../src/ui/places';

it('draws everything within its square', () => {
  for (const [name, body] of Object.entries({ ...PICTURES, ...PLACES })) {
    expect(body, name).not.toMatch(/NaN|Infinity|undefined/);
    const all = [...body.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].flatMap((m) => [+m[1]!, +m[2]!]);
    expect(all.length, name).toBeGreaterThan(20);
    expect(Math.min(...all), name).toBeGreaterThanOrEqual(0);
    expect(Math.max(...all), name).toBeLessThanOrEqual(32);
  }
});
