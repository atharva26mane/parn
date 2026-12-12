// Checks the kit's own design rules by reading its source: no raw colours, spacing only from the scale.
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { SPACE } from '../../theme/tokens';

const dir = __dirname;
const files = readdirSync(dir).filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'));
const read = (f: string) => readFileSync(join(dir, f), 'utf8');

describe('kit rules', () => {
  test.each(files)('%s has no raw colours', (f) => {
    expect(read(f)).not.toMatch(/['"]#[0-9a-fA-F]{3,8}['"]|rgba?\(/);
  });

  test.each(files)('%s uses only the spacing scale', (f) => {
    const allowed = new Set<number>([0, ...SPACE]);
    const bad = [...read(f).matchAll(/\b(padding\w*|margin\w*|gap|rowGap|columnGap):\s*(-?\d+)/g)]
      .map((m) => Math.abs(Number(m[2])))
      .filter((n) => !allowed.has(n));
    expect(bad).toEqual([]);
  });
});
