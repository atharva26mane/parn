import { createTestDb } from './testDb';
import { addFav, FAV_MAX, findFav, favUsed, listFavs, removeFav } from './favMeals';

jest.mock('../lib/id', () => { let n = 0; return { newId: () => `f${++n}` }; });
const at = (m: number) => new Date(2026, 11, 19, 8, m);

describe('favourite meals', () => {
  it('saves a meal once, most used first, and queues each change for sync', async () => {
    const db = await createTestDb();
    const a = await addFav(db, 'u', 'Poha  with tea', at(0));
    expect(await addFav(db, 'u', 'poha with TEA', at(1))).toBe(a);
    const b = await addFav(db, 'u', 'Dal rice', at(2));
    expect(await addFav(db, 'u', '   ', at(3))).toBeNull();
    await favUsed(db, 'u', b as string, at(4));
    expect((await listFavs(db, 'u')).map((f) => [f.text, f.n])).toEqual([['Dal rice', 1], ['Poha with tea', 0]]);
    expect((await findFav(db, 'u', 'dal RICE'))?.id).toBe(b);
    expect(await listFavs(db, 'other')).toEqual([]);
    const q = await db.all<{ operation: string; table_name: string }>('SELECT operation, table_name FROM sync_queue ORDER BY id');
    expect(q.map((x) => `${x.operation}:${x.table_name}`)).toEqual(['insert:fav_meals', 'insert:fav_meals', 'update:fav_meals']);
  });

  it('keeps at most 12, dropping the least used and oldest, and removes one', async () => {
    const db = await createTestDb();
    const ids: string[] = [];
    for (let i = 0; i < FAV_MAX; i++) ids.push((await addFav(db, 'u', `Meal ${i}`, at(i))) as string);
    for (const id of ids.slice(1)) await favUsed(db, 'u', id, at(30));
    await addFav(db, 'u', 'New meal', at(40));
    const list = await listFavs(db, 'u');
    expect(list).toHaveLength(FAV_MAX);
    expect(list.some((f) => f.text === 'Meal 0')).toBe(false);
    await removeFav(db, 'u', ids[1], at(41));
    expect((await listFavs(db, 'u')).some((f) => f.text === 'Meal 1')).toBe(false);
  });
});
