import { createTestDb } from '../db/testDb';
import { getSetting } from '../db/profile';
import type { LoggedResult } from '../lib/waterActions';
import { buildLogNextUrl, handleWidgetLink, parseLogNextUrl, type LinkDeps } from './link';
import { STALE_MS } from './state';

const mockWriteLastTap = jest.fn(async (_tap: unknown) => undefined);
jest.mock('./diagnostics', () => ({ writeLastTap: (t: unknown) => mockWriteLastTap(t), readLastTap: jest.fn() }));

const NOW = new Date(2026, 2, 10, 14, 5);
const url = (over: Partial<{ slot: string; ml: number; at: number }> = {}) => buildLogNextUrl({ slot: 'water:2026-03-10:1400', ml: 150, at: NOW.getTime() - 60_000, ...over });
const fakeLog = (ml: number): LoggedResult => ({ log: { id: 'l1' } as LoggedResult['log'], ml, slowDown: false });

async function setup(logWater?: LinkDeps['logWater'], now: Date = NOW) {
  const db = await createTestDb();
  const saved: number[] = [];
  const deps: LinkDeps = {
    db, api: { listScheduled: async () => [], schedule: async () => undefined, cancel: async () => undefined },
    logWater: logWater ?? (async (_u, ml) => { saved.push(ml); return fakeLog(ml); }),
    resync: async () => undefined, dismiss: async () => undefined, content: () => ({ title: '', body: '' }), now: () => now,
  };
  return { db, deps, saved };
}
beforeEach(() => mockWriteLastTap.mockClear());

describe('widget link', () => {
  it('round-trips and rejects damaged links', () => {
    expect(parseLogNextUrl(url())).toEqual({ slot: 'water:2026-03-10:1400', ml: 150, at: NOW.getTime() - 60_000 });
    for (const bad of ['parn://widget/log-next', 'parn://widget/log-next?slot=x&ml=150&at=1', `${url()}&`.replace('ml=150', 'ml=abc'), url({ ml: 5 })]) expect(parseLogNextUrl(bad)).toBeNull();
  });

  it('runs with nothing initialised (fresh module state, no app start-up): logs the planned amount once and records it', async () => {
    let fresh!: typeof import('./link');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      fresh = require('./link');
    });
    const s = await setup();
    const out = await fresh.handleWidgetLink(url(), 'u1', 'en', s.deps);
    expect(out.kind).toBe('logged');
    expect(s.saved).toEqual([150]);
    expect(mockWriteLastTap).toHaveBeenCalledWith(expect.objectContaining({ result: 'logged', reason: 'saved' }));
  });

  it('a double tap logs once; the second says so instead of staying silent', async () => {
    const s = await setup();
    const [a, b] = await Promise.all([handleWidgetLink(url(), 'u1', 'en', s.deps), handleWidgetLink(url(), 'u1', 'en', s.deps)]);
    const c = await handleWidgetLink(url(), 'u1', 'en', s.deps);
    expect(s.saved).toEqual([150]);
    expect([a.kind, b.kind].sort()).toEqual(['logged', 'notice']);
    expect(c).toEqual({ kind: 'notice', reason: 'already_logged' });
    expect(mockWriteLastTap).toHaveBeenLastCalledWith(expect.objectContaining({ result: 'opened', reason: 'already_logged' }));
  });

  it('failure before the log is saved: reported as failed, nothing saved, and the next tap can try again', async () => {
    let fail = true;
    const saved: number[] = [];
    const s = await setup(async (_u, ml) => { if (fail) throw new Error('db locked'); saved.push(ml); return fakeLog(ml); });
    expect(await handleWidgetLink(url(), 'u1', 'en', s.deps)).toEqual({ kind: 'notice', reason: 'save_failed' });
    expect(saved).toEqual([]);
    expect(mockWriteLastTap).toHaveBeenLastCalledWith(expect.objectContaining({ result: 'failed', reason: 'save_failed' }));
    fail = false;
    expect((await handleWidgetLink(url(), 'u1', 'en', s.deps)).kind).toBe('logged');
    expect(saved).toEqual([150]);
    expect(await getSetting(s.db, 'reminder.done:water:2026-03-10:1400')).toBeTruthy();
  });

  it('old widget data or a damaged link logs nothing and says why', async () => {
    const s = await setup();
    expect(await handleWidgetLink(url({ at: NOW.getTime() - STALE_MS - 1 }), 'u1', 'en', s.deps)).toEqual({ kind: 'notice', reason: 'stale' });
    expect(await handleWidgetLink(url({ slot: 'water:2026-03-09:1400' }), 'u1', 'en', s.deps)).toEqual({ kind: 'notice', reason: 'stale' });
    expect(await handleWidgetLink('parn://widget/log-next?x=1', 'u1', 'en', s.deps)).toEqual({ kind: 'notice', reason: 'bad_link' });
    expect(s.saved).toEqual([]);
  });
});
