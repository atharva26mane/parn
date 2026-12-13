import { againList, entryOp, nowHHMM } from './entry';
import { DEFAULT_UNITS } from '../logic/waterParse';

const now = new Date(2026, 11, 13, 13, 5);
const at = new Date(2026, 11, 13, 9, 30);

describe('Add entry: where a line is saved', () => {
  it('saves water with the amount it reads, and refuses water with no amount', () => {
    expect(entryOp('water', 'water 300 ml', null, now, DEFAULT_UNITS)).toEqual({ op: { table: 'water', ml: 300, at: null } });
    expect(entryOp('water', '2 glasses', at, now, DEFAULT_UNITS)).toEqual({ op: { table: 'water', ml: 400, at } });
    expect(entryOp('water', 'some water', null, now, DEFAULT_UNITS)).toEqual({ error: 'waterAmount' });
  });

  it('saves food with the meal from the words, the time or the card that asked', () => {
    expect(entryOp('food', 'idli 3 sambar', at, now, DEFAULT_UNITS)).toEqual({ op: { table: 'food', meal: 'breakfast', text: 'idli 3 sambar', at } });
    expect(entryOp('food', 'dal rice', null, now, DEFAULT_UNITS)).toEqual({ op: { table: 'food', meal: 'lunch', text: 'dal rice', at: null } });
    expect(entryOp('food', 'dal rice', null, now, DEFAULT_UNITS, 'dinner')).toEqual({ op: { table: 'food', meal: 'dinner', text: 'dal rice', at: null } });
  });

  it('saves medicines and notes in their own records, and other kinds as category lines', () => {
    expect(entryOp('medicines', ' vitamin D ', null, now, DEFAULT_UNITS)).toEqual({ op: { table: 'supplement', name: 'vitamin D', at: null } });
    expect(entryOp('notes', 'felt fine', null, now, DEFAULT_UNITS)).toEqual({ op: { table: 'note', text: 'felt fine', at: null } });
    expect(entryOp('symptoms', 'headache', at, now, DEFAULT_UNITS)).toEqual({ op: { table: 'entry', cat: 'symptoms', text: 'headache', at } });
    expect(entryOp('weight', '65 kg', null, now, DEFAULT_UNITS)).toEqual({ op: { table: 'entry', cat: 'weight', text: '65 kg', at: null } });
  });

  it('starts the time box at now', () => {
    expect(nowHHMM(now)).toBe('13:05');
  });
});

describe('Again chips', () => {
  const line = (day_key: string, cat: string, text: string) => ({ day_key, cat, text });

  it('lists the most used lines first, then the most recent, top 6, one per category and text', () => {
    const lines = [
      line('2026-12-13', 'food', 'Poha'),
      line('2026-12-12', 'food', 'poha'),
      line('2026-12-11', 'food', 'Poha'),
      line('2026-12-13', 'water', 'water 250 ml'),
      line('2026-12-12', 'water', 'water 250 ml'),
      line('2026-12-10', 'symptoms', 'headache'),
      line('2026-12-13', 'notes', 'walked'),
      line('2026-12-13', 'notes', 'a'),
      line('2026-12-13', 'notes', 'b'),
      line('2026-12-13', 'notes', 'c'),
      line('2026-12-13', 'notes', ' '),
    ];
    const list = againList(lines);
    expect(list).toHaveLength(6);
    expect(list.slice(0, 2).map((i) => i.text)).toEqual(['Poha', 'water 250 ml']);
    expect(list.map((i) => i.text)).not.toContain('headache');
  });

  it('only counts the 30 most recent days that have lines, and can keep to one category', () => {
    const lines = [line('2026-10-01', 'food', 'old'), ...Array.from({ length: 30 }, (_, i) => line(`2026-11-${String(i + 1).padStart(2, '0')}`, 'notes', 'n'))];
    expect(againList(lines).map((i) => i.text)).toEqual(['n']);
    expect(againList([line('2026-12-13', 'food', 'poha'), line('2026-12-13', 'notes', 'x')], 'food').map((i) => i.text)).toEqual(['poha']);
  });
});
