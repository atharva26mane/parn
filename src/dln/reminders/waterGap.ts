// Smart water gap. Ports `DARK`, `PALE`, `CONSTI`, `waterGap` (window.__waterGapFor) and `modeGap` from the reminders
// block (index.html ~6529-6565).

export const DARK =
  /(dark|deep|yellow|orange|brown|amber)\s+(urine|pee)|(urine|pee)[^.\n]{0,20}(dark|yellow|orange|brown|amber)/i;
export const PALE =
  /(clear|pale|white|colou?rless|transparent|light)\s+(urine|pee)|(urine|pee)[^.\n]{0,20}(clear|pale|white|colou?rless|transparent|light)/i;
export const CONSTI = /constipat|hard stool|no stool|not passed|straining|stool[^.\n]{0,20}(hard|dry|pain)/i;

/** ctx: minutes since midnight (no 4 AM shift) for now / wake / bed; texts = yesterday's and today's entries, newest last. */
export interface GapCtx {
  now: number;
  wake: number;
  bed: number;
  target: number;
  total: number;
  activity?: string;
  texts?: readonly string[];
}

export interface Gap {
  gap: number;
  reasons: string[];
  urine?: '' | 'dark' | 'pale';
  consti?: boolean;
}

/** Starts at 120 min; -20 active, -25 behind, +30 ahead, -30 dark urine, +40 pale urine, -20 constipation; 60-180, step 5. */
export function waterGap(c: GapCtx): Gap {
  let gap = 120;
  const why: string[] = [];
  const span = Math.max(240, c.bed - c.wake);
  const frac = Math.min(1, Math.max(0, (c.now - c.wake) / span));
  const expected = c.target * frac;
  if (c.activity === 'active') {
    gap -= 20;
    why.push('you are very active');
  }
  if (c.total < expected * 0.7) {
    gap -= 25;
    why.push('you are behind for this time of day');
  } else if (c.total > expected * 1.1 && c.total > 0) {
    gap += 30;
    why.push('you are ahead of pace');
  }
  let urine: '' | 'dark' | 'pale' = '';
  for (const t of c.texts || []) {
    if (DARK.test(t)) urine = 'dark';
    else if (PALE.test(t)) urine = 'pale';
  }
  if (urine === 'dark') {
    gap -= 30;
    why.push('your urine was dark');
  }
  if (urine === 'pale') {
    gap += 40;
    why.push('your urine was pale, so you are well hydrated');
  }
  const consti = (c.texts || []).some((t) => CONSTI.test(t));
  if (consti) {
    gap -= 20;
    why.push('constipation needs steady water');
  }
  gap = Math.min(180, Math.max(60, Math.round(gap / 5) * 5));
  return { gap, reasons: why, urine, consti };
}

/** The water reminder mode: "smart" (or junk) uses the smart gap; "60" / "120" / "180" is a fixed gap. */
export function modeGap(c: GapCtx, mode: string | undefined): Gap {
  const m = mode || 'smart';
  if (m !== 'smart' && +m) return { gap: +m, reasons: [] };
  return waterGap(c);
}

/** The note under the mode buttons in Settings > Reminders. */
export function smartNote(mode: string | undefined, plan: Gap): string {
  const m = mode || 'smart';
  return m === 'smart'
    ? 'Smart gap right now: about ' +
        plan.gap +
        ' minutes' +
        (plan.reasons.length ? ' (' + plan.reasons.join(', ') + ')' : '') +
        '. It adapts to your day, urine colour and constipation if you log them. Only between your wake and bed time.'
    : 'A reminder every ' + +m / 60 + ' hour(s) while you are behind your goal, between your wake and bed time.';
}
