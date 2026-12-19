# Parn — Decisions (latest; overrides requirements.md)
Updated 29 Nov 2026.

## Brand
- Name: **Parn**. Tagline: **A little care, every day.** (Hindi: हर दिन, थोड़ी अपनी देखभाल। Marathi: दररोज, स्वतःची थोडी काळजी।)
- Before launch: check domains (parn.in, parn.app), Play Store name, Indian trademark classes 9, 42, 44. Existing "Parn Nature Crafted" is the closest known conflict.

## Account and platform
- **Google sign-in** at the start. Mobile number + OTP comes later. No guest mode.
- Min Android **12**. Test device Samsung S23. iPhone and tablet later.
- Languages: English, Hindi, Marathi from day one; switch without restart.
- Running-cost budget: about ₹1,000/month. Supabase paid plan only if the free one is outgrown.

## Water
- Plan built from wake time and sleep time; recalculated after every log; shifts and shrinks. Missed amounts are not forced into later slots.
- Default slot every **60 min** (user can pick 30/45/60). Plan at most **500 ml in any hour**.
- Stop scheduled prompts about **2 hours before bed** (configurable). Never block the user from drinking.
- Gentle "slow down" message for fast intake; never claim a safe limit. No universal daily cap.
- Units: **glass 250 ml, cup 200 ml, katori 150 ml** (editable, shown as approx). Per-drink unit choice. Other drinks: AI explains hydration contribution in context; no hardcoded %.

## Urine colour (optional, off by default)
- Clinical chart with pictures and words. No ml amount prescribed.
- Dark reading: suggest drinking water AND seeing a doctor if persistent or very dark; ask about medicines/supplements first. Show "not medical advice".

## Check-in
- Opens automatically in the morning, adapts to the user's schedule. One question at a time, one-tap skip (not asked again that day). Sleep slider 0–10. AI chooses questions; fixed set when offline. Mood optional/off by default; energy asked.
- Illness/fever answer: suggest a doctor, no diagnosis.

## Reminders
- Notifications by default; alarm style optional per reminder. **Alarms vibrate in silent mode**; sound optional.
- Plan-driven; skip logic follows the plan (no separate setting). Stop when goal met.
- Categories (each switchable): Water plan, Check-in, Weekly summary, Streaks and badges, Meals (opt-in), Gentle re-engagement (max 1/week after 3 days away). Notification style funny/friendly/plain (global and per category). Never joke about body, weight or illness. Message library written in 3 languages, reviewed by the owner.
- Battery/background guidance per phone brand (Xiaomi, Vivo, Oppo, Samsung), shown when needed, with a Test button.
- Quiet hours follow sleep time.

## Streaks, badges, summary
- Streak counts when the daily goal is met (water default; user can add others). Broken streak resets to 0, shows best streak and a welcome-back message.
- Badges (display only): **First Log, 7-Day Streak, Comeback**.
- Weekly summary: daily average, total and best day. In-app and as notification; shareable as image.

## Widgets
- Show today's water, next planned sip (dynamic), one-tap add, drag-to-drink style, streak. Refresh on every log and about every 30 min within Android limits. No check-in status in V1. Show guidance if updates stop.
- The widget's 'Log next sip' button opens Parn and logs the planned sip there, then shows the 5-second undo. It does not log in the background, because Android and Samsung limits made that unreliable when the app was closed. Settings > Reminders shows 'Last widget tap' for diagnosis.

## Home screen
- Dynamic and configurable. Greeting with name, weather temperature, no date. One basic tree scene (changes with weather/time); static when battery saver is on. Progress ring, sync dot, notification bell with real inbox.

## Data and privacy
- Local data encrypted; PIN/fingerprint lock; separate private health section.
- Export all data (CSV and PDF). Delete account in one tap: **7-day grace**, then erase health content; keep security logs (no health content) for 1 year.
- Switching a health tracker off stops collection and deletes its data after confirmation. **No 90-day auto-delete, no indefinite retention.**
- Consent separately for health data and before any AI use. Analytics opt-in. Privacy policy link in Settings. Legal review before launch.

## Not in Version 1 (do not build)
Snippets, leaderboard, friends, tappable forest history, calorie tracking, food photos, plate/thali pictures, acne photos, body-pain and injury trackers, period tracker, medicine tracker, family linking, multi-device, tablet/iPhone, mobile-number OTP, Pro paywall and locked-feature previews, bottle-shape choice, more than one scene, 30 trees.

