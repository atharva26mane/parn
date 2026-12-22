import { setAiOn } from '../ai/aiPrefs';
import type { Invoke } from '../ai/client';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { askWelcomeLine, factsText, keptAiLine, yesterdayFacts } from './aiLine';

const U = 'u';
const NOW = new Date(2026, 11, 13, 8, 0);
const fake = (text: string) => {
  const calls: unknown[] = [];
  const invoke: Invoke = async (_name, o) => {
    calls.push(o.body);
    return { data: { text }, error: null };
  };
  return { invoke, calls };
};

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe('welcome AI line', () => {
  it('writes yesterday in DLN words', () => {
    expect(factsText({ sleep: 'Slept well · 8h · up at 7:00', waterMl: 1800, goalMl: 2500, doneYesterday: 2, openToday: 1 })).toBe(
      'Sleep the night before: Slept well · 8h · up at 7:00. Water: 1800 of 2500 ml. To-dos: 2 done yesterday, 1 open today.',
    );
    expect(factsText({ sleep: '', waterMl: 0, goalMl: 2000, doneYesterday: 0, openToday: 0 })).toBe('Water: 0 of 2000 ml. To-dos: 0 done yesterday, 0 open today.');
  });

  it('reads the facts from the records', async () => {
    const f = await yesterdayFacts(db, U, '2026-12-13');
    expect(f).toMatchObject({ sleep: '', waterMl: 0, doneYesterday: 0 });
    expect(f.goalMl).toBeGreaterThan(0);
  });

  it('asks nothing with AI off or outside English', async () => {
    const { invoke, calls } = fake('Good morning, a calm day ahead.');
    expect(await askWelcomeLine(db, U, NOW, 'en', invoke)).toBeNull();
    await setAiOn(db, U, true);
    expect(await askWelcomeLine(db, U, NOW, 'hi', invoke)).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('asks once a day with AI on and keeps the line', async () => {
    await setAiOn(db, U, true);
    const { invoke, calls } = fake('"Good morning. Yesterday went well, keep it gentle today."');
    expect(await askWelcomeLine(db, U, NOW, 'en', invoke)).toBe('Good morning. Yesterday went well, keep it gentle today.');
    expect(await askWelcomeLine(db, U, NOW, 'en', invoke)).toBe('Good morning. Yesterday went well, keep it gentle today.');
    expect(calls).toHaveLength(1);
    expect(await keptAiLine(db, U, '2026-12-13')).toBe('Good morning. Yesterday went well, keep it gentle today.');
  });

  it('refuses a line DLN would refuse and keeps nothing', async () => {
    await setAiOn(db, U, true);
    const { invoke } = fake('Good morning 🌞');
    expect(await askWelcomeLine(db, U, NOW, 'en', invoke)).toBeNull();
    expect(await keptAiLine(db, U, '2026-12-13')).toBeNull();
  });
});
