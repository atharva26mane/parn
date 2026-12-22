import { createTestDb } from '../db/testDb';
import { getShoreAnim, setShoreAnim, tide } from './shore';

describe('shore', () => {
  it('turns today\'s water into a tide of 0 to 100, capped at the goal', () => {
    expect(tide(1250, 2500)).toBe(50);
    expect(tide(4000, 2500)).toBe(100);
    expect(tide(0, 0)).toBe(0);
  });

  it('moves unless turned off, per user', async () => {
    const db = await createTestDb();
    expect(await getShoreAnim(db, 'u')).toBe(true);
    await setShoreAnim(db, 'u', false);
    expect(await getShoreAnim(db, 'u')).toBe(false);
    expect(await getShoreAnim(db, 'v')).toBe(true);
  });
});