## Testing
- Version 1 is ready when the core loop (sign in → first log → plan → reminder → widget → history) has no crashes and no data loss. Small visual bugs are acceptable. Check Google Play closed-testing rules before planning dates.

## Full parity with Daily Log Next (13 Dec 2026)
The owner's "Parn full parity prompt" (13 Dec 2026) overrides older lines here where they differ. This file is the `docs/DECISIONS.md` that prompt names. The checklist is `docs/PARITY.md`.
- Parn matches Daily Log Next (atharva26mane/daily-log-react) feature for feature and screen for screen, except snippets, friends / leaderboard, your forest (version 2), admin and the approval step (every signed-in user gets the full app). This replaces the "Not in Version 1" list for medicines, plans, categories and the scenes.
- Tabs become Home, Water, +, History, Settings, like Daily Log Next.
- Parn keeps its own data model (typed records in SQLite, synced row by row) because it already holds user data and works offline. Daily Log's free-text entries get their own table, after the owner's OK on the SQL.
- Web-only parts of Daily Log (service worker, browser storage, web push, manifest) are not needed in a native app; their Android versions (alarms, widgets, app shortcuts) are built instead.
- The bell and updates panel on Home (PARITY 169, 170) are kept for reminders and other updates. Only their snippets parts are v2. (Owner, 13 Dec.)
- Old Daily Log bugs listed in its MIGRATION_NOTES.md are not copied (list in `docs/PARITY.md`).
- Proverb of the day changes at 4 AM with the day (Daily Log uses 5 AM, an old bug).

## Logic port from Daily Log Next (step 3)
- The pure logic from daily-log-react `src/lib` is copied into `src/dln/` with its unit tests (`src/dln/__tests__`). Why: one tested copy is safer than rewriting the same rules by hand, and later DLN fixes can be copied over file by file.
- Parn keeps its own typed tables. `src/dln/fromParn.ts` turns Parn's records into the DLN day/entry shape, and `src/db/diary.ts` loads them from the local database. Screens call DLN logic through this adapter.
- Left out on purpose: DLN's AI client, cloud sync and config (they point at Daily Log's backend; Parn uses its own Supabase and edge functions), web push and web scheduling (Parn uses phone notifications), and Daily Log invite/site text.
- Changed on copy: "Daily Log weekly summary" is now "Parn weekly summary"; the welcome AI timeout is a local constant (8 seconds, same value).

## Migration 0012 (13 Dec 2026, owner's OK)
- Run on Parn's Supabase in one step: new tables entries, category_prefs, plans and ai_memory (same privacy rules and newest-wins trigger as the others), to-dos allow "2weeks" and "month" and 140 letters, reminders get week days and an on/off switch. Checked after: all 4 tables have their 3 privacy rules and trigger, existing rows untouched (50 water, 7 check-ins).
- The phone side (local tables and sync) is added with the screen that first uses each table: entries with Add entry, plans with Plans, ai_memory with Talk to AI, category_prefs with Settings, reminder days with Reminders. Why: each part ships with the screen and tests that use it.

## Meal-linked reminders (13 Dec 2026, "Bottle plan and meal reminders" section 2)
- Migration 0013 ran on Parn's Supabase with the owner's OK: reminders get meal, meal_side and meal_gap_min (all three or none; gaps after 15/20/30, before 15/30/45), profiles get breakfast_time, lunch_time and dinner_time. Existing rows were checked unchanged.
- Words like "after lunch", "post breakfast" or "khane ke baad" link a reminder to a meal. A typed clock time wins over a meal word ("at 2 after lunch" stays a plain 2:00 reminder), because the person said the time.
- The meal time comes from that day's first logged food entry for the meal. Parn has no check-in follow-up card yet, so that source is added when the check-in screens are built.
- Without a logged meal, the usual times in Settings are used (defaults 08:30, 13:15, 20:30). The reminder's stored time is the usual-day time, so older app versions and the server still see a sensible time.
- A daily meal reminder is set one day at a time for 7 days ahead, because each day's meal time can differ. The plan is redone when food is logged or a usual time changes.
- A "before" reminder fires only once a day: the phone keeps the planned times per day, and a past one counts as fired. If the meal is logged early, it fires within a few seconds unless it already fired or the meal ended more than 30 minutes ago; then it is skipped.
- The reason line ("After lunch · moved to 13:52") shows on Home's Next up and Later now, and in the notification. Parn has no list screen for the person's own reminders yet, so the line is added there when the Reminders screen is built (parity step 4).
## Bottle plan drives Home (13 Dec 2026, owner's "Bottle plan and meal reminders" file, section 1)

