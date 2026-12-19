// Daily Log Next's other widgets (NATIVE.md 2.6): Quick water (log a fixed amount in one tap), Body signals
// (urine, lips and sweat without opening the app) and Today (three rings: water, to-dos done, sleep last night).
// Same rules as the urine widget: drawn from the saved snapshot, light and dark in the app's theme, never blank.
import type { TFunction } from 'i18next';
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { formatTime } from '../lib/water';
import { URINE_LEVELS } from '../logic/urine';
import { URINE_SWATCHES, type ThemeName } from '../theme/palettes';
import { radius, size, textSizes as T } from '../theme/tokens';
import { LINK_OPEN } from './link';
import type { WidgetSnapshot } from './snapshot';
import { canDraw, fallbackWidget, widgetColors, type Representation } from './WaterWidget';

export const QUICK_WIDGET = 'ParnQuick';
export const SIGNALS_WIDGET = 'ParnSignals';
export const TODAY_WIDGET = 'ParnToday';
export const QUICK_LOG = 'QUICK_LOG';
export const QUICK_UNDO = 'QUICK_UNDO';
export const SIGNAL_LOG = 'SIGNAL_LOG';
export const SIGNAL_UNDO = 'SIGNAL_UNDO';
/** Undo stays for 5 seconds after a tap, like the app; a second's grace covers a slow tap. */
export const WIDGET_UNDO_MS = 5_000;
export const WIDGET_UNDO_GRACE_MS = 1_000;
/** Quick water sizes when the snapshot has none yet: glass, cup, katori. */
export const DEFAULT_QUICK: [number, number, number] = [250, 200, 150];
/** Sleep ring goal, in hours (Daily Log Next's 8 hours). */
export const SLEEP_GOAL_H = 8;

/** The body signals this widget can log, with their levels (Daily Log Next's Signals widget). */
export const WIDGET_SIGNALS = { urine: 4, lips: 2, sweat: 3 } as const;
export type WidgetSignal = keyof typeof WIDGET_SIGNALS;
export const isWidgetSignal = (k: unknown, level: unknown): k is WidgetSignal =>
  typeof k === 'string' && k in WIDGET_SIGNALS && Number.isInteger(level) && (level as number) >= 0 && (level as number) < WIDGET_SIGNALS[k as WidgetSignal];

/** The line under the buttons: a hint, what was just logged (Undo for 5 seconds), removed, or failed. */
export type QuickNote = { kind: 'hint' } | { kind: 'logged'; id: string; ml: number; at: number; undo: boolean } | { kind: 'removed' } | { kind: 'failed' };
export type SignalNote = { kind: 'hint' } | { kind: 'logged'; id: string; signal: WidgetSignal; level: number; at: number; undo: boolean } | { kind: 'removed' } | { kind: 'failed' };

type Colors = ReturnType<typeof widgetColors>['light'];
const TAP = size.tap;

function pill(key: string, text: string, c: Colors, opts: { action?: string; data?: Record<string, unknown>; label: string; on?: boolean; flex?: boolean }) {
  return (
    <FlexWidget
      key={key}
      clickAction={opts.action}
      clickActionData={opts.data}
      accessibilityLabel={opts.label}
      style={{ flex: opts.flex ? 1 : undefined, height: TAP, paddingHorizontal: 12, marginHorizontal: 4, borderRadius: TAP / 2, backgroundColor: opts.on ? c.accent : c.surface2, justifyContent: 'center', alignItems: 'center' }}
    >
      <TextWidget text={text} style={{ fontSize: T.label, fontWeight: '700', color: opts.on ? c.onAccent : c.text }} maxLines={1} />
    </FlexWidget>
  );
}

function foot(line: string, strong: boolean, c: Colors, undo: { action: string; data: Record<string, unknown>; label: string } | null) {
  const kids = [
    <FlexWidget key="line" style={{ flex: 1 }}>
      <TextWidget text={line} style={{ fontSize: T.label, color: strong ? c.text : c.text2, fontWeight: strong ? '600' : '400' }} maxLines={2} />
    </FlexWidget>,
  ];
  if (undo) kids.push(pill('undo', undo.label, c, { action: undo.action, data: undo.data, label: undo.label }));
  return <FlexWidget key="foot" style={{ width: 'match_parent', height: TAP, flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>{kids}</FlexWidget>;
}

function frame(key: string, title: string, c: Colors, body: React.JSX.Element[]) {
  return (
    <FlexWidget key={key} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.surface, borderRadius: radius.card, padding: 12, flexDirection: 'column', justifyContent: 'space-between' }}>
      {[<TextWidget key="title" text={title} style={{ fontSize: T.caption, fontWeight: '600', color: c.text2 }} maxLines={1} />, ...body]}
    </FlexWidget>
  );
}

