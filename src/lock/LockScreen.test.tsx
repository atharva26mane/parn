import { act, fireEvent, render, screen } from '@testing-library/react-native';
import '../i18n';
import { buildTheme, ThemeProvider } from '../theme/core';
import { MotionProvider } from '../theme/motion';
import { LockScreen, waitText, type LockMode } from './LockScreen';
import { hasPin, savePin } from './pinStore';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  setItemAsync: async (k: string, v: string) => { mockStore.set(k, v); },
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  deleteItemAsync: async (k: string) => { mockStore.delete(k); },
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
  randomUUID: () => 'salt',
  digestStringAsync: async (_a: string, s: string) => `h${s.length}${s.slice(-6)}`,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const U = 'u1';
const theme = buildTheme({ name: 'forest', dark: false });
const show = (mode: LockMode, extra: { onDone?: () => void; onForgot?: () => Promise<boolean>; clock?: () => number } = {}) =>
  render(
    <MotionProvider enabled={false}>
      <ThemeProvider theme={theme}>
        <LockScreen mode={mode} userId={U} onDone={extra.onDone ?? (() => undefined)} onCancel={() => undefined} onForgot={extra.onForgot} clock={extra.clock} />
      </ThemeProvider>
    </MotionProvider>,
  );
const type = async (pin: string) => {
  for (const d of pin) await fireEvent.press(screen.getByTestId(`pin-key-${d}`));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};

beforeEach(() => mockStore.clear());

describe('Lock screen', () => {
  it('sets a PIN typed twice, and starts again when the two differ', async () => {
    const onDone = jest.fn();
    await show('set', { onDone });
    expect(screen.getByText('Choose a 4-digit PIN')).toBeTruthy();
    await type('1234');
    expect(screen.getByText('Type it again')).toBeTruthy();
    await type('1235');
    expect(screen.getByText('The two PINs did not match. Start again.')).toBeTruthy();
    await type('1234');
    await type('1234');
    expect(onDone).toHaveBeenCalled();
    expect(await hasPin(U)).toBe(true);
  });

  it('opens with the right PIN and says how many tries are left', async () => {
    await savePin(U, '2468');
    const onDone = jest.fn();
    await show('unlock', { onDone, clock: () => 5_000 });
    expect(screen.getByText('Enter your PIN')).toBeTruthy();
    await type('1111');
    expect(screen.getByText('Wrong PIN. 4 tries left before a wait.')).toBeTruthy();
    await type('2468');
    expect(onDone).toHaveBeenCalled();
  });

  it('Forgot PIN removes nothing until everything is saved', async () => {
    await savePin(U, '2468');
    const onForgot = jest.fn(async () => false);
    await show('unlock', { onForgot });
    await fireEvent.press(screen.getByTestId('lock-forgot'));
    await fireEvent.press(screen.getByTestId('lock-forgot-confirm'));
    expect(await screen.findByText('Connect to the internet first so nothing is lost.')).toBeTruthy();
    expect(onForgot).toHaveBeenCalled();
    expect(await hasPin(U)).toBe(true);
  });

  it("uses Daily Log Next's titles while changing the PIN", async () => {
    await savePin(U, '2468');
    await show('change', {});
    expect(screen.getByText('Enter your current PIN')).toBeTruthy();
    await type('2468');
    expect(await screen.findByText('Choose a new PIN')).toBeTruthy();
    await type('1357');
    expect(screen.getByText('Type the new PIN again')).toBeTruthy();
  });

  it('asks for the PIN to turn the lock off', async () => {
    await savePin(U, '2468');
    const onDone = jest.fn();
    await show('off', { onDone });
    expect(screen.getByText('Enter your PIN to turn the lock off')).toBeTruthy();
    await type('2468');
    expect(onDone).toHaveBeenCalled();
  });

  it('writes the wait as minutes and seconds', () => {
    expect(waitText(30_000)).toBe('0:30');
    expect(waitText(3_600_000)).toBe('60:00');
    expect(waitText(61_500)).toBe('1:02');
  });
});