- While a bottle is open, Home's Next up shows only its next step ("Drink to mark 2 by 11:30") with one main button that logs that step's water. Regular sips leave Home, the Water plan card and the reminders until the bottle's last step. When the whole bottle is logged it closes by itself and the regular plan comes back.
- What the bottle has had is worked out from water logs since it was started, not kept as a counter. So undo, edit and delete of a log move the bottle too. Other drinks do not count toward the bottle; they still count toward the day.
- Bottles saved before this change kept a "done" count with no water logged. That count still marks those steps as done, and Finish then logs what is missing. Tested.
- Finish logs only what is still missing. If nothing is missing it just closes the bottle.
- Catch-up: once the next step is more than 15 minutes late, what is left is spread evenly from now until the bottle's finish time, or bedtime if sooner, and never sooner than 15 minutes from now. The new plan is saved on the phone so the steps do not move every minute. Changing "Finish in" drops it.
- No step is over 500 ml: amounts are spread in 5 ml units up to 495 ml, and more steps are added when needed, in the first plan and in a catch-up.
- The widget's next sip is the bottle step. Its link slot keeps the day in second place (bottle:<day>:<start>.<step>) so old links are still caught as stale.

## Bottle catch-up and urine (13 Dec 2026, owner's "Bottle catch-up urine widget and call alerts" file, sections 1 and 2)
- A step is never more than 250 ml. When the bottle falls behind, the steps start now and stay 15 to 20 minutes apart; the finish moves later ("New finish 5:10 pm") instead of the steps growing.
- The gap is 15 minutes after a dark visit or when visits are few (fewer than one per 4 hours awake), and 20 otherwise, including with no visits logged.
- No step is planned in the 2 hours before bed. If the bottle cannot finish by then, the card says so kindly and "That is enough for today" once no step is left; Finish still logs what was drunk.
- While a bottle is open the Water timeline and list show only its steps ("Bottle steps"), from the same step Home, the widget and the notification use.
- Urine visits use the existing body_signals 'urine' level 0 to 3 (already synced, migration 0010), so no database change. How I feel's 8 shades count too, mapped to the same 4 levels.
- A dark visit in the last 3 hours moves the next sip up to 15 minutes sooner (never before now, never past the hourly limit) and raises today's goal by 5%. Very light urine with 3 or more visits in 2 hours moves it up to 15 minutes later. Home and the Water plan show the reason in one line.
- The 4 colours of the quick log come from Daily Log's urine chart. They are data colours, the same in every theme, like a chart's; everything around them uses theme colours.
- The quick log sits at the top of the Water screen's "How you feel" card (no card in a card). Each tap logs one visit with a 5 second undo; visits show in Logged today and in History, and can be swiped away.

