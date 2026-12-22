import i18n from '../i18n';
import { getSetting } from '../db/profile';
import type { Db } from '../db/types';
import { makePalette, THEME_NAMES, type Palette, type ThemeName } from '../theme/palettes';
import { getStopAfter, stopAfterMs } from './alerts';
import type { CallColors, CallSpec } from './call';

function colors(p: Palette): CallColors {
  return { bg: p.bg, text: p.text, text2: p.text2, accent: p.accent, onAccent: p.onAccent, line: p.line };
}

export type CallLook = Pick<CallSpec, 'stopMs' | 'mode' | 'light' | 'dark' | 'channels'>;

/** The user's theme, light/dark choice, stop time and channel names, read once per sync. */
export async function callLook(db: Db, userId: string, lang: string): Promise<CallLook> {
  const [name, mode, stop] = await Promise.all([getSetting(db, `themeName:${userId}`), getSetting(db, `theme:${userId}`), getStopAfter(db, userId)]);
  const theme: ThemeName = name && (THEME_NAMES as readonly string[]).includes(name) ? (name as ThemeName) : 'forest';
  const t = i18n.getFixedT(lang);
  return {
    stopMs: stopAfterMs(stop),
    mode: mode === 'light' || mode === 'dark' ? mode : 'system',
    light: colors(makePalette(theme, false)),
    dark: colors(makePalette(theme, true)),
    channels: { loud: t('alerts.channel.loud'), full: t('alerts.channel.full'), quiet: t('alerts.channel.quiet') },
  };
}

export function callSpec(look: CallLook, words: { title: string; body: string; done: string; snooze: string; kicker?: string }, data: unknown): CallSpec {
  return { ...look, ...words, data: JSON.stringify(data) };
}
