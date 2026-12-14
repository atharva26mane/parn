// The kit's design rules (docs/design/RULES.md) checked on the medicine and habit screens too.
import { SPACE } from '../theme/tokens';

declare const require: (name: string) => unknown;
declare const __dirname: string;
const fs = require('fs') as { readdirSync: (d: string) => string[]; readFileSync: (p: string, enc: 'utf8') => string };
const files: string[] = fs.readdirSync(__dirname).filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'));
const read = (f: string) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');

describe('tracking screen rules', () => {
  test.each(files)('%s has no raw colours, sizes or radii outside the tokens', (f) => {
    const src = read(f);
    expect(src).not.toMatch(/['"]#[0-9a-fA-F]{3,8}['"]|rgba?\(/);
    expect(src).not.toMatch(/border\w*Radius:\s*\d/);
    expect(src).not.toMatch(/fontSize:\s*\d/);
    const allowed = new Set<number>([0, ...SPACE]);
    const bad = [...src.matchAll(/\b(padding\w*|margin\w*|gap|rowGap|columnGap):\s*(-?\d+)/g)].map((m) => Math.abs(Number(m[2]))).filter((n) => !allowed.has(n));
    expect(bad).toEqual([]);
  });
  test.each(files)('%s never cuts a label off and has no emojis', (f) => {
    const src = read(f);
    expect(src).not.toMatch(/ellipsizeMode|numberOfLines|…/);
    expect(src).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  });
  test.each(files)('%s has no hard-coded English for the person to read', (f) => {
    const src = read(f);
    expect(src).not.toMatch(/label="[A-Z]/);
  });
});