## Call-like alerts (13 Dec 2026, owner's "Bottle catch-up urine widget and call alerts" file, section 4)
- Settings → Alerts picks Call-like or Normal for water sips, bottle steps, reminders and to-dos. Defaults: water sips normal (there are many each day, and a full-screen alert for every sip would wear people out); bottle steps, reminders and to-dos call-like, as the file asks.
- Each reminder can follow that setting or pick its own. Its choice is saved on the reminder (alert_style; server migration 0014, run with the owner's OK). Empty means "follow Settings", which is call-like by default, so every existing reminder became call-like on update with no data change.
- The per-reminder choice lives in Settings → Alerts → Your reminders for now, because Parn has no reminder edit screen yet. It moves to the Reminders screen when that screen is built (parity step 4).
- Call-like: the phone shows Parn's own alert screen over the lock screen (full-screen intent) with big Drank it / Done and Snooze buttons and continuous vibration, no sound. It stops after 2 minutes by default (30 seconds, 1 minute, 2 minutes or until tapped), then stays as a quiet notification.
- Android only opens the full-screen alert when the phone is locked or the screen is off. While the phone is in use it comes as a heads-up notification with the same buttons that keeps vibrating; on silent it gives one alarm-style buzz there instead of continuous vibration.
- Do not disturb: a call-like alert comes as a quiet, normal notification. Silent mode: it still vibrates.
- Android 14 and later need the user to allow full-screen alerts. Parn asks once with a button to the right settings page; Settings → Alerts shows the same button while it is off. Without it, call-like alerts come as heads-up notifications.
- Alarms are inexact (setAndAllowWhileIdle), because the app does not ask for exact-alarm permission. They come within a few minutes of the time.
- Button presses are saved by the phone and run by a background task (ParnCallAction), or when the app next opens, each once. Calls are kept after a reboot or an app update.
- To-dos with a time now get an alert at that time (Done ticks it, Snooze 10 min), call-like by default.
- New dependency: the parn-alarm module now compiles against react-android, for the background task service that runs button presses with the app closed. It is already part of the app; nothing new is downloaded.

## Home matched to Daily Log Next (13 Dec 2026, parity step 4 Home)
- Order on Home, as in Daily Log Next's HomeNext: hero, week, Next up, check-in of the moment, Today's to-dos. The old greeting with the name, the "For today" line, the water card with amount chips, Later today, Logged today and the late to-do alerts are gone from Home. Today's logs stay one tap away in History, which opens on today.
- Water is a tab now: Home, Water, +, History, Settings. Next up's Water plan and Bottle plan open it.
- Hero: the same SVG scene per theme and part of day, drawn with react-native-svg. Its small CSS animations (stars, mist, smoke) do not run in react-native-svg, so the scene stands still. That also suits reduced motion.
- Proverb of the day: Daily Log Next's 40 proverbs, picked by the same day number, so both apps show the same one on the same day. Hindi and Marathi have their own wording of each. It changes at 5 AM, as in Daily Log Next.
- The sync dot sits next to the date on the hero, since the page header is gone.
- Bell and Updates: snippets are v2, so the bell counts reminders due within the next 60 minutes, "9+" above nine. Opening Updates clears the count until another reminder comes within the hour. The sheet lists up to 5 of today's coming reminders; tapping one opens where reminders are set.
- Next up's Reminders button and a tap in Updates open the Settings tab for now, because the Reminders screen is a later step (step 4 Reminders). They will open that screen once it exists.
- Next up with no plan sip: Daily Log Next's fallback glass. Before noon with nothing drunk, "Your first glass of the day" is due now; later, "A glass of water" shows only when nothing else is left today. Between wake minus 30 minutes and bedtime, and only while the goal is open. The glass is the glass size from Settings.
- Next up shows an untimed to-do as "Any time", not Daily Log Next's "12:00 am, now" (an old bug the parity map lists as not copied).
- Today's to-dos: up to 6 open (earlier days first, then by time) and 2 done today; "See all" or "See all N" opens the full to-do list in a sheet with the add field (today, tomorrow, this week). Swipe right edits in that sheet, swipe left deletes with Undo. The grouped to-do sheet (groups, Show done, Alert at) comes with the to-do work in a later step.
- The week card's rings are the water colour until the goal is met, then green, as in Daily Log Next. Tapping a day opens that day's sheet, as before.
- Two Home parts come with their own steps: the morning line and "Log last night's sleep" card with Morning welcome, and the Sunday evening weekly card with History and Insights.
- Week card, as Daily Log Next's kit strip: short day names ("Mon"), the date inside every ring (a met day's ring turns green, no check mark), and today has the soft fill until another day is picked.
- Today's to-dos sit edge to edge on one card with a line between rows, and show times as Daily Log Next does there: "9:00 am". The rest of Parn keeps 24-hour times, as Daily Log Next does outside its to-do list.
- The morning card on Home ("Good morning, Start") only opens the morning welcome, so it goes once today's welcome is answered or skipped. Before, it stayed until "Not today" was tapped.

