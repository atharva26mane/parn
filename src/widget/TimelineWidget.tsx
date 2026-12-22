// Daily Log Next's "Timeline" widget (WidgetUtil.timeline), 4x2: what to drink next, the pace chip, the day's plan
// strip (drinks so far, planned sips, the next one and now), and three buttons: "Drank X ml", +100 and +250.
// Every button logs right here without opening the app; a tap anywhere else opens Water.
import type { TFunction } from 'i18next';
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { formatTime } from '../lib/water';
import { inText } from '../water/words';
import { radius, size, textSizes as T } from '../theme/tokens';
import { LINK_OPEN_WATER } from './link';
import { QUICK_LOG } from './MoreWidgets';
import { sipButton, sipTime, type NextSipModel } from './NextSipWidget';
import type { SipTapData } from './sipAction';
import { cupWords, sipNoteLine, type SipNote } from './sipNote';
import type { SnapshotStrip, WidgetSnapshot } from './snapshot';
import { resolveView } from './state';
import { canDraw, fallbackWidget, widgetColors, type Representation } from './WaterWidget';

export const TIMELINE_WIDGET = 'ParnTimeline';
/** The two fixed amounts beside "Drank" (Daily Log Next's +100 and +250). */
export const TIMELINE_ADD = [100, 250] as const;
export const STRIP_HEIGHT = 30;
const PAD = 14;
const TAP = size.tap;

type Colors = ReturnType<typeof widgetColors>['light'];

export type TimelineModel = NextSipModel & { chip: { text: string; warn: boolean } | null; strip: SnapshotStrip | null; from: string; to: string };

export function timelineModel(snap: WidgetSnapshot, now: Date, t: TFunction): TimelineModel {
  const view = resolveView(snap, now);
  const strip = snap.tl ?? null;
  const ends = strip ? { from: formatTime(new Date(strip.a)), to: formatTime(new Date(strip.b)) } : { from: '', to: '' };
  const st = strip?.st;
  const chip = st === 'ahead' || st === 'onTrack' || st === 'behind' || st === 'done' ? { text: t(`waterScreen.pace.${st}`), warn: st === 'behind' } : null;
  const total = t('widget.progress', { total: snap.t, goal: snap.g });
  const line = (sub: string) => `${sub}  |  ${total}`;
  if (view.kind === 'start' || view.kind === 'stale' || !strip) return { title: t('widget.timeline.title'), sub: t('widget.stale'), sip: null, chip: null, strip: null, ...ends };
  if (view.kind === 'goalReached') return { title: t('waterScreen.goalReached'), sub: line(t('waterScreen.thirstyOnly')), sip: null, chip, strip, ...ends };
  const at = sipTime(snap, now);
  if (view.kind === 'noMore' || !snap.n || !at) {
    const left = Math.max(0, snap.g - snap.t);
    return { title: t('waterScreen.over'), sub: line(left > 0 ? t('waterScreen.overLeft', { ml: left }) : t('waterScreen.sleepWell')), sip: null, chip, strip, ...ends };
  }
  const { ml } = snap.n;
  const due = at.getTime() <= now.getTime();
  const sip: SipTapData = { slot: snap.n.slot, ml, at: snap.at };
  if (due) return { title: t('waterScreen.drinkNow', { ml }), sub: line(t('waterScreen.dueAt', { sips: cupWords(t, ml), time: snap.n.at })), sip, chip, strip, ...ends };
  return { title: t('waterScreen.next', { ml, time: snap.n.at }), sub: line(`${cupWords(t, ml)}, ${inText(t, at.getTime() - now.getTime())}`), sip, chip, strip, ...ends };
}

