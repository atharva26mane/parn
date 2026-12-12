// Colour values shared by the app and the home screen widget. Change them here only.
// The new look follows Daily Log's redesign: a soft grey page, white cards, near-black ink,
// and one accent per theme (forest, volcano, himalaya), each in light and dark.

export type ThemeName = 'forest' | 'volcano' | 'himalaya';
export const THEME_NAMES: readonly ThemeName[] = ['forest', 'volcano', 'himalaya'];

export type Palette = {
  background: string; // the page
  surface: string; // cards
  surfaceAlt: string; // a quiet fill inside a card (chips, segmented tracks)
  text: string;
  muted: string;
  border: string;
  primary: string; // the main action
  onPrimary: string;
  accent: string; // the theme colour
  accentSoft: string; // a light wash of the theme colour
  onAccent: string;
  water: string;
  warm: string;
  success: string;
  warning: string;
  danger: string;
  offline: string;
  scrim: string; // behind sheets
};

const lightBase = {
  background: '#ECEDEE',
  surface: '#FFFFFF',
  surfaceAlt: '#F3F3F1',
  text: '#111111',
  muted: '#5B5C60',
  border: '#D9DADC',
  primary: '#111111',
  onPrimary: '#FFFFFF',
  water: '#2F7FA3',
  warm: '#8E3D1C',
  success: '#1D6A33',
  warning: '#9A5300',
  danger: '#B3261E',
  offline: '#5E6864',
  scrim: 'rgba(17,17,17,0.45)',
};

const darkBase = {
  background: '#0F1011',
  surface: '#1B1C1E',
  surfaceAlt: '#26272A',
  text: '#F4F4F5',
  muted: '#B0B1B6',
  border: '#34353A',
  primary: '#F4F4F5',
  onPrimary: '#111111',
  water: '#7CC3E3',
  warm: '#F0A27E',
  success: '#8DD6A8',
  warning: '#F3B45B',
  danger: '#FF8A80',
  offline: '#BBC6C1',
  scrim: 'rgba(0,0,0,0.6)',
};

// [accent, accentSoft, onAccent]
const accents: Record<ThemeName, { light: [string, string, string]; dark: [string, string, string] }> = {
  forest: { light: ['#40513B', '#E3EBDA', '#FFFFFF'], dark: ['#9DC08B', '#24301F', '#10200C'] },
  volcano: { light: ['#B4400E', '#F7DFCF', '#FFFFFF'], dark: ['#F2884A', '#3A2116', '#2A1205'] },
  himalaya: { light: ['#3C5A73', '#DCE7EF', '#FFFFFF'], dark: ['#9CC2DE', '#1C2A35', '#0C1A24'] },
};

export function makePalette(name: ThemeName, dark: boolean): Palette {
  const [accent, accentSoft, onAccent] = accents[name][dark ? 'dark' : 'light'];
  return { ...(dark ? darkBase : lightBase), accent, accentSoft, onAccent };
}

/** High contrast keeps the theme accent but pushes text and borders to full strength. */
export function contrastPalette(p: Palette, dark: boolean): Palette {
  return dark
    ? { ...p, background: '#000000', surface: '#101010', surfaceAlt: '#1A1A1A', text: '#FFFFFF', muted: '#FFFFFF', border: '#FFFFFF' }
    : { ...p, background: '#FFFFFF', surface: '#FFFFFF', surfaceAlt: '#F0F0F0', text: '#000000', muted: '#222222', border: '#000000' };
}

export const lightPalette: Palette = makePalette('forest', false);
export const darkPalette: Palette = makePalette('forest', true);
