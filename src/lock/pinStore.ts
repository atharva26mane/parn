// Where the PIN lock lives on the phone: the salted hash and the wrong-try count, in Android's
// encrypted storage, one entry per account. Never synced. The rules are in src/logic/pinLock.ts.
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { afterRight, afterWrong, makeRecord, matchesRecord, readLockout, remainingMs, TRIES_PER_ROUND, type Digest } from '../logic/pinLock';

const safe = (userId: string) => userId.replace(/[^A-Za-z0-9_.-]/g, '_');
const pinKey = (userId: string) => `parn_pin_v1_${safe(userId)}`;
const lockoutKey = (userId: string) => `parn_pin_lockout_v1_${safe(userId)}`;

const digest: Digest = (text) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);

export type PinCheck = { result: 'ok' } | { result: 'wrong'; left: number } | { result: 'wait'; until: number };

export async function hasPin(userId: string): Promise<boolean> {
  return !!(await SecureStore.getItemAsync(pinKey(userId)));
}

/** Saves a new PIN (only its salted hash) and clears any wrong tries. */
export async function savePin(userId: string, pin: string): Promise<void> {
  const record = await makeRecord(pin, Crypto.randomUUID(), digest);
  await SecureStore.setItemAsync(pinKey(userId), record);
  await SecureStore.deleteItemAsync(lockoutKey(userId));
}

export async function clearPin(userId: string): Promise<void> {
  await SecureStore.deleteItemAsync(pinKey(userId));
  await SecureStore.deleteItemAsync(lockoutKey(userId));
}

/** Milliseconds until the next try is allowed (0 when it is allowed now). Survives a restart. */
export async function waitLeft(userId: string, now: number): Promise<number> {
  return remainingMs(readLockout(await SecureStore.getItemAsync(lockoutKey(userId)), now), now);
}

/** Checks a PIN. Every 5 wrong tries in a row starts a wait (30 s, doubling, up to 1 hour). */
export async function checkPin(userId: string, pin: string, now: number): Promise<PinCheck> {
  const record = await SecureStore.getItemAsync(pinKey(userId));
  if (!record) return { result: 'ok' };
  const lockout = readLockout(await SecureStore.getItemAsync(lockoutKey(userId)), now);
  if (remainingMs(lockout, now) > 0) return { result: 'wait', until: lockout.until };
  if (await matchesRecord(pin, record, digest)) {
    await SecureStore.setItemAsync(lockoutKey(userId), JSON.stringify(afterRight()));
    return { result: 'ok' };
  }
  const next = afterWrong(lockout, now);
  await SecureStore.setItemAsync(lockoutKey(userId), JSON.stringify(next));
  if (next.until > now) return { result: 'wait', until: next.until };
  return { result: 'wrong', left: TRIES_PER_ROUND - (next.wrong % TRIES_PER_ROUND) };
}
