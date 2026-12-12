import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';
import i18n, { type LanguageCode } from '../i18n';
import { getDb, getSetting, setSetting } from '../db';
import { setHapticsEnabled } from '../lib/haptics';
import { contrastPalette, darkPalette, lightPalette, makePalette, THEME_NAMES, type Palette, type ThemeName } from './palettes';
import { fontFor, radius as kitRadius, SYSTEM_WEIGHT, textSizes, TOUCH, type FontRole, type Space } from './tokens';

export { darkPalette, lightPalette, makePalette, THEME_NAMES, type Palette, type ThemeName };
export { textSizes };

export type ThemeMode = 'system' | 'light' | 'dark';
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

type Preferences = {
  mode: ThemeMode;
  themeName: ThemeName;
  highContrast: boolean;
  textScale: TextScale;
  language: LanguageCode;
  haptics: boolean;
  setMode: (value: ThemeMode) => void;
  setThemeName: (value: ThemeName) => void;
  setHighContrast: (value: boolean) => void;
  setTextScale: (value: TextScale) => void;
  setLanguage: (value: LanguageCode) => void;
  setHaptics: (value: boolean) => void;
};

const ThemeContext = createContext<Theme | null>(null);
const PreferencesContext = createContext<Preferences | null>(null);
const key = (name: string, userId: string) => `${name}:${userId}`;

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

export function PreferencesProvider({ userId, fontsLoaded = false, children }: { userId: string; fontsLoaded?: boolean; children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [themeName, setThemeNameState] = useState<ThemeName>('forest');
  const [highContrast, setHighContrastState] = useState(false);
  const [textScale, setTextScaleState] = useState<TextScale>('normal');
  const [haptics, setHapticsState] = useState(true);
  const [language, setLanguageState] = useState<LanguageCode>((i18n.language as LanguageCode) || 'en');
  const [system, setSystem] = useState<ColorSchemeName>(Appearance.getColorScheme() ?? 'light');
  useEffect(() => Appearance.addChangeListener(({ colorScheme }) => setSystem(colorScheme ?? 'light')).remove, []);
  useEffect(() => {
    void (async () => {
      const db = await getDb();
      const [m, hc, scale, lang, name, hap] = await Promise.all(['theme', 'highContrast', 'textScale', 'language', 'themeName', 'haptics'].map((n) => getSetting(db, key(n, userId))));
      if (m === 'system' || m === 'light' || m === 'dark') setModeState(m);
      if (hc === 'true') setHighContrastState(true);
      if (scale === 'large' || scale === 'extraLarge') setTextScaleState(scale);
      if (name && (THEME_NAMES as readonly string[]).includes(name)) setThemeNameState(name as ThemeName);
      if (hap === 'false') { setHapticsState(false); setHapticsEnabled(false); }
      if (lang === 'en' || lang === 'hi' || lang === 'mr') { setLanguageState(lang); await i18n.changeLanguage(lang); }
    })();
  }, [userId]);
  const save = useCallback((name: string, value: string) => { void getDb().then((db) => setSetting(db, key(name, userId), value)); }, [userId]);
  const preferences = useMemo<Preferences>(() => ({
    mode, themeName, highContrast, textScale, language, haptics,
    setMode: (v) => { setModeState(v); save('theme', v); },
    setThemeName: (v) => { setThemeNameState(v); save('themeName', v); },
    setHighContrast: (v) => { setHighContrastState(v); save('highContrast', String(v)); },
    setTextScale: (v) => { setTextScaleState(v); save('textScale', v); },
    setLanguage: (v) => { setLanguageState(v); void i18n.changeLanguage(v); save('language', v); },
    setHaptics: (v) => { setHapticsState(v); setHapticsEnabled(v); save('haptics', String(v)); },
  }), [mode, themeName, highContrast, textScale, language, haptics, save]);
  const isDark = mode === 'dark' || (mode === 'system' && system === 'dark');
  const theme = useMemo(() => buildTheme({ name: themeName, dark: isDark, highContrast, textScale, language, fontsLoaded }), [themeName, isDark, highContrast, textScale, language, fontsLoaded]);
  return <PreferencesContext.Provider value={preferences}><ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider></PreferencesContext.Provider>;
}

/** For tests and the gallery: a theme without the database. */
export function ThemeProvider({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme() { const value = useContext(ThemeContext); if (!value) throw new Error('Theme provider missing'); return value; }
export function usePreferences() { const value = useContext(PreferencesContext); if (!value) throw new Error('Preferences provider missing'); return value; }
