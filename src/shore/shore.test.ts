import { createTestDb } from '../db/testDb';
import { crabMood, getShoreAnim, SEA_HIGH, SEA_LOW, seaY, setShoreAnim, shellX, SHORE_W, tide } from './shore';

describe('shore', () => {
  it('raises the sea with today\'s water, up to the goal', () => {
    expect(tide(1250, 2500)).toBe(50);
    expect(tide(4000, 2500)).toBe(100);
    expect(tide(0, 0)).toBe(0);
    expect(seaY(0)).toBe(SEA_LOW);
    expect(seaY(100)).toBe(SEA_HIGH);
    expect(seaY(50)).toBe((SEA_LOW + SEA_HIGH) / 2);
  });

  it('has the crab dig before any water, walk during the day and dance at the goal', () => {
    expect(crabMood(0)).toBe('dig');
    expect(crabMood(40)).toBe('walk');
    expect(crabMood(100)).toBe('dance');
  });

  it('spreads the seven shells across the sand', () => {
    expect(shellX(0)).toBe(30);
    expect(shellX(6)).toBe(SHORE_W - 30);
  });

  it('moves unless turned off, per user', async () => {
    const db = await createTestDb();
    expect(await getShoreAnim(db, 'u')).toBe(true);
    await setShoreAnim(db, 'u', false);
    expect(await getShoreAnim(db, 'u')).toBe(false);
    expect(await getShoreAnim(db, 'v')).toBe(true);
  });
});
