// Checks Daily Log's design rules (docs/design/RULES.md) on the kit's own source:
// no raw colours, spacing only from the scale, radius and type sizes only from tokens, no cut-off labels, no emojis.
import { SPACE } from '../../theme/tokens';

// This project has no Node types, so the two Node calls used here are typed by hand.
declare const require: (name: string) => unknown;
declare const __dirname: string;
const fs = require('fs') as { readdirSync: (d: string) => string[]; readFileSync: (p: string, enc: 'utf8') => string };

const dir = __dirname;
const files: string[] = fs.readdirSync(dir).filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'));
const read = (f: string) => fs.readFileSync(`${dir}/${f}`, 'utf8');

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

  test.each(files)('%s takes radius only from tokens', (f) => {
    expect(read(f)).not.toMatch(/border\w*Radius:\s*\d/);
  });

  test.each(files)('%s takes type sizes only from tokens', (f) => {
    expect(read(f)).not.toMatch(/fontSize:\s*\d/);
  });

  test.each(files)('%s never cuts a label off and has no emojis', (f) => {
    const src = read(f);
    expect(src).not.toMatch(/ellipsizeMode|\u2026/);
    expect(src).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  });
});
