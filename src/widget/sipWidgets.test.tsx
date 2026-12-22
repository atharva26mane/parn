// Daily Log Next's Next sip, Timeline and To-do widgets in Parn, the in-place "Drank X ml" and the 15-minute tick.
import * as SecureStore from 'expo-secure-store';
import i18n from '../i18n';
import { getSetting } from '../db/profile';
import { listLogsForDay } from '../db/logs';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { dayKey } from '../lib/day';
import { buildPlan } from '../plan/engine';
import { startBottleNow } from '../water/bottleStore';
import { handleDone } from '../reminders/actions';
import { widgetLinkGo, LINK_OPEN_TODO, LINK_OPEN_WATER } from './link';
import { nextSipModel, nextSipWidget } from './NextSipWidget';
import { logSipFromWidget, undoSipFromWidget } from './sipAction';
import { clearSipNotes, setSipNote, sipNoteFor } from './sipNotes';
import { buildSnapshot, encodeSnapshot, shortTitle, stripFrom, type WidgetSnapshot } from './snapshot';
import { byteLength, writeSnapshot } from './store';
import { setTickNativeForTests, setWidgetTick, syncWidgetTick, TICK_MS } from './tick';
import { stripSvg, timelineModel, timelineWidget } from './TimelineWidget';
import { todoModel, todoWidget } from './TodoWidget';
import { widgetColors } from './WaterWidget';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('./diagnostics', () => ({ writeLastTap: jest.fn(async () => undefined), readLastTap: jest.fn() }));
const mockResync = jest.fn(async () => undefined);
jest.mock('../reminders/sync', () => {
  const noop = async () => undefined;
  return {
    resyncReminders: () => mockResync(),
    deps: (db: unknown) => ({ db, api: { listScheduled: async () => [], schedule: noop, cancel: noop }, logWater: noop, resync: () => mockResync(), dismiss: noop, content: () => ({ title: '', body: '' }), now: () => new Date() }),
    bottleDeps: (db: import('../db/types').Db) => {
      const { loadBottle } = jest.requireActual('../water/bottleStore') as typeof import('../water/bottleStore');
      return { db, logWater: noop, loadOpen: async (u: string) => (await loadBottle(db, u, Date.now())).open, schedule: noop, resync: () => mockResync(), dismiss: noop, now: () => new Date() };
    },
  };
});
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { buildWidgetTree } = require('react-native-android-widget/lib/commonjs/api/build-widget-tree') as { buildWidgetTree: (e: unknown) => Tree };

