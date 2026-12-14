# Parity map: Parn against Daily Log Next

Checked on 13 Dec 2026 against `atharva26mane/daily-log-react` main (commit 7252cc1), its `FEATURES.md` (427 items), `MIGRATION_NOTES.md` and the screenshots in `docs/parity/`. Parn was at main f2b0a44.

## Counts

| Status | Items | Meaning |
|---|---|---|
| Same | 159 | Parn already does this the Daily Log way (some rows say what to double-check). |
| Different | 97 | Parn has it, but it works or looks different. "What to do" says the change. |
| Missing | 87 | Parn does not have it yet. |
| Not needed | 84 | Version 2 (snippets, friends, your forest), admin and approval, web-only parts (service worker, browser storage, web push), old bugs that are not copied, and old Home parts that Daily Log Next's new Home hides. |

In scope: 343 items (159 same, 97 different, 87 missing). Updated after step 4 check-in cards (13 Dec 2026). Every "not needed" row says why.

## Screens

| Daily Log Next screen | Parn now | Plan |
|---|---|---|
| Tab bar: Home, Water, +, History, Settings | Same | Done in step 4 Home |
| Home (hero, bell and updates panel, week, Next up, morning card, check-in, weekly card, Today's to-dos) | Hero, bell and Updates, week, morning line and card, Next up, check-in, Today's to-dos | Done in step 4 Home and Morning welcome; the weekly card with History and Insights |
| Water tab (tank, 4 quick buttons, plan card in the tank, body signals, water walk, bottle, nudge) | Same, except the nudge banner (row 60) | Done in step 4 Water; the nudge comes with the plan on/off switch in step 4 Settings |
| + quick sheet (Ask AI card, chips, Quick grid, Log by category) | Same (mic with Talk to AI) | Done in step 4 + sheet |
| Add / Edit entry sheet (text, category, time, Again chips) | Same Add entry; lines edited in History | Done in step 4 + sheet |
| To-do sheet (groups, Show done, Alert at) | To-do card on Home only | Step 4 Home |
| Reminders sheet (own reminders with days, water reminders) | Settings rows and Scheduled reminders list | Step 4 Reminders |
| Plans sheet (list, detail, steps) | None | Step 4 after the DB OK |
| Water plan sheet and setup sheet (v1) | Plan card and timeline (v2 only) | Step 4 Settings, with the dynamic plan on/off switch (v1 is used only when it is off) |
| "Your day" pull-down and "Today's water plan" sheet | Same: day bar on the plan card and the full-day sheet | Done in step 4 Water |
| Bottle sheets (size, finish) | Bottle sheet | Step 4 Water |
| Track signal sheet and result | How I feel panel | Step 4 Water |
| Talk to AI page (menu, plan mode, AI settings, memory) | Chat screen | Step 4 Talk to AI |
| History (tree header, calendar, day panel, search, best and worst, all days) | History | Step 4 History |
| Insights sheet (streaks, 7-day bars, heat map, trends) and Weekly summary sheet | Insights in Settings (streaks, bars, heat map, sleep trend), Weekly summary from History | Done in step 4 History; weight and stool trends need their records (DB OK) |
| Morning welcome (sleep faces, bed and wake) | Same: message, sleep face, bed and wake, Saved; pops up from 4 AM to 12:00 | Done in step 4 Morning welcome |
| Check-in cards (wake, meals, sleep) | Same swipe cards, with Home's check-in row | Done in step 4 Morning welcome and check-ins |
| Lock screen and Lock sheet | Lock screen and Lock sheet | Step 4 Lock |
| Settings page and sub-pages (name, goal, water sizes, quick buttons, dynamic plan, categories, backup, AI, theme, text size, vibration, weather sky, water sound, copy buttons, share picture, feedback, redo setup, update app) | Settings page in Daily Log Next's order (search, tiles, account, profile, water, app, this phone, about) | Step 4 Settings: page done; sub-pages follow one pull request each |
| Onboarding (welcome, goals, rank, body, activity, rhythm, extra, plan) | Setup (language, name, age, schedule, goal, privacy, notifications, first log) | Step 4 sign-in / first run |
| Sign-in gate (loading, sign in, error) | Sign-in screen | Step 4 sign-in / first run |
| Feedback sheet | None (table exists) | Step 4 feedback |
| APK update prompt | None | Step 5 |
| Gallery | Gallery | Step 2 |
| Widgets: Water, Quick, Timeline, To-do, Next sip, Body signals | One water widget (next sip) | Step 5 |
| Not built (version 2 or admin): Snippets, Friends / leaderboard, Your forest, Join sheet, Admin, waiting for approval | None | None, and no buttons point to them |

## Database asks (not run; each needs your OK first)

These features need new tables, columns or allowed values in Parn's Supabase. The SQL will be add-only and shown to you before anything runs. Until then the features stay out.

1. **Free-text entries with a category** (fibre, stool, symptoms, weight, custom categories). Needed for the Add entry sheet, category cards, search by category, stool and weight trends, copy text.
2. **Categories** (rename, hide, custom with words and colour), synced per user.
3. **Plans** (title, why, how, up to 10 steps).
4. **AI memory notes** (up to 20 short notes).
5. **To-dos**: allow `2weeks` and `month`, and 140 characters instead of 120.
6. **Reminders**: week days and an on/off switch.

## New libraries (all free; each gets its reason in the pull request)

- expo-clipboard: Copy today, Copy summary.
- expo-sharing and expo-file-system: backup export and import, share picture.
- react-native-view-shot: share my day as a picture.
- expo-speech: read AI replies aloud.
- expo-speech-recognition: voice input in Talk to AI.
- expo-audio: water sound.
- expo-sensors: tilt the water with the phone.
- Weather sky uses Open-Meteo, free with no key.

## Old bugs not copied (from MIGRATION_NOTES.md)

Daily Log Next keeps these on purpose. Parn does not copy them:

- `set_water_goal` undo writes the clamped old goal when there was none.
- Prompt rule 14 never sent, rule 15 always sent.
- Tone forced back to calm each time the AI page opens.
- Reminder names matched when either contains the other (an empty name matches all).
- Bottle pace without the v2 plan uses a fixed 22:00 bed time.
- Water plan setup text points to "Settings > AI helper", which does not exist.
- Track signal "Next: … at h:mm" shows a wrong time.
- `hm(-30)` gives "0-1:0-30".
- Water nudge counts minutes from midnight, not from 4 AM.
- Weekly average divides by days since the first log, not by 7.
- "Done today" in to-do stats uses calendar dates, not 4 AM days.
- Alert tags `t` and `c` never open anything.
- `planAdd` uses the raw plan when cleaning fails.
- Calendar label says "3 entrys".
- `stepDone` changes a plan step while reading it; `nextSlot` ignores slot switches.
- Proverb changes at 5 AM, not 4 AM.
- Morning card turns a 00:00 wake time into 06:30.
- "12:00 am / now" in Next up when only an untimed to-do is left.
- Home custom reminders ignore their days.
- Ghost race line always hidden.
- Crab mood reads a wake time before 04:00 as asleep.
- Sync "changed" flag lives only in memory (Parn's queue is saved in the same write).
- Backup files hold log entries only (Parn's backup will hold settings, to-dos and reminders too).
- Suggested reply chips stay hidden after any send.

## Feature by feature

Numbers follow FEATURES.md order. Section 39 (old tests) is not a feature list and is left out.

### 0. Data and storage (shared by every screen)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 1 | Diary data shape | different | Parn keeps typed records per kind in SQLite (water, food, medicine, activity, sleep, feel, notes), synced row by row. Kept: safer for existing user data. Daily Log's free-text entries for the other kinds need an entries table (DB OK needed, see "Database asks"). |
| 2 | Entry id format | different | Parn ids are UUIDs, needed for row sync. Keep. |
| 3 | localStorage keys | not needed | Web storage keys. Parn stores data in SQLite and its settings table. |
| 4 | Storage full message | missing | Show "Could not save" toast when a phone save fails. |
| 5 | IndexedDB safety copy | not needed | Web only (browser storage copy). Parn has SQLite plus cloud sync. |
| 6 | Ask the browser to keep data | not needed | Web only. A phone app keeps its own data without asking the system. |
| 7 | Settings save also marks cloud dirty | different | Parn queues every change in the same write and syncs it. Look settings (theme, text size) stay on the phone. Keep. |
| 8 | Water target | different | Check Parn's goal limits match 500-6000, default 2500, and use them everywhere. |
| 9 | Legacy AI keys removed | not needed | Parn never had phone-side AI keys. |

### 1. Day and time rules

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 10 | 4 AM day rollover | same | src/logic/dates.ts, useTodayKey. |
| 11 | Sort inside a day from 04:00 to 03:59 | same | src/logic/history.ts sortMinutes. |
| 12 | Auto refresh when the day changes | same | useTodayKey moves to the new day. |
| 13 | Date helpers | same | src/logic/dates.ts. |
| 14 | "Day minutes" used by water features | same | Plan engine uses 4 AM day minutes. |
| 15 | Natural time reading (NLP) | same | src/logic/time.ts findTimes. |
| 16 | Time in an AI action field | same | src/logic/time.ts clock. |
| 17 | Bare time for an existing entry | same | src/logic/time.ts timeNear. |

### 2. App shell, tabs and navigation

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 18 | Bottom tab bar (5 tabs) | same | Home, Water, +, History, Settings (step 4 Home). |
| 19 | Home and Water are two views of the same today page | same | Water is a tab on the same day's data (step 4 Home). |
| 20 | + tab opens the quick sheet | same |  |
| 21 | History tab | same |  |
| 22 | Settings tab is a full page | different | Settings is a tab page already. Add: tapping Settings again closes it, scroll resets on open. |
| 23 | Lit tab follows the screen | different | Lit tab must follow the screen (past day lights Home) once Water is a tab. |
| 24 | Tab bar hides while typing | missing | Hide the tab bar while the keyboard is open. |
| 25 | Copy buttons moved into Home | missing | Copy today / Last 3 days / Copy this day bars on Home (see Copy). |
| 26 | Hidden old top icons still exist as openers | different | Parn opens screens through navigation and overlays. Keep, but every opener in Daily Log Next must have a route. |
| 27 | Updates bell on Home | same | On the hero; counts reminders due within 60 min (snippets are v2). |
| 28 | Toasts | different | Check toast time is 2.2 s and only one shows at a time. |
| 29 | Past day mode | different | Open day shows the past day as a full page with History, Today, water that day, Copy this day and the day's entries (changeable for 30 days). Daily Log Next draws it on Home with the tree photo; Parn keeps Home for today so it never mixes the two. |
| 30 | Deep links / router | different | Add every in-scope target (water, todo, reminders, waterplan, bottle, plans, settings, add, checkin, chat) to Parn's parn:// links. |
| 31 | Onboarding (first run) | different | Parn's setup steps differ. Match Daily Log's steps (see section 21) and keep language, privacy and notifications. |

### 3. Home (today)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 32 | Proverb of the day | same | The 40 proverbs, same one each day, in English, Hindi and Marathi; changes at 5 AM. |
| 33 | Greeting line | same | "Good morning" on the hero, with the short date. |
| 34 | Old greeting with name | not needed | Daily Log Next's new Home shows the greeting without the name (row 33). |
| 35 | "Late" to-dos at the top | same | Shown in Today's to-dos in red ("Overdue, was due at 9:00 am"), as Daily Log Next's new Home does. |
| 36 | Next up card | same | Caption on the right, icon badge, Drank it / Water plan, Mark done / To-do list, Reminders, All set. First glass and next glass when there is no plan sip. |
| 37 | Open bottle replaces the plan sips | same | Drank it / Bottle plan. |
| 38 | Later today list | not needed | Daily Log Next's new Home has no Later today list (its CSS hides it); the day's plan is on the Water tab and the bell lists reminders. |
| 39 | Mark done from Home | same |  |
| 40 | Home redraws | same | Check the 30 s redraw and redraw on return. |
| 41 | Cards rise in once | different | Cards rise in once when a tab opens, not on refresh. |
| 42 | Water-only parts | different | Follows the Water tab switch. |
| 43 | Theme colours turned off on Home/Water cards | different | Match how theme colours apply to Home and Water cards versus sheets. |
| 44 | Home hero scene | same | Same SVG per theme and part of day (react-native-svg). Its small animations do not run, so the scene stands still. |
| 45 | To-do sparkle and cheer | missing | Sparkle on tick and cheer when the last to-do is done. |
| 46 | Friends card | not needed | Friends is v2. |
| 47 | Strips under the cards | missing | To-do strip and Plans strip. Snippets and Forest strips are v2. |
| 48 | Talk to AI and Add buttons | missing | Talk to AI and Add buttons on Home. |
| 49 | Category cards list | different | Parn's Logged card groups differently. Match one card per category with + and rows. |
| 50 | Long water list collapses | missing | Collapse more than 4 water rows. |
| 51 | Empty day | different | Match empty day texts. |
| 52 | "Add to another category" chips | missing | "Add to another category" chips. |
| 53 | Swipe an entry | same | SwipeRow. Check 88 px arm and 150 px max. |
| 54 | New entry highlight | missing | Flash the new row. |
| 55 | Morning card | same | After 12:00 with sleep not answered, Home shows "Log last night's sleep", which opens the morning welcome at the sleep face. Once answered, the line "Slept well · 7h 30m · up at 6:30" sits under the week. src/screens/HomeScreen.tsx, src/welcome/rules.ts. |
| 56 | Crab on the shore | same | The crab pal sits on the water tank, as on Daily Log Next's Water tab (its shore scene is gone there too). src/water/Crab.tsx. |
| 57 | Shore with 7 shells (last 7 days) | same | "Your week on the shore" card on the Water tab: 7 shells, filled when the target was reached, tap opens that day in History. src/water/Shore.tsx. |
| 58 | Forest header and sea fun | missing | Forest header layers, taps and motion (still when reduced motion is on). |
| 59 | Sky follows real time | missing | Sky follows the real time. |
| 60 | Water nudge banner | missing | Water nudge banner. It shows only when the water plan is off, so it comes with the plan on/off switch (row 302) in step 4 Settings. |


### 4. + sheet (quick add) and Add entry / 4a. Quick sheet (the + tab)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 61 | Quick sheet layout | same | Same parts and order: Ask AI with 5 chips, Track signal, Quick tiles, Log by category. Plans tile comes with the Plans step; Snippets and Forest are v2. |
| 62 | Ask AI from the sheet | different | Typed text and the chips open the chat. Add the mic with the Talk to AI step. |
| 63 | Water tile logs the next sip size | same | Logs the plan's next sip at once, with the 5-second undo. |
| 64 | Other tiles | same | Entry, To-do sheet, Reminders (Settings tab until the Reminders screen), Check-in. Plans with its step. |
| 65 | Category chip | same | Opens Add entry with that category picked. |
| 66 | Small vibration (8 ms) on open | same | Haptic on open. |
| 67 | AI mark | same | Turning colour ring with the spark; still with reduced motion. |

### 4. + sheet (quick add) and Add entry / 4b. Add / Edit entry sheet

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 68 | Add entry | same | One sheet: what happened, Again, category, time, Cancel and Save. Saves into the record that fits (see decisions). |
| 69 | Add with a forced category | same | Log by category and check-in cards open it with the category picked. |
| 70 | Keyword auto-sort while typing | same | "(auto)" until you pick a category. |
| 71 | Keyword list and priority | same | Daily Log Next's list, order and colours; fibre, stool, gudlax hidden for new users. |
| 72 | AI sort on Save | missing | Comes with the Talk to AI step (needs the AI keys). |
| 73 | Edit entry | same | EditEntrySheet. |
| 74 | Delete from the edit sheet | same | Check the 5 s undo bar. |
| 75 | 30-day edit limit | same |  |
| 76 | "Again" chips | same | Top 6 lines of the last 30 days with any, by count then recency. |
| 77 | Saving buzzes 10 ms | different | Add the slide-in highlight. |
| 78 | Drag down to close any sheet | same | BottomSheet drag to close. |
| 79 | Keyboard-safe sheets | same | Check on the S23. |

### 4. + sheet (quick add) and Add entry / 4c. Swipe on entries

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 80 | Swipe a diary row | same |  |


### 5. Water / 5a. Tank and quick buttons

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 81 | Tank | same | Check count-up and done style. |
| 82 | Quick water buttons | same | 4 quick buttons in the tank: 100, 200, 250, 500. |
| 83 | Goal reached celebration once per day | same | Crossing the goal: success vibration, a toast with Undo, and the crab dances. Fireflies are row 93. |
| 84 | "Since last water" timer | same | "Since last water HH:MM:SS" on the tank, every second. |
| 85 | Water amount from text (`extractWaterMl`) | same | src/logic/waterParse.ts. |
| 86 | Daily total | same | Parn sums water records. |
| 87 | Water amount check (`parseWaterAmount`) | same | src/logic/waterParse.ts. |
| 88 | Water sizes | same | Water units sheet. Check the toasts and bottle size. |
| 89 | Custom quick buttons | missing | Long-press a quick button to change it. |
| 90 | Pour to log (drag to pour) | same | src/water/pour.ts. |
| 91 | Tilt and live water | missing | Tilt and live water (reduced motion: still). Step 5 native finish (needs expo-sensors). |
| 92 | Water sound | missing | Water sound switch (needs a small sound file and expo-audio). Step 5 native finish, switch in step 4 Settings. |
| 93 | Fireflies | missing | Fireflies when the goal is reached. Step 5 native finish. |
| 94 | Pull-down day timeline ("Your day") | same | Daily Log Next moved "Your day" to the Water tab: the day bar on the plan card and the full-day sheet from the water walk. |


### 6. Talk to AI (chat) / 6a. AI layer and safety

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 95 | AI call goes through the server | same | Parn's own ai function. |
| 96 | Timeouts | same | Check 8 s and 25 s. |
| 97 | Server pause after failures | missing | Pause AI for 2 min after 3 failures. |
| 98 | Retry once when offline | missing | Retry once after 900 ms when offline. |
| 99 | Friendly error text | same |  |
| 100 | AI access check | not needed | Admin access check is not built (section 2). Parn uses its own AI on/off consent. |
| 101 | AI diagnostics button | missing | AI test button in settings. |

### 6. Talk to AI (chat) / 6b. Local understanding (no AI needed)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 102 | Local parser for simple lines | same | src/logic/localParse.ts. |
| 103 | Reminder and to-do lead words | same |  |
| 104 | Weight from chat | missing | Weight from chat (needs weight records, DB OK). |
| 105 | Local commands | same | src/logic/ai/localCommand.ts. |
| 106 | Typo fixes | different | Typos are only in the prompt. Port the code typo list. |
| 107 | Habit spotting: medicine reminder offer | missing | Medicine reminder offer. |

### 6. Talk to AI (chat) / 6c. What the AI may return and the checks on it

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 108 | JSON schema answer | same |  |
| 109 | Output checker | same | src/logic/ai/check.ts. |
| 110 | Time check | same |  |
| 111 | Actions list and limits | different | Parn has a subset. Add plan, signal_save, set_times with meals, water_plan actions. |
| 112 | setting_set keys | different | Add theme, copy_button, water_sound, your_name, bottle_size, water_size_* keys. |
| 113 | Re-check before running | same |  |
| 114 | Undo AI changes for 5 s | same |  |
| 115 | Site state sent to AI | same |  |
| 116 | Context the AI gets | different | Add plans and memory to the context. |
| 117 | Only send needed prompt parts | same | Check prompt parts. |

### 6. Talk to AI (chat) / 6d. Chat screen

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 118 | Send order | different | Add bottle chat, plan and memory steps. |
| 119 | Proposal cards | different | Add plan and action cards, "Noted:" lines. |
| 120 | Card labels | same |  |
| 121 | Tap a card line to edit it | same | Tap the line, fix the words, done. src/ai/ChatCards.tsx. |
| 122 | Open button labels | different | Parn opens Water and Settings only. Add the other screens. |
| 123 | Tones | same | Settings, AI: Calm, Coach and Short. The newest Daily Log Next shows them again. |
| 124 | Mascot | same | The AI mark sits in the header and pops when something is saved. |
| 125 | Suggestion chips | same | Same rules, at most 3, with icons (src/ai/chatPage.ts). |
| 126 | Debug line | same | Tap an answer 3 times. |
| 127 | Send button empty state and bubble pop | different | No mic yet, so the send button stays. The mic comes with step 5 (needs a speech add-on). |
| 128 | Plan mode button | missing | Needs a plans table on the server (DB OK). The Plan chip and Plan mode wait for it. |
| 129 | Reminders from chat | different | Match reminder-from-chat rules and toasts. |

### 7. Dates and times from words (NLP)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 130 | Find clock times in a sentence | same |  |
| 131 | Guess pm for bare 1-6 | same |  |
| 132 | Find the day | same |  |
| 133 | Fix AI dates and times with code | same |  |

### 8. To-dos

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 134 | When options | different | Parn allows today, tomorrow, week, daily. Add 2weeks and month (DB OK needed). |
| 135 | Due date for each option | different | Logic exists (todoDue). Use it once the options exist. |
| 136 | Daily to-dos | same | daily_id added in 0011. |
| 137 | "every day / daily / roz" words | same |  |
| 138 | Text limit | different | Parn caps at 120. 140 needs DB OK. |
| 139 | Clean up | different | Logic exists (pruneDone). Run it on the stored to-dos. |
| 140 | Home to-do card | same | Today's to-dos: up to 6 open then 2 done, See all / See all N, time on the right. |
| 141 | Strip chips | missing | Strip chips. |
| 142 | To-do sheet groups | missing | To-do sheet with groups, Show done, move, Alert at. |
| 143 | Tick a to-do | different | Add the "All done for today" toast. |
| 144 | Swipe a to-do on Home | same |  |
| 145 | Late to-dos on Home | same |  |
| 146 | Hooks for other parts | different | Internal hooks become functions. Nothing to show. |
| 147 | To-do alerts | missing | To-do alerts and the wake+45 and 18:30 nudges. |

### 9. Reminders and alerts (settings sheet)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 148 | Alerts switch | same |  |
| 149 | Test alert | same |  |
| 150 | Water plan row | same | The Reminders sheet's Water plan row opens the Water tab. |
| 151 | Old water reminders switch | different | The Reminders sheet has a Water reminders switch. Parn's water reminders always follow the water plan's sips, so it turns those on or off. |
| 152 | Own reminders | same | Rows with time, name, days and next alert; a switch; tap to change name, time or meal, days and alert; Delete with a second tap; add with days and alert. Days and the switch sync to the server columns added in 0012. |
| 153 | Smart water gap | different | Not built: Parn's water reminders come at the water plan's sips, which already space themselves by the day's plan, so there is no separate How often choice. |
| 154 | Schedule 30 hours ahead | different | Check Parn schedules 30 h ahead with the same limits. |
| 155 | Native delivery | different | Parn has its own channels. Match quiet and firm channels. |
| 156 | Web delivery | not needed | Web only (push sent through a server to the browser). Parn uses phone notifications. |
| 157 | Push subscription | not needed | Web only (browser push subscription). Parn uses phone notifications. |
| 158 | Water nudge card text | missing | Water nudge card text. |

### 10. Plans

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 159 | Clean a plan | missing | Plans (needs a plans table, DB OK). |
| 160 | Add a plan | missing |  |
| 161 | Plans strip | missing |  |
| 162 | Plans sheet | missing |  |
| 163 | "Plan complete" toast | missing |  |
| 164 | Plan context for AI | missing |  |

### 11. AI memory

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 165 | Remembered notes | missing | AI memory notes (needs sync, DB OK). |
| 166 | Memory screen | missing | Memory screen. |

### 12. Snippets (photo moments for groups)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 167 | Snippets strip on Home | not needed | Snippets is v2. |
| 168 | Feed loading | not needed | Snippets is v2 (this loads the snippets feed and groups). |
| 169 | Bell badge | same | Keep for reminders and other updates. Add the bell on Home: count reminders due within 60 minutes, "9+" above 9, refresh every 30 s, clear on open. Only the snippets and reactions parts of the count are v2. |
| 170 | Updates panel | same | Keep for reminders and other updates. Add the updates panel under the bell: Reminders today (up to 5), "All caught up" when empty, tap opens Reminders. Only the New snippets and On your snippets sections are v2. |
| 171 | Tray view | not needed | Snippets is v2 (pile of photo snippets). |
| 172 | Camera eject animation | not needed | Snippets is v2 (animation for new photo snippets). |
| 173 | Add a snippet | not needed | Snippets is v2. |
| 174 | Open a friend's snippet once | not needed | Snippets is v2. |
| 175 | Stickers and note | not needed | Snippets is v2 (stickers on a friend's snippet). |
| 176 | My snippet view | not needed | Snippets is v2. |
| 177 | Groups view inside Snippets | not needed | Snippets is v2 (groups for sharing snippets). |

### 13. Friends / leaderboard

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 178 | Day score out of 100 | not needed | Friends is v2. |
| 179 | Week | not needed | Friends and leaderboard are v2 (weekly score race). |
| 180 | Score upload | not needed | Friends and leaderboard are v2 (sends the day score to the board). |
| 181 | Join form | not needed | Friends and leaderboard are v2 (joins the board). |
| 182 | Board view | not needed | Friends and leaderboard are v2. |
| 183 | Profile options | not needed | Friends and leaderboard are v2 (board profile). |
| 184 | Groups | not needed | Friends and leaderboard are v2 (friend groups). |
| 185 | Friends card on Home | not needed | Friends and leaderboard are v2. No Home card, so no dead button. |
| 186 | Leaderboard API used by others | not needed | Friends and leaderboard are v2 (code used only by the board). |

### 14. Invite links and deep links

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 187 | Deep link targets | different | See deep links in section 2. |
| 188 | Ways in | different | parn:// links and widget launch. No ?join (v2). |
| 189 | Join sheet states | not needed | Groups are v2. |
| 190 | Invite friends to the app | not needed | Friends is v2. |

### 15. Auth (sign in) and sync

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 191 | Load Supabase library | not needed | Parn ships the Supabase library inside the app, so nothing is loaded at start. |
| 192 | Gate screens | different | Keep loading, sign in, error. No waiting-for-approval or blocked screens (section 2). |
| 193 | Google sign-in with PKCE | different | Parn uses native Google sign-in. Keep. |
| 194 | Offline start | same | Check offline start with a saved session. |
| 195 | New user on this device | different | Check data is kept per user and a new user on the phone starts clean. |
| 196 | touch_me RPC | not needed | Approval RPC (section 2). |
| 197 | Pending users are polled | not needed | Approval polling (section 2). |
| 198 | Sync on login | different | Parn syncs rows. Keep. |
| 199 | Push changes | different | Parn pushes from its queue. Keep. |
| 200 | Pull changes | different | Keep. |
| 201 | Sign out | same | Second tap within 4 s (This device, then Tap again to confirm). Parn saves first. Done in step 4 Settings. |

### 16. Admin

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 202 | People list | not needed | Admin (section 2). |
| 203 | Read feedback | not needed | Admin (section 2). |

### 17. Feedback

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 204 | Send feedback | missing | Feedback screen (Parn's feedback table already exists). |

### 18. Insights, weekly summary and trends

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 205 | Streaks | same | waterStreak. |
| 206 | Average and days logged | same | Insights sheet (Settings > Insights). |
| 207 | 7-day bar chart | same | Insights sheet, dashed goal line, tap a bar to open the day. |
| 208 | 5-week heat map | same | Insights sheet, four levels and legend. |
| 209 | Weekly note and "Copy last 7 days" | same | Insights sheet, copies to the clipboard (expo-clipboard). |
| 210 | Weight trend | missing | Weight trend (needs weight records, DB OK). |
| 211 | Sleep trend | same | Insights sheet, from sleep records, last 14 nights. |
| 212 | Stool trend | missing | Stool trend (needs stool entries, DB OK). |

### 19. Copy

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 213 | Day text format | same | formatDayForCopy from the Daily Log Next port. |
| 214 | Copy today / Last 3 days / Copy viewed day | different | Copy this day is on the past day page. Copy today and Last 3 days come with the Copy buttons switch (216) in the Settings step. |
| 215 | Clipboard fallback | not needed | Web fallback for browsers that cannot copy. The phone always has a clipboard. |
| 216 | Copy buttons switch | missing | Copy buttons switch. |

### 20. Settings and sub-pages

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 217 | Your name | same | Profile > Your name, 24 letters at most, placeholder Optional, saved when typing stops. Done in step 4 Settings. |
| 218 | Water goal | same | Stepper on the row, 500 to 6000 ml, 250 a tap, with the note. Done in step 4 Settings. |
| 219 | Categories | missing | Categories: rename, hide, delete, add (needs a categories store, DB OK). |
| 220 | Backup / export | same | Settings, Backup and restore: Export backup file opens the share sheet (save to Files or Drive, or send). |
| 221 | Import | same | Asks first, then adds only rows not on the phone, by id. Nothing is deleted or changed. |
| 222 | Backup sheet shows storage protection | not needed | Web only (browser storage protection). Parn keeps data in the phone database plus cloud sync. |
| 223 | AI settings modal | same | Settings, AI page (tile and AI helper row): on/off, personality, starter ideas, check-in cards, Check my AI access. |
| 224 | Theme | same | Forest, Volcano, Himalaya with light, dark, device. |
| 225 | Text size | same |  |
| 226 | Vibration (haptics) | same |  |
| 227 | Weather sky | missing | Weather sky (Open-Meteo is free; asks for location). |
| 228 | Update app | different | Replaced by the APK update prompt (section 29). |
| 229 | Redo setup (onboarding) | missing | Redo setup row. |
| 230 | Openers into settings sub-pages | different | Back must return to the right place. |

### 21. Onboarding

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 231 | Steps | different | Match Daily Log's steps. |
| 232 | Water goal from body | different | Use weight x 35 rule. |
| 233 | Finish | different | Save the same fields. |
| 234 | When it runs | different | Match when it runs and Skip all. |

### 22. Bottle tracking

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 235 | Start a bottle | same |  |
| 236 | Bottle plan | same | src/logic/bottle.ts. |
| 237 | Bottle entries | different | Add 15 min undo for bottle logs. |
| 238 | Finish sheet | same |  |
| 239 | Drop the bottle | different | Check drop needs a second tap. |
| 240 | Bottle in chat | missing | Bottle in chat. |
| 241 | Open bottle reminder | same | reminders/bottle.ts. |

### 23. Water plan v1 (`window.__wp`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 242 | Plan settings | missing | Water plan v1 settings (used when the dynamic plan is off). |
| 243 | Read meal times from the diary | missing | Read meal times from the diary. |
| 244 | Learn usual meal times | missing | Learn usual meal times. |
| 245 | Urine colour from text | missing | Urine colour from text. |
| 246 | Gut care | missing | Gut care. |
| 247 | Build the plan (pure) | missing | v1 plan builder. |
| 248 | Live plan | missing | v1 live plan. |
| 249 | Sip words | same | src/water/words.ts. |
| 250 | Forgetting zones | missing | Forgetting zones. |
| 251 | Water plan reminders | missing | v1 reminders. |
| 252 | "Why" text for each drink | same | src/plan/reason.ts. |
| 253 | Home water plan card | different | Parn has the v2 card only. |
| 254 | Home water timeline card | different | Parn has a v2 timeline only. |
| 255 | Plan sheet | different | Parn has a v2 plan view only. |
| 256 | Setup sheet | different | Parn has wake, sleep, goal, slot, stop rows. Add meals, workouts and busy blocks. |
| 257 | Save checks | different | Match checks and toasts. |
| 258 | Personalize with AI | missing | Personalize with AI. |
| 259 | Plan text for AI chat | different | Parn sends v2 text. Add v1 text. |

### 24. Forest, ghost race and crab pal (`window.__forest`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 260 | Day kinds | not needed | Your forest is v2. |
| 261 | Forest stats | not needed | Your forest is v2 (tree count and streaks shown in the forest). |
| 262 | Forest sheet | not needed | Your forest is v2. |
| 263 | Forest strip on Home | not needed | Your forest is v2. No Home strip, so no dead button. |
| 264 | Ghost race ("Best you") | same | "Best you" line on the tank: your best day of the last 30. src/water/tankText.ts. |
| 265 | Crab pal moods | same | Asleep, party, happy after a sip, sleepy when behind, ok. src/water/crab.ts. |
| 266 | Crab speech bubble on tap | same | Tap the crab: it hops and a bubble says how the day is going for 3.2 s. |
| 267 | Redraw | same | The crab redraws with the water and the time; the forest part is v2. |

### 25. History (calendar, search, best and worst)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 268 | 30-day edit limit | same |  |
| 269 | Done-to-do log | same | syncDoneLog. |
| 270 | Calendar | different | Same look, dots and legend. Months change with the arrows; swiping between months is not added because the History page scrolls up and down and a sideways swipe on the calendar fights it on a phone. |
| 271 | Selected day panel | same | Day title, entries with time and category, view-only note, Open day. |
| 272 | Search | same | Words, category picker, From and To dates, result count, Clear search. |
| 273 | Best and worst day | same | Score pills and the score rule text. |
| 274 | Old history list | same | Every day with entries, newest first, with water bar and entry count. |
| 275 | Hooks | different | Internal hooks. Nothing to show. |

### 26. Badges and weekly summary (`window.__rewards`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 276 | Three badges | same |  |
| 277 | Badge storage and merge | different | Check earliest date wins and comeback only goes up. |
| 278 | Badge celebration | missing | Badge toast and happy crab. |
| 279 | Badge list | not needed | Daily Log Next lists badges in Your forest, which is v2. Badges still show in the weekly summary. |
| 280 | Weekly summary card on Home | missing | Weekly card on Home on Sunday evening (logic exists). |
| 281 | Weekly summary sheet | same | This week / Last week, four numbers, best day, badges, Copy summary. |
| 282 | Weekly text for pasting into an AI | same | Copy summary ends with the line asking an AI to read the week. |
| 283 | Redraw | same |  |

### 27. PIN lock (`window.__lock`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 284 | 4-digit PIN stored safely | different | Parn hashes in secure storage. Keep (phone secure storage). |
| 285 | Lock screen shows before anything draws | same | Lock cover. |
| 286 | When it locks | same |  |
| 287 | Keypad | same |  |
| 288 | Wrong tries and waits | same |  |
| 289 | Settings > Lock | same |  |
| 290 | Forgot PIN | same |  |
| 291 | No WebCrypto while locked | not needed | Web only (browser encryption tool). Parn uses the phone's secure storage. |

### 28. Tree scene and header tray

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 292 | Tree photo header | missing | Tree header on History. |
| 293 | Press and hold the tree | missing | Press and hold the tree. |
| 294 | Header action tray | missing | Header action tray. |

### 29. Android app update prompt

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 295 | Install new APK prompt | missing | APK update prompt (from GitHub releases). |

### 30. Dynamic water plan v2 (wp2 engine, `window.__wp2`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 296 | Constants | same | Check constants match. |
| 297 | Check-in to goal % | same | The morning check-in's sleep face, urine colour, thirst and activity feed the plan's goal %, as in Daily Log Next. |
| 298 | Signals to next sip ml | same |  |
| 299 | Fair fill | same |  |
| 300 | Plan (pure function) | same |  |
| 301 | Day key helpers | same |  |

### 31. Dynamic water plan v2 UI (`window.__wp2ui`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 302 | On/off | missing | Dynamic water plan on/off switch. |
| 303 | Input from the diary | different | Add meal times as input. |
| 304 | Home plan card (in the tank) | same | Plan card under the tank: due pill, big ml, cup words, Log button, Your day bar, coming up, rule. |
| 305 | Body signals card | same | SignalsCard. |
| 306 | Signals from the phone widget | missing | Signals from the widget. |
| 307 | Old morning check-in (fallback) | not needed | Not wired in Daily Log Next either. |
| 308 | Settings: Dynamic water plan | different | Add the switch and breakfast, lunch, dinner rows. |
| 309 | wp2 reminders | same |  |
| 310 | Native summary | same | Widget snapshot. |

### 32. Check-ins (swipe cards, `window.__checkin`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 311 | Five check-in windows | same | checkinSlots.ts, same windows as Daily Log Next; each can be switched off. |
| 312 | Wake cards | same | Sleep face (left out when the welcome was answered), recovery battery, wake-ups, urine colour, thirst, activity, meal times, medicines. |
| 313 | Meal cards | same | Last meal (when not logged), meal time, how you feel. |
| 314 | Sleep cards | same | Dinner (when not logged), the day's face, to-dos for tomorrow. |
| 315 | Card deck UI | same | Stacked cards, swipe left to skip and right for next, one-tap cards go on by themselves, dots, Later, done card with sparkles. |
| 316 | Saving wake answers | same | Saved as real records: sleep, How I feel (urine), medicines, the check-in row and the profile's meal times. |
| 317 | Saving meal and sleep answers | same | Food with its portion, moved meal times, How I feel (signals, the day's face), to-dos for tomorrow. |
| 318 | Done card | same | Head with the first name, what was saved, the water line and when the next check-in comes. |
| 319 | When check-ins pop up by themselves | same | 2.6 s after opening, 0.9 s after coming back, every 5 minutes and right after the welcome; Later snoozes 45 minutes; not over the + sheet, Talk to AI or the lock. |
| 320 | Open by hand | same |  |
| 321 | Settings for check-ins | same | Switches for the morning, meal and evening check-ins. |

### 6e. Talk to AI: page v2 and v3 additions (`__aiV2`, `__aiV3`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 322 | Starter ideas | same | Switch on the AI page; off hides the idea chips on an empty chat. |
| 323 | Read replies aloud | missing | Read replies aloud (expo-speech). |
| 324 | AI page look | same | Full page, AI mark, accent bubbles, ring beside the AI's words. |
| 325 | AI settings extras | missing | AI settings extras. |
| 326 | Sparkles when the mascot turns happy | missing | Sparkles. |
| 327 | AI page header | different | Back, AI mark, title and a menu with Clear chat and AI settings. No Plan chip until Plans exist (row 128). |
| 328 | Greeting when empty | same | Time of day and your name, then What happened today?. |
| 329 | Words fade in | different | The whole answer fades in, not word by word. |
| 330 | Picture cards | same | Water glass and ring, meal bowl, pill, to-do tick, reminder clock. |
| 331 | Save water right away | different | Owner's choice (13 Dec 2026): a water card waits for Add like every other card, nothing saves by itself. |
| 332 | Chip icons | same |  |
| 333 | Tone forced to calm on load | not needed | Old bug (tone reset), not copied. |

### 5b. Water: bottle pace (`window.__bottlePace`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 334 | Open bottle counts for 8 h | same |  |
| 335 | Finish-by time | same |  |
| 336 | Steps | same |  |
| 337 | Bottle pace card under the bottle strip | same | BottleCard. |
| 338 | Bottle step alerts | same |  |
| 339 | Bottle steps on Home | missing | Bottle steps on Home. |

### 5c. Water: Track signal sheet (`window.__signal`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 340 | Open from the + sheet | same |  |
| 341 | Form | different | Parn's How I feel has 8 signals. Add urine swatches, mood, mind rows. |
| 342 | Save | different | Parn saves feel and body signal records. Keep the records; match the words. |
| 343 | Result screen | missing | Result screen with tips (logic exists in trackSignal). |

### 5d. Water: water walk (`window.__wt`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 344 | Water walk card | same | "Today's water walk" card under the bottle card. src/water/WaterWalk.tsx. |
| 345 | Ideal curve | same | Parn plans by sips, not hours, so the ideal is a straight ramp from wake to the last drinking time (docs/decisions.md). |
| 346 | Person state | same | Jogging ahead, walking steady, slowing down, out of breath, having a meal, goal reached; same 25 and 70 minute limits. |
| 347 | Status text | same | "180 ml behind · 500 of 2,500 ml · next sip 10:18". |
| 348 | Animation loop | different | Same scene, colours and walker. The walker bobs and leans by state; Daily Log Next also swings arms and legs frame by frame. Kept simpler (docs/decisions.md). |
| 349 | Full-day sheet "Today's water plan" | same | "Today's water plan" sheet: total and state pill, why, wake, each hour drunk or missed, next sip with Log, planned sips, meals, sleep, footer with Log. |

### 3b. Home hero and to-do cheer (`window.__hero`)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 350 | Home hero scene | missing | Same as Home hero scene. |
| 351 | To-do tick sparkle | missing | Same as to-do sparkle. |

### 33. Voice input (Talk to AI mic)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 352 | Mic button shows only when voice exists | missing | Voice input (needs expo-speech-recognition). |
| 353 | Native voice (Android) | missing |  |
| 354 | Voice adds to what is typed | missing |  |
| 355 | Tap again to stop | missing |  |
| 356 | Web voice | not needed | Web only (browser speech tool). Parn uses the phone's own voice typing. |
| 357 | Mic in the + sheet | missing |  |

### 34. Offline bar, vibration, share picture

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 358 | Offline bar | different | Match the text and "Back online" line. |
| 359 | Vibration wrapper and tap buzz | same |  |
| 360 | Share my day as a picture | missing | Share my day picture (needs react-native-view-shot and expo-sharing). |
| 361 | Picture streak rule | missing |  |
| 362 | Share or download the picture | missing |  |
| 363 | navigator.share in the Android app | not needed | Web only (browser share inside the old Android shell). Parn uses the phone's share sheet directly. |
| 364 | `window.__NATIVE` flag | not needed | Web only (flag telling the web page it runs inside the app). Parn is always the app. |

### 35. Notifications and push (service worker side)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 365 | Push shows a notification | not needed | Web push (browser shows the notification). Parn shows phone notifications itself. |
| 366 | Where a notification tap goes | different | Taps open Home only. Route taps to water, todo, reminders. |
| 367 | Notification click | not needed | Web only (browser notification tap). Parn opens the right screen from its own notifications. |
| 368 | Page listens for `go` messages | not needed | Web only (messages from the browser service worker). |

### 36. Service worker and offline

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 369 | Cache name and precache | not needed | Web only (offline cache for the website). Parn is installed, so it works offline already. |
| 370 | Instant update | not needed | Web only (website update). Parn updates as a new app version. |
| 371 | Network first, cache fallback | not needed | Web only (website caching rule). |
| 372 | Service worker registration and reload on update | not needed | Web only (website offline helper). |

### 37. PWA install, manifest and shortcuts

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 373 | Manifest | not needed | Web only (install file for the website). Parn has its own app details. |
| 374 | One window only | not needed | Web only (one browser window). The phone runs one app instance anyway. |
| 375 | Home-screen shortcuts | missing | Long-press app shortcuts: To-do, Talk to AI. |
| 376 | No custom install button | not needed | Web only (website install button). |
| 377 | Apple touch icon and favicon | not needed | Web only (browser icons). Parn has its own app icon. |


### 38. Android app (Capacitor shell, bridges, widgets, alarms) / 38a. Shell and config

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 378 | Capacitor shell loads the live site | not needed | The old Android app only showed the live website. Parn is a real phone app, so there is no website to load. |
| 379 | Build extras | different | Parn's own build. |
| 380 | MainActivity | different | Parn's own modules. |
| 381 | Deep link scheme | different | parn:// scheme. Keep. |
| 382 | Native level | not needed | The old app checked which app version could set phone alarms. Parn ships one build that always can, so there is nothing to check. |

### 38. Android app (Capacitor shell, bridges, widgets, alarms) / 38b. WidgetBridge (page <-> widgets)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 383 | Push summary to widgets | different | Check what the widget holds (to-dos, plan). |
| 384 | Water added from widgets comes into the app | different | Parn's widget logs the next sip. Add +250 and quick amounts. |
| 385 | Ask permissions on start | different | Parn asks during setup. Keep. |
| 386 | Block screenshots of an open snippet | not needed | Snippets is v2. |
| 387 | Plugin methods | not needed | These are the old bridge calls from the web page to the widgets. Parn talks to its widgets directly, so no bridge is needed. The widgets themselves are step 5. |

### 38. Android app (Capacitor shell, bridges, widgets, alarms) / 38c. WidgetUtil rules (Java)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 388 | Widget storage | different | Parn's own store. |
| 389 | Add water from a widget | same |  |
| 390 | New day before the app opens | different | Check widget new-day rules. |
| 391 | Java copy of the v1 live plan | not needed | Parn's widget uses the same JS plan. |
| 392 | 15-minute widget tick | different | Check widget refresh. |

### 38. Android app (Capacitor shell, bridges, widgets, alarms) / 38d. The seven widgets

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 393 | Water widget | different | Match the Water widget. |
| 394 | Quick widget | missing | Quick widget. |
| 395 | Timeline widget | missing | Timeline widget. |
| 396 | To-do widget | missing | To-do widget. |
| 397 | Snippets widget | not needed | Snippets is v2. |
| 398 | Next sip widget (wp2) | different | Parn's widget shows next sip. Match. |
| 399 | Body signals widget (wp2) | missing | Body signals widget. |
| 400 | Signals from the widget reach the app | missing |  |
| 401 | wp2 widget tick | different | Check. |

### 38. Android app (Capacitor shell, bridges, widgets, alarms) / 38e. Water plan alarms on the phone (wp2, level 4)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 402 | Page hands reminders to the phone | different | Parn schedules alarms its own way. Match the rules below. |
| 403 | Fresh plan keeps snoozes | different | Check. |
| 404 | Water already drunk skips the reminder | different | Check. |
| 405 | Only the newest due reminder rings | different | Check. |
| 406 | Snooze 15 min | different | Check snooze 15 min. |
| 407 | One exact alarm | different | Check. |
| 408 | Notification | different | Match channel and texts. |
| 409 | After restart or app update | different | Check after restart. |
| 410 | Constants equal on both sides | same | One code base, so the constants are shared. |
| 411 | Wp2Bridge methods | not needed | These are the old bridge calls from the web page to the water alarms. Parn sets its alarms directly, so no bridge is needed. The alarms themselves are step 5. |

### 40. Things that look like bugs in the old app (port them as-is, then decide)

| # | Feature | Parn now | What to do |
|---|---|---|---|
| 412 | Leaderboard deep link probably never opens | not needed | Old bug, not copied. |
| 413 | Two different `__remRedraw` assignments | not needed | Old web code problem (two redraw hooks). Parn redraws from its data, so there is no hook to set twice. |
| 414 | `REL_RE` used before it is defined | not needed | Old web code problem (word list used before it was made). Parn's code defines it first. |
| 415 | Proverb changes at 5 AM, day changes at 4 AM | not needed | Old bug, not copied: proverb changes at 4 AM like the day. |
| 416 | `escapeHtml` does not escape `'` | not needed | Old web code problem (text escaping). React Native shows text as plain text, so nothing needs escaping. |
| 417 | Next up time uses `nowMin` counted from 4 AM | not needed | Old bug, not copied. |
| 418 | Ghost race line is always hidden | not needed | Old bug, not copied. |
| 419 | AI tone always resets to Calm on load | not needed | Old bug, not copied. |
| 420 | Morning card wake 00:00 becomes 06:30 | not needed | Old bug, not copied. |
| 421 | `__remAdd` matches by substring both ways | not needed | Old bug, not copied: match whole names only. |
| 422 | Stale water-plan AI error | not needed | Old bug, not copied. |
| 423 | Snippet badge count computed twice | not needed | v2 (snippets). |
| 424 | Weekly card average divides by days since first log | not needed | Old bug, not copied: divide by days in the week. |
| 425 | Bottle pace fallback bed time is fixed 22:00 | not needed | Old bug, not copied: use the profile bed time. |
| 426 | Share picture "day streak" ternary has the same text in both branches | not needed | Old bug, not copied. |
| 427 | Missing test file | not needed | Points to a missing test in the old app. Parn has its own tests for the same rules. |

### 41. Daily Log Next PR 25: medicines and habits (added 14 Dec 2026)

| # | Item | Status | Notes |
|---|------|--------|-------|
| 428 | Medicines list (name, dose, times, days, stock, running low at) | same | Settings, Tracking, Medicines. Up to 6 times, same checks and limits (name 40, dose 40). |
| 429 | Medicine taken tick on Home with stock going down | same | One dose log per medicine, day and time, so two phones end up with one row. Untick puts the stock back. |
| 430 | Running low line and toast | same | Home card line and a toast after a tick. |
| 431 | Medicine dose alerts at their times | same | Today and tomorrow, skipped when ticked, with the person's reminders (call-like or normal). |
| 432 | Habits list (name, icon, days), up to 12 | same | Settings, Tracking, Habits. Same 12 icons, name 30, no two with the same name. |
| 433 | Habit tick on Home, one per day | same | Phone and server both allow one live tick per habit a day. |
| 434 | Gentle streak with one free day a week (snowflake) | same | freezeStreak ported with its tests. |
| 435 | Habits and medicines in Settings, Tracking group | same | Rows show the count. Caffeine cutoff comes with its own pull request. |
| 436 | Settings tiles: Insights, Friends, Updates, Theme, AI, Backup | different | Insights, Updates, Theme, AI and Backup are in. Friends is v2 and comes with its page. |

### 42. Daily Log Next AI settings page (added 14 Dec 2026)

| # | Item | Status | Notes |
|---|------|--------|-------|
| 437 | AI on/off switch on the AI page | same | Parn's switch is this phone's consent to send words to the AI, not an approval request. |
| 438 | Personality: Calm, Coach, Short | same | Adds one tone line at the end of the prompt. It never changes what the AI may do. Kept after reload. |
| 439 | Starter ideas switch | same | Off hides the idea chips on an empty chat. |
| 440 | Read replies aloud | missing | Needs a speech package (expo-speech). Comes with its own pull request. |
| 441 | Save water right away | not needed | Parn's rule is that the AI never saves without your tap. |
| 442 | Check-in card switches on the AI page | same | Moved from the App group, as in Daily Log Next. |
| 443 | Check my AI access | same | Shows sign-in, AI on or off, then one tiny real call with how long it took, or why it failed. |

### 43. Daily Log Next backup and restore page (added 14 Dec 2026)

| # | Item | Status | Notes |
|---|------|--------|-------|
| 444 | Backup tile and "Backup and restore" row in a Data group | same | Data group sits between App and This phone, as in Daily Log Next. |
| 445 | Weekly backups on this phone, newest 4, Restore and "Back up now" | different | Kept in the app's own folder, not Downloads, so no storage permission is asked. They go away if the app is removed; the account keeps everything too. |
| 446 | Backup holds settings, to-dos and reminders too | same | Logs, to-dos, reminders, medicines, habits and check-ins. Goal and times (profile) stay as they are on import. |
| 447 | Import from another account | not needed | Refused with a plain message, so one person's rows never land in another account. |
