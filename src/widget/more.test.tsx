// Daily Log Next's Quick water, Body signals and Today widgets in Parn.
import * as SecureStore from 'expo-secure-store';
import i18n from '../i18n';
import { listBodySignalsForDay } from '../db/dailyLogs';
import { listLogsForDay } from '../db/logs';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { dayKey } from '../lib/day';
import { buildPlan } from '../plan/engine';
import { QUICK_LOG, SIGNAL_LOG, quickSizes, quickWidget, ringPart, ringSvg, signalsWidget, todayRings, todayWidget } from './MoreWidgets';
import { logQuickFromWidget, logSignalFromWidget, undoQuickFromWidget, undoSignalFromWidget } from './moreActions';
import { buildSnapshot, encodeSnapshot, type WidgetSnapshot } from './snapshot';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { buildWidgetTree } = require('react-native-android-widget/lib/commonjs/api/build-widget-tree') as { buildWidgetTree: (e: unknown) => Tree };

type Tree = { props: { text?: string; clickAction?: string; clickActionData?: Record<string, unknown>; accessibilityLabel?: string }; children?: Tree[] };
const all = (t: Tree): Tree[] => [t, ...(t.children ?? []).flatMap(all)];
const t = i18n.getFixedT('en');
const now = new Date(2026, 11, 19, 14, 10);
const settings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60 as const, stopHours: 2 };
const snap = (extra: Partial<Parameters<typeof buildSnapshot>[0]> = {}): WidgetSnapshot =>
  buildSnapshot({ userId: 'u', plan: buildPlan({ now, settings, logs: [{ loggedAt: new Date(2026, 11, 19, 9), ml: 1250 }] }), logs: [], lang: 'en', now, theme: 'forest', ...extra });
const signIn = (s = snap()) => (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(encodeSnapshot(s));
const texts = (rep: { light: unknown }) => all(buildWidgetTree(rep.light)).map((n) => n.props.text).filter(Boolean);

beforeEach(async () => {
  mockDb = await createTestDb();
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
});

describe('snapshot for the new widgets', () => {
  it('keeps water sizes, to-do counts and sleep hours only when given', () => {
    const s = snap({ units: { glass: 300, cup: 200, katori: 150 }, todos: { done: 2, total: 5 }, sleepHours: 7.25 });
    expect(s.q).toEqual([300, 200, 150]);
    expect(s.td).toEqual([2, 5]);
    expect(s.sl).toBe(7.3);
    expect(snap()).not.toHaveProperty('q');
    expect(snap({ sleepHours: null }).sl).toBeNull();
  });
});

describe('quick water widget', () => {
  it('one button per water size, in light and dark; signed out it asks to open Parn', () => {
    const rep = quickWidget(snap({ units: { glass: 300, cup: 200, katori: 200 } }), { kind: 'hint' }, t);
    for (const side of [rep.light, rep.dark]) {
      const taps = all(buildWidgetTree(side)).filter((n) => n.props.clickAction === QUICK_LOG);
      expect(taps.map((n) => n.props.clickActionData?.ml)).toEqual([300, 200]);
    }
    expect(texts(quickWidget(null, { kind: 'hint' }, t))).toEqual(['Open Parn to get started']);
    expect(quickSizes(snap())).toEqual([250, 200, 150]);
  });

  it('logs in the background, shows Undo, and Undo takes it back within 5 seconds', async () => {
    signIn();
    const r = (await logQuickFromWidget(250, now))!;
    expect(r).toMatchObject({ userId: 'u', ml: 250 });
    expect((await listLogsForDay(mockDb, 'u', dayKey(now))).map((l) => l.amount_ml)).toEqual([250]);
    expect(texts(quickWidget(snap(), { kind: 'logged', id: r.id, ml: 250, at: r.at, undo: true }, t))).toContain('Logged 250 ml at 14:10');
    expect(await undoQuickFromWidget(r.id, r.at, new Date(now.getTime() + 7_000))).toBe(false);
    expect(await undoQuickFromWidget(r.id, r.at, new Date(now.getTime() + 3_000))).toBe(true);
    expect(await listLogsForDay(mockDb, 'u', dayKey(now))).toHaveLength(0);
  });

  it('logs nothing when signed out or for a strange amount', async () => {
    expect(await logQuickFromWidget(250, now)).toBeNull();
    signIn();
    expect(await logQuickFromWidget(5, now)).toBeNull();
    expect(await logQuickFromWidget('250', now)).toBeNull();
  });
});

describe('body signals widget', () => {
  it('urine 4 colours, lips 2 and sweat 3, each a tap', () => {
    const rep = signalsWidget(true, { kind: 'hint' }, t, 'volcano');
    const taps = all(buildWidgetTree(rep.dark)).filter((n) => n.props.clickAction === SIGNAL_LOG).map((n) => `${String(n.props.clickActionData?.signal)}${String(n.props.clickActionData?.level)}`);
    expect(taps).toEqual(['urine0', 'urine1', 'urine2', 'urine3', 'lips0', 'lips1', 'sweat0', 'sweat1', 'sweat2']);
    expect(texts(rep)).toEqual(expect.arrayContaining(['Fine', 'Dry', 'Little', 'Some', 'Heavy']));
  });

  it('logs a signal the plan reads, with Undo', async () => {
    signIn();
    const r = (await logSignalFromWidget('sweat', 2, now))!;
    expect((await listBodySignalsForDay(mockDb, 'u', dayKey(now))).map((s) => [s.signal, s.level])).toEqual([['sweat', 2]]);
    expect(texts(signalsWidget(true, { kind: 'logged', id: r.id, signal: 'sweat', level: 2, at: r.at, undo: true }, t))).toContain('Logged Heavy at 14:10');
    expect(await undoSignalFromWidget(r.id, r.at, new Date(now.getTime() + 2_000))).toBe(true);
    expect(await listBodySignalsForDay(mockDb, 'u', dayKey(now))).toHaveLength(0);
  });

  it('refuses answers the widget does not have', async () => {
    signIn();
    expect(await logSignalFromWidget('lips', 2, now)).toBeNull();
    expect(await logSignalFromWidget('headache', 1, now)).toBeNull();
  });
});

describe('today widget', () => {
  it('three rings: water, to-dos done and sleep last night', () => {
    const s = snap({ todos: { done: 1, total: 4 }, sleepHours: 6 });
    const rings = todayRings(s, t);
    expect(rings.map((r) => r.key)).toEqual(['water', 'todos', 'sleep']);
    expect(rings.map((r) => r.value)).toEqual(['1250 ml', '1 of 4', '6 h']);
    expect(rings.map((r) => r.part)).toEqual([0.5, 0.25, 0.75]);
    expect(todayRings(snap(), t).map((r) => r.value)).toEqual(['1250 ml', '–', '–']);
    expect(texts(todayWidget(s, t))).toEqual(expect.arrayContaining(['Today', 'Water', 'To-dos', 'Sleep']));
  });

  it('ring parts stay between 0 and 1, and the arc follows the part', () => {
    expect(ringPart(3000, 2500)).toBe(1);
    expect(ringPart(-5, 2500)).toBe(0);
    expect(ringPart(1, 0)).toBe(0);
    expect(ringSvg(0.5, '#000', '#eee')).toContain('stroke-dasharray="81.7 163.4"');
  });
});