## + sheet and Add entry matched to Daily Log Next (13 Dec 2026, parity step 4 + sheet)
- The + sheet has Daily Log Next's parts in its order: Ask AI (the turning AI mark, the box and 5 suggestions), Track signal, Quick tiles and Log by category. Its old Ask reader with the "Add these?" card and the 8 kind tiles are gone.
- Ask AI sends what you type, or the suggestion you tap, to the chat; sending with nothing typed opens the chat. The mic waits for the Talk to AI step, because the chat has no voice input yet (no dead buttons).
- Quick tiles: Water logs the next sip of the plan at once (250 ml when the plan has none) with the usual 5-second undo; Entry opens Add entry; To-do opens Home's to-do sheet; Reminder opens the Settings tab until the Reminders screen exists; Check-in opens the morning welcome. Plans comes with the Plans step; Snippets and Forest are v2.
- Categories, keywords, their order and colours are Daily Log Next's. Gudlax, Fibre and Stool are hidden for someone new (PARITY 71). A hidden category is never picked from your words either; Daily Log Next still picked them.
- Add entry saves each line into the record that fits, so the water total, the plan and meal reminders keep working: water into water logs (it must say an amount, like 300 ml or 2 glasses), food into food logs (meal from the words, the time, or the check-in card that asked), medicines into medicine logs, notes into notes. The other kinds (fibre, gudlax, stool, symptoms, sleep, weight) are saved as category lines in the entries table, which already exists on the server.
- A typed time must be earlier today, as everywhere in Parn. Daily Log Next allowed any time.
- Again chips: your 6 most used lines from the last 30 days that have any, from every record (water shows as "water 300 ml").
- Category lines show in History's day list with their category name, and can be changed (words and time) or deleted with the 5-second undo, so every log stays editable. History's own redesign comes with its step.
- Sorting a line with the AI on Save waits for the Talk to AI step; for now the words decide. Your own renamed, hidden and added categories come with the Settings categories step.

## Water tab matched to Daily Log Next (13 Dec 2026, parity step 4 Water)
- Order as in Daily Log Next: header with the bell, tank, water plan, bottle, water walk, your week. Parn keeps the body signals card (urine quick log) under them, because the owner's catch-up and urine file asked for it.
- The eyebrow above "Today's water" is "Water" in sentence case; Daily Log Next shows it in capitals, which the kit rules do not allow.
- The bell opens the Updates panel on Home, the same panel as Home's bell, so there is no second copy.
- The tank shows "N ml to go of goal", "Since last water HH:MM:SS" (every second), the "Best you" line from your best day of the last 30, and the crab pal. The pour tip shows while you pour, in the crab's place.
- The crab uses Daily Log Next's own colours in every theme, as Daily Log Next does. It dances when the goal is reached and is happy for 5 seconds after a sip. Reduced motion: no hop.
- Parn plans by sips, not by hour slots, so the day bar and the walk use one block per plan slot made from the logs and the planned sips.
- The water walk compares you with a straight ramp from wake to the last drinking time. Daily Log Next's ramp comes from its hourly plan, which Parn does not have; the limits (25 and 70 minutes) are the same. The scene uses Daily Log Next's own drawing and colours in every theme: a sky that changes with the time of day, sun, clouds, two hills, seven trees, the path, a sign for each meal and the walker in its coloured clothes. These are picture colours, like the crab's, so they do not follow the theme. The walker leans by state and bobs while walking; it is still with reduced motion. Daily Log Next also swings arms and legs frame by frame; Parn does not (PARITY 348).
- Its colours come from the theme: the status dot is good, accent, warn or bad. Daily Log Next uses fixed colours there.
- "Your week" counts water only: a day with no water shows a faded shell and "-". Daily Log Next also counts other entries for "nothing logged". Past days use today's goal, as Daily Log Next does.
- A shell opens that day in History, because Parn's Water tab shows today only (Daily Log Next switches its Water tab to that day).
- Left for later, with a step: the nudge banner (only shown when the plan is off) with the plan on/off switch in step 4 Settings; tilt, water sound and fireflies in step 5.

## Talk to AI matched to Daily Log Next (13 Dec 2026, parity step 4 Talk to AI)

