import i18n from '../i18n';
import { resolveView } from './state';
import { readSnapshot } from './store';
import { fallbackWidget, safeWidget, type Representation, type WidgetSize } from './WaterWidget';
import { safeTodayWidget, TODAY_WIDGET } from './TodayWidget';

const SIZE_BY_NAME: Record<string, WidgetSize> = { ParnWaterSmall: 'small', ParnWaterMedium: 'medium', ParnWaterLarge: 'large' };

/** What to draw right now, from the saved snapshot only. Never throws; a missing or broken snapshot gives a plain-text state. */
export async function representationFor(widgetName: string): Promise<Representation> {
  const t = i18n.getFixedT('en');
  try {
    const snapshot = await readSnapshot();
    const lang = snapshot?.k ?? 'en';
    const view = resolveView(snapshot, new Date());
    if (widgetName === TODAY_WIDGET) return safeTodayWidget(view, i18n.getFixedT(lang));
    return safeWidget(view, SIZE_BY_NAME[widgetName] ?? 'small', i18n.getFixedT(lang));
  } catch {
    return fallbackWidget(t('widget.stale'), t);
  }
}

