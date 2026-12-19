// Screenshot data only (web build, scripts/screens.mjs). A believable day for a made-up person.
import { addLog, completeOnboarding, getDb, saveProfile, setSetting } from '../db';
import { addActivity, addBodySignals, addEntry, addFood, addNote, addReminder, addSupplement, addTodo, editReminder } from '../db/dailyLogs';
import { addFeel, saveSleepRecord } from '../db/wellbeing';
import { finishCheckIn } from '../db/checkins';
import { dayKey } from '../lib/day';
import { markSlot } from '../home/prefs';
import { saveHabit, saveMed, toggleDose, toggleHabit } from '../db/track';
import { backupText, buildBackup, weeklyName } from '../backup/backup';
import { saveWeekly } from '../backup/files';

export const SHOT_USER = 'shots-user';

const at = (base: Date, daysAgo: number, h: number, m = 0) => new Date(base.getFullYear(), base.getMonth(), base.getDate() - daysAgo, h, m);

/**
 * `meal`: two meal-linked reminders, one moved by today's logged lunch, for the meal reminder pictures.
 * `bottle`: a 750 ml bottle started 40 minutes ago with 330 ml of it logged, for the bottle pictures.
 * `catchup`: a 1 litre bottle that fell behind (started 2 hours ago, 200 ml drunk), after a dark urine visit.
 * `urine`: a dark urine visit 10 minutes ago and a light one in the morning, with no bottle open.
 * `history`: about six weeks shaped like Daily Log Next's History pictures, with a light today.
 * `nosleep`: today's sleep is not answered, so after 12:00 Home shows "Log last night's sleep".
 * `ck`: the check-in cards' pictures. `wake`: the morning check-in is open and the welcome was skipped, so its sleep card
 *   shows; `lunch`: the morning one is done and breakfast is not logged, so the lunch check-in asks about it. Without
 *   `ck` every check-in of today is done, so the cards do not pop up over the other pictures.
 * `rem`: reminders for the Reminders sheet pictures: picked week days, one switched off, one call-like and one normal.
 * `home`: the to-dos of Daily Log Next's Home pictures (one late, with times) and a reminder due within the hour.
 */
