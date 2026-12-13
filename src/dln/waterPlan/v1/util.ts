// Small helpers of the old water plan (v1) block (index.html ~9004-9033): GAPS, MEALS, the text
// regexes, toMin, dayMin, hm, nowMin, fmt, r10, sipText, inText. The "round 2" block (~9886-9893)
// and the wp2 UI reuse the same helpers.

export const GAPS: readonly number[] = [10, 15, 20, 30, 45, 60];
export const MEALS: readonly (readonly ['breakfast' | 'lunch' | 'dinner', 'Breakfast' | 'Lunch' | 'Dinner', string])[] =
  [
    ['breakfast', 'Breakfast', '08:30'],
    ['lunch', 'Lunch', '13:00'],
    ['dinner', 'Dinner', '20:30'],
  ];
export const DARK =
  /(dark|deep|yellow|orange|brown|amber)\s+(urine|pee)|(urine|pee)[^.\n]{0,20}(dark|yellow|orange|brown|amber)/i;
export const PALE =
  /(clear|pale|white|colou?rless|transparent|light)\s+(urine|pee)|(urine|pee)[^.\n]{0,20}(clear|pale|white|colou?rless|transparent|light)/i;
export const CONSTI = /constipat|hard stool|no stool|not passed|straining|stool[^.\n]{0,20}(hard|dry|pain)/i;
export const SNACK = /\b(snack|tea|coffee|chai|biscuits?|juice|fruit|banana|apple|nuts)\b/i;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function pad(n: number): string {
  return (n < 10 ? '0' : '') + n;
}

/** "HH:MM" -> minutes from midnight; null when the hour is not a number. */
export function toMin(t: unknown): number | null {
  const p = String(t || '').split(':');
  const h = parseInt(p[0], 10);
  const m = parseInt(p[1], 10);
  if (isNaN(h)) return null;
  return h * 60 + (isNaN(m) ? 0 : m);
}

/** Day minutes: the day starts at 4 AM, so 01:30 is 1530. */
export function dayMin(t: unknown): number | null {
  const m = toMin(t);
  return m === null ? null : m < 240 ? m + 1440 : m;
}

/** Minutes -> "HH:MM" (wraps past midnight). */
export function hm(m: number): string {
  m = Math.round(m);
  m = ((m % 1440) + 1440) % 1440;
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
}

/** Day minutes of a moment, with seconds (the plan uses fractions). */
export function nowMinOf(d: Date): number {
  const m = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  return m < 240 ? m + 1440 : m;
}

/** 2500 -> "2,500" */
export function fmtMl(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Round to 10 ml, at least 10 (0 for nothing). */
export function r10(x: number): number {
  return x <= 0 ? 0 : Math.max(10, Math.round(x / 10) * 10);
}

/** How a drink feels: "a sip or two" ... "a big glass". */
export function sipText(ml: number): string {
  if (ml <= 0) return '';
  if (ml <= 20) return 'a sip or two';
  if (ml <= 45) return '2 to 3 sips';
  if (ml <= 80) return '2 to 3 mouthfuls';
  if (ml <= 140) return 'half a glass';
  if (ml <= 210) return 'a small glass';
  if (ml <= 300) return 'a glass';
  return 'a big glass';
}

/** "now", "in 25 min", "in 1 h 5 min" */
export function inText(mins: number): string {
  mins = Math.max(0, Math.round(mins));
  if (mins < 1) return 'now';
  if (mins < 60) return 'in ' + mins + ' min';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return 'in ' + h + ' h' + (m ? ' ' + m + ' min' : '');
}

/** First letter upper case (the old `.replace(/^./, c => c.toUpperCase())`). */
export function cap(s: string): string {
  return s.replace(/^./, (c) => c.toUpperCase());
}
