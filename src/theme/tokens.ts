// Layout and type tokens. Components use these only: no raw colours, no spacing outside the scale.
export type Space = 4 | 8 | 12 | 16 | 20 | 24 | 32 | 40 | 48;
export const SPACE: readonly Space[] = [4, 8, 12, 16, 20, 24, 32, 40, 48];

export const radius = { sm: 12, md: 20, card: 28, pill: 999 } as const;

/** Every tappable thing is at least this tall and wide. */
export const TOUCH = 48;
export const TOUCH_MIN = 44;

export const textSizes = { caption: 13, label: 15, body: 16, subhead: 18, title: 22, heading: 28, display: 36, hero: 56 } as const;
export type TextSize = keyof typeof textSizes;

/**
 * Fonts. Bricolage Grotesque for headings and big numbers, Instrument Sans for everything else.
 * Neither has Devanagari letters, so Hindi and Marathi use the phone's own font.
 */
export const FONT_FILES = {
  display: 'BricolageGrotesque_800ExtraBold',
  displayBold: 'BricolageGrotesque_700Bold',
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemi: 'InstrumentSans_600SemiBold',
  bodyBold: 'InstrumentSans_700Bold',
} as const;
export type FontRole = keyof typeof FONT_FILES;

export function fontFor(role: FontRole, language: string, loaded: boolean): string | undefined {
  if (!loaded || language === 'hi' || language === 'mr') return undefined;
  return FONT_FILES[role];
}

/** Font weight to use when the custom font is not in use (system font). */
export const SYSTEM_WEIGHT: Record<FontRole, '400' | '500' | '600' | '700' | '800'> = {
  display: '800',
  displayBold: '700',
  body: '400',
  bodyMedium: '500',
  bodySemi: '600',
  bodyBold: '700',
};
