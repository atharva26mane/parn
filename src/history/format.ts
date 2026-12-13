// Dates in Daily Log Next's History style, in the app's language: "Saturday 12 Dec 2026", "Tue 8 Dec 2026",
// "Thursday 26 Nov" and "26 Nov 2026".
import { keyToDate } from '../logic/dates';

const part = (lang: string, key: string, o: Intl.DateTimeFormatOptions) => keyToDate(key).toLocaleDateString(lang, o);
const dayNum = (key: string) => String(Number(key.slice(8)));
const mon = (lang: string, key: string) => part(lang, key, { month: 'short' }).replace(/\.$/, '');
const year = (key: string) => key.slice(0, 4);

/** "Saturday" */
export const weekdayLong = (lang: string, key: string) => part(lang, key, { weekday: 'long' });
/** "Saturday 12 Dec 2026" */
export const longDay = (lang: string, key: string) => `${weekdayLong(lang, key)} ${dayNum(key)} ${mon(lang, key)} ${year(key)}`;
/** "Tue 8 Dec 2026" */
export const shortDayYear = (lang: string, key: string) => `${part(lang, key, { weekday: 'short' })} ${dayNum(key)} ${mon(lang, key)} ${year(key)}`;
/** "Tue 8 Dec" */
export const shortDay = (lang: string, key: string) => `${part(lang, key, { weekday: 'short' })} ${dayNum(key)} ${mon(lang, key)}`;
/** "Thursday 26 Nov" */
export const dayMonth = (lang: string, key: string) => `${weekdayLong(lang, key)} ${dayNum(key)} ${mon(lang, key)}`;
/** "26 Nov 2026" */
export const dateYear = (lang: string, key: string) => `${dayNum(key)} ${mon(lang, key)} ${year(key)}`;