- The chat is now Daily Log Next's AI page: back, AI mark and title, a menu (Clear chat, AI settings), the big mark and greeting when empty, accent bubbles, the ring beside the AI's words, picture cards and suggestion chips over the typing bar.
- Plan chip and Plan mode are left out for now. Plans need a plans table on the server, and server changes need the owner's OK. They come back once that table exists.
- No mic yet. Speaking needs a native speech add-on, which belongs with the native work in step 5. Until then the send button stays visible, also when the box is empty.
- Water cards wait for Add like every other card. The owner asked for this on 13 Dec 2026, so Daily Log Next's water auto-save is left out on purpose.
- The whole answer fades in instead of word by word. It looks almost the same and keeps screen readers simple.
- Parn keeps its own AI on/off consent. Daily Log Next has an admin switch instead, which Parn does not build. So there is no "AI help is off" box at the top: when AI is needed, the answer says so and offers "Turn on AI help", which opens the same consent box as before.
- "Not medical advice" moves under the greeting on the empty page.
- AI settings in the menu opens the Settings tab, where the AI switch lives.
- Chip labels are translated, but the words a chip sends stay in English so the phone's own reader understands them.
- Tones and starter ideas are not built, because Daily Log Next v3 hides them.

## History and Insights matched to Daily Log Next (13 Dec 2026, parity step 4 History)

- History now follows Daily Log Next: "Tap a day to open it" with a Today button, the month calendar, the picked day with its entries and Open day, search, best and worst day, the weekly summary card and every day with entries.
- This week's card and the streak and badges card are gone from the top of History, because Daily Log Next does not show them there. The numbers moved to the Weekly summary sheet (See my week) and to Insights.
- Open day shows the day as its own full page (History, Today, water that day, Copy this day and the entries, changeable for 30 days). Daily Log Next draws a past day on Home with the tree photo; Parn keeps Home for today only, so a past day is never mixed with today's plan and reminders.
- Search uses a category picker sheet and From/To date pickers, the phone's own date picker, in place of the web select and date inputs.
- Insights opens from a tile at the top of Settings, as in Daily Log Next. The full Settings tile row comes with the Settings step.
- Trends show sleep only. Weight and stool need their own records on the server, which needs the owner's OK, so they come later.
- Copy buttons use expo-clipboard (added for this: the phone has no other way to copy text). The copied text is Daily Log Next's own day and week format.
- Calendar months change with the arrows only. A sideways swipe on the calendar fights the page's up and down scroll on a phone.
- The weekly summary uses Parn's own week numbers (average over days since the first log), the same rule as Daily Log Next.

## Morning welcome matched to Daily Log Next (13 Dec 2026, parity step 4 Morning welcome)

- The morning welcome is now Daily Log Next's: the day's message, How did you sleep (the sleep faces), Your night (bedtime and wake time with hours of sleep), then Saved, which closes by itself after 1.1 seconds. Skip leaves a skipped day so it is not asked again today.
- It pops up by itself from the 4 AM day start until 12:00 while last night's sleep is not answered, as in Daily Log Next. Parn used to wait until after the wake time.
- From 12:00 Home shows "Log last night's sleep" instead. It opens the welcome at the sleep face, with no Back to the message. Once answered, Home shows the sleep line under the week.
- Parn's extra morning questions (wake-ups, breakfast, energy) are gone from the welcome. Daily Log Next asks its morning questions in the check-in cards, which come in the next part of this step.
- After Saved closes, Parn shows "Sleep saved" with the usual 5-second Undo (a Parn rule for every log). Undo takes the sleep away and opens today's welcome again, so the Home card comes back.
- The day's message uses Parn's translated lines, so Hindi and Marathi keep working. Daily Log Next's AI-written morning line is not built yet.
- Times are picked with the phone's own time picker in 24-hour form, in place of the web time inputs.
- The same bedtime and wake time is allowed and shows a dash for the hours, as in Daily Log Next.
- The Saved screen has no Skip button, since there is nothing left to skip. Daily Log Next still shows it there.

## Check-in cards matched to Daily Log Next (13 Dec 2026, parity step 4 check-ins)

