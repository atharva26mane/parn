import i18n from '../i18n';
import { resolveView } from './state';
import { readSnapshot } from './store';
import { fallbackWidget, safeWidget, type Representation, type WidgetSize } from './WaterWidget';
import { QUICK_WIDGET, SIGNALS_WIDGET, TODAY_WIDGET, quickWidget, signalsWidget, todayWidget } from './MoreWidgets';
import { NEXT_SIP_WIDGET, nextSipWidget } from './NextSipWidget';
import { TIMELINE_WIDGET, timelineWidget } from './TimelineWidget';
import { TODO_WIDGET, todoWidget } from './TodoWidget';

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
    if (widgetName === TODO_WIDGET) return todoWidget(snapshot, tl);
    if (widgetName === NEXT_SIP_WIDGET) return nextSipWidget(snapshot, { kind: 'hint' }, tl);
    if (widgetName === TIMELINE_WIDGET) return timelineWidget(snapshot, { kind: 'hint' }, tl);
    return safeWidget(resolveView(snapshot, new Date()), SIZE_BY_NAME[widgetName] ?? 'small', i18n.getFixedT(lang));
  } catch {
    return fallbackWidget(t('widget.stale'), t);
  }
}

