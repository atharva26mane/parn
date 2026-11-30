import type { TFunction } from 'i18next';
import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import { darkPalette, lightPalette, type Palette } from '../theme';
import type { WidgetView } from './state';

export type WidgetSize = 'small' | 'medium' | 'large';
export const WIDGET_NAMES: Record<WidgetSize, string> = { small: 'ParnWaterSmall', medium: 'ParnWaterMedium', large: 'ParnWaterLarge' };
export const ACTION_LOG_NEXT = 'LOG_NEXT_SIP';

type Colors = Record<keyof Palette, ColorProp>;
const MIN_TAP = 44; // dp

/** One line of plain text for states that replace the numbers. Null when the numbers are shown. */
export function stateLine(view: WidgetView, t: TFunction): string | null {
  switch (view.kind) {
    case 'start': return t('widget.start');
    case 'stale': return t('widget.stale');
    case 'goalReached': return t('widget.goalReached');
    case 'beforeWake': return t('widget.beforeWake', { time: view.snapshot.w });
    case 'noMore': return t('widget.noMore');
    default: return null;
  }
}

function Content({ view, size, t, c }: { view: WidgetView; size: WidgetSize; t: TFunction; c: Colors }) {
  const line = stateLine(view, t);
  const snap = 'snapshot' in view ? view.snapshot : null;
  const showNumbers = snap !== null;
  const pct = snap ? Math.max(0, Math.min(100, Math.round((snap.t / Math.max(1, snap.g)) * 100))) : 0;
  const progress = snap ? t('widget.progress', { total: snap.t, goal: snap.g }) : '';
  const canLog = view.kind === 'normal';
  const button = (
    <FlexWidget
      clickAction={canLog ? ACTION_LOG_NEXT : 'OPEN_APP'}
      accessibilityLabel={canLog ? t('widget.logNextA11y', { ml: snap?.n?.ml ?? 0 }) : t('widget.openA11y')}
      style={{ height: MIN_TAP, width: 'match_parent', backgroundColor: c.primary, borderRadius: 22, justifyContent: 'center', alignItems: 'center', marginTop: 6 }}
    >
      <TextWidget text={canLog ? t('widget.logNext') : t('widget.open')} style={{ fontSize: 15, fontWeight: '700', color: c.onPrimary }} maxLines={1} />
    </FlexWidget>
  );
  return (
    <FlexWidget clickAction="OPEN_APP" accessibilityLabel={t('widget.openA11y')} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.background, borderRadius: 20, padding: 12, flexDirection: 'column', justifyContent: 'space-between' }}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'column' }}>
        {showNumbers ? (
          <>
            <TextWidget text={progress} style={{ fontSize: 16, fontWeight: '700', color: c.text }} maxLines={2} />
            <FlexWidget accessibilityLabel={`${pct}%`} style={{ width: 'match_parent', height: 10, borderRadius: 5, backgroundColor: c.border, flexDirection: 'row', marginTop: 6, overflow: 'hidden' }}>
              <FlexWidget style={{ flex: Math.max(pct, 1), height: 'match_parent', backgroundColor: c.primary }} />
              <FlexWidget style={{ flex: Math.max(100 - pct, 1), height: 'match_parent' }} />
            </FlexWidget>
          </>
        ) : null}
        {line ? <TextWidget text={line} style={{ fontSize: 14, color: c.text, marginTop: showNumbers ? 6 : 0 }} maxLines={3} /> : null}
        {size !== 'small' && view.kind === 'normal' && snap?.n ? (
          <TextWidget text={t('widget.nextSip', { ml: snap.n.ml, time: snap.n.at })} style={{ fontSize: 14, color: c.muted, marginTop: 6 }} maxLines={2} />
        ) : null}
        {size === 'large' && snap && snap.l.length > 0 ? (
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', marginTop: 8 }}>
            <TextWidget text={t('widget.recent')} style={{ fontSize: 13, fontWeight: '700', color: c.muted }} maxLines={1} />
            {snap.l.map(([time, ml]) => (
              <TextWidget key={`${time}-${ml}`} text={t('widget.logRow', { time, ml })} style={{ fontSize: 14, color: c.text, marginTop: 2 }} maxLines={1} />
            ))}
          </FlexWidget>
        ) : null}
        {/* Streak: reserved spot. Streaks are not built yet (task 09 rule 2). */}
      </FlexWidget>
      {button}
    </FlexWidget>
  );
}

/** Draws light and dark versions; Android picks the one that matches the phone theme. */
export function renderWaterWidget(view: WidgetView, size: WidgetSize, t: TFunction) {
  return {
    light: <Content view={view} size={size} t={t} c={lightPalette as Colors} />,
    dark: <Content view={view} size={size} t={t} c={darkPalette as Colors} />,
  };
}
