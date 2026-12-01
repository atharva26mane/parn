import { contrastDarkScene, contrastLightScene, contrastRatio, darkScene, lightScene, timeOfDay } from './scene';
import { darkPalette, lightPalette } from './palettes';

describe('timeOfDay', () => {
  it('splits the clock day into four parts', () => {
    const at = (h: number) => new Date(2026, 10, 29, h, 0);
    expect([at(5), at(11), at(12), at(16), at(17), at(20), at(21), at(3)].map(timeOfDay)).toEqual(['morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening', 'night', 'night']);
  });
});

// A card is readable over ANY picture if it is readable over pure black and pure white behind it.
describe('card text contrast (WCAG AA 4.5:1) over the worst pictures', () => {
  const cases = [
    ['light', lightScene, lightPalette],
    ['dark', darkScene, darkPalette],
  ] as const;
  for (const [name, scene, pal] of cases) {
    for (const behind of ['#000000', '#FFFFFF']) {
      it(`${name} glass: text and muted text over ${behind}`, () => {
        expect(contrastRatio(pal.text, scene.glass, behind)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(pal.muted, scene.glass, behind)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(pal.primary, scene.glass, behind)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(pal.warning, scene.glass, behind)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
  it('high-contrast cards are opaque', () => {
    expect(contrastRatio('#000000', contrastLightScene.glass)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio('#FFFFFF', contrastDarkScene.glass)).toBeGreaterThanOrEqual(7);
  });
  it('every time-of-day overlay is a soft wash, never opaque enough to hide the picture', () => {
    for (const s of [lightScene, darkScene]) for (const c of Object.values(s.overlay)) expect(Number(c.match(/([\d.]+)\)$/)?.[1])).toBeLessThanOrEqual(0.7);
  });
});
