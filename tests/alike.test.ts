import { describe, expect, it } from 'vitest';
import code from '../src/render/creatures.ts?raw';

describe('those who share a material', () => {
  it('are not named in the shader, or have one of their own', () => {
    const own = code.slice(code.indexOf('const OWN = '), code.indexOf(']);', code.indexOf('const OWN = '))),
      shader = code.slice(code.indexOf('function still('), code.indexOf('const OWN = ')),
      named = new Set([...shader.matchAll(/look === '(\w+)'/g)].map((m) => m[1]!));
    expect(named.size).toBeGreaterThan(15);
    for (const look of named) expect(own, look).toContain(`'${look}'`);
  });
});
