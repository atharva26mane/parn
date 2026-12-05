import type { TFunction } from 'i18next';
import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import { darkPalette, lightPalette, type Palette } from '../theme/palettes';
import { LINK_OPEN } from './link';
import type { WidgetView } from './state';
import { canDraw, fallbackWidget, stateLine, type Representation } from './WaterWidget';

export const TODAY_WIDGET = 'ParnToday';
type Colors = Record<keyof Palette, ColorProp>;
// Same rule as the water widget: FlexWidget/TextWidget only, arrays instead of fragments, no hooks.

function Content({ view, t, c }: { view: WidgetView; t: TFunction; c: Colors }) {
  const snap = 'snapshot' in view ? view.snapshot : null;
  const rows = snap?.o ?? [];
  const more = snap?.m ?? 0;
  const body: React.JSX.Element[] = [];
  if (!snap) body.push(<TextWidget key="state" text={stateLine(view, t) ?? t('widget.stale')} style={{ fontSize: 14, color: c.text, marginTop: 6 }} maxLines={3} />);
  else if (rows.length === 0) body.push(<TextWidget key="empty" text={t('widget.today.empty')} style={{ fontSize: 14, color: c.muted, marginTop: 6 }} maxLines={2} />);
  else {
    rows.forEach(([title, done], i) => body.push(
      <FlexWidget key={`r${i}`} style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
        <TextWidget text={done ? '✓' : '○'} style={{ fontSize: 16, color: done ? c.success : c.muted, marginRight: 8 }} maxLines={1} />
        <TextWidget text={title} style={{ fontSize: 15, color: c.text }} maxLines={1} truncate="END" />
      </FlexWidget>,
    ));
    if (more > 0) body.push(<TextWidget key="more" text={t('widget.today.more', { n: more })} style={{ fontSize: 13, color: c.muted, marginTop: 4 }} maxLines={1} />);
  }
  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: LINK_OPEN }} accessibilityLabel={t('widget.today.openA11y')} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.background, borderRadius: 20, padding: 14, flexDirection: 'column' }}>
      {[<TextWidget key="title" text={t('widget.today.title')} style={{ fontSize: 16, fontWeight: '700', color: c.text }} maxLines={1} />].concat(body)}
    </FlexWidget>
  );
}

export function renderTodayWidget(view: WidgetView, t: TFunction): Representation {
  return { light: <Content view={view} t={t} c={lightPalette as Colors} />, dark: <Content view={view} t={t} c={darkPalette as Colors} /> };
}

/** Always drawable: the to-do list, or one plain line. */
export function safeTodayWidget(view: WidgetView, t: TFunction): Representation {
  try {
    const rep = renderTodayWidget(view, t);
    if (canDraw(rep)) return rep;
  } catch {
    // fall through
  }
  return fallbackWidget(t(view.kind === 'start' ? 'widget.start' : 'widget.stale'), t);
}
