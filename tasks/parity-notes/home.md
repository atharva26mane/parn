# Home lane parity notes (wave 2)

- 22 Dec: Hero scene motion is drawn as still SvgXml layers with the moving parts (react-native-svg + Reanimated) between them, so mist stays behind the front trees and stars behind the moon, as in DLN. `heroScene()` still returns the same string byte for byte (tested).
- 22 Dec: With motion off (reduced motion or battery saver) the hero shows DLN's plain picture (animation: none), and its clock pauses while Home is not the open tab or the app is in the background.
- 22 Dec: CSS keyframe segments are eased per segment with the CSS curves (ease-in-out, ease-out) by a small bezier solver, not Reanimated easings, so the timing matches the browser.
- 22 Dec: Home's page rise animates each card in place on every visit (no remount via `key`), so cards that load data (weekly review, friends, shore) keep their state.
- 22 Dec: The bell wobble turns only the bell icon, not the round button (DLN `.hx-bell.ring svg`).
- 22 Dec: "Hide for today" is the warning card's x, labelled "Hide for today" (DLN dismissLabel). Small change in kit `Alert`: an optional `closeLabel` prop.
- 22 Dec: Fix with one problem runs that problem's phone fix (`runFix` from reminders/health), with more it opens Settings → Alerts, as DLN.
- 22 Dec: Today strip sleep falls back to today's sleep lines (DLN sleepHours via the ported dln/insights/trends) when the morning answer is missing.
- 22 Dec: Next up writes times 12-hour lower case ("11:30 am, in 30 min"), as DLN and as Today's to-dos already do in Parn (audit N3: picked todoClock).
- 22 Dec: A bottle step during catch-up says "Drink 250 ml by 3:00 pm" (DLN: catch-up steps have no mark). Parn's catch-up steps keep marks internally; Home treats a step after a re-plan (`re.kept`) as catch-up.
- 22 Dec: The offline bar lives on Home only for now (`src/home/OfflineBar.tsx`); the Water lane can reuse it.
- 22 Dec: Not done here (files of other lanes): H6 to-dos "done today" needs done_at (todayTodos.ts), H11 shore placement and play button (src/shore), F1 Friends card, the to-do sheet and cheer pill.
