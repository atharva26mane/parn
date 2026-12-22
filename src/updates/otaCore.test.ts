import { CHECK_GAP_MS, createOtaChecker, otaActive, updateWhen, versionLabel } from './otaCore';

// A stand-in for expo-updates: tests decide what the server answers.
jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(() => Promise.resolve()),
}));

type Mocked = { checkForUpdateAsync: jest.Mock; fetchUpdateAsync: jest.Mock; reloadAsync: jest.Mock };
const Updates = jest.requireMock<Mocked>('expo-updates');

let clock = 0;
const make = () => createOtaChecker(Updates, { now: () => clock });

beforeEach(() => {
  jest.clearAllMocks();
  clock = 1_000_000;
  Updates.checkForUpdateAsync.mockResolvedValue({ isAvailable: false, isRollBackToEmbedded: false });
  Updates.fetchUpdateAsync.mockResolvedValue({ isNew: true, isRollBackToEmbedded: false });
});

test('no update: looks once, downloads nothing, not ready', async () => {
  const c = make();
  await expect(c.run()).resolves.toBe('none');
  expect(Updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
  expect(Updates.fetchUpdateAsync).not.toHaveBeenCalled();
  expect(c.isReady()).toBe(false);
});

test('an update: downloads it, becomes ready, tells listeners, never reloads by itself', async () => {
  Updates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true, isRollBackToEmbedded: false });
  const c = make();
  const heard = jest.fn();
  c.subscribe(heard);
  await expect(c.run()).resolves.toBe('ready');
  expect(Updates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  expect(c.isReady()).toBe(true);
  expect(heard).toHaveBeenCalledTimes(1);
  expect(Updates.reloadAsync).not.toHaveBeenCalled();
});

test('waits 30 minutes between looks', async () => {
  const c = make();
  await c.run();
  clock += CHECK_GAP_MS - 1;
  await expect(c.run()).resolves.toBe('skipped');
  expect(Updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
  clock += 1;
  await expect(c.run()).resolves.toBe('none');
  expect(Updates.checkForUpdateAsync).toHaveBeenCalledTimes(2);
});

test('two quick calls share one look', async () => {
  let answer: (v: unknown) => void = () => undefined;
  Updates.checkForUpdateAsync.mockReturnValue(new Promise((r) => { answer = r; }));
  const c = make();
  const a = c.run();
  const b = c.run();
  answer({ isAvailable: false, isRollBackToEmbedded: false });
  await expect(a).resolves.toBe('none');
  await expect(b).resolves.toBe('none');
  expect(Updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
});

test('once ready, stops looking', async () => {
  Updates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true, isRollBackToEmbedded: false });
  const c = make();
  await c.run();
  clock += CHECK_GAP_MS * 3;
  await expect(c.run()).resolves.toBe('ready');
  expect(Updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
});

test('offline or a failed download is quiet and tries again after the gap', async () => {
  Updates.checkForUpdateAsync.mockRejectedValueOnce(new Error('offline'));
  const c = make();
  await expect(c.run()).resolves.toBe('error');
  expect(c.isReady()).toBe(false);
  clock += CHECK_GAP_MS;
  Updates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true, isRollBackToEmbedded: false });
  Updates.fetchUpdateAsync.mockRejectedValueOnce(new Error('cut off'));
  await expect(c.run()).resolves.toBe('error');
  clock += CHECK_GAP_MS;
  await expect(c.run()).resolves.toBe('ready');
});

test('a fetch that brings nothing new is not ready', async () => {
  Updates.checkForUpdateAsync.mockResolvedValue({ isAvailable: true, isRollBackToEmbedded: false });
  Updates.fetchUpdateAsync.mockResolvedValue({ isNew: false, isRollBackToEmbedded: false });
  const c = make();
  await expect(c.run()).resolves.toBe('none');
  expect(c.isReady()).toBe(false);
});

test('a roll back to the built-in code also offers a restart', async () => {
  Updates.checkForUpdateAsync.mockResolvedValue({ isAvailable: false, isRollBackToEmbedded: true });
  Updates.fetchUpdateAsync.mockResolvedValue({ isNew: false, isRollBackToEmbedded: true });
  await expect(make().run()).resolves.toBe('ready');
});

test('the X hides it once and tells listeners; unsubscribe stops calls', () => {
  const c = make();
  const heard = jest.fn();
  const off = c.subscribe(heard);
  c.dismiss();
  c.dismiss();
  expect(c.isDismissed()).toBe(true);
  expect(heard).toHaveBeenCalledTimes(1);
  off();
  c.dismiss();
  expect(heard).toHaveBeenCalledTimes(1);
});

test('only active in a release build with updates on, on a phone', () => {
  const base = { enabled: true, dev: false, os: 'android', jest: false };
  expect(otaActive(base)).toBe(true);
  expect(otaActive({ ...base, enabled: false })).toBe(false);
  expect(otaActive({ ...base, dev: true })).toBe(false);
  expect(otaActive({ ...base, os: 'web' })).toBe(false);
  expect(otaActive({ ...base, jest: true })).toBe(false);
});

describe('version text', () => {
  const t = ((key: string, o?: Record<string, string>) => `${key}|${o?.version ?? ''}|${o?.when ?? ''}`) as never;
  const at = new Date(2026, 11, 22, 21, 40);

  test('updates off: just the version', () => {
    expect(versionLabel('1.0.0', { enabled: false, isEmbeddedLaunch: false, createdAt: at }, t, 'en')).toBe('settings.versionValue|1.0.0|');
  });
  test("the APK's own code: built-in", () => {
    expect(versionLabel('1.0.0', { enabled: true, isEmbeddedLaunch: true, createdAt: at }, t, 'en')).toBe('ota.versionBuiltIn|1.0.0|');
    expect(versionLabel('1.0.0', { enabled: true, isEmbeddedLaunch: false, createdAt: null }, t, 'en')).toBe('ota.versionBuiltIn|1.0.0|');
  });
  test('an update: when it was made', () => {
    expect(versionLabel('1.0.0', { enabled: true, isEmbeddedLaunch: false, createdAt: at }, t, 'en')).toBe('ota.versionUpdate|1.0.0|22 Dec 21:40');
  });
  test('day, short month and 24-hour time', () => {
    expect(updateWhen(new Date(2026, 0, 5, 8, 3), 'en')).toBe('5 Jan 08:03');
  });
});
