/** Ignores a second tap on the same thing within `windowMs` (default 1 second). Two logs only if tapped twice on purpose. */
export function createTapGuard(windowMs = 1000) {
  const last = new Map<string, number>();
  return (key: string, nowMs: number = Date.now()): boolean => {
    const prev = last.get(key);
    if (prev !== undefined && nowMs - prev < windowMs) return false; // ignore
    last.set(key, nowMs);
    return true; // accept
  };
}