/** The day strip as an SVG string, `w` wide: the track, every drink so far, planned sips, the next one, and now. */
export function stripSvg(s: SnapshotStrip, now: Date, w: number, c: Colors): string {
  const h = STRIP_HEIGHT;
  const pad = 6;
  const top = h * 0.22;
  const bot = h * 0.62;
  const W = Math.max(1, w - 2 * pad);
  const x = (per: number) => +(pad + (Math.max(0, Math.min(1000, per)) / 1000) * W).toFixed(1);
  const bar = (cx: number, bw: number, y1: number, y2: number, fill: string, op = 1) => `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y1.toFixed(1)}" width="${bw}" height="${(y2 - y1).toFixed(1)}" rx="${bw / 2}" fill="${fill}"${op < 1 ? ` fill-opacity="${op}"` : ''}/>`;
  const th = bot - top;
  const parts = [`<rect x="${pad}" y="${top.toFixed(1)}" width="${W.toFixed(1)}" height="${th.toFixed(1)}" rx="${(th / 2).toFixed(1)}" fill="${c.accent}" fill-opacity="0.1"/>`];
  for (const p of s.p) if (p !== s.x) parts.push(bar(x(p), 2, top + th * 0.28, bot - th * 0.28, String(c.accent), 0.43));
  for (const d of s.d) parts.push(bar(x(d), 2, top + th * 0.12, bot - th * 0.12, String(c.good)));
  const t = now.getTime();
  if (t >= s.a && t <= s.b && s.b > s.a) parts.push(bar(x(((t - s.a) / (s.b - s.a)) * 1000), 2, top - 4, bot + 4, String(c.warn)));
  if (s.x != null) {
    parts.push(bar(x(s.x), 10, top - 6, bot + 6, String(c.water), 0.6));
    parts.push(bar(x(s.x), 4, top - 4, bot + 4, String(c.accent)));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join('')}</svg>`;
}

function addButton(ml: number, t: TFunction, c: Colors) {
  return (
    <FlexWidget key={`add${ml}`} clickAction={QUICK_LOG} clickActionData={{ ml }} accessibilityLabel={t('widget.quick.addA11y', { ml })} style={{ flex: 1, height: TAP, marginLeft: 6, borderRadius: TAP / 2, backgroundColor: c.surface2, justifyContent: 'center', alignItems: 'center' }}>
      <TextWidget text={t('widget.timeline.add', { ml })} style={{ fontSize: T.label, fontWeight: '700', color: c.text }} maxLines={1} />
    </FlexWidget>
  );
}

function Content({ model, note, t, c, width, now, compact }: { model: TimelineModel; note: SipNote; t: TFunction; c: Colors; width: number; now: Date; compact: boolean }) {
  const sub = sipNoteLine(note, t) ?? model.sub;
  const head = [
    <FlexWidget key="words" style={{ flex: 1, flexDirection: 'column' }}>
      {[
        <TextWidget key="title" text={model.title} style={{ fontSize: T.subhead, fontWeight: '700', color: c.text }} maxLines={1} />,
        <TextWidget key="sub" text={sub} style={{ fontSize: T.caption, color: c.text2 }} maxLines={1} />,
      ]}
    </FlexWidget>,
  ];
  // The pace chip says it in words too, so colour is never the only sign.
  if (model.chip) {
    head.push(
      <FlexWidget key="chip" style={{ marginLeft: 8, paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: model.chip.warn ? c.warnSoft : c.accentSoft }}>
        <TextWidget text={model.chip.text} style={{ fontSize: T.badge, fontWeight: '700', color: model.chip.warn ? c.warn : c.text }} maxLines={1} />
      </FlexWidget>,
    );
  }
  const rows: React.JSX.Element[] = [<FlexWidget key="head" style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center' }}>{head}</FlexWidget>];
  if (model.strip) {
    const w = Math.max(160, Math.round(width - 2 * PAD));
    rows.push(<SvgWidget key="strip" svg={stripSvg(model.strip, now, w, c)} style={{ width: 'match_parent', height: STRIP_HEIGHT, marginTop: 8 }} />);
    if (!compact) {
      rows.push(
        <FlexWidget key="times" style={{ width: 'match_parent', flexDirection: 'row' }}>
          {[
            <TextWidget key="a" text={model.from} style={{ fontSize: T.badge, color: c.text2 }} maxLines={1} />,
            <FlexWidget key="gap" style={{ flex: 1 }} />,
            <TextWidget key="b" text={model.to} style={{ fontSize: T.badge, color: c.text2 }} maxLines={1} />,
          ]}
        </FlexWidget>,
      );
    }
  }
  const main = sipButton(model, note, t, c, { flex: 2 });
  const buttons = [...(main ? [main] : []), ...TIMELINE_ADD.map((ml) => addButton(ml, t, c))];
  rows.push(<FlexWidget key="buttons" style={{ width: 'match_parent', flexDirection: 'row', marginTop: 6 }}>{buttons}</FlexWidget>);
  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: LINK_OPEN_WATER }} accessibilityLabel={t('widget.timeline.openA11y')} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.surface, borderRadius: radius.card, padding: PAD, flexDirection: 'column', justifyContent: 'space-between' }}>
      {rows}
    </FlexWidget>
  );
}

/** Below this height (dp) the start and end times under the strip are left out, so the buttons keep their 44dp. */
export const COMPACT_HEIGHT = 160;

/** `width` and `height`: the widget's size in dp, so the strip fills it and nothing is cut off. */
export function timelineWidget(snap: WidgetSnapshot | null, note: SipNote, t: TFunction, width = 300, now: Date = new Date(), height = 180): Representation {
  if (!snap) return fallbackWidget(t('widget.start'), t);
  try {
    const c = widgetColors(snap.th);
    const model = timelineModel(snap, now, t);
    const rep = { light: <Content model={model} note={note} t={t} c={c.light} width={width} now={now} compact={height < COMPACT_HEIGHT} />, dark: <Content model={model} note={note} t={t} c={c.dark} width={width} now={now} compact={height < COMPACT_HEIGHT} /> };
    if (canDraw(rep)) return rep;
  } catch {
    // fall through to the plain line
  }
  return fallbackWidget(t('widget.stale'), t);
}
