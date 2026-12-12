// Layout and type tokens, copied from Daily Log's design kit (design/tokens.css) so both apps match.
// Components use these only: no raw colours, no spacing outside the scale.
export type Space = 4 | 8 | 12 | 16 | 20 | 24 | 32 | 40 | 48;
export const SPACE: readonly Space[] = [4, 8, 12, 16, 20, 24, 32, 40, 48];

/** Radius. Daily Log: --r-sm 10, --r-md 14, --r-lg 20, --r-xl 28, --r-pill. */
export const radius = {
  sm: 10, // tile icon boxes, small controls
  md: 14, // inputs, list rows, tiles, week days
  lg: 20, // cards
  xl: 28, // sheets, tab bar
  pill: 999, // buttons, chips, switches
  // Which radius each kind of thing uses
  btn: 999,
  card: 20,
  chip: 999,
  input: 14,
  tile: 14,
  sheet: 28,
} as const;

/** Sizes. Daily Log: --tap, --ctl-h, --ctl-h-sm, --icon-*, --tabbar-h, --fab. */
export const size = {
  tap: 44, // smallest tap target
  control: 48, // buttons and inputs
  controlSmall: 36, // chips (still padded to 44 for the tap)
  iconSm: 18,
  iconMd: 22,
  iconLg: 28,
  tabBar: 64,
  fab: 52,
  line: 1,
  focus: 3,
  setIcon: 32, // round icon in a settings row
  rowMin: 56, // settings row
  swipeMin: 64, // swipe row
  tileMin: 88,
  dayMin: 72,
  dayRing: 36,
  switchW: 52,
  switchH: 32,
  knob: 24,
  thumb: 28,
  moodArt: 240, // the mood shape, at most 64% of the screen width
  moodTrack: 10,
  moodThumb: 30,
  track: 8,
  dot: 10,
  badge: 18,
  handleW: 40,
  handleH: 5,
} as const;

/** Every tappable thing is at least this tall and wide. */
export const TOUCH = size.control;
export const TOUCH_MIN = size.tap;

/**
 * Type sizes. Daily Log name in brackets:
 * badge (2xs) 11, caption (xs) 12, label (sm) 14, body (md) 16, subhead (lg) 18, title (xl) 22, heading (2xl) 30, hero 56.
 */
export const textSizes = { badge: 11, caption: 12, label: 14, body: 16, subhead: 18, title: 22, heading: 30, hero: 56 } as const;
export type TextSize = keyof typeof textSizes;

/** Line heights and letter spacing (em, multiplied by the size). */
export const lineHeight = { tight: 1.1, snug: 1.3, body: 1.45 } as const;
export const letterSpacing = { tight: -0.02, hero: -0.035 } as const;

/**
 * Font: Plus Jakarta Sans, the one Daily Log picked. It has no Devanagari letters, so Hindi and Marathi use the phone's own font.
 * Roles map to weights: body 400, bodyMedium 500, bodySemi 600, bodyBold 700, display 800 (heavy), displayBold 700.
 */
export const FONT_FILES = {
  display: 'PlusJakartaSans_800ExtraBold',
  displayBold: 'PlusJakartaSans_700Bold',
  body: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_500Medium',
  bodySemi: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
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
