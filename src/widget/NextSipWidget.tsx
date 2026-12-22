// Daily Log Next's "Next sip" widget (Wp2Widgets.nextSip), 4x1: "Now · 250 ml" or "Mark 3 by 14:20", a reason line,
// and "Drank 250 ml", which logs the sip right here without opening the app. A tap on the text opens Water.
// Drawn from the saved snapshot only, light and dark in the app's theme, never blank.
import type { TFunction } from 'i18next';
import { FlexWidget, TextWidget, type FlexWidgetStyle } from 'react-native-android-widget';
import { clockOn } from '../water/dayBar';
import { inText, urineWhy } from '../water/words';
import { radius, size, textSizes as T } from '../theme/tokens';
import { LINK_OPEN_WATER } from './link';
import { QUICK_UNDO } from './MoreWidgets';
import type { SipTapData } from './sipAction';
import { cupWords, SIP_LOG, SIP_UNDO, sipNoteLine, type SipNote } from './sipNote';
import type { WidgetSnapshot } from './snapshot';
import { resolveView } from './state';
import { canDraw, fallbackWidget, widgetColors, type Representation } from './WaterWidget';

export const NEXT_SIP_WIDGET = 'ParnNextSip';
const TAP = size.tap;

type Colors = ReturnType<typeof widgetColors>['light'];

/** The sip a "Drank" button logs, and the words around it. Null `sip` when there is nothing to drink now. */
export type NextSipModel = { title: string; sub: string; sip: SipTapData | null };

/** When the next sip is, as a real time today (times after midnight belong to the same plan day). */
export const sipTime = (snap: WidgetSnapshot, now: Date): Date | null => (snap.n ? clockOn(now, snap.n.at) : null);

export function nextSipModel(snap: WidgetSnapshot | null, now: Date, t: TFunction): NextSipModel {
  const view = resolveView(snap, now);
  const title = t('widget.next.title');
  if (view.kind === 'start') return { title, sub: t('widget.next.start'), sip: null };
  if (view.kind === 'stale') return { title, sub: t('widget.stale'), sip: null };
  const s = view.snapshot;
  if (view.kind === 'goalReached') return { title: t('widget.next.goal'), sub: t('widget.next.thirsty'), sip: null };
  if (view.kind === 'noMore') return { title: t('widget.next.noMore'), sub: t('widget.next.thirsty'), sip: null };
  const at = sipTime(s, now);
  if (!s.n || !at) return { title: t('widget.beforeWake', { time: s.w }), sub: t('widget.next.thirsty'), sip: null };
  const due = at.getTime() <= now.getTime();
  const when = due ? '' : inText(t, at.getTime() - now.getTime());
  const { ml } = s.n;
  let head: string;
  let sub: string;
  if (s.m) {
    head = due ? t('widget.next.markNow', { mark: s.m }) : t('widget.next.markBy', { mark: s.m, time: s.n.at });
    sub = due ? t('widget.next.bottleDue', { ml }) : t('widget.next.bottleIn', { ml, when });
  } else {
    head = due ? t('widget.next.now', { ml }) : t('widget.next.at', { ml, time: s.n.at });
    sub = due ? t('widget.next.subDue', { cup: cupWords(t, ml) }) : t('widget.next.subIn', { cup: cupWords(t, ml), when });
  }
  if (s.uw) sub = urineWhy(t, s.uw[0] === 0 ? { dir: 'sooner', at: new Date(s.uw[1]) } : { dir: 'later', at: new Date(s.uw[1]), count: s.uw[2] });
  return { title: head, sub, sip: { slot: s.n.slot, ml, at: s.at } };
}

/** The round main button: "Drank 250 ml", or Undo for 5 seconds after a tap. A logged note with no `key` is a +100/+250 tap. */
export function sipButton(model: NextSipModel, note: SipNote, t: TFunction, c: Colors, style: FlexWidgetStyle = {}): React.JSX.Element | null {
  const undo = note.kind === 'logged' && note.undo;
  if (!undo && !model.sip) return null;
  const label = undo ? t('water.undo') : t('widget.next.drank', { ml: model.sip?.ml ?? 0 });
  return (
    <FlexWidget
      key="btn"
      clickAction={undo ? (note.key ? SIP_UNDO : QUICK_UNDO) : SIP_LOG}
      clickActionData={undo ? (note.key ? { id: note.id, at: note.at, key: note.key } : { id: note.id, at: note.at }) : (model.sip as unknown as Record<string, unknown>)}
      accessibilityLabel={undo ? t('widget.next.undoA11y', { ml: note.ml }) : t('widget.next.drankA11y', { ml: model.sip?.ml ?? 0 })}
      style={{ height: TAP, paddingHorizontal: 12, borderRadius: TAP / 2, backgroundColor: undo ? c.surface2 : c.accent, justifyContent: 'center', alignItems: 'center', ...style }}
    >
      <TextWidget text={label} style={{ fontSize: T.label, fontWeight: '700', color: undo ? c.text : c.onAccent }} maxLines={1} />
    </FlexWidget>
  );
}

function Content({ model, note, t, c }: { model: NextSipModel; note: SipNote; t: TFunction; c: Colors }) {
  const sub = sipNoteLine(note, t) ?? model.sub;
  const btn = sipButton(model, note, t, c, { marginLeft: 8, paddingHorizontal: 16 });
  const text = (
    <FlexWidget key="text" clickAction="OPEN_URI" clickActionData={{ uri: LINK_OPEN_WATER }} accessibilityLabel={`${model.title}. ${sub}. ${t('widget.next.openA11y')}`} style={{ flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'center' }}>
      {[
        <TextWidget key="cap" text={t('widget.next.title')} style={{ fontSize: T.caption, color: c.text2 }} maxLines={1} />,
        <TextWidget key="title" text={model.title} style={{ fontSize: T.title, fontWeight: '700', color: c.text }} maxLines={1} />,
        <TextWidget key="sub" text={sub} style={{ fontSize: T.caption, color: c.text2 }} maxLines={2} />,
      ]}
    </FlexWidget>
  );
  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: LINK_OPEN_WATER }} accessibilityLabel={t('widget.next.openA11y')} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.surface, borderRadius: radius.card, paddingLeft: 14, paddingRight: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center' }}>
      {btn ? [text, btn] : [text]}
    </FlexWidget>
  );
}

export function nextSipWidget(snap: WidgetSnapshot | null, note: SipNote, t: TFunction, now: Date = new Date()): Representation {
  if (!snap) return fallbackWidget(t('widget.start'), t);
  try {
    const c = widgetColors(snap.th);
    const model = nextSipModel(snap, now, t);
    const rep = { light: <Content model={model} note={note} t={t} c={c.light} />, dark: <Content model={model} note={note} t={t} c={c.dark} /> };
    if (canDraw(rep)) return rep;
  } catch {
    // fall through to the plain line
  }
  return fallbackWidget(t('widget.stale'), t);
}
