// Takes screenshots of every screen in each theme, light and dark, from the web build (App.web.tsx).
// Run in CI by .github/workflows/screens.yml:  npx expo export -p web --output-dir web-build && node scripts/screens.mjs web-build docs/screens
// Parn is an Android app; the web build exists only for these pictures, so small web-only differences are expected.
// Playwright is installed only inside the Screenshots workflow, not in package.json, so normal installs stay small.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const [root = 'web-build', out = 'docs/screens'] = process.argv.slice(2);
const THEMES = ['forest', 'volcano', 'himalaya'];
const MODES = ['light', 'dark'];
const AFTERNOON = new Date('2026-12-12T13:30:00+05:30');
const MORNING = new Date('2026-12-12T08:00:00+05:30');
const NOON = new Date('2026-12-12T12:30:00+05:30');
// The time of Daily Log Next's Home pictures: Friday 11 December, mid-morning.
const DLN_HOME = new Date('2026-12-11T10:15:00+05:30');

const types = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(8765, r));

// Settings opens from the More tab.
const tab = (name) => async (page) => {
  if (name !== 'Settings') return page.getByTestId(`tab-${name}`).click();
  await page.getByTestId('tab-More').click();
  await page.waitForTimeout(800);
  await page.getByTestId('more-settings').click();
};
const PHONE = { width: 390, height: 844 };
const openAdd = async (page) => {
  await page.getByTestId('tab-plus').click();
  await page.waitForTimeout(1200);
};
// Reminders moved from Settings to More (as in Daily Log Next).
const openReminders = async (page) => {
  await page.getByTestId('tab-More').click();
  await page.waitForTimeout(1000);
  await page.getByTestId('more-page').getByTestId('tile-reminders').click();
  await page.waitForTimeout(1000);
};
const settingsAt = (testId) => async (page) => {
  await tab('Settings')(page);
  await page.waitForTimeout(1200);
  await page.getByTestId(testId).scrollIntoViewIfNeeded();
};
const openWaterAt = (testId) => async (page) => {
  await page.getByTestId('tab-Water').click();
  await page.waitForTimeout(1200);
  await page.getByTestId(testId).scrollIntoViewIfNeeded();
};
// Opens History, does a step first if given, then scrolls to a card.
const historyAt = (testId, first) => async (page) => {
  await page.getByTestId('tab-History').click();
  await page.waitForTimeout(1200);
  if (first) {
    await first(page);
    await page.waitForTimeout(600);
  }
  await page.getByTestId(testId).scrollIntoViewIfNeeded();
};
// Opens Talk to AI from the + sheet, with words to send first (empty opens it with nothing said).
const askAi = (words) => async (page) => {
  await openAdd(page);
  const box = page.getByTestId('add-ask');
  if (words) await box.fill(words);
  await box.press('Enter');
  await page.waitForTimeout(2000);
};
// The morning welcome: 2 is the sleep face, 3 the night, 4 pressed Save.
const welcomeTo = (n) => async (page) => {
  const steps = ['welcome-continue', 'welcome-next', 'welcome-save'];
  for (const id of steps.slice(0, n - 1)) {
    await page.getByTestId(id).click();
    await page.waitForTimeout(500);
  }
};
// The check-in cards, opened from Home's row: skip `skips` cards, then tap each test id in `taps`.
const deckAt = (skips, taps = []) => async (page) => {
  await page.getByTestId('home-checkin').click();
  await page.waitForTimeout(900);
  for (let i = 0; i < skips; i++) {
    await page.getByTestId('deck-skip').click();
    await page.waitForTimeout(350);
  }
  for (const id of taps) {
    await page.getByTestId(id).click();
    await page.waitForTimeout(120);
  }
};
// Each shot: a file name, the screen to open, the time of day and what to tap first.
const SHOTS = [
  { name: '01-sign-in', screen: 'signin' },
  { name: '02-setup', screen: 'onboarding' },
  { name: '03-home', screen: 'app' },
  { name: '04-add', screen: 'app', tap: tab('plus') },
  { name: '05-water', screen: 'app', tap: tab('Water') },
  { name: '06-history', screen: 'app', tap: tab('History') },
  { name: '07-settings', screen: 'app', tap: tab('Settings') },
  { name: '07-more', screen: 'app', viewport: PHONE, tap: tab('More') },
  { name: '08-lock', screen: 'lock' },
  // The morning welcome pops up by itself before 12:00 while last night's sleep is not answered.
  { name: '09-welcome-message', screen: 'app', time: MORNING, viewport: PHONE },
  // The design kit: every part on one tall page, so the whole Gallery is in one picture.
  { name: '10-gallery', screen: 'gallery', viewport: { width: 393, height: 5600 } },
  // A bottle open: Home's Next up and the Water tab follow its steps. 390x844 like the parity pictures.
  { name: '11-home-bottle', screen: 'app', query: '&bottle=1', viewport: PHONE },
  { name: '12-water-bottle-plan', screen: 'app', query: '&bottle=1', viewport: PHONE, tap: openWaterAt('water-plan') },
  { name: '13-water-bottle-steps', screen: 'app', query: '&bottle=1', viewport: PHONE, tap: openWaterAt('water-bottle') },
  // A bottle that fell behind: small steps from now, a later finish. Then a dark urine log moving the next sip sooner.
  { name: '17-water-bottle-catchup', screen: 'app', query: '&catchup=1', viewport: PHONE, tap: openWaterAt('water-bottle') },
  { name: '18-water-urine-why', screen: 'app', query: '&urine=1', viewport: PHONE, tap: openWaterAt('water-plan') },
  { name: '19-water-urine-log', screen: 'app', query: '&urine=1', viewport: PHONE, tap: async (page) => { await openAdd(page); await page.getByTestId('add-track').click(); await page.waitForTimeout(800); await page.getByTestId('signal-quick').scrollIntoViewIfNeeded(); } },
  { name: '20-home-urine', screen: 'app', query: '&urine=1', viewport: PHONE },
  // Settings → Alerts: call-like or normal for each kind, the stop time and each reminder's own choice.
  { name: '22-settings-alerts', screen: 'app', viewport: PHONE, tap: async (page) => { await tab('Settings')(page); await page.waitForTimeout(800); await page.getByTestId('set-alerts').click(); } },
  // Meal-linked reminders: the reason line on Home, the confirm card's meal and gap, and the usual meal times. 390x844.
  { name: '14-home-meal-reminder', screen: 'app', query: '&meal=1', viewport: PHONE },
  { name: '16-settings-meal-times', screen: 'app', viewport: PHONE, tap: settingsAt('set-meal-dinner') },
  // Home as in Daily Log Next's pictures (390x844): the top, then scrolled to Today's to-dos, then the Updates sheet.
  { name: '23-home-top', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME },
  { name: '24-home-bottom', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: async (page) => { await page.getByTestId('home-todos').scrollIntoViewIfNeeded(); await page.mouse.wheel(0, 400); } },
  { name: '25-home-updates', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: async (page) => { await page.getByTestId('home-bell').click(); } },
  // The + sheet and Add entry as in Daily Log Next's pictures (390x844), over Home.
  { name: '26-add-sheet', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: openAdd },
  { name: '27-add-entry', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: async (page) => { await openAdd(page); await page.getByTestId('tile-entry').click(); await page.waitForTimeout(600); await page.getByTestId('entry-text').fill('water 300'); } },
  // The Water tab as in Daily Log Next's pictures (390x844): the water walk, its full-day sheet and your week.
  { name: '28-water-walk', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: openWaterAt('water-walk') },
  { name: '29-water-walk-sheet', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: async (page) => { await openWaterAt('water-walk')(page); await page.getByTestId('water-walk').click(); await page.waitForTimeout(800); } },
  { name: '30-home-shore', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: async (page) => { await page.waitForTimeout(1200); const shore = page.getByTestId('home-shore'); if (await shore.count()) await shore.scrollIntoViewIfNeeded(); else await openWaterAt('water-shore')(page); } },
  // Talk to AI as in Daily Log Next's pictures (390x844): empty page, its menu, a saved water card, a change card and an answer with AI off.
  { name: '31-ai-empty', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: askAi('') },
  { name: '32-ai-menu', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: async (page) => { await askAi('')(page); await page.getByTestId('chat-menu').click(); } },
  { name: '33-ai-water', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: askAi('Drank 500 ml water') },
  { name: '34-ai-change', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: askAi('set wake time to 6:30') },
  { name: '35-ai-off', screen: 'app', query: '&home=1', viewport: PHONE, time: DLN_HOME, tap: askAi('How is my day going?') },
  // History and Insights as in Daily Log Next's pictures (390x844): six weeks of days, today light.
  { name: '36-history-top', screen: 'app', query: '&history=1', viewport: PHONE, tap: tab('History') },
  { name: '37-history-day', screen: 'app', query: '&history=1', viewport: PHONE, tap: historyAt('history-day', async (page) => page.getByTestId('day-2026-12-10').click()) },
  { name: '38-history-search', screen: 'app', query: '&history=1', viewport: PHONE, tap: historyAt('history-search', async (page) => { await page.getByTestId('history-open-search').click(); await page.waitForTimeout(800); await page.getByTestId('search-text').fill('banana'); }) },
  { name: '39-history-best-worst', screen: 'app', query: '&history=1', viewport: PHONE, tap: historyAt('history-bestworst', async (page) => { await page.getByTestId('history-open-bw').click(); await page.waitForTimeout(800); await page.getByTestId('bw-lastmonth').click(); }) },
  { name: '40-history-all-days', screen: 'app', query: '&history=1', viewport: PHONE, tap: historyAt('history-alldays', async (page) => page.getByTestId('history-open-all').click()) },
  { name: '41-history-week', screen: 'app', query: '&history=1', viewport: PHONE, tap: historyAt('history-weekly', async (page) => page.getByTestId('history-see-week').click()) },
  { name: '42-past-day', screen: 'app', query: '&history=1', viewport: PHONE, tap: historyAt('history-day', async (page) => { await page.getByTestId('day-2026-12-09').click(); await page.getByTestId('history-open-day').click(); }) },
  { name: '43-insights', screen: 'app', query: '&history=1', viewport: PHONE, tap: async (page) => { await tab('More')(page); await page.waitForTimeout(800); await page.getByTestId('more-page').getByTestId('tile-insights').click(); } },
  { name: '44-insights-sleep', screen: 'app', query: '&history=1', viewport: PHONE, tap: async (page) => { await tab('More')(page); await page.waitForTimeout(800); await page.getByTestId('more-page').getByTestId('tile-insights').click(); await page.waitForTimeout(1200); await page.getByTestId('ins-trend').getByRole('radio', { name: 'Sleep' }).click(); await page.waitForTimeout(500); await page.getByTestId('ins-sleep').scrollIntoViewIfNeeded(); } },
  { name: '45-welcome-sleep', screen: 'app', time: MORNING, viewport: PHONE, tap: welcomeTo(2) },
  { name: '46-welcome-night', screen: 'app', time: MORNING, viewport: PHONE, tap: welcomeTo(3) },
  // The Saved screen closes by itself after 1.1 s, so this one is taken soon after the tap.
  { name: '47-welcome-saved', screen: 'app', time: MORNING, viewport: PHONE, tap: welcomeTo(4), settle: 300 },
  { name: '48-home-after-welcome', screen: 'app', time: MORNING, viewport: PHONE, tap: welcomeTo(4), settle: 2500 },
  { name: '49-home-sleep-card', screen: 'app', query: '&nosleep=1', viewport: PHONE },
  // The check-in cards (Daily Log Next's pictures were taken this way: some answered, the rest skipped).
  { name: '50-checkin-wake-sleep', screen: 'app', time: MORNING, query: '&ck=wake', viewport: PHONE, tap: deckAt(0), settle: 400 },
  { name: '51-checkin-wake-battery', screen: 'app', time: MORNING, query: '&ck=wake', viewport: PHONE, tap: deckAt(1, ['deck-batt-3']), settle: 200 },
  { name: '52-checkin-wake-urine', screen: 'app', time: MORNING, query: '&ck=wake', viewport: PHONE, tap: deckAt(3, ['deck-drop-4']), settle: 200 },
  { name: '53-checkin-wake-activity', screen: 'app', time: MORNING, query: '&ck=wake', viewport: PHONE, tap: deckAt(5), settle: 400 },
  { name: '54-checkin-wake-meals', screen: 'app', time: MORNING, query: '&ck=wake', viewport: PHONE, tap: deckAt(6), settle: 400 },
  { name: '55-checkin-wake-meds', screen: 'app', time: MORNING, query: '&ck=wake', viewport: PHONE, tap: deckAt(7), settle: 400 },
  { name: '56-checkin-wake-done', screen: 'app', time: MORNING, query: '&ck=wake', viewport: PHONE, tap: deckAt(8), settle: 900 },
  { name: '57-checkin-lunch-food', screen: 'app', time: NOON, query: '&ck=lunch', viewport: PHONE, tap: deckAt(0), settle: 400 },
  { name: '58-checkin-lunch-time', screen: 'app', time: NOON, query: '&ck=lunch', viewport: PHONE, tap: deckAt(1), settle: 400 },
  { name: '59-checkin-lunch-signals', screen: 'app', time: NOON, query: '&ck=lunch', viewport: PHONE, tap: deckAt(2, ['deck-sig-thirst']), settle: 400 },
  { name: '60-home-checkin-row', screen: 'app', time: NOON, query: '&ck=lunch', viewport: PHONE },
  // The Reminders sheet as in Daily Log Next's pictures (390x844): the top, your own reminders, a row being changed,
  // a new one on picked days, and a new one linked to a meal.
  { name: '61-reminders-sheet', screen: 'app', query: '&meal=1&rem=1', viewport: PHONE, tap: openReminders },
  { name: '62-reminders-list', screen: 'app', query: '&meal=1&rem=1', viewport: PHONE, tap: async (page) => { await openReminders(page); await page.getByTestId('rem-own').scrollIntoViewIfNeeded(); } },
  { name: '63-reminders-edit', screen: 'app', query: '&meal=1&rem=1', viewport: PHONE, tap: async (page) => { await openReminders(page); await page.getByTestId(/^rem-row-/).first().click(); await page.waitForTimeout(400); await page.getByTestId('rem-edit-save').scrollIntoViewIfNeeded(); } },
  { name: '64-reminders-add-days', screen: 'app', query: '&meal=1&rem=1', viewport: PHONE, tap: async (page) => { await openReminders(page); await page.getByTestId('rem-add-name').fill('Water the plants'); for (const d of [1, 3, 5]) await page.getByTestId(`rem-add-days-${d}`).click(); await page.getByTestId('rem-add-alert').scrollIntoViewIfNeeded(); } },
  { name: '65-reminders-meal-add', screen: 'app', query: '&meal=1&rem=1', viewport: PHONE, tap: async (page) => { await openReminders(page); await page.getByTestId('rem-add-name').fill('iron tablet after lunch'); await page.waitForTimeout(300); await page.getByTestId('rem-add').scrollIntoViewIfNeeded(); } },
  // Settings, as in Daily Log Next (step 4.8): top, water, app rows, this phone and sign out armed.
  { name: '66-settings-top', screen: 'app', viewport: PHONE, tap: tab('Settings') },
  { name: '67-settings-water', screen: 'app', viewport: PHONE, tap: settingsAt('set-meal-dinner') },
  { name: '68-settings-app', screen: 'app', viewport: PHONE, tap: settingsAt('set-language') },
  { name: '69-settings-bottom', screen: 'app', viewport: PHONE, tap: async (page) => { await settingsAt('set-advanced')(page); await page.getByTestId('set-advanced').click(); await page.waitForTimeout(400); await page.getByTestId('set-widgetTap').scrollIntoViewIfNeeded(); } },
  { name: '70-settings-signout-armed', screen: 'app', viewport: PHONE, tap: async (page) => { await tab('Settings')(page); await page.waitForTimeout(800); await page.getByTestId('set-signOut').click(); await page.waitForTimeout(300); } },
  // Medicines and habits (Daily Log Next PR 25): Home cards, Tracking rows, each sheet and its form.
  { name: '71-home-track', screen: 'app', query: '&track=1', viewport: PHONE, tap: async (page) => { await page.getByTestId('home-habits').scrollIntoViewIfNeeded(); } },
  { name: '72-settings-tracking', screen: 'app', query: '&track=1', viewport: PHONE, tap: settingsAt('set-habits') },
  { name: '73-meds-sheet', screen: 'app', query: '&track=1', viewport: PHONE, tap: async (page) => { await settingsAt('set-meds')(page); await page.getByTestId('set-meds').click(); } },
  { name: '74-meds-form', screen: 'app', query: '&track=1', viewport: PHONE, tap: async (page) => { await settingsAt('set-meds')(page); await page.getByTestId('set-meds').click(); await page.waitForTimeout(600); await page.getByTestId('med-add').click(); await page.waitForTimeout(400); await page.getByTestId('med-name').fill('Omega 3'); await page.getByTestId('med-add-time').click(); } },
  { name: '75-habits-sheet', screen: 'app', query: '&track=1', viewport: PHONE, tap: async (page) => { await settingsAt('set-habits')(page); await page.getByTestId('set-habits').click(); } },
  { name: '76-habits-form', screen: 'app', query: '&track=1', viewport: PHONE, tap: async (page) => { await settingsAt('set-habits')(page); await page.getByTestId('set-habits').click(); await page.waitForTimeout(600); await page.getByTestId('habit-add').click(); await page.waitForTimeout(400); await page.getByTestId('habit-name').fill('Meditate'); await page.getByTestId('habit-icon-moon').click(); } },
  { name: '77-ai-sheet', screen: 'app', viewport: PHONE, tap: async (page) => { await tab('Settings')(page); await page.waitForTimeout(800); await page.getByTestId('set-ai').scrollIntoViewIfNeeded(); await page.getByTestId('set-ai').click(); } },
  { name: '78-ai-check', screen: 'app', viewport: PHONE, tap: async (page) => { await tab('Settings')(page); await page.waitForTimeout(800); await page.getByTestId('set-ai').scrollIntoViewIfNeeded(); await page.getByTestId('set-ai').click(); await page.waitForTimeout(600); await page.getByTestId('ai-tone-coach').click(); await page.getByTestId('ai-check').scrollIntoViewIfNeeded(); await page.getByTestId('ai-check').click(); await page.waitForTimeout(800); await page.getByTestId('ai-check').scrollIntoViewIfNeeded(); } },
  { name: '79-backup-sheet', screen: 'app', query: '&history=1&backup=1', viewport: PHONE, tap: async (page) => { await tab('Settings')(page); await page.waitForTimeout(800); await page.getByTestId('set-backup').scrollIntoViewIfNeeded(); await page.getByTestId('set-backup').click(); } },
  { name: '80-settings-data', screen: 'app', viewport: PHONE, tap: settingsAt('set-backup') },
];

