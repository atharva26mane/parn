import i18n from '../i18n';
import { resolveView } from './state';
import { readSnapshot } from './store';
import { fallbackWidget, safeWidget, type Representation, type WidgetSize } from './WaterWidget';
import { QUICK_WIDGET, SIGNALS_WIDGET, TODAY_WIDGET, quickWidget, signalsWidget, todayWidget } from './MoreWidgets';

const SIZE_BY_NAME: Record<string, WidgetSize> = { ParnWaterSmall: 'small', ParnWaterMedium: 'medium', ParnWaterLarge: 'large' };

/** What to draw right now, from the saved snapshot only. Never throws; a missing or broken snapshot gives a plain-text state. */
export async function representationFor(widgetName: string): Promise<Representation> {
  const t = i18n.getFixedT('en');
  try {
    const snapshot = await readSnapshot();
    const lang = snapshot?.k ?? 'en';
    const tl = i18n.getFixedT(lang);
    if (widgetName === QUICK_WIDGET) return quickWidget(snapshot, { kind: 'hint' }, tl);
    if (widgetName === SIGNALS_WIDGET) return signalsWidget(!!snapshot, { kind: 'hint' }, tl, snapshot?.th);
    if (widgetName === TODAY_WIDGET) return todayWidget(snapshot, tl);
    return safeWidget(resolveView(snapshot, new Date()), SIZE_BY_NAME[widgetName] ?? 'small', i18n.getFixedT(lang));
  } catch {
    return fallbackWidget(t('widget.stale'), t);
  }
}

