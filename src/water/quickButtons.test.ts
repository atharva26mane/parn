import { createTestDb } from '../db/testDb';
import { loadQuickButtons, quickButtons, saveQuickButtons, setQuickButton, stepQuick, takePourTip } from './quickButtons';

describe('quick buttons (Daily Log Next lib/water/quick.ts)', () => {
  it('uses the saved four only when all are 10-2000 ml', () => {
    expect(quickButtons(null)).toEqual([100, 200, 250, 500]);
    expect(quickButtons('[150,200,250,500]')).toEqual([150, 200, 250, 500]);
    expect(quickButtons([5, 200, 250, 500])).toEqual([100, 200, 250, 500]);
    expect(quickButtons([100, 200, 250])).toEqual([100, 200, 250, 500]);
    expect(quickButtons('nonsense')).toEqual([100, 200, 250, 500]);
  });

  it('steps 10 ml under 100, else 50, within 10-2000', () => {
    expect(stepQuick(90, '+')).toBe(100);
    expect(stepQuick(100, '+')).toBe(150);
    expect(stepQuick(100, '-')).toBe(50);
    expect(stepQuick(10, '-')).toBe(10);
    expect(stepQuick(2000, '+')).toBe(2000);
    expect(setQuickButton([100, 200, 250, 500], 1, 330)).toEqual([100, 330, 250, 500]);
  });

  it('keeps the buttons per user, and the pour tip shows once on the phone', async () => {
    const db = await createTestDb();
    await saveQuickButtons(db, 'a', [120, 200, 250, 500]);
    expect(await loadQuickButtons(db, 'a')).toEqual([120, 200, 250, 500]);
    expect(await loadQuickButtons(db, 'b')).toEqual([100, 200, 250, 500]);
    expect(await takePourTip(db)).toBe(true);
    expect(await takePourTip(db)).toBe(false);
  });
});