- The check-ins are now Daily Log Next's swipe cards: after waking (sleep face, recovery battery, wake-ups, urine colour, thirst, activity, meal times, medicines), before each meal (the last meal when it is not logged, the meal time, how you feel) and before sleep (dinner when not logged, the day's face, to-dos for tomorrow). The sleep card is left out when the morning welcome was answered.
- Answers are saved as Parn's real records, so they can be edited and undone like any log: food (with the portion in the text, for example "rice, dal (light)"), medicines, How I feel (urine colour, the signals and the day's face), sleep, the synced check-in row (recovery as energy, wake-ups) and the profile's meal times. Thirst and activity have no record of their own on the server, so they stay on this phone with the day's check-in marks; the water plan reads them from there.
- To-dos for tomorrow and medicine reminders are saved as soon as Add is pressed, as in Daily Log Next. After adding a reminder the list on the card updates; Parn shows no extra message for it.
- Times use the 24-hour clock, like the rest of Parn.
- Phosphor icons stand in for Daily Log Next's own (bolt: lightning, eye and bed: moon, sofa: home, fire: flame, run: walk, plate: food).
- The meal times card is laid out to fit a 390 px phone. Daily Log Next cuts off its "+15" button there.
- Daily Log Next's water plan on/off switch and "skip check-ins today" are not built here; the plan switch comes with Settings.
- The cards pop up by themselves as in Daily Log Next (2.6 seconds after opening, 0.9 seconds after coming back to the app, every 5 minutes and right after the welcome closes), but never over the + sheet, Talk to AI or the lock. Later snoozes that check-in for 45 minutes.
- The check-in tile in the + sheet and Home's check-in row open the cards now, as in Daily Log Next. Home's old check-in card is gone.
- Settings has a switch for the morning, the meal and the evening check-ins. Settings' "open the check-in" row still opens the welcome until the Settings step.
- The screenshots mark today's check-ins done unless a picture is about them, so the cards do not pop up over other pictures.
- The urine colour row keeps Daily Log Next's 8 drops in one line. Each drop's tap area runs the card's full width split in 8 (about 46 px on a 390 px screen, 42 px on a 360 px Galaxy S23), with no gaps between them. Two rows would break the colour scale from clear to dark, so this is the one place a tap area can be a little under 44 px wide; it is still 44 px tall or more.

## Reminders sheet matched to Daily Log Next (13 Dec 2026, parity step 4 Reminders)

- Reminders now live in one sheet, as in Daily Log Next: This phone (alerts switch, test alert, Alerts), Water (Water plan, Water reminders switch) and Your own reminders, with Add a reminder at the end. Home's reminder links, the + sheet's Reminder tile and Settings' new Reminders row all open it.
- Settings keeps the Alerts row, vibrate on silent, the usual meal times and the list of scheduled alerts. The water reminders switch and the test alert moved into the sheet, so Settings no longer shows them twice.
- "Alerts on this phone" follows Android's own permission. Turning it on asks Android once; if Android still says no, or when turning it off, it opens Parn's notification settings in Android. Parn cannot switch Android's permission itself.
- A reminder can be set for picked week days. Leaving every day off means every day, as in Daily Log Next. Days only apply to daily reminders.
- Android has no "these week days" repeat that works with Parn's alerts, so a reminder on picked days is set as single alerts for the next 14 days. They are set again each time the app opens or a reminder changes.
- A reminder can be switched off without deleting it. An off reminder sends no alerts and does not show on Home. Save in its edit row turns it back on, as in Daily Log Next.
- A reminder with no on/off value (made before this change, or on another phone) counts as on.
- No server change is needed: Parn's server already has `days` (a list of week days, empty = every day) and `enabled` (default on) on reminders since migration 0012. The sync engine turns the phone's `days` text and `is_on` into those on the way up and back on the way down, at push time, so changes queued by an earlier test build still go up right. The planned 0015 was dropped (14 Dec 2026).
- "How often" (Smart, 1h, 2h, 3h) for water reminders is not built. Parn's water reminders come at the water plan's sips.
- Daily Log Next shows an AI tag on reminders the AI made. Parn does not record where a reminder came from, so there is no tag.
- The meal pick in the sheet uses chips (meal, before or after, gap) like Daily Log Next's sheet. Talk to AI's confirm card keeps its own meal pick.
- The sheet shows its toasts inside itself (Reminder added, saved, deleted), since a toast from the page below would be hidden behind it.
- One water screen test now fixes the clock at midday. It failed when run in the last 2 hours before bed, when no bottle steps are planned.

## Step 4.8 Settings page (14 Dec 2026)

