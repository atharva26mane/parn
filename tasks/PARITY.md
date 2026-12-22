# Parn parity with Daily Log Next: area map

Checked on 19 Dec 2026 against Daily Log Next (`atharva26mane/daily-log-react`) main **9162fbc** (PR 48) and Parn main **e412675** (PR 55, Backup page, merged today).

This file is the short, area-by-area map that the owner's plan of 19 Dec asks for. The long item-by-item map from 13 to 14 Dec stays in `docs/PARITY.md` (427 rows from Daily Log Next's FEATURES.md, with the reason for every "not needed" row). When the two disagree, this file is newer.

## Counts

| In Parn? | Areas |
|---|---|
| Yes (done) | 44 |
| Partly | 0 |
| No (missing) | 0 |
| Left out on purpose | 4 (admin approval, Snippets, data move from Daily Log; water plan v1, left out on purpose) |

## What changed in Daily Log Next since Parn's last check (14 Dec, Daily Log Next PR 26)

PR 27 AI follow-ups and corrections · PR 30 More tab · PR 32 History calendar first · PR 33 Share today picture · PR 34 Today strip, slim Friends row, Customise Home · PR 35 Settings in groups with Advanced closed · PR 36 + sheet with Edit tiles · PR 37 one place for each thing · PR 39 water alert guards · PR 40 bottle fixes · PR 41 Water tab walk under tank, collapsible bottle steps, big draining bottle · PR 42 3D shore on Home · PR 43 to 48 in-app web updates.

## Area map

