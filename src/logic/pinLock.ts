// PIN lock rules: a 4-digit PIN kept only as a salted, repeated hash; lock after 60 s in the
// background; every 5 wrong tries starts a wait (30 s, doubling, up to 1 hour) that survives a restart.
// No fingerprint (Parn's decision). Storage and the hash function are passed in, so this stays testable.

export const PIN_LENGTH = 4;
export const BACKGROUND_LOCK_MS = 60_000;
export const TRIES_PER_ROUND = 5;
export const FIRST_WAIT_MS = 30_000;
export const MAX_WAIT_MS = 3600_000;
export const HASH_ROUNDS = 2000;

export type Digest = (text: string) => Promise<string>;

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

/** Hashes salt and PIN, then hashes the result again until `rounds` hashes are done. */
export async function hashPin(pin: string, salt: string, digest: Digest, rounds = HASH_ROUNDS): Promise<string> {
  let h = await digest(`${salt}:${pin}`);
  for (let i = 1; i < rounds; i++) h = await digest(`${salt}:${h}`);
  return h;
}

const SEP = '|';

/** Stored as "v1|rounds|salt|hash". */
export async function makeRecord(pin: string, salt: string, digest: Digest, rounds = HASH_ROUNDS): Promise<string> {
  if (!isValidPin(pin)) throw new Error('invalid pin');
  return ['v1', String(rounds), salt, await hashPin(pin, salt, digest, rounds)].join(SEP);
}

export async function matchesRecord(pin: string, record: string, digest: Digest): Promise<boolean> {
  const [v, r, salt, want] = record.split(SEP);
  const rounds = Number(r);
  if (v !== 'v1' || !salt || !want || !Number.isInteger(rounds) || rounds < 1) return false;
  if (!isValidPin(pin)) return false;
  const got = await hashPin(pin, salt, digest, rounds);
  let diff = got.length === want.length ? 0 : 1;
  for (let i = 0; i < Math.min(got.length, want.length); i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

/** Wrong tries and the wait, saved on the phone so a restart does not reset them. */
export type Lockout = { wrong: number; rounds: number; until: number };
export const NO_LOCKOUT: Lockout = { wrong: 0, rounds: 0, until: 0 };

export function waitMs(rounds: number): number {
  return Math.min(MAX_WAIT_MS, FIRST_WAIT_MS * Math.pow(2, Math.max(0, rounds - 1)));
}

/** How long until the next try is allowed (0 when it is allowed now). */
export function remainingMs(l: Lockout, now: number): number {
  return Math.max(0, l.until - now);
}

export function afterWrong(l: Lockout, now: number): Lockout {
  const wrong = l.wrong + 1;
  if (wrong % TRIES_PER_ROUND !== 0) return { ...l, wrong };
  const rounds = l.rounds + 1;
  return { wrong, rounds, until: now + waitMs(rounds) };
}

export function afterRight(): Lockout {
  return NO_LOCKOUT;
}

/** Reads a saved lockout. Anything broken counts as no lockout; a wait is never longer than an hour from now. */
export function readLockout(raw: string | null, now: number): Lockout {
  try {
    const v = JSON.parse(raw ?? '') as Partial<Lockout> | null;
    const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
    return { wrong: n(v?.wrong), rounds: n(v?.rounds), until: Math.min(n(v?.until), now + MAX_WAIT_MS) };
  } catch {
    return NO_LOCKOUT;
  }
}

/** True when the app should ask for the PIN on coming back. */
export function shouldLock(hasPin: boolean, backgroundAt: number | null, now: number): boolean {
  return hasPin && backgroundAt !== null && now - backgroundAt >= BACKGROUND_LOCK_MS;
}
