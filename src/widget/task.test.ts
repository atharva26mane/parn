// The widget task handler, started in a fresh process with nothing initialised: no app start-up, no database, no session.
const registered: { handler?: (p: unknown) => Promise<void> } = {};
jest.mock('react-native-android-widget', () => ({ ...jest.requireActual('react-native-android-widget'), registerWidgetTaskHandler: (h: (p: unknown) => Promise<void>) => { registered.handler = h; } }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('react-native-android-widget/lib/commonjs/api/request-widget-update', () => ({ requestWidgetUpdate: jest.fn() }), { virtual: true });
jest.mock('./refresh', () => ({ refreshWidget: jest.fn(async () => { throw new Error('database cannot open'); }) }));
jest.mock('../reminders/sync', () => ({ resyncReminders: jest.fn(async () => undefined) }));
const mockAction = { log: jest.fn(), undo: jest.fn() };
jest.mock('./urineAction', () => ({ logUrineFromWidget: (...a: unknown[]) => mockAction.log(...a), undoUrineFromWidget: (...a: unknown[]) => mockAction.undo(...a) }));
jest.mock('./moreActions', () => ({ logQuickFromWidget: jest.fn(), undoQuickFromWidget: jest.fn(), logSignalFromWidget: jest.fn(), undoSignalFromWidget: jest.fn() }));

describe('widget task handler in a fresh module state', () => {
  it('registers at module load, and draws a visible state for added, update and resized even if the database is broken', async () => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('./task');
    });
    expect(registered.handler).toBeDefined();
    for (const widgetAction of ['WIDGET_ADDED', 'WIDGET_UPDATE', 'WIDGET_RESIZED']) {
      const drawn: unknown[] = [];
      await registered.handler!({ widgetInfo: { widgetName: 'ParnWaterMedium', widgetId: 1 }, widgetAction, renderWidget: (r: unknown) => drawn.push(r) });
      expect(drawn.length).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('urine widget task', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildWidgetTree } = require('react-native-android-widget/lib/commonjs/api/build-widget-tree') as { buildWidgetTree: (e: unknown) => Tree };
  type Tree = { props: { text?: string; clickAction?: string }; children?: Tree[] };
  const all = (t: Tree): Tree[] => [t, ...(t.children ?? []).flatMap(all)];
  const words = (rep: unknown) => all(buildWidgetTree((rep as { light: unknown }).light)).map((n) => n.props.text).filter(Boolean);
  const hasUndo = (rep: unknown) => all(buildWidgetTree((rep as { light: unknown }).light)).some((n) => n.props.clickAction === 'URINE_UNDO');
  const info = { widgetName: 'ParnUrine', widgetId: 7 };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const SecureStore = require('expo-secure-store') as { getItemAsync: jest.Mock };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildSnapshot, encodeSnapshot } = require('./snapshot') as typeof import('./snapshot');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildPlan } = require('../plan/engine') as typeof import('../plan/engine');
  let task: (p: unknown) => Promise<void>;
  beforeAll(() => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      task = (require('./task') as { urineTask: (p: unknown) => Promise<void> }).urineTask;
    });
  });
  beforeEach(() => {
    const now = new Date(2026, 11, 13, 14, 10);
    const settings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60 as const, stopHours: 2 };
    SecureStore.getItemAsync.mockResolvedValue(encodeSnapshot(buildSnapshot({ userId: 'u', plan: buildPlan({ now, settings, logs: [] }), logs: [], lang: 'en', now })));
    jest.useFakeTimers({ now });
  });
  afterEach(() => jest.useRealTimers());

  it('draws the colours on add and update', async () => {
    const drawn: unknown[] = [];
    await task({ widgetInfo: info, widgetAction: 'WIDGET_UPDATE', renderWidget: (r: unknown) => drawn.push(r) });
    expect(words(drawn[0])).toContain('Tap the colour after each visit');
  });

  it('a tap logs the visit, shows it with Undo, then drops Undo after 5 seconds', async () => {
    mockAction.log.mockResolvedValue({ id: 'v1', userId: 'u', level: 2, at: Date.now() });
    const drawn: unknown[] = [];
    const run = task({ widgetInfo: info, widgetAction: 'WIDGET_CLICK', clickAction: 'URINE_LOG', clickActionData: { level: 2 }, renderWidget: (r: unknown) => drawn.push(r) });
    await jest.advanceTimersByTimeAsync(6_000);
    await run;
    expect(mockAction.log).toHaveBeenCalledWith(2);
    expect(words(drawn[0])).toContain('Logged dark urine at 14:10');
    expect(hasUndo(drawn[0])).toBe(true);
    expect(hasUndo(drawn[drawn.length - 1])).toBe(false);
  });

  it('Undo removes it, and the later redraw does not bring "Logged" back', async () => {
    mockAction.log.mockResolvedValue({ id: 'v2', userId: 'u', level: 3, at: Date.now() });
    mockAction.undo.mockResolvedValue(true);
    const logged: unknown[] = [];
    const run = task({ widgetInfo: info, widgetAction: 'WIDGET_CLICK', clickAction: 'URINE_LOG', clickActionData: { level: 3 }, renderWidget: (r: unknown) => logged.push(r) });
    await jest.advanceTimersByTimeAsync(1_000);
    const undone: unknown[] = [];
    await task({ widgetInfo: info, widgetAction: 'WIDGET_CLICK', clickAction: 'URINE_UNDO', clickActionData: { id: 'v2', at: Date.now() - 1_000 }, renderWidget: (r: unknown) => undone.push(r) });
    expect(words(undone[0])).toContain('Urine log removed');
    await jest.advanceTimersByTimeAsync(6_000);
    await run;
    expect(logged).toHaveLength(1);
  });
});
