import '../i18n';
import { bottleDeps, deps } from './sync';

const mockRefresh = jest.fn(async (_u: string) => undefined);
jest.mock('expo-notifications', () => ({ setNotificationHandler: () => undefined, dismissNotificationAsync: async () => undefined, AndroidImportance: { HIGH: 4, DEFAULT: 3 }, SchedulableTriggerInputTypes: { DATE: 'date' } }));
jest.mock('../widget/refresh', () => ({ refreshWidget: async () => undefined, refreshWidgetsAfterAlert: (u: string) => mockRefresh(u) }));
jest.mock('../db/expoDb', () => ({ getDb: async () => { throw new Error('no db'); }, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

// Gap 14: Drank it on a sip or a bottle step (and Done on a to-do, which uses the same afterButton) redraws the widgets.
describe('after a notification button', () => {
  it('water and bottle Done redraw the home screen widgets', async () => {
    await deps({} as never).resync('u1');
    await bottleDeps({} as never).resync('u2');
    expect(mockRefresh.mock.calls.map((c) => c[0])).toEqual(['u1', 'u2']);
  });
});
