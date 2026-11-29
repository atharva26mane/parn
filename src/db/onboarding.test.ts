import { countLiveLogs } from './logs';
import { getOnboardingStep, addFirstWaterLog, saveOnboardingStep } from './onboarding';
import { createTestDb } from './testDb';
import type { Db } from './types';

jest.mock('../lib/id', () => ({ newId: () => 'first-glass-id' }));

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

it('resumes at the saved step', async () => {
  expect(await getOnboardingStep(db, 'user-a')).toBe(0);
  await saveOnboardingStep(db, 'user-a', 4);
  expect(await getOnboardingStep(db, 'user-a')).toBe(4);
});

it('writes exactly one 250 ml first glass when tapped twice', async () => {
  const now = new Date('2026-11-29T12:00:00.000Z');
  const [first, second] = await Promise.all([addFirstWaterLog(db, 'user-a', now), addFirstWaterLog(db, 'user-a', now)]);
  expect(first.id).toBe('first-glass-id');
  expect(second.id).toBe(first.id);
  expect(first.amount_ml).toBe(250);
  expect(await countLiveLogs(db, 'user-a')).toBe(1);
});
