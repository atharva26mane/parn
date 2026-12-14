// The kit's design rules (docs/design/RULES.md) checked on the Settings screen too.
import { SPACE } from '../theme/tokens';

declare const require: (name: string) => unknown;
declare const __dirname: string;
const fs = require('fs') as { readdirSync: (d: string) => string[]; readFileSync: (p: string, enc: 'utf8') => string };
// Only the Settings screen for now; the older screens here are checked by their own folders' tests as they move.
const files: string[] = ['SettingsScreen.tsx'];
const read = (f: string) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');

describe('settings screen rules (screens folder)', () => {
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
});
