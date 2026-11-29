import { convert, DEFAULT_UNIT_SIZES, fromMl, toMl } from './units';

describe('units', () => {
  it('uses default sizes: glass 250, cup 200, katori 150', () => {
    expect(toMl(1, 'glass')).toBe(250);
    expect(toMl(1, 'cup')).toBe(200);
    expect(toMl(1, 'katori')).toBe(150);
    expect(toMl(330, 'ml')).toBe(330);
  });

  it('converts stored ml back for display', () => {
    expect(fromMl(500, 'glass')).toBe(2);
    expect(fromMl(300, 'cup')).toBe(1.5);
    expect(fromMl(100, 'katori')).toBe(0.7);
  });

  it('converts between units', () => {
    expect(convert(1, 'glass', 'cup')).toBe(1.3);
    expect(convert(2, 'cup', 'ml')).toBe(400);
  });

  it('respects edited sizes', () => {
    const sizes = { ...DEFAULT_UNIT_SIZES, glass: 300 };
    expect(toMl(2, 'glass', sizes)).toBe(600);
    expect(fromMl(600, 'glass', sizes)).toBe(2);
  });

  it('rejects invalid sizes', () => {
    expect(() => toMl(1, 'glass', { ...DEFAULT_UNIT_SIZES, glass: 0 })).toThrow(RangeError);
  });
});
