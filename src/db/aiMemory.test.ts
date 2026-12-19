// What the AI remembers (Daily Log Next ai/memory.ts), on Parn's phone table, synced as ai_memory.
import { createTestDb } from './testDb';
import type { Db } from './types';
import { addMemory, cleanNote, deleteMemory, listMemory, memoryContext, MEM_MAX, newNotes, restoreMemory } from './aiMemory';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `m-${++n}` };
});
const U = 'user-a';
let db: Db;
beforeEach(async () => { db = await createTestDb(); });
const queued = async () => (await db.all<{ operation: string; table_name: string }>('SELECT operation, table_name FROM sync_queue')).filter((r) => r.table_name === 'ai_memory').map((r) => r.operation);

describe('what the AI remembers', () => {
  it('keeps 4 to 80 letter facts, never health, money or passwords', () => {
    expect(cleanNote('  gym on   Mondays ')).toBe('gym on Mondays');
    expect(cleanNote('hi')).toBeNull();
    expect(cleanNote('I have diabetes')).toBeNull();
    expect(cleanNote('my salary is 50k')).toBeNull();
    expect(cleanNote('x'.repeat(100))).toHaveLength(80);
  });

  it('no repeats in any case, and not what is kept already', () => {
    expect(newNotes(['Vegetarian'], ['vegetarian', 'gym on Monday', 'Gym on monday', 5])).toEqual(['gym on Monday']);
    expect(newNotes([], 'not a list')).toEqual([]);
  });

  it('adds, lists in order, and queues each note for sync', async () => {
    expect(await addMemory(db, U, ['wakes at 6', 'vegetarian'])).toEqual(['m-1', 'm-2']);
    expect((await listMemory(db, U)).map((n) => n.text)).toEqual(['wakes at 6', 'vegetarian']);
    expect(await queued()).toEqual(['insert', 'insert']);
  });

  it('keeps at most 20: the oldest go first', async () => {
    await addMemory(db, U, Array.from({ length: MEM_MAX }, (_, i) => `fact number ${i + 1}`), new Date(2026, 11, 1));
    await addMemory(db, U, ['the newest fact'], new Date(2026, 11, 2));
    const left = (await listMemory(db, U)).map((n) => n.text);
    expect(left).toHaveLength(MEM_MAX);
    expect(left[0]).toBe('fact number 2');
    expect(left.at(-1)).toBe('the newest fact');
  });

  it('delete and restore, both synced', async () => {
    const [id] = await addMemory(db, U, ['tea without sugar']);
    await deleteMemory(db, U, id);
    expect(await listMemory(db, U)).toEqual([]);
    await restoreMemory(db, U, id);
    expect((await listMemory(db, U)).map((n) => n.text)).toEqual(['tea without sugar']);
    expect(await queued()).toEqual(['insert', 'delete', 'restore']);
  });

  it('the line for the AI', () => {
    expect(memoryContext([])).toBe('');
    expect(memoryContext([{ id: 'a', text: 'gym on Monday' }, { id: 'b', text: 'vegetarian' }])).toBe('WHAT THE USER TOLD YOU BEFORE (use it, do not repeat it back): gym on Monday; vegetarian.');
  });
});
