import { expect, it } from 'vitest';
import { PICTURES } from '../src/ui/pictures';
import { PLACES } from '../src/ui/places';
import { GOODS, WANTS, face } from '../src/ui/goods';
import { CATALOG } from '../src/core/catalog';
import { BASICS } from '../src/core/needs';

it('draws everything within its square', () => {
  for (const [name, body] of Object.entries({ ...PICTURES, ...PLACES })) {
    expect(body, name).not.toMatch(/NaN|Infinity|undefined/);
    const all = [...body.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].flatMap((m) => [+m[1]!, +m[2]!]);
    expect(all.length, name).toBeGreaterThan(20);
    expect(Math.min(...all), name).toBeGreaterThanOrEqual(0);
    expect(Math.max(...all), name).toBeLessThanOrEqual(32);
  }
});

it('has a picture of its own for everything that is made or missed', () => {
  const all = [...Object.values(GOODS), ...Object.values(WANTS), ...[0, 0.3, 0.5, 0.7, 1].map(face)];
  for (const [name, body] of all) expect(body, name).not.toMatch(/NaN|Infinity|undefined/);
  const own = [...Object.values(GOODS), ...[0, 0.3, 0.5, 0.7, 1].map(face)].map((i) => i[1]);
  expect(new Set(own).size).toBe(own.length);
  for (const o of CATALOG)
    for (const g of [o.good, ...(o.of ?? []), ...(o.uses ?? [])]) if (g) expect(GOODS[g], g).toBeTruthy();
  for (const b of Object.values(BASICS)) for (const g of b.of) expect(GOODS[g], g).toBeTruthy();
});
