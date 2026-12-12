// Parn must look the same as Daily Log. docs/design/daily-log-tokens.css is a copy of Daily Log's design/tokens.css
// (ui/design-system branch). These tests check every colour, size, radius and timing in Parn against it.
// When Daily Log changes a token: copy its tokens.css over that file, run the tests, and fix what fails.
import { makePalette, THEME_NAMES } from './palettes';
import { letterSpacing, lineHeight, radius, size, SPACE, textSizes } from './tokens';
import { motion } from './motion';

declare const require: (name: string) => unknown;
declare const __dirname: string;
const fs = require('fs') as { readFileSync: (p: string, enc: 'utf8') => string };
const css = fs.readFileSync(`${__dirname}/../../docs/design/daily-log-tokens.css`, 'utf8');

const camel = (s: string) => s.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const px = (name: string) => Number(new RegExp(`--${name}:\\s*([\\d.]+)(px|ms)?;`).exec(css)?.[1]);
function block(sel: string) { return css.split(sel)[1].split('}')[0]; }
function vars(b: string) {
  const out: Record<'l' | 'd', Record<string, string>> = { l: {}, d: {} };
  for (const m of b.matchAll(/--([ld])-([a-z0-9-]+):\s*([^;]+);/g)) out[m[1] as 'l' | 'd'][camel(m[2])] = m[3].trim();
  return out;
}
const norm = (v: string) => v.toLowerCase().replace(/\s+/g, '');

describe('Parn matches Daily Log', () => {
  const shared = vars(css.split('/* Category colours')[1].split('}')[0]);
  for (const name of THEME_NAMES) {
    const theme = vars(block(`[data-theme="${name}"]`));
    for (const dark of [false, true]) {
      test(`${name} ${dark ? 'dark' : 'light'} colours`, () => {
        const p = makePalette(name, dark) as unknown as Record<string, string>;
        const want = { ...theme[dark ? 'd' : 'l'], ...shared[dark ? 'd' : 'l'] };
        delete want.catWater; // Daily Log points it at --water
        expect(Object.keys(want).length).toBeGreaterThan(25);
        for (const [k, v] of Object.entries(want)) expect([k, norm(p[k] ?? 'missing')]).toEqual([k, norm(v)]);
        expect(p.catWater).toBe(p.water);
        expect(p.knob).toBe(dark ? p.text : p.surface);
      });
    }
  }

  test('spacing scale', () => {
    expect([1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => px(`sp-${n}`))).toEqual([...SPACE]);
  });

  test('type sizes, line heights and letter spacing', () => {
    expect([textSizes.badge, textSizes.caption, textSizes.label, textSizes.body, textSizes.subhead, textSizes.title, textSizes.heading, textSizes.hero]).toEqual(
      ['2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl', 'hero'].map((n) => px(`fs-${n}`)),
    );
    expect([lineHeight.tight, lineHeight.snug, lineHeight.body]).toEqual([px('lh-tight'), px('lh-snug'), px('lh-body')]);
    expect(css).toMatch(new RegExp(`--ls-tight:\\s*${letterSpacing.tight}em`));
    expect(css).toMatch(new RegExp(`--ls-hero:\\s*${letterSpacing.hero}em`));
    expect(css).toMatch(/--font:\s*"Plus Jakarta Sans"/);
  });

  test('radius', () => {
    expect([radius.sm, radius.md, radius.lg, radius.xl, radius.pill]).toEqual([px('r-sm'), px('r-md'), px('r-lg'), px('r-xl'), px('r-pill')]);
    const which = (n: string) => new RegExp(`--r-${n}:\\s*var\\(--r-([a-z]+)\\)`).exec(css)?.[1];
    const map = { sm: radius.sm, md: radius.md, lg: radius.lg, xl: radius.xl, pill: radius.pill } as Record<string, number>;
    expect([radius.btn, radius.card, radius.chip, radius.input, radius.tile, radius.sheet]).toEqual(['btn', 'card', 'chip', 'input', 'tile', 'sheet'].map((n) => map[which(n) ?? '']));
  });

  test('sizes', () => {
    expect([size.tap, size.control, size.controlSmall, size.iconSm, size.iconMd, size.iconLg, size.tabBar, size.fab, size.line, size.focus]).toEqual(
      ['tap', 'ctl-h', 'ctl-h-sm', 'icon-sm', 'icon-md', 'icon-lg', 'tabbar-h', 'fab', 'line-w', 'focus-w'].map(px),
    );
  });

  test('motion', () => {
    expect([motion.fast, motion.base, motion.slow]).toEqual([px('dur-fast'), px('dur-med'), px('dur-slow')]);
    expect(motion.pressScale).toBe(px('press-scale'));
    expect(css).toMatch(/--ease-out:\s*cubic-bezier\(0\.2, 0\.8, 0\.2, 1\)/);
    expect(css).toMatch(/--ease-spring:\s*cubic-bezier\(0\.34, 1\.56, 0\.64, 1\)/);
  });
});
