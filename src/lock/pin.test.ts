import { checkPin, clearPin, hasPin, isValidPin, setPin } from './pin';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  setItemAsync: async (k: string, v: string) => { mockStore.set(k, v); },
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  deleteItemAsync: async (k: string) => { mockStore.delete(k); },
}));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
  randomUUID: () => 'salt',
  digestStringAsync: async (_a: string, s: string) => `h(${s})`,
}));

describe('PIN', () => {
  beforeEach(() => mockStore.clear());
  it('accepts only 4 digits', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('12a4')).toBe(false);
    expect(isValidPin('123')).toBe(false);
  });
  it('stores a hash, not the PIN, and checks it', async () => {
    await setPin('u1', '4321');
    expect([...mockStore.values()][0]).not.toContain('|4321');
    expect(await checkPin('u1', '4321')).toBe(true);
    expect(await checkPin('u1', '0000')).toBe(false);
    await clearPin('u1');
    expect(await hasPin('u1')).toBe(false);
  });
});