export async function seed(opts: { theme: string; mode: 'light' | 'dark'; onboarded: boolean; meal?: boolean; bottle?: boolean; catchup?: boolean; urine?: boolean; home?: boolean; history?: boolean; nosleep?: boolean; rem?: boolean; track?: boolean; backup?: boolean; ck?: string }): Promise<void> {
  const db = await getDb();
  const u = SHOT_USER;
  const now = new Date();
  await setSetting(db, `themeName:${u}`, opts.theme);
  await setSetting(db, `theme:${u}`, opts.mode);
  await setSetting(db, `language:${u}`, 'en');
  // A normal day: the last sync was just now, so Home shows no Waiting label.
  await setSetting(db, `last_sync_at:${u}`, new Date().toISOString());
  if (!opts.onboarded) return;
  await saveProfile(db, u, { name: 'Asha', wake_time: '07:00', sleep_time: '23:00', daily_goal_ml: 2500 }, at(now, 30, 9));
  await completeOnboarding(db, u);
  const today = dayKey(now);
  if (opts.ck === 'wake') await saveSleepRecord(db, u, { dayKey: today, skipped: true, src: 'welcome' }, now);
  if (opts.ck === 'lunch') await markSlot(db, u, today, 'wake');
  if (!opts.ck) for (const slot of ['wake', 'breakfast', 'lunch', 'dinner', 'sleep'] as const) await markSlot(db, u, today, slot);
  if (opts.history) {
    await seedHistory(u, now);
    return;
  }
  // Today
  for (const [h, m, ml] of [[7, 20, 250], [9, 0, 200], [10, 30, 300], [12, 15, 250], [13, 0, 150]] as const) {
    await addLog(db, u, { drinkType: 'water', amountMl: ml, loggedAt: at(now, 0, h, m) }, now);
  }
  await addLog(db, u, { drinkType: 'chai', amountMl: 120, loggedAt: at(now, 0, 8, 10) }, now);
  if (opts.ck !== 'lunch') await addFood(db, u, { meal: 'breakfast', text: 'Poha and a banana', fullness: 3, loggedAt: at(now, 0, 8, 30) }, now);
  await addFood(db, u, { meal: 'lunch', text: 'Dal, rice and salad', fullness: 4, loggedAt: at(now, 0, 13, 10) }, now);
  await addSupplement(db, u, { name: 'Vitamin D', dose: '1 tablet', loggedAt: at(now, 0, 9, 5) }, now);
  await addActivity(db, u, { kind: 'walk', minutes: 25, loggedAt: at(now, 0, 7, 40) }, now);
  await addNote(db, u, { text: 'Felt fresh after the walk.', loggedAt: at(now, 0, 8, 0) }, now);
  if (opts.home) {
    for (const [title, time] of [['Pay electricity bill', '09:00'], ['Call the bank', '11:00'], ['Gym bag ready', '17:00'], ['Buy socks', null]] as const) {
      const row = await addTodo(db, u, { title, due: 'today' }, now);
      if (time) await db.run('UPDATE todos SET time = ? WHERE id = ?', [time, row.id]);
    }
    const soon = new Date(now.getTime() + 35 * 60_000);
    // Daily Log Next's Home pictures were taken after the morning welcome, so it does not cover Home here either.
    await finishCheckIn(db, u, dayKey(now), now);
    // Lines typed on recent days, so Add entry's Again chips show like Daily Log Next's pictures.
    for (const d of [1, 2, 3]) await addFood(db, u, { meal: 'breakfast', text: 'idli 3 sambar', loggedAt: at(now, d, 8, 30) }, now);
    for (const d of [1, 4]) await addFood(db, u, { meal: 'breakfast', text: 'poha', loggedAt: at(now, d, 9, 0) }, now);
    for (const d of [1, 2]) await addEntry(db, u, { cat: 'sleep', text: 'slept 11pm woke 6:30am', at: at(now, d, 7, 0) }, now);
    await addReminder(db, u, { title: 'Stand up and stretch', time: `${String(soon.getHours()).padStart(2, '0')}:${String(soon.getMinutes()).padStart(2, '0')}`, repeat: 'daily' }, now);
  } else {
    await addTodo(db, u, { title: 'Refill the water bottle', due: 'today' }, now);
    await addTodo(db, u, { title: 'Call the plumber', due: 'today' }, now);
    await addTodo(db, u, { title: 'Book the eye test', due: 'week' }, now);
  }
  await addReminder(db, u, { title: 'Take a stretch break', time: '16:00', repeat: 'daily' }, now);
  if (opts.meal) {
    await addReminder(db, u, { title: 'Take my iron tablet', time: '', repeat: 'daily', link: { meal: 'lunch', side: 'after', gap: 30 } }, now);
    await addReminder(db, u, { title: 'Take my evening pill', time: '', repeat: 'daily', link: { meal: 'dinner', side: 'before', gap: 15 } }, now);
  }
  // A reminder with its own alert choice, so Settings → Alerts shows both kinds.
  const vit = await addReminder(db, u, { title: 'Vitamins', time: '09:00', repeat: 'daily' }, now);
  await editReminder(db, u, vit.id, { alertStyle: 'normal', ...(opts.rem ? { days: [1, 2, 3, 4, 5] } : {}) }, now);
  if (opts.rem) {
    await addReminder(db, u, { title: 'Read 20 pages', time: '21:30', repeat: 'daily', days: [1, 3, 5] }, now);
    const walk = await addReminder(db, u, { title: 'Morning walk', time: '06:30', repeat: 'daily', days: [0, 6] }, now);
    await editReminder(db, u, walk.id, { on: false }, now);
  }
  if (opts.track) {
    // Medicines and habits as in Daily Log Next: one dose taken, one running low, and habits with a streak.
    const vitD = await saveMed(db, u, { name: 'Vitamin D', dose: '1 tablet', times: ['09:00'], days: [], stock: 30, low: 5 }, at(now, 6, 8, 0));
    await saveMed(db, u, { name: 'Iron', dose: '1 tablet', times: ['14:00', '21:00'], days: [], stock: 4, low: 5 }, at(now, 6, 8, 1));
    await saveMed(db, u, { name: 'B12', dose: '', times: ['08:00'], days: [0, 3], stock: null, low: null }, at(now, 6, 8, 2));
    await toggleDose(db, u, vitD, '09:00', now);
    const read = await saveHabit(db, u, { name: 'Read 10 pages', icon: 'book', days: [] }, at(now, 6, 9, 0));
    const stretch = await saveHabit(db, u, { name: 'Stretch', icon: 'leaf', days: [] }, at(now, 6, 9, 1));
    await saveHabit(db, u, { name: 'Gym', icon: 'barbell', days: [1, 3, 5] }, at(now, 6, 9, 2));
    for (let d = 1; d <= 4; d++) await toggleHabit(db, u, read, dayKey(at(now, d, 12, 0)), now);
    for (const d of [0, 1, 2]) await toggleHabit(db, u, stretch, dayKey(at(now, d, 12, 0)), now);
  }
  // Morning pictures show the welcome's sleep question, so today's sleep is saved only later in the day.
  if (now.getHours() >= 10 && !opts.nosleep) await saveSleepRecord(db, u, { dayKey: dayKey(now), bed: '23:10', wake: '06:50', quality: 4, src: 'welcome' }, now);
  await addFeel(db, u, { thirst: 1, tired: 1, stress: 1, mood: 4 }, at(now, 0, 11, 0), now);
  // The last two weeks, so History has a month to show
  for (let d = 1; d <= 14; d++) {
    const total = [2600, 2200, 1800, 2500, 2700, 1500, 2400, 2550, 2100, 2650, 1900, 2500, 2300, 2800][d - 1];
    const parts = 6;
    for (let i = 0; i < parts; i++) await addLog(db, u, { drinkType: 'water', amountMl: Math.round(total / parts / 10) * 10, loggedAt: at(now, d, 8 + i * 2, 15) }, now);
    if (d % 2 === 0) await addFood(db, u, { meal: 'dinner', text: 'Roti and sabzi', fullness: 3, loggedAt: at(now, d, 20, 0) }, now);
    if (d % 3 === 0) await addActivity(db, u, { kind: 'gym', minutes: 45, loggedAt: at(now, d, 18, 30) }, now);
  }
  if (opts.bottle) {
    const start = now.getTime() - 40 * 60_000;
    await setSetting(db, `bottle_size:${u}`, '750');
    await setSetting(db, `bottle_open:${u}`, JSON.stringify({ start, size: 750, by: start + 90 * 60_000, byAuto: true, done: 0 }));
    await addLog(db, u, { drinkType: 'water', amountMl: 210, loggedAt: new Date(now.getTime() - 25 * 60_000) }, now);
    await addLog(db, u, { drinkType: 'water', amountMl: 120, loggedAt: new Date(now.getTime() - 5 * 60_000) }, now);
  }
  if (opts.catchup) {
    const start = now.getTime() - 120 * 60_000;
    await setSetting(db, `bottle_size:${u}`, '1000');
    await setSetting(db, `bottle_open:${u}`, JSON.stringify({ start, size: 1000, by: start + 90 * 60_000, byAuto: true, done: 0, gap: 20 }));
    await addLog(db, u, { drinkType: 'water', amountMl: 200, loggedAt: new Date(now.getTime() - 70 * 60_000) }, now);
    await addBodySignals(db, u, { urine: 2 }, new Date(now.getTime() - 20 * 60_000));
  }
  if (opts.urine) {
    await addBodySignals(db, u, { urine: 1 }, at(now, 0, 9, 40));
    await addBodySignals(db, u, { urine: 2 }, new Date(now.getTime() - 10 * 60_000));
  }
  if (opts.backup) {
    // Three weekly copies on this phone, a week apart, for the Backup and restore picture.
    const text = backupText(await buildBackup(db, u, now));
    for (const w of [0, 1, 2]) await saveWeekly(weeklyName(dayKey(new Date(now.getTime() - w * 7 * 86400000))), text);
  }
}

