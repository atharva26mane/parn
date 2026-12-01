import type { TFunction } from 'i18next';
import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import { darkPalette, lightPalette, type Palette } from '../theme/palettes';
import { buildLogNextUrl, LINK_OPEN } from './link';
import type { WidgetView } from './state';

export type WidgetSize = 'small' | 'medium' | 'large';
export const WIDGET_NAMES: Record<WidgetSize, string> = { small: 'ParnWaterSmall', medium: 'ParnWaterMedium', large: 'ParnWaterLarge' };

type Colors = Record<keyof Palette, ColorProp>;
const MIN_TAP = 44; // dp
// NOTE: the widget library cannot draw React fragments (<>...</>) or hooks. Use FlexWidget/TextWidget only, and arrays of them.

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
  const pct = snap ? Math.max(0, Math.min(100, Math.round((snap.t / Math.max(1, snap.g)) * 100))) : 0;
  const canLog = view.kind === 'normal' && !!snap?.n;
  // The button opens the app, which logs the sip and shows the 5-second undo (see link.ts).
  const logUri = canLog && snap?.n ? buildLogNextUrl({ slot: snap.n.slot, ml: snap.n.ml, at: snap.at }) : '';
  const top: unknown[] = [];
  if (snap) {
    top.push(<TextWidget key="progress" text={t('widget.progress', { total: snap.t, goal: snap.g })} style={{ fontSize: 16, fontWeight: '700', color: c.text }} maxLines={2} />);
    top.push(
      <FlexWidget key="bar" accessibilityLabel={`${pct}%`} style={{ width: 'match_parent', height: 10, borderRadius: 5, backgroundColor: c.border, flexDirection: 'row', marginTop: 6, overflow: 'hidden' }}>
        <FlexWidget style={{ flex: Math.max(pct, 1), height: 'match_parent', backgroundColor: c.primary }} />
        <FlexWidget style={{ flex: Math.max(100 - pct, 1), height: 'match_parent' }} />
      </FlexWidget>,
    );
  }
  if (line) top.push(<TextWidget key="line" text={line} style={{ fontSize: 14, color: c.text, marginTop: snap ? 6 : 0 }} maxLines={3} />);
  if (size !== 'small' && view.kind === 'normal' && snap?.n) {
    top.push(<TextWidget key="next" text={t('widget.nextSip', { ml: snap.n.ml, time: snap.n.at })} style={{ fontSize: 14, color: c.muted, marginTop: 6 }} maxLines={2} />);
  }
  if (size === 'large' && snap && snap.l.length > 0) {
    top.push(
      <FlexWidget key="recent" style={{ width: 'match_parent', flexDirection: 'column', marginTop: 8 }}>
        {[<TextWidget key="title" text={t('widget.recent')} style={{ fontSize: 13, fontWeight: '700', color: c.muted }} maxLines={1} />].concat(
          snap.l.map(([time, ml], i) => <TextWidget key={`log${i}`} text={t('widget.logRow', { time, ml })} style={{ fontSize: 14, color: c.text, marginTop: 2 }} maxLines={1} />),
        )}
      </FlexWidget>,
    );
  }
  // Streak: reserved spot. Streaks are not built yet (task 09 rule 2).
  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: LINK_OPEN }} accessibilityLabel={t('widget.openA11y')} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.background, borderRadius: 20, padding: 12, flexDirection: 'column', justifyContent: 'space-between' }}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'column' }}>{top}</FlexWidget>
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: canLog ? logUri : LINK_OPEN }}
        accessibilityLabel={canLog ? t('widget.logNextA11y', { ml: snap?.n?.ml ?? 0 }) : t('widget.openA11y')}
        style={{ height: MIN_TAP, width: 'match_parent', backgroundColor: c.primary, borderRadius: 22, justifyContent: 'center', alignItems: 'center', marginTop: 6 }}
      >
        <TextWidget text={canLog ? t('widget.logNext') : t('widget.open')} style={{ fontSize: 15, fontWeight: '700', color: c.onPrimary }} maxLines={1} />
      </FlexWidget>
    </FlexWidget>
  );
}

export type Representation = { light: React.JSX.Element; dark: React.JSX.Element };

/** Light and dark versions; Android picks the one that matches the phone theme. */
export function renderWaterWidget(view: WidgetView, size: WidgetSize, t: TFunction): Representation {
  return {
    light: <Content view={view} size={size} t={t} c={lightPalette as Colors} />,
    dark: <Content view={view} size={size} t={t} c={darkPalette as Colors} />,
  };
}

/** The simplest possible widget: one line of plain text. Used when anything else fails, so the widget is never blank. */
export function fallbackWidget(text: string, t: TFunction): Representation {
  const one = (c: Colors) => (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: LINK_OPEN }} accessibilityLabel={t('widget.openA11y')} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.background, borderRadius: 20, padding: 12, justifyContent: 'center', alignItems: 'center' }}>
      <TextWidget text={text} style={{ fontSize: 15, fontWeight: '700', color: c.text }} maxLines={4} />
    </FlexWidget>
  );
  return { light: one(lightPalette as Colors), dark: one(darkPalette as Colors) };
}

/** Same walk the widget library does when it draws. Throws where the library would throw (fragments, hooks, bad props). */
type Node = { type: { __name__?: string; convertProps?: (p: unknown) => unknown; processChildren?: (p: unknown, c: unknown[]) => unknown[] } & ((p: unknown) => Node); props: { children?: unknown } & Record<string, unknown> };
function walk(node: unknown): void {
  if (typeof node === 'string' || typeof node === 'number') return;
  let n = node as Node;
  while (!n.type.__name__) n = (n.type as unknown as (p: unknown) => Node)(n.props);
  const { children, ...other } = n.props;
  const list = children ? (Array.isArray(children) ? children : [children]) : [];
  n.type.convertProps?.(other);
  const kids = (n.type.processChildren?.(other, list) ?? list).flat(1).filter((x) => !!x);
  kids.forEach((k) => walk(k));
}
export function canDraw(rep: Representation): boolean {
  try {
    walk(rep.light);
    walk(rep.dark);
    return true;
  } catch {
    return false;
  }
}

/** Always returns something drawable: the real widget, or one plain line ("Open Parn to get started" / "Open Parn to refresh"). */
export function safeWidget(view: WidgetView, size: WidgetSize, t: TFunction): Representation {
  try {
    const rep = renderWaterWidget(view, size, t);
    if (canDraw(rep)) return rep;
  } catch {
    // fall through to the plain line
  }
  return fallbackWidget(t(view.kind === 'start' ? 'widget.start' : 'widget.stale'), t);
}