// ---------- Quick water ----------

function QuickContent({ sizes, note, t, c }: { sizes: number[]; note: QuickNote; t: TFunction; c: Colors }) {
  const buttons = sizes.map((ml) => pill(`q${ml}`, t('widget.quick.add', { ml }), c, { action: QUICK_LOG, data: { ml }, label: t('widget.quick.addA11y', { ml }), flex: true }));
  const line = note.kind === 'logged' ? t('widget.quick.logged', { ml: note.ml, time: formatTime(new Date(note.at)) }) : note.kind === 'removed' ? t('water.undone') : note.kind === 'failed' ? t('widget.quick.failed') : t('widget.quick.hint');
  const undo = note.kind === 'logged' && note.undo ? { action: QUICK_UNDO, data: { id: note.id, at: note.at }, label: t('water.undo') } : null;
  return frame('quick', t('widget.quick.title'), c, [
    <FlexWidget key="row" style={{ width: 'match_parent', flexDirection: 'row', marginTop: 4 }}>{buttons}</FlexWidget>,
    foot(line, note.kind === 'logged', c, undo),
  ]);
}

/** Water sizes for the buttons: the person's glass, cup and katori, without repeats. */
export function quickSizes(snap: WidgetSnapshot | null): number[] {
  const q = snap?.q && snap.q.every((n) => Number.isFinite(n) && n > 0) ? snap.q : DEFAULT_QUICK;
  return Array.from(new Set(q));
}

export function quickWidget(snap: WidgetSnapshot | null, note: QuickNote, t: TFunction): Representation {
  if (!snap) return fallbackWidget(t('widget.start'), t);
  return safe(() => {
    const c = widgetColors(snap.th);
    const sizes = quickSizes(snap);
    return { light: <QuickContent sizes={sizes} note={note} t={t} c={c.light} />, dark: <QuickContent sizes={sizes} note={note} t={t} c={c.dark} /> };
  }, t);
}

// ---------- Body signals ----------

/** The name of one level, as the app says it. */
export function signalLevelWord(t: TFunction, signal: WidgetSignal, level: number): string {
  if (signal === 'urine') return t(`waterScreen.urine.level.${URINE_LEVELS[level] ?? 0}`);
  return t(`widget.signals.${signal}.${level}`);
}

function SignalsContent({ note, t, c }: { note: SignalNote; t: TFunction; c: Colors }) {
  const picked = note.kind === 'logged' ? note : null;
  const rows = (Object.keys(WIDGET_SIGNALS) as WidgetSignal[]).map((signal) => {
    const n = WIDGET_SIGNALS[signal];
    const cells = Array.from({ length: n }, (_, level) => {
      const word = signalLevelWord(t, signal, level);
      const on = !!picked && picked.signal === signal && picked.level === level;
      if (signal === 'urine') {
        const sw = TAP - 16;
        return (
          <FlexWidget key={`${signal}${level}`} clickAction={SIGNAL_LOG} clickActionData={{ signal, level }} accessibilityLabel={t('widget.signals.logA11y', { what: word })} style={{ flex: 1, height: TAP, justifyContent: 'center', alignItems: 'center' }}>
            <FlexWidget style={{ width: sw, height: sw, borderRadius: sw / 2, backgroundColor: URINE_SWATCHES[URINE_LEVELS[level]], borderWidth: on ? 3 : 1, borderColor: on ? c.accent : c.line }} />
          </FlexWidget>
        );
      }
      return pill(`${signal}${level}`, word, c, { action: SIGNAL_LOG, data: { signal, level }, label: t('widget.signals.logA11y', { what: word }), on, flex: true });
    });
    return (
      <FlexWidget key={signal} style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
        {[<TextWidget key="label" text={t(`widget.signals.${signal}.label`)} style={{ width: 64, fontSize: T.caption, fontWeight: '600', color: c.text2 }} maxLines={1} />, ...cells]}
      </FlexWidget>
    );
  });
  const line = picked ? t('widget.signals.logged', { what: signalLevelWord(t, picked.signal, picked.level), time: formatTime(new Date(picked.at)) }) : note.kind === 'removed' ? t('widget.signals.removed') : note.kind === 'failed' ? t('widget.signals.failed') : t('widget.signals.hint');
  const undo = picked && picked.undo ? { action: SIGNAL_UNDO, data: { id: picked.id, at: picked.at }, label: t('water.undo') } : null;
  return frame('signals', t('widget.signals.title'), c, [<FlexWidget key="rows" style={{ width: 'match_parent', flexDirection: 'column' }}>{rows}</FlexWidget>, foot(line, !!picked, c, undo)]);
}

