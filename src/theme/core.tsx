import { createContext, useContext } from 'react';
import { contrastPalette, makePalette, type Palette, type ThemeName } from './palettes';
import { fontFor, letterSpacing, lineHeight, radius as kitRadius, size as kitSize, SYSTEM_WEIGHT, textSizes, TOUCH, type FontRole, type Space } from './tokens';

export type { Palette, ThemeName };

// The theme itself, with no database: components and tests import from here.
export type TextScale = 'normal' | 'large' | 'extraLarge';
/** Daily Log Next's text size steps (zoom 1.12 and 1.25). Parn applies them to all text, for easier reading. */
export const TEXT_SCALE = { large: 1.12, extraLarge: 1.25 } as const;

/** Older names still used by the first screens; new code uses theme.space(n). */
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { ...kitRadius } as const;
export const size = { ...kitSize } as const;

export type TextStyleFor = { fontFamily?: string; fontWeight?: '400' | '500' | '600' | '700' | '800'; fontSize: number; lineHeight: number; letterSpacing?: number };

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
  /** Daily Log's soft shadows: 1 for cards, 2 for the tab bar, sheet, toast and + button. In dark mode cards also get a faint edge. */
  shadow: (level: 1 | 2) => { boxShadow: string };
};


export const ThemeContext = createContext<Theme | null>(null);

export function buildTheme(opts: { name: ThemeName; dark: boolean; highContrast?: boolean; textScale?: TextScale; language?: string; fontsLoaded?: boolean }): Theme {
  const language = opts.language ?? 'en';
  const base = makePalette(opts.name, opts.dark);
  const colors = opts.highContrast ? contrastPalette(base, opts.dark) : base;
  const multiplier = opts.textScale === 'large' ? TEXT_SCALE.large : opts.textScale === 'extraLarge' ? TEXT_SCALE.extraLarge : 1;
  const font = (size: keyof typeof textSizes) => Math.round(textSizes[size] * multiplier);
  const text = (size: keyof typeof textSizes, role: FontRole = 'body'): TextStyleFor => {
    const family = fontFor(role, language, opts.fontsLoaded ?? false);
    const fontSize = font(size);
    const devanagari = language === 'hi' || language === 'mr';
    // Daily Log: hero numbers sit tight (line height 1), page titles 1.1, card and sheet titles 1.3, everything else 1.45.
    // Devanagari needs more room above and below the letters.
    const lineFactor = devanagari ? 1.5 : size === 'hero' ? 1 : size === 'heading' ? lineHeight.tight : size === 'title' || size === 'subhead' ? lineHeight.snug : lineHeight.body;
    const track = devanagari ? 0 : size === 'hero' ? letterSpacing.hero : size === 'heading' || size === 'title' ? letterSpacing.tight : 0;
    return {
      ...(family ? { fontFamily: family } : { fontWeight: SYSTEM_WEIGHT[role] }),
      fontSize,
      lineHeight: Math.round(fontSize * lineFactor),
      ...(track ? { letterSpacing: Math.round(fontSize * track * 100) / 100 } : {}),
    };
  };
  const shadow = (level: 1 | 2) => ({ boxShadow: level === 1 ? `${colors.sh1}, inset 0 0 0 1px ${colors.cardEdge}` : `${colors.sh2}, inset 0 0 0 1px ${colors.cardEdge}` });
  return { name: opts.name, dark: opts.dark, colors, spacing, radius, touchTarget: TOUCH, font, text, space: (n) => n, shadow };
}

/** For tests and the gallery: a theme without the database. */
export function ThemeProvider({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme() { const value = useContext(ThemeContext); if (!value) throw new Error('Theme provider missing'); return value; }
