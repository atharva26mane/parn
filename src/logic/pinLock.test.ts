import {
  afterRight, afterWrong, isValidPin, makeRecord, matchesRecord, NO_LOCKOUT, readLockout, remainingMs, shouldLock, waitMs,
} from './pinLock';

// A stand-in hash for tests (the app passes expo-crypto's SHA-256).
const digest = async (t: string) => {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
};

describe('PIN', () => {
  it('accepts only 4 digits', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('12a4')).toBe(false);
    expect(isValidPin('12345')).toBe(false);
  });
  it('checks a PIN against its record without storing it', async () => {
    const rec = await makeRecord('4821', 'salt', digest, 10);
    expect(rec).not.toContain('4821');
    expect(await matchesRecord('4821', rec, digest)).toBe(true);
    expect(await matchesRecord('4822', rec, digest)).toBe(false);
    expect(await matchesRecord('4821', 'broken', digest)).toBe(false);
  });
});

describe('lockout', () => {
  it('waits 30 s after 5 wrong tries, then doubles up to an hour', () => {
    let l = NO_LOCKOUT;
    for (let i = 0; i < 4; i++) l = afterWrong(l, 0);
    expect(remainingMs(l, 0)).toBe(0);
    l = afterWrong(l, 0);
    expect(remainingMs(l, 0)).toBe(30_000);
    for (let i = 0; i < 5; i++) l = afterWrong(l, 100_000);
    expect(remainingMs(l, 100_000)).toBe(60_000);
    expect(waitMs(20)).toBe(3600_000);
    expect(afterRight()).toEqual(NO_LOCKOUT);
  });
  it('reads a saved lockout safely', () => {
    expect(readLockout(null, 0)).toEqual(NO_LOCKOUT);
    expect(readLockout('{"wrong":5,"rounds":1,"until":-3}', 0).until).toBe(0);
    expect(readLockout('{"wrong":5,"rounds":1,"until":99999999999}', 0).until).toBe(3600_000);
  });
  it('locks after a minute away', () => {
    expect(shouldLock(true, 0, 59_999)).toBe(false);
    expect(shouldLock(true, 0, 60_000)).toBe(true);
    expect(shouldLock(false, 0, 99_999)).toBe(false);
  });
});
