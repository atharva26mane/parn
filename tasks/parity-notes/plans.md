# Lane "plans" decisions (To-dos, Plans, Reminders list, Scheduled reminders)

- 22 Dec: Every-day to-dos have no pattern table in Parn (no database change). The rows that share `todos.daily_id` are the pattern; the newest row gives its words and time. Today's copy is made on Home load and when the To-do sheet opens, with an id hashed from (user, daily_id, day) so two phones make one row, not two.
- 22 Dec: An undone every-day copy from an earlier day is soft-deleted (synced), as Daily Log Next removes it. Done copies stay.
- 22 Dec: Moving an every-day to-do to another "When", or deleting it in the sheet, clears `daily_id` on its other copies so it stops coming back (Daily Log Next drops the pattern). Undo of the delete puts that row back.
- 22 Dec: A today's copy deleted from Home stays deleted for today; the pattern comes back tomorrow if an older copy is still there (Daily Log Next keeps the pattern on a Home swipe delete).
- 22 Dec: The To-do sheet reads its own list (all open to-dos and those done in the last 14 days) instead of Home's today list, so Tomorrow, This week and Later show.
- 22 Dec: The sheet no longer shows a "Done: X" toast with Undo on a tick (Daily Log Next shows none; ticking again undoes it). Delete keeps its 5-second Undo (rule 5).
- 22 Dec: The cheer's buzz pattern [12, 60, 18] is a success haptic in Parn (a vibration pattern needs the VIBRATE permission path, which this lane may not add).
- 22 Dec: The cheer pill shows at the top of what is in view inside the sheet (a sheet is a modal, so nothing can draw over the whole screen above it). Its colours are Daily Log Next's fixed #111 and #fff.
- 22 Dec: Sparkles live in src/home/CheerPill.tsx for now; when the motion lane's kit Glimmer lands they can switch to it.
- 22 Dec: Swipe on to-do rows stays (Parn extra); swipe right opens the row's move chips instead of a bottom edit form.
- 22 Dec: Plans header: the list keeps the kit sheet title with its close X; a plan's page draws "Plan", Back and the close X itself (the kit sheet has no Back slot).
- 22 Dec: Reminders Phone setup shows Notifications, Full screen alerts and Run in the background. Not "Alarms and reminders" (Parn uses inexact alarms on purpose), not Microphone, and not "Test the silent buzz" (no test-buzz function in Parn's native module yet).
- 22 Dec: Reminders "AI" tag (R-3) not built: reminders have no source column, and adding one is a database change.
- 22 Dec: The water plan row's value is "Every N min" (the plan's slot length) when water reminders are on, else "On, no reminders".
- 22 Dec: Opened from + to add a reminder, the add form group comes first (RemindersSheet `addFirst`); Daily Log Next scrolls to it and focuses the box. AppTabs still has to pass the prop.
