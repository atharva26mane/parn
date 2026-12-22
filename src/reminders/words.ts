// Alert words that the screens and the alerts share. No screen code here, so the background tasks can use it.
import type { TFunction } from 'i18next';
import { mealWhen } from '../add/describe';
import { formatTime } from '../lib/water';
import type { Med } from '../dln/track/meds';
import type { MealLink, MealReason } from './mealLink';

/** A meal reminder's reason today: "After lunch · moved to 13:52", or the plain gap ("20 min after lunch"). */
export function mealLine(t: TFunction, link: Pick<MealLink, 'side' | 'gap' | 'meal'>, why: MealReason | null): string {
  if (why?.moved && why.at) return t(`reminders.meal.moved.${why.side}`, { meal: t(`reminders.meal.meals.${why.meal}`), time: formatTime(why.at) });
  const w = mealWhen(t, link as MealLink);
  return w.charAt(0).toLocaleUpperCase() + w.slice(1);
}

/** A medicine dose alert, as Daily Log Next: title the medicine's name, body "1 tab, your dose for 9:00 AM. Running low: 3 left." */
export function doseWords(t: TFunction, m: Pick<Med, 'name' | 'dose' | 'stock'>, time: string, low: boolean): { head: string; body: string } {
  const main = m.dose ? t('reminders.med.body', { dose: m.dose, time }) : t('reminders.med.bodyNoDose', { time });
  return { head: m.name, body: low ? `${main} ${t('reminders.med.low', { count: m.stock ?? 0 })}` : main };
}
