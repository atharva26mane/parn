import { checkPin, clearPin, hasPin, savePin, waitLeft } from './pinStore';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  setItemAsync: async (k: string, v: string) => { mockStore.set(k, v); },
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  deleteItemAsync: async (k: string) => { mockStore.delete(k); },
}));
let mockSalt = 0;
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
  randomUUID: () => `salt-${++mockSalt}`,
  // A stand-in hash: short and different for different text.
  digestStringAsync: async (_a: string, s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 1_000_000_007; return String(h); },
}));

const U = 'user@1';
const T0 = 1_000_000;

beforeEach(() => mockStore.clear());

describe('PIN store', () => {
  it('keeps only a hash, checks the PIN, and forgets it', async () => {
    expect(await hasPin(U)).toBe(false);
    await savePin(U, '4321');
    expect(await hasPin(U)).toBe(true);
    expect([...mockStore.values()].join(' ')).not.toContain('4321');
    expect(await checkPin(U, '4321', T0)).toEqual({ result: 'ok' });
    await clearPin(U);
    expect(await hasPin(U)).toBe(false);
    expect(mockStore.size).toBe(0);
  });

  it('counts wrong tries, then waits 30 s, then doubles the wait', async () => {
    await savePin(U, '1111');
    expect(await checkPin(U, '0000', T0)).toEqual({ result: 'wrong', left: 4 });
    for (let i = 0; i < 3; i++) await checkPin(U, '0000', T0);
    expect(await checkPin(U, '0000', T0)).toEqual({ result: 'wait', until: T0 + 30_000 });
    // Even the right PIN waits, and the wait is read back (as after a restart).
    expect(await checkPin(U, '1111', T0 + 10_000)).toEqual({ result: 'wait', until: T0 + 30_000 });
    expect(await waitLeft(U, T0 + 10_000)).toBe(20_000);
    const t1 = T0 + 31_000;
    for (let i = 0; i < 4; i++) await checkPin(U, '0000', t1);
    expect(await checkPin(U, '0000', t1)).toEqual({ result: 'wait', until: t1 + 60_000 });
    // The right PIN after the wait opens and starts over.
    expect(await checkPin(U, '1111', t1 + 61_000)).toEqual({ result: 'ok' });
    expect(await checkPin(U, '0000', t1 + 62_000)).toEqual({ result: 'wrong', left: 4 });
  });

  it('a new PIN clears old wrong tries', async () => {
    await savePin(U, '1111');
    for (let i = 0; i < 5; i++) await checkPin(U, '0000', T0);
    await savePin(U, '2222');
    expect(await waitLeft(U, T0)).toBe(0);
    expect(await checkPin(U, '2222', T0)).toEqual({ result: 'ok' });
  });
});
