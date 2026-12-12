import { contrastPalette, makePalette, THEME_NAMES } from './palettes';

// WCAG relative luminance and contrast ratio.
function lum(hex: string): number {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

describe('palettes are readable', () => {
  for (const name of THEME_NAMES) {
    for (const dark of [false, true]) {
      const p = makePalette(name, dark);
      const label = `${name} ${dark ? 'dark' : 'light'}`;
      it(`${label}: text and buttons reach 4.5:1`, () => {
        expect(ratio(p.text, p.surface)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(p.text, p.background)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(p.muted, p.surface)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(p.muted, p.background)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(p.text, p.accentSoft)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(p.text, p.surfaceAlt)).toBeGreaterThanOrEqual(4.5);
      });
      it(`${label}: accent and status colours stand out on cards (3:1)`, () => {
        for (const c of [p.accent, p.water, p.warm, p.success, p.warning, p.danger]) expect(ratio(c, p.surface)).toBeGreaterThanOrEqual(3);
      });
      it(`${label}: high contrast reaches 7:1`, () => {
        const h = contrastPalette(p, dark);
        expect(ratio(h.text, h.surface)).toBeGreaterThanOrEqual(7);
        expect(ratio(h.muted, h.surface)).toBeGreaterThanOrEqual(7);
      });
    }
  }
});
