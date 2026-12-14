// AI personality, from Daily Log Next (src/lib/ai/tone.ts): only a tone line at the end of the system prompt.
// It never changes which actions the AI may use or any rule. The names and descriptions are in i18n (aiSettings.tone.*).
export type ToneId = 'calm' | 'coach' | 'short';
export const TONES: readonly ToneId[] = ['calm', 'coach', 'short'];

const LINES: Readonly<Record<ToneId, string>> = {
  calm: 'TONE: Speak in a calm, gentle and reassuring way, in short plain sentences. This only changes how you word your reply. It never changes which actions you may use or any rule above.',
  coach: 'TONE: Speak like a friendly, upbeat coach: positive and encouraging, with at most one short cheer. This only changes how you word your reply. It never changes which actions you may use or any rule above.',
  short: 'TONE: Keep every reply as short as possible: one short sentence, no extra advice. This only changes how you word your reply. It never changes which actions you may use or any rule above.',
};

export const isTone = (v: unknown): v is ToneId => typeof v === 'string' && (TONES as readonly string[]).includes(v);
/** A saved tone, or Calm. Unlike the old page, a saved Coach or Short is kept (Daily Log Next marks the reset as an old bug). */
export const toneOf = (v: unknown): ToneId => (isTone(v) ? v : 'calm');
export const toneLine = (v: unknown): string => LINES[toneOf(v)];
