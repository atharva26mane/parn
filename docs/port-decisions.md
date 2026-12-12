# Decisions made during the Daily Log port

These add to `docs/decisions.md`. Where the two disagree, `docs/decisions.md` wins unless the owner says otherwise.

- **Built on main.** Design v2 (`fix/ui-match-refs`) is kept as a backup and never changed. Its data layer (tables, sync, migrations 0003 to 0009) was copied onto main as is; the owner confirmed all 7 server changes already exist in the Parn Supabase project.
- **No new server changes.** To-do times and daily repeats are stored in two phone-only columns (`todos.time`, `todos.daily_id`) and are never sent to the server. A server change to sync them is suggested in `PORT-PLAN.md`.
- **To-do text is capped at 120 characters**, the server limit (Daily Log allows 140).
- **"Next month" fix.** Daily Log read "next month" as next Monday. Parn checks month words before weekdays.
- **Water plan.** Parn keeps its own rule that missed water is not pushed into later sips. From Daily Log it takes: the morning check-in changes today's goal (within 20%), body signals change the next sip for 3 hours, meal-time sips are capped at 150 ml, heavy sweat also adds to the sip after next, and drinking a lot in the last hour slows the next sip.
- **PIN lock.** A 4-digit PIN stored only as a salted SHA-256 hash repeated 2,000 times, in the phone's secure storage. Daily Log uses 150,000 rounds in the browser; on the phone each round is a native call, so 2,000 keeps unlocking quick. The real protection for a 4-digit PIN is the wait after wrong tries: every 5 wrong tries starts a wait of 30 seconds that doubles up to 1 hour and survives a restart. No fingerprint.
- **Morning welcome** shows once a day after 4 AM, until noon or 4 hours after the usual wake time, whichever is later. The same warm line stays all day and no line repeats within 30 days.
- **Parn's AI function** lets any signed-in Parn user use AI (Daily Log needs admin approval), has no config table (the model list is in code) and no browser origin list (Parn is a phone app). Limits match Daily Log: 40,000-byte requests, 32,000-byte answers, one retry when busy, 30 calls a minute per person.
- **CI** runs the checks on every pull request into main and uploads an installable APK named `parn-debug-<branch>`. It is the release build (JS bundled in) signed with the standard debug key, so Google sign-in keeps working.
- **Look.** Three colour themes from Daily Log (Forest, Volcano, Himalaya), each in light and dark, plus high contrast. Neutral greys carry most screens (the Cal AI and Lifesum look); the theme colour is the accent. A test checks every text colour against WCAG (4.5:1 for text, 7:1 in high contrast). Fonts: Bricolage Grotesque for headings and numbers, Instrument Sans for text; Hindi and Marathi use the phone's font because these two have no Devanagari letters.
- **Icons** are Phosphor (MIT). `scripts/make-icons.mjs` copies only the outlines Parn uses into the app, so the app does not carry all of Phosphor. Add a name there and run it to get a new icon.
- **Motion.** Every press shrinks a little and vibrates (Settings, Look, Vibration turns the buzz off). The phone's Reduce Motion setting makes every animation jump straight to its end. `MotionProvider` is ready for battery saver at the widgets step.
- **Kit rules are tested.** `src/components/kit/rules.test.ts` fails if a kit part has a raw colour or a spacing number outside 4/8/12/16/20/24/32/40/48. A card inside a card draws flat and warns.
- **Tests use a small stand-in for Reanimated** (`jest.setup.js`), because Reanimated 4's own test mock needs native parts that are not present in tests.
- **Design gallery:** Settings, About, tap Version 5 times. It shows every kit part and can switch theme and light or dark on the spot.
