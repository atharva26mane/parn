// The widget task handler, started in a fresh process with nothing initialised: no app start-up, no database, no session.
const registered: { handler?: (p: unknown) => Promise<void> } = {};
jest.mock('react-native-android-widget', () => ({ ...jest.requireActual('react-native-android-widget'), registerWidgetTaskHandler: (h: (p: unknown) => Promise<void>) => { registered.handler = h; } }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('react-native-android-widget/lib/commonjs/api/request-widget-update', () => ({ requestWidgetUpdate: jest.fn() }), { virtual: true });
jest.mock('./refresh', () => ({ refreshWidget: jest.fn(async () => { throw new Error('database cannot open'); }) }));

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
