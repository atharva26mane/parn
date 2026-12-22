import type { TFunction } from 'i18next';
import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import { makePalette, THEME_NAMES, type Palette, type ThemeName } from '../theme/palettes';
import { radius, size, textSizes } from '../theme/tokens';
import { LINK_OPEN, LINK_OPEN_WATER } from './link';
import { SIP_LOG, SIP_UNDO, sipNoteLine, type SipNote } from './sipNote';
import type { WidgetView } from './state';

export type WidgetSize = 'small' | 'medium' | 'large';
export const WIDGET_NAMES: Record<WidgetSize, string> = { small: 'ParnWaterSmall', medium: 'ParnWaterMedium', large: 'ParnWaterLarge' };

type Colors = Record<keyof Palette, ColorProp>;
const MIN_TAP = size.tap; // dp
const PAD = 16;
const T = textSizes;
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

/** The colours for the app's theme in light and dark, same as the app (Daily Log's kit). */
export function widgetColors(theme: ThemeName | undefined): { light: Colors; dark: Colors } {
  const name = theme && (THEME_NAMES as readonly string[]).includes(theme) ? theme : 'forest';
  return { light: makePalette(name, false) as Colors, dark: makePalette(name, true) as Colors };
}

// The new look, matching the app's water card: a small "Water" label and the percent, the amount large with
// "of goal" beside it, a water-coloured bar, the next sip, and the one main action as a round button.
const HINT: SipNote = { kind: 'hint' };

function Content({ view, size: wSize, t, c, note }: { view: WidgetView; size: WidgetSize; t: TFunction; c: Colors; note: SipNote }) {
  const line = stateLine(view, t);
  const snap = 'snapshot' in view ? view.snapshot : null;
  const pct = snap ? Math.max(0, Math.min(100, Math.round((snap.t / Math.max(1, snap.g)) * 100))) : 0;
  const canLog = view.kind === 'normal' && !!snap?.n;
  // The button logs the next sip right here, without opening the app (sipAction.ts), then shows Undo for 5 seconds.
  const undo = note.kind === 'logged' && note.undo ? note : null;
  const noteLine = sipNoteLine(note, t);
  const top: unknown[] = [];
  top.push(
    <FlexWidget key="head" style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      {[
        <TextWidget key="label" text={t('widget.title')} style={{ fontSize: T.caption, fontWeight: '600', color: c.text2 }} maxLines={1} />,
        <TextWidget key="pct" text={snap ? `${pct}%` : ''} style={{ fontSize: T.caption, fontWeight: '600', color: c.water }} maxLines={1} />,
      ]}
    </FlexWidget>,
  );
  if (snap) {
    top.push(
      <FlexWidget key="amount" accessibilityLabel={t('widget.progress', { total: snap.t, goal: snap.g })} style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'flex-end', marginTop: 4 }}>
        {[
          <TextWidget key="total" text={t('widget.amount', { total: snap.t })} style={{ fontSize: wSize === 'small' ? T.title : T.heading, fontWeight: '800', color: c.text }} maxLines={1} />,
          <TextWidget key="goal" text={t('widget.ofGoal', { goal: snap.g })} style={{ fontSize: T.label, color: c.text2, marginLeft: 4, marginBottom: 2 }} maxLines={1} />,
        ]}
      </FlexWidget>,
    );
    top.push(
      <FlexWidget key="bar" accessibilityLabel={`${pct}%`} style={{ width: 'match_parent', height: 8, borderRadius: 4, backgroundColor: c.surface2, flexDirection: 'row', marginTop: 8, overflow: 'hidden' }}>
        <FlexWidget style={{ flex: Math.max(pct, 1), height: 'match_parent', borderRadius: 4, backgroundColor: c.water }} />
        <FlexWidget style={{ flex: Math.max(100 - pct, 1), height: 'match_parent' }} />
      </FlexWidget>,
    );
  }
  if (noteLine) top.push(<TextWidget key="note" text={noteLine} style={{ fontSize: T.label, color: c.text, fontWeight: '600', marginTop: 8 }} maxLines={2} />);
  if (line) top.push(<TextWidget key="line" text={line} style={{ fontSize: T.label, color: snap ? c.text2 : c.text, fontWeight: snap ? '400' : '600', marginTop: 8 }} maxLines={3} />);
  if (wSize !== 'small' && view.kind === 'normal' && snap?.n && !noteLine) {
    top.push(<TextWidget key="next" text={t('widget.nextSip', { ml: snap.n.ml, time: snap.n.at })} style={{ fontSize: T.label, color: c.text2, marginTop: 8 }} maxLines={2} />);
  }
  if (wSize === 'large' && snap && snap.l.length > 0) {
    top.push(
      <FlexWidget key="recent" style={{ width: 'match_parent', flexDirection: 'column', marginTop: 12 }}>
        {[<TextWidget key="title" text={t('widget.recent')} style={{ fontSize: T.caption, fontWeight: '600', color: c.text3 }} maxLines={1} />].concat(
          snap.l.map(([time, ml], i) => <TextWidget key={`log${i}`} text={t('widget.logRow', { time, ml })} style={{ fontSize: T.label, color: c.text, marginTop: 4 }} maxLines={1} />),
        )}
      </FlexWidget>,
    );
  }
  // Streak: reserved spot. Streaks are not built yet (task 09 rule 2).
  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: LINK_OPEN_WATER }} accessibilityLabel={t('widget.openA11y')} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.surface, borderRadius: radius.card, padding: PAD, flexDirection: 'column', justifyContent: 'space-between' }}>
      <FlexWidget style={{ width: 'match_parent', flexDirection: 'column' }}>{top}</FlexWidget>
      <FlexWidget
        {...(undo
          ? { clickAction: SIP_UNDO, clickActionData: { id: undo.id, at: undo.at, key: undo.key } }
          : canLog && snap?.n
            ? { clickAction: SIP_LOG, clickActionData: { slot: snap.n.slot, ml: snap.n.ml, at: snap.at } }
            : { clickAction: 'OPEN_URI', clickActionData: { uri: LINK_OPEN } })}
        accessibilityLabel={undo ? t('widget.next.undoA11y', { ml: undo.ml }) : canLog ? t('widget.next.drankA11y', { ml: snap?.n?.ml ?? 0 }) : t('widget.openA11y')}
        style={{ height: MIN_TAP, width: 'match_parent', backgroundColor: undo ? c.surface2 : c.accent, borderRadius: MIN_TAP / 2, justifyContent: 'center', alignItems: 'center', marginTop: 8 }}
      >
        <TextWidget text={undo ? t('water.undo') : canLog ? t('widget.logNext') : t('widget.open')} style={{ fontSize: T.label, fontWeight: '700', color: undo ? c.text : c.onAccent }} maxLines={1} />
      </FlexWidget>
    </FlexWidget>
  );
}