type Tree = { type?: string; props: { text?: string; svg?: string; clickAction?: string; clickActionData?: Record<string, unknown>; accessibilityLabel?: string }; children?: Tree[] };
const all = (n: Tree): Tree[] => [n, ...(n.children ?? []).flatMap(all)];
const texts = (rep: { light: unknown }) => all(buildWidgetTree(rep.light)).map((n) => n.props.text).filter(Boolean);
const taps = (rep: { light: unknown }) => all(buildWidgetTree(rep.light)).filter((n) => n.props.clickAction);
const t = i18n.getFixedT('en');
const now = new Date(2026, 11, 19, 14, 10);
const settings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60 as const, stopHours: 2 };
const plan = (logs = [{ loggedAt: new Date(2026, 11, 19, 9), ml: 1250 }]) => buildPlan({ now, settings, logs });
const snap = (extra: Partial<Parameters<typeof buildSnapshot>[0]> = {}): WidgetSnapshot => buildSnapshot({ userId: 'u', plan: plan(), logs: [], lang: 'en', now, theme: 'forest', ...extra });
const signIn = (s = snap()) => (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(encodeSnapshot(s));

// Only the clock is fixed (logs are saved at the phone's time); timers stay real for the database.
beforeAll(() => jest.useFakeTimers({ now, doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'hrtime', 'performance'] }));
afterAll(() => jest.useRealTimers());
beforeEach(async () => {
  mockDb = await createTestDb();
  mockResync.mockClear();
  clearSipNotes();
  (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
});

describe('next sip widget', () => {
  it('shows the time and amount, the cup words, and a Drank button carrying the sip', () => {
    const s = snap();
    const m = nextSipModel(s, now, t);
    expect(m.title).toBe(`${s.n!.at} · ${s.n!.ml} ml`);
    expect(m.sub).toMatch(/^[A-Z].*, in \d+/);
    expect(m.sip).toEqual({ slot: s.n!.slot, ml: s.n!.ml, at: s.at });
    const rep = nextSipWidget(s, { kind: 'hint' }, t, now);
    for (const side of [rep.light, rep.dark]) {
      const tree = all(buildWidgetTree(side));
      expect(tree.find((n) => n.props.clickAction === 'SIP_LOG')?.props.clickActionData).toEqual(m.sip);
      expect(tree.some((n) => n.props.clickActionData?.uri === LINK_OPEN_WATER)).toBe(true);
    }
    expect(texts(rep)).toContain(`Drank ${s.n!.ml} ml`);
  });

  it('says Now when the sip is due, Mark N for a bottle step, and why a urine visit moved it', () => {
    const s = snap();
    const due = new Date(now.getTime() + 3 * 3600_000);
    expect(nextSipModel({ ...s, at: due.getTime() - 60_000 }, due, t).title).toBe(`Now · ${s.n!.ml} ml`);
    expect(nextSipModel({ ...s, m: 3 }, now, t).title).toBe(`Mark 3 by ${s.n!.at}`);
    expect(nextSipModel({ ...s, m: 3 }, now, t).sub).toMatch(/^Your bottle, /);
    expect(nextSipModel({ ...s, uw: [0, now.getTime() - 60_000, 0] }, now, t).sub).not.toMatch(/^A /);
  });

  it('no sip: goal reached, no more today, signed out; nothing to tap but the app', () => {
    expect(nextSipModel({ ...snap(), s: 'goalReached', n: null }, now, t)).toMatchObject({ title: 'Goal reached', sip: null });
    expect(nextSipModel({ ...snap(), s: 'noMore', n: null }, now, t)).toMatchObject({ title: 'No more sips today', sip: null });
    expect(nextSipModel(null, now, t)).toMatchObject({ title: 'Next sip', sub: 'Open Parn to start your plan' });
    expect(taps(nextSipWidget({ ...snap(), s: 'noMore', n: null }, { kind: 'hint' }, t, now)).every((n) => n.props.clickAction === 'OPEN_URI')).toBe(true);
  });

  it('after a tap: "Logged" with Undo for 5 seconds, then the line stays without Undo', () => {
    const note = { kind: 'logged' as const, id: 'l1', ml: 250, at: now.getTime(), key: 'reminder.done:water:2026-12-19:1500', undo: true };
    const rep = nextSipWidget(snap(), note, t, now);
    expect(texts(rep)).toEqual(expect.arrayContaining(['Logged 250 ml at 14:10', 'Undo']));
    expect(taps(rep).find((n) => n.props.clickAction === 'SIP_UNDO')?.props.clickActionData).toEqual({ id: 'l1', at: note.at, key: note.key });
    setSipNote(7, note);
    expect(sipNoteFor(7, now.getTime() + 2_000)).toMatchObject({ undo: true });
    expect(sipNoteFor(7, now.getTime() + 6_000)).toMatchObject({ kind: 'logged', undo: false });
    expect(sipNoteFor(7, now.getTime() + 11 * 60_000)).toEqual({ kind: 'hint' });
  });
});

describe('Drank X ml logs in place, like the notification Done button', () => {
  it('logs the planned sip once; a notification Done on the same sip then does nothing', async () => {
    const s = snap();
    signIn(s);
    const r = await logSipFromWidget({ slot: s.n!.slot, ml: s.n!.ml, at: s.at }, now);
    expect(r.kind).toBe('logged');
    expect((await listLogsForDay(mockDb, 'u', dayKey(now))).map((l) => l.amount_ml)).toEqual([s.n!.ml]);
    const again = await logSipFromWidget({ slot: s.n!.slot, ml: s.n!.ml, at: s.at }, now);
    expect(again).toEqual({ kind: 'notice', reason: 'already_logged' });
    const logged: number[] = [];
    const done = await handleDone({ userId: 'u', slot: s.n!.slot, ml: s.n!.ml, lang: 'en', notAfter: now.getTime() + 3600_000 }, 'n1', { db: mockDb, api: { listScheduled: async () => [], schedule: async () => undefined, cancel: async () => undefined }, logWater: async (_u, ml) => logged.push(ml), resync: async () => undefined, dismiss: async () => undefined, content: () => ({ title: '', body: '' }), now: () => now });
    expect(done).toBe(false);
    expect(logged).toEqual([]);
  });

  it('Undo within 5 seconds removes it and frees the sip for the next tap', async () => {
    const s = snap();
    signIn(s);
    const r = await logSipFromWidget({ slot: s.n!.slot, ml: s.n!.ml, at: s.at }, now);
    if (r.kind !== 'logged') throw new Error('not logged');
    expect(await undoSipFromWidget(r.logged.id, r.logged.at, r.logged.key, new Date(now.getTime() + 8_000))).toBe(false);
    expect(await undoSipFromWidget(r.logged.id, r.logged.at, 'themeName:u', new Date(now.getTime() + 2_000))).toBe(false);
    expect(await undoSipFromWidget(r.logged.id, r.logged.at, r.logged.key, new Date(now.getTime() + 2_000))).toBe(true);
    expect(await listLogsForDay(mockDb, 'u', dayKey(now))).toHaveLength(0);
    expect(await getSetting(mockDb, r.logged.key)).toBeFalsy();
    expect((await logSipFromWidget({ slot: s.n!.slot, ml: s.n!.ml, at: s.at }, now)).kind).toBe('logged');
  });

  it('logs nothing when signed out, for a damaged tap, or for an old widget', async () => {
    const s = snap();
    expect(await logSipFromWidget({ slot: s.n!.slot, ml: 250, at: s.at }, now)).toEqual({ kind: 'notice', reason: 'signed_out' });
    signIn(s);
    expect(await logSipFromWidget({ slot: 'nope', ml: 250, at: s.at }, now)).toEqual({ kind: 'notice', reason: 'bad_link' });
    expect(await logSipFromWidget({ slot: s.n!.slot, ml: 250, at: s.at - 3 * 3600_000 }, now)).toEqual({ kind: 'notice', reason: 'stale' });
    expect(await logSipFromWidget({ slot: `bottle:${dayKey(now)}:1.2`, ml: 250, at: s.at }, now)).toEqual({ kind: 'notice', reason: 'stale' });
    expect(await listLogsForDay(mockDb, 'u', dayKey(now))).toHaveLength(0);
  });

  it('logs the open bottle step the widget showed, once', async () => {
    const open = await startBottleNow(mockDb, 'u', 1000, now.getTime() - 30 * 60_000, 2);
    signIn(snap({ bottle: { at: now, ml: 0, start: open.start, step: 1 } }));
    // The widget's step must be the bottle's current one: read it back the way refresh.ts does.
    const { homeBottleStep } = jest.requireActual('../home/model') as typeof import('../home/model');
    const { loadBottle } = jest.requireActual('../water/bottleStore') as typeof import('../water/bottleStore');
    const b = await loadBottle(mockDb, 'u', now.getTime());
    const step = homeBottleStep(b.open, b.loggedMl, now)!;
    const slot = `bottle:${dayKey(now)}:${b.open!.re ? b.open!.re.at : b.open!.start}.${step.mark}`;
    const r = await logSipFromWidget({ slot, ml: step.ml, at: now.getTime() }, now);
    expect(r.kind).toBe('logged');
    expect((await listLogsForDay(mockDb, 'u', dayKey(now))).map((l) => l.amount_ml)).toEqual([step.ml]);
    expect((await logSipFromWidget({ slot, ml: step.ml, at: now.getTime() }, now)).kind).toBe('notice');
  });
});

describe('timeline widget', () => {
  const strip = { a: new Date(2026, 11, 19, 7).getTime(), b: new Date(2026, 11, 19, 21).getTime(), d: [100, 150], p: [550, 600, 700], x: 550, st: 'behind' as const };

  it('says what to drink next with the day total, the pace chip in words, and the plan strip', () => {
    const s = snap({ strip });
    const m = timelineModel(s, now, t);
    expect(m.title).toBe(`Next: ${s.n!.ml} ml at ${s.n!.at}`);
    expect(m.sub).toContain('1250 of 2500 ml');
    expect(m.chip).toEqual({ text: 'A bit behind', warn: true });
    expect([m.from, m.to]).toEqual(['07:00', '21:00']);
    const rep = timelineWidget(s, { kind: 'hint' }, t, 320, now);
    const tree = all(buildWidgetTree(rep.dark));
    expect(tree.filter((n) => n.props.clickAction === 'QUICK_LOG').map((n) => n.props.clickActionData?.ml)).toEqual([100, 250]);
    expect(tree.find((n) => n.props.clickAction === 'SIP_LOG')?.props.clickActionData).toEqual({ slot: s.n!.slot, ml: s.n!.ml, at: s.at });
    expect(texts(rep)).toEqual(expect.arrayContaining(['+100', '+250', `Drank ${s.n!.ml} ml`, 'A bit behind']));
  });

  it('draws drinks, planned sips, the next one and now in the theme colours, as wide as the widget', () => {
    const c = widgetColors('himalaya').light;
    const svg = stripSvg(strip, now, 292, c);
    expect(svg).toContain('width="292"');
    expect(svg.match(/<rect/g)).toHaveLength(1 + 2 + 2 + 1 + 2); // track, 2 planned (next drawn on its own), 2 drinks, now, next
    expect(svg).toContain(String(c.good));
    expect(svg).toContain(String(c.water));
  });

  it('goal reached and drinking time over: no Drank button, +100 and +250 stay', () => {
    const goal = timelineWidget({ ...snap({ strip }), s: 'goalReached', n: null }, { kind: 'hint' }, t, 300, now);
    expect(taps(goal).some((n) => n.props.clickAction === 'SIP_LOG')).toBe(false);
    expect(texts(goal)).toContain('Goal reached');
    expect(timelineModel({ ...snap({ strip }), s: 'noMore', n: null }, now, t).title).toBe('Drinking time is over for today');
    expect(texts(timelineWidget(null, { kind: 'hint' }, t))).toEqual(['Open Parn to get started']);
  });

  it('the snapshot strip comes from the water timeline, in whole numbers', () => {
    const s = stripFrom({ start: new Date(strip.a), end: new Date(strip.b), drunk: [{ pos: 0.1234 }], planned: [{ pos: 0.5 }], next: { pos: 0.5 }, status: 'onTrack' });
    expect(s).toEqual({ a: strip.a, b: strip.b, d: [123], p: [500], x: 500, st: 'onTrack' });
  });
});

describe('to-do widget', () => {
  it('"To-do 2/5" and the next open to-dos; a tap opens the to-do list', () => {
    const s = snap({ todos: { done: 2, total: 5 }, todoTitles: ['Call the bank', 'Buy milk', 'Pay rent', 'Fourth'] });
    expect(todoModel(s, t)).toMatchObject({ head: 'To-do  2/5', rows: ['Call the bank', 'Buy milk', 'Pay rent'] });
    const rep = todoWidget(s, t);
    expect(taps(rep).map((n) => n.props.clickActionData?.uri)).toEqual([LINK_OPEN_TODO]);
    expect(todoModel(snap({ todos: { done: 3, total: 3 }, todoTitles: [] }), t).rows).toEqual(['All done for today']);
    expect(todoModel(snap({ todos: { done: 0, total: 0 }, todoTitles: [] }), t)).toMatchObject({ head: 'To-do', rows: ['Nothing planned'] });
    expect(texts(todoWidget(null, t))).toEqual(['Open Parn to get started']);
  });

  it('titles are one short line', () => {
    expect(shortTitle('  Buy\nmilk  ')).toBe('Buy milk');
    const long = shortTitle('x'.repeat(80));
    expect(Array.from(long)).toHaveLength(40);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('snapshot size', () => {
  it('drops the last logs, then the strip, then to-do titles when too big (counting Hindi letters as 3 bytes)', async () => {
    expect(byteLength('पानी')).toBe(12);
    const big = snap({ todoTitles: ['पानी'.repeat(10), 'पानी'.repeat(10), 'पानी'.repeat(10)], strip: { a: 1, b: 2, d: Array(40).fill(999), p: Array(40).fill(999), x: 999, st: 'onTrack' } });
    await writeSnapshot(big);
    const saved = JSON.parse((SecureStore.setItemAsync as jest.Mock).mock.calls.at(-1)[1]) as WidgetSnapshot;
    expect(byteLength(JSON.stringify(saved))).toBeLessThanOrEqual(1500);
    expect(saved.t).toBe(big.t);
  });
});

describe('widget links', () => {
  it('name the screen to open', () => {
    expect(widgetLinkGo(LINK_OPEN_WATER)).toBe('water');
    expect(widgetLinkGo(LINK_OPEN_TODO)).toBe('todo');
    expect(widgetLinkGo('parn://widget/open')).toBeNull();
  });
});

describe('15-minute tick', () => {
  afterEach(() => setTickNativeForTests(undefined));

  it('does nothing when the native tick is not in this build', async () => {
    setTickNativeForTests({});
    expect(setWidgetTick(true)).toBe(false);
    expect(setWidgetTick(false)).toBe(false);
    setTickNativeForTests(null);
    await expect(syncWidgetTick(true)).resolves.toBeUndefined();
  });

  it('starts and stops through the native module, with or without the interval', async () => {
    const calls: unknown[][] = [];
    setTickNativeForTests({ startWidgetTick: (...a: unknown[]) => { if (a.length === 0) throw new Error('needs interval'); calls.push(['start', ...a]); }, stopWidgetTick: () => calls.push(['stop']) });
    expect(setWidgetTick(true)).toBe(true);
    await syncWidgetTick(false);
    expect(calls).toEqual([['start', TICK_MS], ['stop']]);
  });
});