/** Daily Log Next's History pictures: every day from early November has water, meals and sleep; every third day misses
 * the evening water; a banana shake every fourth day. Today has only a morning glass and poha. */
async function seedHistory(u: string, now: Date): Promise<void> {
  const db = await getDb();
  await addLog(db, u, { drinkType: 'water', amountMl: 500, loggedAt: at(now, 0, 7, 50) }, now);
  await addFood(db, u, { meal: 'breakfast', text: 'poha', loggedAt: at(now, 0, 9, 0) }, now);
  await finishCheckIn(db, u, dayKey(now), now);
  for (let d = 1; d <= 40; d++) {
    await saveSleepRecord(db, u, { dayKey: dayKey(at(now, d, 12)), bed: d % 5 === 0 ? '00:10' : '23:15', wake: '06:40', src: 'welcome' }, at(now, d, 7));
    await addLog(db, u, { drinkType: 'water', amountMl: 750, loggedAt: at(now, d, 8, 30) }, now);
    await addLog(db, u, { drinkType: 'water', amountMl: 1000, loggedAt: at(now, d, 13, 15) }, now);
    if (d % 3 !== 0) await addLog(db, u, { drinkType: 'water', amountMl: 1000, loggedAt: at(now, d, 18, 40) }, now);
    await addFood(db, u, { meal: 'breakfast', text: 'idli sambar', loggedAt: at(now, d, 9, 10) }, now);
    await addFood(db, u, { meal: 'lunch', text: 'dal rice and sabzi', loggedAt: at(now, d, 13, 30) }, now);
    if (d % 4 === 0) await addFood(db, u, { meal: 'snack', text: 'banana shake', loggedAt: at(now, d, 17, 0) }, now);
  }
}