export type Representation = { light: React.JSX.Element; dark: React.JSX.Element };

/** Light and dark versions in the app's theme; Android picks the one that matches the phone theme. */
export function renderWaterWidget(view: WidgetView, wSize: WidgetSize, t: TFunction, note: SipNote = HINT): Representation {
  const c = widgetColors('snapshot' in view ? view.snapshot.th : undefined);
  return {
    light: <Content view={view} size={wSize} t={t} c={c.light} note={note} />,
    dark: <Content view={view} size={wSize} t={t} c={c.dark} note={note} />,
  };
}

/** The simplest possible widget: one line of plain text. Used when anything else fails, so the widget is never blank. */
export function fallbackWidget(text: string, t: TFunction): Representation {
  const c = widgetColors(undefined);
  const one = (k: Colors) => (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: LINK_OPEN }} accessibilityLabel={t('widget.openA11y')} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: k.surface, borderRadius: radius.card, padding: PAD, justifyContent: 'center', alignItems: 'center' }}>
      <TextWidget text={text} style={{ fontSize: T.label, fontWeight: '600', color: k.text }} maxLines={4} />
    </FlexWidget>
  );
  return { light: one(c.light), dark: one(c.dark) };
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
export function safeWidget(view: WidgetView, size: WidgetSize, t: TFunction, note: SipNote = HINT): Representation {
  try {
    const rep = renderWaterWidget(view, size, t, note);
    if (canDraw(rep)) return rep;
  } catch {
    // fall through to the plain line
  }
  return fallbackWidget(t(view.kind === 'start' ? 'widget.start' : 'widget.stale'), t);
}