const browser = await chromium.launch();
const problems = [];
// One theme and mode per run; three run at once so the job stays inside its time limit.
const runs = THEMES.flatMap((theme) => MODES.map((mode) => ({ theme, mode })));
const takeRun = async ({ theme, mode }) => {
  const dir = path.join(out, `${theme}-${mode}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const shot of SHOTS) {
    const started = Date.now();
    const ctx = await browser.newContext({ viewport: shot.viewport ?? { width: 393, height: 852 }, deviceScaleFactor: 1, timezoneId: 'Asia/Kolkata', locale: 'en-IN', colorScheme: mode, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000); // a missing button fails the shot quickly instead of stalling the job
    await page.clock.install({ time: shot.time ?? AFTERNOON });
    await page.clock.resume();
    page.on('pageerror', (e) => problems.push(`${theme}-${mode}/${shot.name}: ${e.message}`));
    await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort()); // offline: no sign-in, no sync
    await page.goto(`http://localhost:8765/?screen=${shot.screen}&theme=${theme}&mode=${mode}${shot.query ?? ''}`);
    try {
      await page.getByTestId('shots-ready').waitFor({ timeout: 20000 });
      await page.waitForTimeout(1500);
      if (shot.tap) {
        await shot.tap(page);
        await page.waitForTimeout(shot.settle ?? 1200);
      }
      await page.screenshot({ path: path.join(dir, `${shot.name}.png`) });
    } catch (e) {
      problems.push(`${theme}-${mode}/${shot.name}: ${e.message.split('\n')[0]}`);
      await page.screenshot({ path: path.join(dir, `${shot.name}.png`) }).catch(() => undefined);
    }
    await ctx.close();
    console.log(`${theme}-${mode}/${shot.name} ${((Date.now() - started) / 1000).toFixed(1)}s`);
  }
};
const queue = [...runs];
await Promise.all([0, 1, 2].map(async () => {
  while (queue.length) await takeRun(queue.shift());
}));
await browser.close();
server.close();
fs.writeFileSync(path.join(out, 'problems.txt'), problems.length ? problems.join('\n') + '\n' : '');
console.log(problems.length ? problems.join('\n') : 'All screenshots taken.');
