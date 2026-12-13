// Time helpers of the check-in block (index.html ~11765-11769): `toMin`, `hm`, `nowMin`, `fix`, `fmtT`.
import { pad2 } from '../time/day';

/** "HH:MM" -> minutes, or null when the hour is not a number. */
export function ckToMin(t: unknown): number | null {
  const p = String(t || '').split(':');
  const h = parseInt(p[0], 10);
  const m = parseInt(p[1], 10);
  if (isNaN(h)) return null;
  return h * 60 + (isNaN(m) ? 0 : m);
}
/** minutes -> "HH:MM" (wraps around the day) */
export function hm(m: number): string {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
}
/** now in day minutes (00:00-03:59 = 1440+) */
export function ckNowMin(now: Date): number {
  const m = now.getHours() * 60 + now.getMinutes();
  return m < 240 ? m + 1440 : m;
}
/** day minutes from plain minutes */
export function fix(m: number | null): number | null {
  return m == null ? null : m < 240 ? m + 1440 : m;
}
/** "1:00 pm"; junk is returned as given */
export function fmtT(t: string | null | undefined): string {
  const p = String(t || '').split(':');
  const h = +p[0];
  if (p.length < 2 || isNaN(h)) return t || '';
  return (h % 12 || 12) + ':' + p[1] + ' ' + (h < 12 ? 'am' : 'pm');
}
