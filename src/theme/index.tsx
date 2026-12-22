import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, View, type ColorSchemeName } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import i18n, { type LanguageCode } from '../i18n';
import { getDb, getSetting, setSetting } from '../db';
import { setHapticsEnabled } from '../lib/haptics';
import { darkPalette, lightPalette, makePalette, THEME_NAMES, type Palette, type ThemeName } from './palettes';
import { buildTheme, ThemeContext, type TextScale } from './core';

export { darkPalette, lightPalette, makePalette, THEME_NAMES, type Palette, type ThemeName };
export { textSizes } from './tokens';
export { buildTheme, radius, spacing, ThemeProvider, useTheme, type TextScale, type TextStyleFor, type Theme } from './core';

export type ThemeMode = 'system' | 'light' | 'dark';

/** Daily Log Next is light until someone picks dark. Follow phone and Dark stay as choices. */
export const DEFAULT_MODE: ThemeMode = 'light';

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

const PreferencesContext = createContext<Preferences | null>(null);
const key = (name: string, userId: string) => `${name}:${userId}`;

export function PreferencesProvider({ userId, fontsLoaded = false, children }: { userId: string; fontsLoaded?: boolean; children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(DEFAULT_MODE);
  const [themeName, setThemeNameState] = useState<ThemeName>('forest');
  const [highContrast, setHighContrastState] = useState(false);
  const [textScale, setTextScaleState] = useState<TextScale>('normal');
  const [haptics, setHapticsState] = useState(true);
  const [language, setLanguageState] = useState<LanguageCode>((i18n.language as LanguageCode) || 'en');
  // The saved look is read before anything is drawn, so the app never flashes Forest first and then jumps to the saved theme.
  const [loaded, setLoaded] = useState(false);
  const [system, setSystem] = useState<ColorSchemeName>(Appearance.getColorScheme() ?? 'light');
  useEffect(() => Appearance.addChangeListener(({ colorScheme }) => setSystem(colorScheme ?? 'light')).remove, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
      const db = await getDb();
      const [m, hc, scale, lang, name, hap] = await Promise.all(['theme', 'highContrast', 'textScale', 'language', 'themeName', 'haptics'].map((n) => getSetting(db, key(n, userId))));
      if (m === 'system' || m === 'light' || m === 'dark') setModeState(m);
      if (hc === 'true') setHighContrastState(true);
      if (scale === 'large' || scale === 'extraLarge') setTextScaleState(scale);
      if (name && (THEME_NAMES as readonly string[]).includes(name)) setThemeNameState(name as ThemeName);
      if (hap === 'false') { setHapticsState(false); setHapticsEnabled(false); }
      if (lang === 'en' || lang === 'hi' || lang === 'mr') { setLanguageState(lang); await i18n.changeLanguage(lang); }
      } finally {
        if (active) setLoaded(true);
      }
    })();
    return () => { active = false; };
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
  // Until the saved look is known, only the page colour shows (Forest light, the default, as on the loading screen).
  if (!loaded) return <View style={{ flex: 1, backgroundColor: theme.colors.bg }} />;
  return (
    <PreferencesContext.Provider value={preferences}>
      <ThemeContext.Provider value={theme}>
        {/* The status bar follows the app's look, not the phone's: dark icons on a light page, light ones on a dark page. */}
        <StatusBar style={theme.dark ? 'light' : 'dark'} />
        {children}
      </ThemeContext.Provider>
    </PreferencesContext.Provider>
  );
}

export function usePreferences() { const value = useContext(PreferencesContext); if (!value) throw new Error('Preferences provider missing'); return value; }
