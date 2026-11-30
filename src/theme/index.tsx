import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';
import i18n, { type LanguageCode } from '../i18n';
import { getDb, getSetting, setSetting } from '../db';

export type ThemeMode = 'system' | 'light' | 'dark';
export type TextScale = 'normal' | 'large' | 'extraLarge';
export type Palette = { background: string; surface: string; text: string; muted: string; border: string; primary: string; onPrimary: string; success: string; warning: string; offline: string };
export type Theme = { colors: Palette; spacing: typeof spacing; radius: typeof radius; touchTarget: number; font: (size: keyof typeof textSizes) => number };

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { sm: 10, md: 16, pill: 999 };
export const textSizes = { caption: 13, body: 16, title: 22, heading: 28 };

export const lightPalette: Palette = { background: '#F7F4EA', surface: '#FFFFFF', text: '#17352B', muted: '#52655D', border: '#C8D5CA', primary: '#28704B', onPrimary: '#FFFFFF', success: '#28704B', warning: '#A55D00', offline: '#5E6864' };
export const darkPalette: Palette = { background: '#13231E', surface: '#1D322A', text: '#F3F6EE', muted: '#C1CCC4', border: '#50665B', primary: '#83C99E', onPrimary: '#10261A', success: '#8DD6A8', warning: '#F3B45B', offline: '#BBC6C1' };
const contrastLight: Palette = { ...lightPalette, background: '#FFFFFF', text: '#000000', muted: '#222222', border: '#000000', primary: '#005B2A', onPrimary: '#FFFFFF' };
const contrastDark: Palette = { ...darkPalette, background: '#000000', surface: '#101010', text: '#FFFFFF', muted: '#FFFFFF', border: '#FFFFFF', primary: '#7CFFAD', onPrimary: '#000000' };

type Preferences = { mode: ThemeMode; highContrast: boolean; textScale: TextScale; language: LanguageCode; setMode: (value: ThemeMode) => void; setHighContrast: (value: boolean) => void; setTextScale: (value: TextScale) => void; setLanguage: (value: LanguageCode) => void };
const ThemeContext = createContext<Theme | null>(null);
const PreferencesContext = createContext<Preferences | null>(null);
const key = (name: string, userId: string) => `${name}:${userId}`;

export function PreferencesProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [highContrast, setHighContrastState] = useState(false);
  const [textScale, setTextScaleState] = useState<TextScale>('normal');
  const [language, setLanguageState] = useState<LanguageCode>((i18n.language as LanguageCode) || 'en');
  const [system, setSystem] = useState<ColorSchemeName>(Appearance.getColorScheme() ?? 'light');
  useEffect(() => Appearance.addChangeListener(({ colorScheme }) => setSystem(colorScheme ?? 'light')).remove, []);
  useEffect(() => { void (async () => { const db = await getDb(); const [m, hc, scale, lang] = await Promise.all(['theme', 'highContrast', 'textScale', 'language'].map((n) => getSetting(db, key(n, userId)))); if (m === 'system' || m === 'light' || m === 'dark') setModeState(m); if (hc === 'true') setHighContrastState(true); if (scale === 'large' || scale === 'extraLarge') setTextScaleState(scale); if (lang === 'en' || lang === 'hi' || lang === 'mr') { setLanguageState(lang); await i18n.changeLanguage(lang); } })(); }, [userId]);
  const save = useCallback((name: string, value: string) => { void getDb().then((db) => setSetting(db, key(name, userId), value)); }, [userId]);
  const preferences = useMemo<Preferences>(() => ({ mode, highContrast, textScale, language, setMode: (v) => { setModeState(v); save('theme', v); }, setHighContrast: (v) => { setHighContrastState(v); save('highContrast', String(v)); }, setTextScale: (v) => { setTextScaleState(v); save('textScale', v); }, setLanguage: (v) => { setLanguageState(v); void i18n.changeLanguage(v); save('language', v); } }), [mode, highContrast, textScale, language, save]);
  const isDark = mode === 'dark' || (mode === 'system' && system === 'dark');
  const colors = highContrast ? (isDark ? contrastDark : contrastLight) : (isDark ? darkPalette : lightPalette);
  const multiplier = textScale === 'large' ? 1.15 : textScale === 'extraLarge' ? 1.3 : 1;
  const theme = useMemo<Theme>(() => ({ colors, spacing, radius, touchTarget: 48, font: (size) => Math.round(textSizes[size] * multiplier) }), [colors, multiplier]);
  return <PreferencesContext.Provider value={preferences}><ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider></PreferencesContext.Provider>;
}
export function useTheme() { const value = useContext(ThemeContext); if (!value) throw new Error('Theme provider missing'); return value; }
export function usePreferences() { const value = useContext(PreferencesContext); if (!value) throw new Error('Preferences provider missing'); return value; }
