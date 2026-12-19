// Ported from Daily Log Next's "Ask G" tests (corrections and complaints change the cards just shown).
import type { SaveOp } from '../home/cardSave';
import { looksLikeComplaint, mealNamedWrong, mealWord, timesIn, understandFix } from './fix';
import { askedLately, recentPending } from './pendingCards';
import { fromFix } from './turn';

const now = new Date(2026, 11, 19, 14, 30);
const at = (h: number, m = 0) => new Date(2026, 11, 19, h, m);
const food = (text: string, meal: 'breakfast' | 'lunch' | 'snack' | 'dinner', h = 13): SaveOp => ({ table: 'food', meal, text, at: at(h) });
const water = (ml: number): SaveOp => ({ table: 'water', ml, at: null });
const fix = (text: string, cards: SaveOp[], earlier: string[] = [], asked: string[] = []) => understandFix(text, cards, earlier, asked, now);

describe('meal words', () => {
  it('reads the meal, ignoring a "not"', () => {
    expect(mealWord('not lunch but snack')).toBe('snack');
    expect(mealWord('it was my midday snack')).toBe('snack');
    expect(mealWord('dinner')).toBe('dinner');
    expect(mealWord('2 rotis')).toBeNull();
    expect(mealNamedWrong('you are adding it as Lunch')).toBe('lunch');
    expect(mealNamedWrong('not lunch')).toBe('lunch');
  });
  it('"midday snack" is a meal, not 12:00', () => {
    expect(timesIn('midday snack')).toEqual([]);
    expect(timesIn('sorry 11 am')).toEqual(['11:00']);
  });
});

describe('corrections change the waiting cards, never add new ones', () => {
  it('"sorry 11 am" moves the time', () => {
    const r = fix('sorry 11 am', [food('poha', 'lunch')]);
    expect(r).toMatchObject({ kind: 'changed', time: '11:00' });
    expect(r && r.kind === 'changed' && 'at' in r.ops[0] ? r.ops[0].at : null).toEqual(at(11));
  });

  it('"not lunch but snack" changes the meal', () => {
    const r = fix('not lunch but snack', [food('banana', 'lunch')]);
    expect(r).toMatchObject({ kind: 'changed', meal: 'snack' });
    expect(r && r.kind === 'changed' ? r.ops[0] : null).toMatchObject({ table: 'food', meal: 'snack', text: 'banana' });
  });

  it('"sorry 11 am as midday snack" changes both', () => {
    expect(fix('sorry 11 am as midday snack', [food('chakli', 'lunch')])).toMatchObject({ kind: 'changed', time: '11:00', meal: 'snack' });
  });

  it('"make it 2" changes the count of one food card', () => {
    const r = fix('make it 2', [food('idli', 'breakfast', 9)]);
    expect(r && r.kind === 'changed' ? r.ops[0] : null).toMatchObject({ text: '2 idli' });
    const again = fix('make it 3', [food('2 idli', 'breakfast', 9)]);
    expect(again && again.kind === 'changed' ? again.ops[0] : null).toMatchObject({ text: '3 idli' });
  });

  it('a count with water or many cards asks what to change', () => {
    expect(fix('make it 2', [water(250)])).toEqual({ kind: 'ask', ask: 'what' });
    expect(fix('make it 2', [food('idli', 'breakfast'), food('chai', 'breakfast')])).toEqual({ kind: 'ask', ask: 'what' });
  });

  it('a complaint about a meal the card does not have says how it is set', () => {
    expect(fix('you are adding it as Lunch', [food('chakli', 'snack', 11)])).toEqual({ kind: 'already', meal: 'snack', time: '11:00' });
  });

  it('a complaint that names the right meal earlier takes it; otherwise asks which meal, only once', () => {
    expect(fix('you are adding it as Lunch', [food('chakli', 'lunch')], ['had chakli as evening snack'])).toMatchObject({ kind: 'changed', meal: 'snack' });
    expect(fix('you are adding it as Lunch', [food('chakli', 'lunch')])).toEqual({ kind: 'ask', ask: 'meal' });
    expect(fix('you are adding it as Lunch', [food('chakli', 'lunch')], [], ['meal'])).toEqual({ kind: 'kept' });
  });

  it('"wrong" alone asks what to change', () => {
    expect(fix('wrong', [food('poha', 'breakfast')])).toEqual({ kind: 'ask', ask: 'what' });
  });

  it('new food is not a correction', () => {
    expect(fix('sorry I forgot, also had a banana', [food('poha', 'breakfast')])).toBeNull();
    expect(fix('had 2 rotis', [food('poha', 'breakfast')])).toBeNull();
  });

  it('nothing waiting: not a correction', () => {
    expect(fix('sorry 11 am', [])).toBeNull();
  });
});