export function signalsWidget(signedIn: boolean, note: SignalNote, t: TFunction, theme?: ThemeName): Representation {
  if (!signedIn) return fallbackWidget(t('widget.start'), t);
  return safe(() => {
    const c = widgetColors(theme);
    return { light: <SignalsContent note={note} t={t} c={c.light} />, dark: <SignalsContent note={note} t={t} c={c.dark} /> };
  }, t);
}

// ---------- Today ----------

/** 0 to 1 of a ring, never below 0 or above 1 (Daily Log Next `TodayWidget.part`). */
export function ringPart(have: number, goal: number): number {
  if (!(goal > 0)) return 0;
  return Math.max(0, Math.min(1, have / goal));
}

/** One ring as an SVG string: the track, and the arc for `part` starting at the top. */
export function ringSvg(part: number, color: string, track: string): string {
  const r = 26;
  const len = 2 * Math.PI * r;
  const on = (Math.max(0, Math.min(1, part)) * len).toFixed(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="${r}" fill="none" stroke="${track}" stroke-width="8"/><circle cx="32" cy="32" r="${r}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${on} ${len.toFixed(1)}" transform="rotate(-90 32 32)"/></svg>`;
}

export type TodayRing = { key: 'water' | 'todos' | 'sleep'; part: number; value: string };

export function todayRings(snap: WidgetSnapshot, t: TFunction): TodayRing[] {
  const [done, total] = snap.td ?? [0, 0];
  const sleep = typeof snap.sl === 'number' ? snap.sl : null;
  return [
    { key: 'water', part: ringPart(snap.t, snap.g), value: t('widget.amount', { total: snap.t }) },
    { key: 'todos', part: total > 0 ? ringPart(done, total) : 0, value: total > 0 ? t('widget.today.todosValue', { done, total }) : t('widget.today.none') },
    { key: 'sleep', part: sleep == null ? 0 : ringPart(sleep, SLEEP_GOAL_H), value: sleep == null ? t('widget.today.none') : t('widget.today.sleepValue', { h: sleep }) },
  ];
}

function TodayContent({ snap, t, c }: { snap: WidgetSnapshot; t: TFunction; c: Colors }) {
  const color = { water: c.water, todos: c.accent, sleep: c.catSleep } as const;
  const cells = todayRings(snap, t).map((r) => (
    <FlexWidget key={r.key} accessibilityLabel={`${t(`widget.today.${r.key}`)}: ${r.value}`} style={{ flex: 1, flexDirection: 'column', alignItems: 'center' }}>
      {[
        <SvgWidget key="ring" svg={ringSvg(r.part, String(color[r.key]), String(c.surface2))} style={{ width: 56, height: 56 }} />,
        <TextWidget key="v" text={r.value} style={{ fontSize: T.label, fontWeight: '700', color: c.text, marginTop: 4 }} maxLines={1} />,
        <TextWidget key="l" text={t(`widget.today.${r.key}`)} style={{ fontSize: T.caption, color: c.text2 }} maxLines={1} />,
      ]}
    </FlexWidget>
  ));
  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: LINK_OPEN }} accessibilityLabel={t('widget.openA11y')} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.surface, borderRadius: radius.card, padding: 12, flexDirection: 'column', justifyContent: 'center' }}>
      {[
        <TextWidget key="title" text={t('widget.today.title')} style={{ fontSize: T.caption, fontWeight: '600', color: c.text2 }} maxLines={1} />,
        <FlexWidget key="rings" style={{ width: 'match_parent', flexDirection: 'row', marginTop: 8 }}>{cells}</FlexWidget>,
      ]}
    </FlexWidget>
  );
}

export function todayWidget(snap: WidgetSnapshot | null, t: TFunction): Representation {
  if (!snap) return fallbackWidget(t('widget.start'), t);
  return safe(() => {
    const c = widgetColors(snap.th);
    return { light: <TodayContent snap={snap} t={t} c={c.light} />, dark: <TodayContent snap={snap} t={t} c={c.dark} /> };
  }, t);
}

function safe(make: () => Representation, t: TFunction): Representation {
  try {
    const rep = make();
    if (canDraw(rep)) return rep;
  } catch {
    // fall through to the plain line
  }
  return fallbackWidget(t('widget.stale'), t);
}
