import { createContext, useContext } from 'react';
import { contrastPalette, makePalette, type Palette, type ThemeName } from './palettes';

export type { Palette, ThemeName };
import { fontFor, radius as kitRadius, SYSTEM_WEIGHT, textSizes, TOUCH, type FontRole, type Space } from './tokens';

// The theme itself, with no database: components and tests import from here.
export type TextScale = 'normal' | 'large' | 'extraLarge';

/** Older names still used by the first screens; new code uses theme.space(n). */
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { ...kitRadius } as const;

export type TextStyleFor = { fontFamily?: string; fontWeight?: '400' | '500' | '600' | '700' | '800'; fontSize: number; lineHeight: number };

export type Theme = {
  name: ThemeName;
  dark: boolean;
  colors: Palette;
  spacing: typeof spacing;
  radius: typeof radius;
  touchTarget: number;
  /** Text size after the user's text scale. */
  font: (size: keyof typeof textSizes) => number;
  /** Font family, weight, size and line height together. */
  text: (size: keyof typeof textSizes, role?: FontRole) => TextStyleFor;
  space: (n: Space) => number;
};


export const ThemeContext = createContext<Theme | null>(null);

export function buildTheme(opts: { name: ThemeName; dark: boolean; highContrast?: boolean; textScale?: TextScale; language?: string; fontsLoaded?: boolean }): Theme {
  const language = opts.language ?? 'en';
  const base = makePalette(opts.name, opts.dark);
  const colors = opts.highContrast ? contrastPalette(base, opts.dark) : base;
  const multiplier = opts.textScale === 'large' ? 1.15 : opts.textScale === 'extraLarge' ? 1.3 : 1;
  const font = (size: keyof typeof textSizes) => Math.round(textSizes[size] * multiplier);
  const text = (size: keyof typeof textSizes, role: FontRole = 'body'): TextStyleFor => {
    const family = fontFor(role, language, opts.fontsLoaded ?? false);
    const fontSize = font(size);
    // Devanagari needs more room above and below the letters.
    const lineFactor = language === 'hi' || language === 'mr' ? 1.5 : size === 'hero' || size === 'display' ? 1.15 : 1.35;
    return { ...(family ? { fontFamily: family } : { fontWeight: SYSTEM_WEIGHT[role] }), fontSize, lineHeight: Math.round(fontSize * lineFactor) };
  };
  return { name: opts.name, dark: opts.dark, colors, spacing, radius, touchTarget: TOUCH, font, text, space: (n) => n };
}

/** For tests and the gallery: a theme without the database. */
export function ThemeProvider({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme() { const value = useContext(ThemeContext); if (!value) throw new Error('Theme provider missing'); return value; }