- Daily Log Next's main was pulled again on 14 Dec. Its Settings now holds many new rows (medicines, habits, caffeine, backup, copy buttons, share). The page is built first with the rows Parn already has, in Daily Log Next's order; each new sub-page comes in its own pull request, so no row is a dead button.
- Rows show a title and a value, as in Daily Log Next. The longer help line is kept for search and screen readers, and shown only where Daily Log Next shows a small line (delete account, the two diagnostic rows).
- The goal is a stepper on the row (250 a tap, 500 to 6000 ml) with Daily Log Next's note, so the goal sheet was removed.
- Update app is not built: Parn has no way to update itself yet (row 228). The Version row sits in its place in Account and still opens the design gallery after 5 taps.
- Tiles are Insights and Theme for now. Friends is v2; Updates, AI and Backup come with their pages. Updates was added on 14 Dec: it opens Home and its bell sheet, as Daily Log Next opens the bell panel.
- Check-in switches sit in App, after Reminders and Alerts, since Daily Log Next has no Check-in group.
- Contrast stays in This phone next to text size; Daily Log Next has no contrast row, but it is an accessibility setting Parn already had.
- Delete account stays in Account (Play Store needs it); Daily Log Next has it on the admin side only.
- Server 0015 (14 Dec) adds medicines, habits, habit ticks, favourite meals and the caffeine cutoff. The owner asked that a habit can't get two ticks on the same day: the server has a unique index on live ticks, and the phone will reuse the same tick row for a habit and day when habits are built.

## Medicines and habits (14 Dec 2026)

- Ported from Daily Log Next PR 25: the rules, checks, limits, icons and gentle streak are the same code, with the same tests.
- Delete needs two taps (as on Parn's reminders), not one as in Daily Log Next, because a delete can't be undone.
- Check messages are translated (en, hi, mr); Daily Log Next has English only.
- A taken dose is a supplement log with the medicine and the time on it, so History and the AI see it like any other supplement.
- Habit ticks and dose logs use an id made from the habit or medicine, the day and the time. Two phones that tick the same thing make the same row, and the server's one-tick-a-day guard never trips. Untick is a soft delete; ticking again brings the same row back.
- The book and snowflake icons came from Daily Log Next's icon file; scripts/sync-icons.mjs now reads its new file shape.
- Medicine dose alerts and the caffeine cutoff come in their own pull requests, so this one stays small.
- Medicine dose alerts (14 Dec 2026): each dose rings at its time on its days, today and tomorrow, unless it is already ticked, as in Daily Log Next. They go out with the person's own reminders, so they follow Settings → Alerts → Reminders (call-like or normal) and get Done and Snooze 10 min. Ticking a dose re-plans the alerts at once. Done on the alert does not tick the dose, as in Daily Log Next; the tick stays on Home.

## AI settings page (14 Dec 2026)
- The AI tile and the "AI helper" row both open one AI page, as in Daily Log Next. The four check-in switches moved there from the App group.
- Personality (Calm, Coach, Short) is stored per person on the phone (`ai_tone:`). It only adds Daily Log Next's tone line at the end of the prompt. A saved tone is kept; Daily Log Next's reset to Calm is an old bug.
- Starter ideas is stored per person (`ai_starters:`, on by default). Off hides the idea chips while the chat is empty.
- "Save water right away" is not built: Parn's AI never saves anything without a tap.
- "Read replies aloud" waits for its own pull request, because it needs the expo-speech package.
- "Check my AI access" makes one tiny real call ("Reply with the single word ok.") with a 12 second limit, and only when AI is on and someone is signed in.

## Backup and restore page (14 Dec 2026)
- New dependencies: expo-file-system (write and read backup files, and the file picker for import) and expo-sharing (Android's share sheet for the exported file). Both are Expo SDK 58 packages.
- The file is Parn's own JSON (`app: "parn"`, version 1, the user id, one list per table). Daily Log Next's day-map format can't hold Parn's tables, so the two apps' files are not mixed; a Daily Log Next file is refused as "not a Parn backup file".
- Import merges by id and asks first. A row already on the phone, even one deleted since, is left alone, so an old file never undoes a later change. Added rows are queued so they reach the account. The profile (goal, wake and bed times) is not imported.
- A file from another account is refused, so rows with someone else's ids are never sent to this account.
- Weekly copies live in the app's own folder (no storage permission). Daily Log Next uses Downloads through its own Android code; Parn has the account as the main copy, so this is the simpler choice. They are removed with the app, which the page says.
- The weekly copy runs once when the app opens and never stops the app if it fails.

