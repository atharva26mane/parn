import * as SecureStore from 'expo-secure-store';
import i18n from '../i18n';
import { listBodySignalsForDay } from '../db/dailyLogs';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { dayKey } from '../lib/day';
import { buildPlan } from '../plan/engine';
import { buildSnapshot, encodeSnapshot } from './snapshot';
import { logUrineFromWidget, undoUrineFromWidget } from './urineAction';
import { URINE_LOG, URINE_UNDO, urineWidget } from './UrineWidget';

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
const now = new Date(2026, 11, 13, 14, 10);
const signIn = () => {
  const settings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60 as const, stopHours: 2 };
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(encodeSnapshot(buildSnapshot({ userId: 'u', plan: buildPlan({ now, settings, logs: [] }), logs: [], lang: 'en', now, theme: 'volcano' })));
};

beforeEach(async () => {
  mockDb = await createTestDb();
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
});

describe('urine widget', () => {
  it('draws 4 colours, each a tap that logs that level, in light and dark', () => {
    const rep = urineWidget(true, { kind: 'hint' }, t, 'himalaya');
    for (const side of [rep.light, rep.dark]) {
      const taps = all(buildWidgetTree(side)).filter((n) => n.props.clickAction === URINE_LOG);
      expect(taps.map((n) => n.props.clickActionData?.level)).toEqual([0, 1, 2, 3]);
      expect(taps.map((n) => n.props.accessibilityLabel)).toEqual(['Log urine: Very light', 'Log urine: Light', 'Log urine: Dark', 'Log urine: Very dark']);
      expect(all(buildWidgetTree(side)).map((n) => n.props.text)).toContain('Tap the colour after each visit');
    }
  });

  it('shows the visit just logged with Undo, and then without it', () => {
    const at = now.getTime();
    const texts = (undo: boolean) => all(buildWidgetTree(urineWidget(true, { kind: 'logged', id: 'x', level: 2, at, undo }, t).light));
    const withUndo = texts(true);
    expect(withUndo.map((n) => n.props.text)).toContain('Logged dark urine at 14:10');
    expect(withUndo.find((n) => n.props.clickAction === URINE_UNDO)?.props.clickActionData).toEqual({ id: 'x', at });
    expect(texts(false).some((n) => n.props.clickAction === URINE_UNDO)).toBe(false);
  });

  it('asks to open Parn when nobody is signed in', () => {
    const texts = all(buildWidgetTree(urineWidget(false, { kind: 'hint' }, t).light)).map((n) => n.props.text);
    expect(texts).toContain('Open Parn to get started');
  });

  it('logs a visit without the app, for the signed-in person only', async () => {
    expect(await logUrineFromWidget(2, now)).toBeNull();
    signIn();
    expect(await logUrineFromWidget(7, now)).toBeNull();
    const r = await logUrineFromWidget(2, now);
    expect(r).toMatchObject({ userId: 'u', level: 2, at: now.getTime() });
    const rows = await listBodySignalsForDay(mockDb, 'u', dayKey(now));
    expect(rows.map((x) => [x.signal, x.level])).toEqual([['urine', 2]]);
  });

  it('Undo takes the visit back within 5 seconds, and not later', async () => {
    signIn();
    const a = (await logUrineFromWidget(1, now))!;
    expect(await undoUrineFromWidget(a.id, a.at, new Date(a.at + 4_000))).toBe(true);
    const b = (await logUrineFromWidget(3, now))!;
    expect(await undoUrineFromWidget(b.id, b.at, new Date(b.at + 8_000))).toBe(false);
    expect(await undoUrineFromWidget(42, b.at, now)).toBe(false);
    const rows = await listBodySignalsForDay(mockDb, 'u', dayKey(now));
    expect(rows.map((x) => x.level)).toEqual([3]);
  });
});
