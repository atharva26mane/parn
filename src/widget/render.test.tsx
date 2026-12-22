import * as SecureStore from 'expo-secure-store';
import i18n from '../i18n';
import { buildSnapshot, encodeSnapshot } from './snapshot';
import { representationFor } from './representation';
import { fallbackWidget, safeWidget, WIDGET_NAMES, type WidgetSize } from './WaterWidget';
import { buildPlan } from '../plan/engine';
import { resolveView } from './state';
import { makePalette } from '../theme/palettes';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
// The widget library's own tree builder: the exact step that threw (blank widget) on a fragment.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { buildWidgetTree } = require('react-native-android-widget/lib/commonjs/api/build-widget-tree') as { buildWidgetTree: (e: unknown) => { props: { text?: string }; children?: unknown[] } };

type Tree = { type?: string; props: { text?: string }; children?: Tree[] };
const texts = (t: Tree): string[] => [t.props?.text, ...(t.children ?? []).flatMap((c) => texts(c))].filter((x): x is string => typeof x === 'string' && x.length > 0);
const drawn = (rep: { light: unknown; dark: unknown }) => ({ light: texts(buildWidgetTree(rep.light) as Tree), dark: texts(buildWidgetTree(rep.dark) as Tree) });
const stored = (raw: string | null) => (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(raw);
const settings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60 as const, stopHours: 2 };
const snapAt = (now: Date) => {
  const logs = [{ loggedAt: now, ml: 200 }];
  return buildSnapshot({ userId: 'u', plan: buildPlan({ now, settings, logs }), logs, lang: 'en', now });
};

describe('the widget always draws something visible', () => {
  const sizes = Object.keys(WIDGET_NAMES) as WidgetSize[];

  it('with no snapshot: "Open Parn to get started", in light and dark', async () => {
    stored(null);
    for (const size of sizes) {
      const rep = await representationFor(WIDGET_NAMES[size]);
      expect(drawn(rep).light).toContain('Open Parn to get started');
      expect(drawn(rep).dark).toContain('Open Parn to get started');
    }
  });

  it('with a bad snapshot (garbage, wrong shape, wrong version): the same plain text, not an empty view', async () => {
    for (const raw of ['not json', '{"v":1}', '{"v":2,"u":"x"}', '[]', '']) {
      stored(raw);
      const rep = await representationFor(WIDGET_NAMES.medium);
      expect(drawn(rep).light).toContain('Open Parn to get started');
    }
  });

  it('with a stale snapshot: "Open Parn to refresh" and no old numbers', async () => {
    jest.useFakeTimers({ now: new Date(2026, 2, 10, 14, 0) });
    stored(encodeSnapshot(snapAt(new Date(2026, 2, 10, 9, 0))));
    for (const size of sizes) {
      const shown = drawn(await representationFor(WIDGET_NAMES[size])).light;
      expect(shown).toContain('Open Parn to refresh');
      expect(shown.join(' ')).not.toMatch(/\d+ of \d+ ml/);
    }
    jest.useRealTimers();
  });

  it('with a fresh snapshot: real numbers draw in all sizes (this crashed the library before: fragments)', async () => {
    jest.useFakeTimers({ now: new Date(2026, 2, 10, 10, 30) });
    stored(encodeSnapshot(snapAt(new Date(2026, 2, 10, 10, 0))));
    for (const size of sizes) {
      const shown = drawn(await representationFor(WIDGET_NAMES[size])).dark.join(' | ');
      expect(shown).toContain('200 ml');
      expect(shown).toContain('of 2500 ml');
      expect(shown).toContain('Water');
      expect(shown).toContain('Log next sip');
      if (size !== 'small') expect(shown).toContain('Next sip:');
      if (size === 'large') expect(shown).toContain("Today's logs");
    }
    jest.useRealTimers();
  });

  it('if drawing the real layout fails, it falls back to one plain line', () => {
    const t = i18n.getFixedT('en');
    const failing = ((key: string) => { if (key === 'widget.progress') throw new Error('boom'); return t(key as 'widget.start'); }) as unknown as typeof t;
    const view = resolveView(snapAt(new Date(2026, 2, 10, 10, 0)), new Date(2026, 2, 10, 10, 10));
    expect(drawn(safeWidget(view, 'large', failing)).light).toContain('Open Parn to refresh');
    expect(drawn(fallbackWidget('x', t)).light).toEqual(['x']);
  });
});

describe('the new look follows the app theme', () => {
  type Styled = { props: { backgroundColor?: string }; children?: Styled[] };
  const backgrounds = (n: Styled): string[] => [n.props?.backgroundColor, ...(n.children ?? []).flatMap((c) => backgrounds(c))].filter((x): x is string => !!x);

  it('uses the theme surface, the water colour for the bar and the accent for the button, in light and dark', () => {
    const t = i18n.getFixedT('en');
    for (const name of ['forest', 'volcano', 'himalaya'] as const) {
      const snap = { ...snapAt(new Date(2026, 2, 10, 10, 0)), th: name };
      const view = resolveView(snap, new Date(2026, 2, 10, 10, 10));
      const rep = safeWidget(view, 'medium', t);
      for (const dark of [false, true]) {
        const p = makePalette(name, dark);
        const bg = backgrounds(buildWidgetTree(dark ? rep.dark : rep.light) as unknown as Styled);
        expect(bg[0]).toBe(p.surface);
        expect(bg).toContain(p.water);
        expect(bg).toContain(p.accent);
      }
    }
  });
});

describe('widget taps: the body opens Water, the button logs the next sip in place', () => {
  type Node = { props: { clickAction?: string; clickActionData?: { uri?: string; slot?: string; ml?: number; at?: number } }; children?: Node[] };
  const clicks = (n: Node): { action?: string; uri?: string; data?: Node['props']['clickActionData'] }[] => [...(n.props?.clickAction ? [{ action: n.props.clickAction, uri: n.props.clickActionData?.uri, data: n.props.clickActionData }] : []), ...(n.children ?? []).flatMap((c) => clicks(c))];

  it('normal: body opens Water, the button carries the planned sip for the widget task (no app opening)', async () => {
    jest.useFakeTimers({ now: new Date(2026, 2, 10, 10, 30) });
    const s = snapAt(new Date(2026, 2, 10, 10, 0));
    stored(encodeSnapshot(s));
    const found = clicks(buildWidgetTree((await representationFor(WIDGET_NAMES.medium)).dark) as unknown as Node);
    expect(found.map((c) => c.uri)).toContain('parn://widget/open/water');
    const sip = found.find((c) => c.action === 'SIP_LOG');
    expect(sip?.data).toEqual({ slot: s.n!.slot, ml: s.n!.ml, at: s.at });
    jest.useRealTimers();
  });

  it('no sip to log (no snapshot, stale): nothing logs, every tap opens the app', async () => {
    stored(null);
    const found = clicks(buildWidgetTree((await representationFor(WIDGET_NAMES.small)).light) as unknown as Node);
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((c) => c.action === 'OPEN_URI' && c.uri!.startsWith('parn://widget/open'))).toBe(true);
  });
});
