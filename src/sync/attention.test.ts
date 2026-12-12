import { SYNC_ATTENTION_MS, syncNeedsAttention } from './attention';

const now = Date.parse('2026-12-12T12:00:00Z');
const ago = (ms: number) => new Date(now - ms).toISOString();

test('nothing to send never needs attention', () => {
  expect(syncNeedsAttention({ pending: 0, lastSyncAt: null }, now)).toBe(false);
  expect(syncNeedsAttention({ pending: 0, lastSyncAt: ago(5 * SYNC_ATTENTION_MS) }, now)).toBe(false);
});

test('a short wait after a recent sync is normal', () => {
  expect(syncNeedsAttention({ pending: 3, lastSyncAt: ago(60 * 1000) }, now)).toBe(false);
  expect(syncNeedsAttention({ pending: 3, lastSyncAt: ago(SYNC_ATTENTION_MS) }, now)).toBe(false);
});

test('unsent changes after a long gap or no sync ever need attention', () => {
  expect(syncNeedsAttention({ pending: 1, lastSyncAt: ago(SYNC_ATTENTION_MS + 1000) }, now)).toBe(true);
  expect(syncNeedsAttention({ pending: 1, lastSyncAt: null }, now)).toBe(true);
  expect(syncNeedsAttention({ pending: 1, lastSyncAt: 'bad' }, now)).toBe(true);
});