| Area | Daily Log Next file(s) | In Parn? | What is missing | Phase |
|---|---|---|---|---|
| Water amount, quick add, tank, day timeline | `lib/water/amount.ts`, `quick.ts`, `tank.ts`, `dayTimeline.ts`; `features/water` | yes | Nothing (`src/dln/water`, `src/water`). | done |
| Urine visits that move the plan | `lib/water/urine.ts` | yes | Nothing (`src/logic/urine.ts`, urine scale and widget). | done |
| Dynamic water plan v2 and its engine | `lib/waterPlan/v2/*` | yes | Nothing (`src/plan`). | done |
| Body signals card that moves the plan | `lib/waterPlan/signal.ts`; `features/water` | yes | Checked 19 Dec: Parn's How I feel has the body and mind rows, urine shades, mood, note and the tips (`src/add/SignalPanel.tsx`, `src/logic/trackSignal.ts`); the older map rows were out of date. | done |
| Water walk | `lib/waterPlan/walk.ts` | yes | Phase 2: the walk now sits right under the tank, as in Daily Log Next PR 41. | done |
| Water plan v1 (used when the dynamic plan is off) | `lib/waterPlan/v1/*` | left out on purpose | Left out on purpose (Badshah, 21 Dec). Parn keeps the dynamic plan always on. The older plan is copied in `src/dln/waterPlan/v1` but has no switch or screens; see Decisions. | none |
| Water nudge banner | `lib/water/nudge.ts`, `lib/reminders/nudge.ts` | yes | Logic copied. Daily Log Next hides the banner while the dynamic plan is on, and in Parn the plan is always on, so the banner never shows, the same as Daily Log Next with the plan on. | done |
| Bottle: size, steps, pace, catch-up, finish moves later | `lib/water/bottle.ts`, `bottlePace.ts`, `bottleSteps.ts` | yes | Steps at most 250 ml and 15 to 20 minutes apart, finish time moves later when behind (`src/logic/bottle.ts`). | done |
| Bottle rules from Daily Log Next PR 40 | `lib/water/bottle.ts` (`bottleRestToLog`, `mix`, `bottleChat`), `bottleSteps.ts` (`apart`) | yes | Phase 1 logic, Phase 2 screens, Phase 3 chat: "started my bottle" and "finished my bottle" make one card; a finish from chat logs only what is left. | done |
| Bottle "Drank it" button | `features/water` bottle card | yes | Phase 2: a tap logs the step; holding it opens "How much did you drink?" (half, the plan, one and a half, or typed). | done |
| Bottle look from Daily Log Next PR 41 | `features/water` | yes | Phase 2: big draining bottle with 100 ml marks, "ml left of" line, steps list that starts closed. The waves stand still (Parn rule 9, battery). | done |
| Home and next-sip widget follow the bottle | `lib/home/next.ts`, `lib/nativeBridge/widget.ts` | yes | Home "next" card and widget show the bottle step while a bottle is open. | done |
| Water alert guards | `lib/reminders/schedule.ts` (`waterGuards`) | yes | Done in Phase 1 (`src/reminders/waterGuards.ts`): water and bottle alerts at least 15 minutes apart, no sip alert within 20 minutes of a drink, none between bedtime and wake time. | done |
| Reminders: custom, days, on/off, snooze, call-like alerts, medicine alerts | `lib/reminders/custom.ts`, `alerts.ts`, `remAdd.ts`, `schedule.ts` | yes | Nothing (`src/reminders`). | done |
| Meal reminders that move with real meal times | `lib/reminders/meal.ts` | yes | Daily Log Next PR 40's fix (a snack or drink is not the meal) is already how Parn works: it matches food logs by their meal (`src/reminders/mealLink.ts`). | done |
| "Vibrations off for today", reminder health check, Home warning card | `lib/reminders/health.ts`, `features/reminders` | yes | Done in Phase 4: Quiet for today switch, health check in Settings → Alerts with Fix buttons, warning card on Home. | 4 |
| AI chat, classify, keywords first, value checks, actions, undo | `lib/ai/chat.ts`, `classify.ts`, `local.ts`, `check.ts`, `actions.ts`, `undo.ts` | yes | Nothing (`src/ai`, `src/logic/ai`). AI keys stay on the server (`supabase/functions/ai`). | done |
| AI adds reminders and to-dos, AI changes settings | `lib/ai/reminders.ts`, `todoAdd.ts`, `proposals.ts` | yes | Cards wait for Add; settings change only after a tap (Parn rule 3). | done |
| AI follow-ups, corrections and meals | `lib/ai/fix.ts`, `lib/ai/meals.ts` (PR 27) | yes | Phase 3: "sorry 11 am", "not lunch but snack", "make it 2", "you are adding it as Lunch" change the waiting cards and never add new ones; a question is asked once; a complaint is never saved as food. Coffee and tea cups come with caffeine (Phase 5). | done |
| AI memory and tone | `lib/ai/memory.ts`, `tone.ts`; "What the AI remembers" | yes | Phase 3: the AI suggests short lasting facts as a Remember card; Add keeps them (at most 20, never health, money or passwords). They sync with the server's `ai_memory` table and can be removed in Settings, AI. | done |
| Home: greeting, proverb, hero, next card, week strip | `lib/home/greeting.ts`, `proverb.ts`, `hero.ts`, `next.ts` | yes | Nothing (`src/home`). | done |
| Home: Today strip, Customise Home | `lib/home/todayStrip.ts`, `layout.ts` (PR 34) | yes | Today strip (water %, to-dos done, last night) under the hero; Customise Home at the bottom shows, hides and moves each card. The friends row joins the list with the leaderboard. | 7 |
| Home: friends row and leaderboard | `lib/home/friendsCard.ts`, `lib/social/leaderboard.ts`, `rpc.ts` | yes | Friends card on Home (in Customise Home) and a Friends tile in More open the board: join with a nickname or anonymously, global and group boards (rank, gap, top three, the rest), groups with an 8-letter code and Share, How points work. Server: migrations 0016 and 0016b. | 7 |
| Home: 3D shore under the week strip (Forest only) | `features/forest`, `lib/forest/*` (PR 42) | yes | Drawn as a picture, not WebGL (see Decisions): the sea rises with today's water, 7 shells open that day in History, the crab digs, walks and dances at the goal, Move the shore switch (Advanced), and it never takes Home down. It is a card in Customise Home. | 7 |
| Welcome and morning card | `lib/welcome/*` | yes | Nothing (`src/welcome`). | done |
| Check-in cards (sleep faces, bed and wake feed the plan) | `lib/checkins/*` | yes | Nothing (`src/checkin`). | done |
| History: calendar, day timeline, search, edit limit, day score, done log | `lib/history/*` (PR 32) | yes | Done in Phase 5d: calendar first, the picked day's lines oldest first (tap or swipe right to edit, swipe left to delete with Undo), Search, Best and worst day and All days in sheets. | 5 |
| Track: medicines with stock, habits, streak freeze | `lib/track/meds.ts`, `habits.ts`, `freeze.ts` | yes | Nothing (`src/track`). | done |
| Track: weight, favourite meals, caffeine, sleep insights, weekly review | `lib/track/weight.ts`, `favs.ts`, `caffeine.ts`, `sleepInsights.ts`, `weekReview.ts` | yes | Weight, caffeine and sleep insights (Phase 5a), favourite meals (Phase 5b) and the weekly review card (Phase 5c). | 5 |
| To-dos: groups, swipe, AI add | `lib/todos/*` | yes | Done in Phase 5e: "In 2 weeks" and "This month" choices (the server allows both since 0012), and the sheet in groups: Overdue, Today, Tomorrow, This week, In 2 weeks, Later, Done. Swipe was already there. | 5 |
| Plans | `lib/plans/*`, `features/plans` | yes | Phase 5g: plans sheet, a plan's steps (tick, to-do, remove, add), Delete plan, Write my own, Plans tile and Home strip; phone table synced with `plans` (0012). Phase 5h: the AI's plan cards, Start with AI and Adjust with AI. | 5 |
| Insights and trends | `lib/insights/*` | yes | Weight trend (Phase 5a) and stool trend (Phase 5f) done. | 5 |
| Badges and weekly summary | `lib/rewards/*` | yes | Weekly summary done. First Log, 7-Day Streak and Comeback are checked after each change on Home, with a "Badge earned" note once; the badge row is in Your forest (More), with a tree for every goal day over 8 weeks. | 7 |
| PIN lock | `lib/lock/*` | yes | Nothing (`src/lock`). | done |
| Backup | `lib/backup/backup.ts`, `weekly.ts` | yes | Export, import and weekly phone copies (PR 55), the same as Daily Log Next, which also keeps its weekly copies on the phone. | done |
| Copy Today with a switch | `lib/copy/*` | yes | Settings → App → "Show copy buttons" (off at first) shows Copy today and Last 3 days at the bottom of Home. | 6 |
| Share today as a picture | `lib/share/todayCard.ts`, `features/share` (PR 33) | yes | More → Share today: a 1080 x 1350 picture in the current theme (water ring, to-dos, sleep, days in a row, trees) with a preview and Share. | 6 |
| Settings in groups with search, Advanced closed | `lib/settings/*`, `features/settings` (PR 35, 37) | yes | Account, Profile, Water and meals, Reminders and alerts, Tracking, Appearance, Data, About, then Advanced (closed; a search opens it). The tiles left Settings: Insights is in More, Updates is the bell on Home. | 6 |
| Themes: Forest, Volcano, Himalaya; light, dark, follow device | `lib/settings/theme.ts`, `design/tokens.css` | yes | Nothing (`src/theme`). | done |
| More tab (Home, Water, +, History, More) | `lib/home/tabs.ts`, `features/more` (PR 30) | yes | More lists Insights, Plans, Reminders, Medicines, Habits and Weight, then Settings (More stays lit there). Your forest, Friends and Share today are in it; Invite joins it with its phase. | 6 |
| + sheet with Edit tiles | `lib/plus/tiles.ts` (PR 36) | yes | Edit on the Quick tiles: switch each tile on, move it up or down, Reset. The rest sit under More. | 6 |
| Invite a friend | `lib/social/invite.ts` | yes | More, Invite a friend opens Friends on its groups; a group's Invite shares its code and a parn://join link, which opens the invite (who invited you, members, join only that group). | 7 |
| Widgets | `lib/nativeBridge/*`, `android-shell/native/java/*Widget.java` | yes | Next sip and urine done earlier. Phase 2 added Quick water (your glass, cup and katori in one tap), Body signals (urine, lips, sweat) and Today (three rings: water, to-dos done, sleep last night). Daily Log Next's timeline and to-do widgets are covered by the water widget's large size and Home. | done |
| Feedback | `features/feedback` | yes | Settings → About → Send feedback. Sends to Parn's `feedback` table; there is no admin page to read it, as admin was left out. | 6 |
| Voice input in Talk to AI | `lib/native/speech.ts` | yes | The mic in Talk to AI types what you say after what you typed (English, Hindi or Marathi, as the app's language); nothing is sent until Send. Uses the phone's own speech recognition (expo-speech-recognition, Badshah's OK on 22 Dec). | 7 |
| Left out: admin approval | `lib/admin`, `features/admin` | left out | Anyone who signs in with Google uses Parn. | none |
| Left out: Snippets | `lib/social/snippets.ts`, `features/snippets` | left out | Not for now. | none |
| Left out: data move from Daily Log | none | left out | A later, separate job. | none |

## Full match pass, 22 Dec 2026

The area map above said "done" for every area, but a screen-by-screen read of both apps on 22 Dec (reports in the task notes: themes, animations, notifications, Home/Water/+ screens, the other screens) found about 120 real differences: alert words, channels and buttons, the call screen, missing widgets, the light/dark default, the tab bar, older sheets off the kit, almost all of Daily Log Next's motion, the Track signal, the to-do sheet, Settings rows, AI Plan mode and onboarding.

They were fixed in 17 parallel batches, merged together in PR 85. Each batch wrote its own choices, one dated line each, in `tasks/parity-notes/<batch>.md`: motion, native, reminders, widgets, settings, history, plans, more, onboarding, oldkit, ai, home, water, shore, add, glue (wiring between batches) and extras. Those files are part of this map's Decisions list.

Owner's yes on 22 Dec (all seven extras): battery saver stops motion (expo-battery), exact alarm times (SCHEDULE_EXACT_ALARM, USE_EXACT_ALARM), the "run in the background" ask (REQUEST_IGNORE_BATTERY_OPTIMIZATIONS), tilting the phone moves the water (expo-sensors; ACTIVITY_RECOGNITION blocked), the water sound (expo-audio), the weather sky on past days (expo-location, approximate location only, sent rounded to Open-Meteo, off until turned on), and the blur behind the tab bar (expo-blur).

Reversed older decisions: the bottle waves, hero scene and shore now move (they stop only for reduced motion or battery saver, Parn rule 9); Parn now uses exact alarms when Android allows them; water sips are call-like and "vibrate on silent" is on by default, as in Daily Log Next; light is the default look (light, dark and follow phone stay as choices); the Water tab's Body signals card is gone, and the quick urine log lives in + then Track signal, as in Daily Log Next.

Still left out on purpose: admin approval, Snippets, the Daily Log data move, water plan v1, in-app web updates, and "This app sends my alerts" (needs a manifest `<queries>` entry, with the data move).

## Phase plan

1. **Water logic, bottle rules, reminder guards** (logic and tests only): water alert guards, bottle rest-to-log for every finish path, "apart" water, ask-once state, nothing-left state, meal reminder fix.
2. **Water tab and Home "next" card screens, widgets**: Drank it long-press, apart question, nothing-left buttons, collapsible steps, big bottle, walk under tank, nudge banner, signal sheet; new widgets.
3. **AI**: follow-ups and corrections, meals, memory notes (voice input moved to the end of Phase 7).
4. **Welcome, check-ins, meal reminders, call-like alerts**: these are done, so this phase is Quiet for today, the reminder health check and the Home warning card.
5. **History, Track, insights, badges**: calendar-first History, weight, favourite meals, caffeine, sleep insights, weekly review, plans, to-do sheet, badge sheet.
6. **Settings, lock, backup, Copy and Share, themes**: More tab, shorter Settings with Advanced, + sheet tiles, Copy switch, Share picture, feedback. (The water plan v1 switch is left out on purpose.)
7. **Home extras**: Today strip, Customise Home, 3D shore, friends row, leaderboard and invite.

## Decisions (made without asking, per the owner's rule 4)

- 19 Dec: PR 55 (Backup) merged as it was; its checks passed on 14 Dec and the last commit only added screenshots.
- 19 Dec: the long map stays in `docs/PARITY.md`; this file is the area map and wins where they differ.
- 19 Dec: Parn keeps its own bottle code (`src/logic/bottle.ts`), which already follows the same rules and tests, instead of copying Daily Log Next's file over it. Daily Log Next's new rules are added to it.
- 19 Dec: Daily Log Next's in-app web updates (PR 43 to 48) are left out. They replace the website bundle inside the Capacitor shell, which a React Native app does not have. Parn already has its Updates tile.
- 19 Dec (Phase 1): water kept apart from a bottle is remembered by log id in the open bottle (phone-only setting), not as a new column, so no database change is needed.
- 19 Dec (Phase 1): Parn still closes a bottle by itself once its full size is logged; Daily Log Next does the same through "all sips done".
- 19 Dec (Phase 1): the 20-minute rule counts any drink the plan counts, not only plain water, because Parn's plan already treats them as water.
- 19 Dec (Phase 2): "Start new bottle" first logs what is still missing from the old bottle (never twice), then starts the new one, so no water is lost.
- 19 Dec (Phase 2): the Shore card stays on the Water tab until the 3D shore lands on Home in Phase 7, so the week's shells never disappear in between.
- 19 Dec (Phase 2): the widget snapshot now also holds water sizes, today's to-do counts and last night's sleep hours (no titles, no other health data), still encrypted on the phone, for the Quick and Today widgets.
- 19 Dec (Phase 2): the new widgets reuse the existing preview pictures in the widget picker for now.
- 19 Dec (Phase 3): a correction changes cards that still wait for Add. A card already added is changed through the AI's normal change card, so nothing is saved without a tap (Parn rule 3).
- 19 Dec (Phase 3): starting or finishing a bottle from chat is a card with Add, not done at once as in Daily Log Next (Parn rule 3).
- 19 Dec (Phase 3): memory notes are suggested as a card and kept only after Add (Parn rule 3). Checked live: the server's ai_memory table (0012) already has every column, so no SQL was needed.
- 19 Dec (Phase 3): voice input waits until the end, because it needs a new native package, a phone test and the speech leaves the phone.
- 19 Dec (Phase 4): Quiet for today turns every alert into a plain notification on a silent category until 4 AM, with no "vibrate on silent" buzz and no call-like screen. Settings still show the styles the person picked. A daily reminder due in the quiet time goes out silent today and by date on the next 7 days, until the app opens again after 4 AM.
- 19 Dec (Phase 4): the health check has no "Alarms and reminders" line, because Parn uses inexact alarms on purpose and never asks for the exact-alarm permission. Battery counts as fine unless Android restricts Parn (restricted mode or the restricted standby bucket); "Optimised" battery is not flagged, since Parn's alarms still come in Doze.
- 19 Dec (Phase 4): the health check has no "This app sends my alerts" line yet. Seeing the owner's other apps would need a package query in Parn's manifest; this comes with the Daily Log data move, which is left out for now.
- 19 Dec (Phase 5a): weight, caffeine and sleep insights reuse Daily Log Next's logic file by file (`src/dln/track`); Parn shows their numbers in its own words (English, Hindi, Marathi). A caffeine tile logs a plain food line ("Chai"), as in Daily Log Next.
- 19 Dec (Phase 5a): the caffeine cutoff is kept on the phone for now, with chips on the Caffeine panel. The server's `profiles.caffeine_cutoff` column is left for the profile sync work, so sync is not touched here.
- 19 Dec (Phase 5a): Insights and the day copy now also read lines saved by category (weight, stool, fibre and your own categories). A typed sleep line counts only on a day with no sleep record, so a night is never counted twice.
- 19 Dec (Phase 5a): Weight and Caffeine are new tiles on the + sheet; the editable tile list comes with Phase 6.
- 19 Dec (Phase 5b): favourite meals are a phone table (schema 17) synced with the server's `fav_meals` (0015, checked live: no SQL needed). Saved with the star under a food line in Add entry; logged with one tap from the + sheet, most used first, at most 12.
- 19 Dec (Phase 5c): the weekly review follows Daily Log Next's rules but reads Parn's own tables, and is written in the app's language. The AI gets the week's numbers only, never what was written, and only when AI is on in Settings. The review is kept on the phone (last 8 weeks), not synced.
- 19 Dec (Phase 5d): the weekly summary stays in History as "See my week" instead of moving to Insights, because its numbers come from History's own data; Insights is opened from Settings.
- 19 Dec (Phase 5d): swipe right now edits a line on Home too (the same list), as Daily Log Next's day lines do.
- 19 Dec (Phase 5e): "This week" keeps Parn's rule (the last day of this Monday to Sunday week), so to-dos already saved keep their day. "In 2 weeks" and "This month" use Daily Log Next's rules. The AI's "2 weeks" and "this month" now keep their own choice instead of becoming "this week".
- 19 Dec (Phase 5f): the stool trend shows in Insights only once there are stool entries, because Stool is hidden for new users.
- 19 Dec (Phase 5f): the badge row and the "new badge" note move to Phase 7, because Daily Log Next shows them in the Forest (shore) sheet.
- 19 Dec (Phase 5g): plans are a phone table (schema 18) synced with the server's `plans` (0012, columns checked in the migration: no SQL needed). Steps stay JSON, as on the server. A step's to-do is a normal to-do; its due choice comes from the step's day (today, tomorrow, this week, 2 weeks or this month).
- 19 Dec (Phase 5g): Home shows the plan strip only while a plan is open, and Plans is a tile on the + sheet, so Home stays short for people with no plans. "Start with AI" and "Adjust with AI" come with the AI's plan cards in the next step, so no button opens a chat that cannot save a plan yet.
- 19 Dec (Phase 5h): the AI's plan is a card with Add, as every AI change in Parn (rule 3); Add saves it with Daily Log Next's planAdd (a plan with the same title as "replaces" is changed, keeping ticked steps), and Undo takes the plan and its new to-dos back. The AI gets the open plans' titles, progress and next step only.
- 19 Dec: AI never changes a setting without a tap on its card (Parn rule 3), the same as Daily Log Next's proposal cards.
- 19 Dec: fast checks before each merge, following the owner's plan of 19 Dec: typecheck, lint, the unit tests for the changed code, at most one on-screen check. This replaces the older "plan first, wait for approval" line in CLAUDE.md for this work, because the owner asked for it.
- 19 Dec (Phase 6a): "Show copy buttons" is kept per user on the phone (`copy.buttons:<user>`), not synced, as Daily Log Next keeps it on the device. The two buttons sit at the bottom of Home, where Daily Log Next has its bottom bar.
- 19 Dec (Phase 6b): Send feedback asks Idea or Problem, because Parn's server table keeps that, and keeps messages to 1000 letters, its server limit (Daily Log Next allows 1500). Name and email are not sent; the table has the user id.
- 19 Dec (Phase 6c): the + sheet's tile layout is kept per user on the phone (`plus.tiles:<user>`); Daily Log Next keeps it in synced settings, but Parn has no synced settings table and this needs no database change. Parn adds Plans to Daily Log Next's nine tiles; Medicines and Habits open their sheets on Home. Weight and Plans now start under More, as Daily Log Next's defaults show six tiles.
- 19 Dec (Phase 6d): Settings moved from the tab bar into More, as in Daily Log Next. More shows only places Parn has today, so no tile opens an empty page; Snippets stays out.
- 19 Dec (Phase 6e): Advanced holds high contrast, vibration, Show copy buttons and the two check lines (last recovery, last widget tap). Language sits in Appearance, as Daily Log Next has no language row. Version, Send feedback and About are under About.
- 19 Dec (Phase 6f): Share today draws the picture as an SVG and shares it as a PNG through Android's share sheet, where it can also be saved to Photos or Files. No new package: Parn already had the SVG, file and share parts. Daily Log Next's separate "Save to gallery" button is left out, because it needs a new photo-library package and permission.
- 19 Dec (Phase 6f): water plan v1 is left out on purpose (confirmed by Badshah on 21 Dec). Daily Log Next keeps it only for people who switch the dynamic plan off; in Parn the dynamic plan is always on and already handles wake, sleep and meals. Adding v1 would mean a second version of the tank, Home's next card and the water reminders (about 2,500 lines), which risks the reminders that work today. It can come later if wanted.
- 19 Dec: Backup is marked done: weekly copies stay on the phone, as in Daily Log Next.
- 19 Dec (Phase 7a): the Home layout is kept per user on the phone (`home.layout:<user>`), like the + sheet tiles. Parn's own cards (Your week, Plans, Habits, Medicines) can be moved and hidden too. The Today strip sits first, as in Daily Log Next, and shows once Home's data has loaded.
- 19 Dec (Phase 7b): the shore is drawn as a picture (SVG with a moving crab), not with WebGL. WebGL on Android needs a new native 3D package (expo-gl) and a GPU path that can fail on some phones, and the plan says the shore must never crash Home; the picture keeps every part of the behaviour (tide, 7 shells, crab, switch) with no new package. The crab and sea stand still when the phone asks for less motion or Move the shore is off.
- 21 Dec (Phase 7b): the crab also stops while nobody can see it: when Home is not the open tab, when the app is in the background, and when the shore is scrolled off screen.
- 22 Dec (Phase 7): leaderboard database (0016 and 0016b) is live. Invite codes are 8 characters (Daily Log Next uses 6), there is no admin approval, the functions the app calls run with the caller's rights and pass the call to private ones, and a group passes to its longest-standing member when the owner leaves or deletes their account.
- 22 Dec (Phase 7e): Your forest opens from More (Daily Log Next opens it from a Home strip; Parn's Home already has the shore and the friends card). The trees are Daily Log Next's own drawing shown with SvgXml, with a tap area over each day. Badges are kept in a phone setting and checked on Home after each change.
- 22 Dec (Phase 7f): Parn has no public download page, so Invite a friend does not share an app link as Daily Log Next does; it opens Friends on its groups, where a group's Invite shares the code and a parn://join link. Some chat apps do not make parn:// links tappable, so the text also says how to type the code.
- 19 Dec (Phase 7b): in Forest the week's shells move from the Water tab to Home's shore, as in Daily Log Next. Volcano and Himalaya have no shore on Home, so they keep the shells card on the Water tab.

## Database asks (each needs the owner's yes, add-only)

- No other phase needs a database change: entries, plans, ai_memory, fav_meals, medicines, habits and caffeine cutoff are already on Parn's server (0012, 0015).