describe('the chat answer for a correction', () => {
  it('new waiting cards replace the old, with plain words', () => {
    const r = fix('not lunch but snack', [food('banana', 'lunch')])!;
    const turn = fromFix(r);
    expect(turn.replacePending).toBe(true);
    expect(turn.msg.proposals?.[0]).toMatchObject({ kind: 'save', status: 'pending' });
    expect(turn.msg.say?.map((s) => s.key)).toEqual(['ai.fix.toMeal.snack', 'ai.fix.tapAdd']);
  });
});

describe('waiting cards and questions asked', () => {
  const ai = (id: number, statuses: ('pending' | 'added')[], key?: string) => ({ id, role: 'ai' as const, msg: { role: 'ai' as const, say: key ? [{ key }] : undefined, proposals: statuses.map((status) => ({ kind: 'save' as const, op: water(200), status })) } });
  it('takes the last answer with cards, only its waiting cards', () => {
    const items = [ai(1, ['pending']), { id: 2, role: 'user' as const, text: 'x' }, ai(3, ['added', 'pending'])];
    expect(recentPending(items).marks).toEqual([{ msg: 3, card: 1 }]);
    expect(recentPending([ai(1, ['added'])]).ops).toEqual([]);
  });
  it('remembers the questions asked lately', () => {
    expect(askedLately([{ id: 1, role: 'ai' as const, msg: { role: 'ai' as const, say: [{ key: 'ai.fix.askMeal' }] } }])).toEqual(['meal']);
  });
});

describe('complaints are never saved as logs', () => {
  it('spots the person\'s sentence about the app', () => {
    expect(looksLikeComplaint('you are adding it as lunch', 'you are adding it as lunch')).toBe(true);
    expect(looksLikeComplaint('not lunch', 'no')).toBe(true);
    expect(looksLikeComplaint('poha', 'had poha')).toBe(false);
  });
});

describe('bottle words in chat', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { fromBottle } = require('./turn') as typeof import('./turn');
  const state = (bottle: number | undefined, open: boolean) => ({ snapshot: { units: { glass: 250, cup: 200, katori: 150, bottle }, bottleOpen: open } }) as unknown as Parameters<typeof fromBottle>[1];
  it('"started my bottle" makes one start card; no size asks for it first', () => {
    expect(fromBottle('started my bottle', state(750, false))?.msg.proposals?.[0]).toMatchObject({ kind: 'save', op: { table: 'bottle', act: 'start', size: 750 }, status: 'pending' });
    expect(fromBottle('started my bottle', state(undefined, false))?.msg.say?.[0].key).toBe('ai.bottle.needSize');
    expect(fromBottle('filled a new bottle', state(750, true))?.msg.say?.[0].key).toBe('ai.bottle.alreadyOpen');
  });
  it('"drank half my bottle" makes a finish card for 375 ml', () => {
    expect(fromBottle('drank half my bottle', state(750, true))?.msg.proposals?.[0]).toMatchObject({ op: { table: 'bottle', act: 'finish', ml: 375 } });
    expect(fromBottle('had a glass of water', state(750, true))).toBeNull();
  });
});
