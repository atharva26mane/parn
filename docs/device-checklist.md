# Phone checklist

Check these on the Samsung S23 (Android 14) with the latest `parn-debug-*` APK. Tick each line, and write down anything that looks wrong with a screenshot.
Version 1 is ready when the core loop (sign in → first log → plan → reminder → widget → history) has no crashes and no data loss (docs/decisions.md).

## Start
- [ ] Install the APK over the old one. Your logs are still there.
- [ ] Sign in with Google. Sign out and in again: nothing is lost.
- [ ] First-time setup: name, wake and bed time, water goal, first log. Back works on each step.
- [ ] Morning: the check-in opens on its own with the sleep face. "Not today" closes it and it does not come back that day.

## Home and adding
- [ ] Home shows the greeting, the week strip, Next up, the water card and the day's list.
- [ ] The round + opens Add. Every kind (water, food, medicine, activity, sleep, How I feel, note, to-do, reminder) saves and shows on Home.
- [ ] Every save shows a 5-second undo, and undo really removes it.
- [ ] Every tap has a small animation and a buzz. With Vibration off in Settings there is no buzz.
- [ ] Battery saver on: animations stop moving, everything still works.

## Water
- [ ] Open water: drag to pour, the quick amounts and the day's plan all log the right ml.
- [ ] Bottle: set the size, Start, tap Done at a step, change Finish by, then Finish. The logs appear spread over the time. Undo works.
- [ ] With a bottle open and the screen off, a bottle step reminder arrives.

## Reminders
- [ ] Water reminders arrive at the planned sips. Done logs the sip; Snooze brings it back in 15 minutes.
- [ ] Turn on Settings > Reminders > Vibrate on silent. Put the phone on silent, tap Send test reminder, lock the phone: it vibrates.
- [ ] Same with Do not disturb on: no vibration.
- [ ] A reminder you add with + (once and daily) arrives on time.
- [ ] Restart the phone and open Parn once: reminders still come.

## Call-like alerts (Samsung S23, Android 16 or 17)
- [ ] First open after the update: Parn asks once to let alerts fill the screen. Tap Open settings and turn on "Allow full screen notifications" for Parn. If you skipped it: Settings > Apps > Parn > Notifications > Allow full screen notifications (or Settings > Notifications > Advanced settings > Full screen notifications > Parn).
- [ ] Settings > Alerts: water sips Normal, bottle steps, reminders and to-dos Call-like. Every existing reminder shows "As set above (Call-like)".
- [ ] Tap Send test reminder in Settings, lock the phone: after about 5 seconds the alert fills the lock screen, vibrates with no sound, and has big Done and Snooze buttons.
- [ ] Leave it: it stops after 2 minutes and stays as a quiet notification. Try 30 seconds and Until tapped in Settings > Alerts.
- [ ] With the phone unlocked and in use, it comes as a heads-up notification with the same buttons and keeps vibrating.
- [ ] Do not disturb on: it comes as a quiet notification, no vibration, no full screen.
- [ ] Silent mode on: it still vibrates.
- [ ] Start a bottle and let a step come due with the app closed: the call-like alert shows "Drink to mark N". Drank it logs that step; open the app and the step is ticked. Snooze brings it back in 10 minutes.
- [ ] A to-do with a time: the alert comes at that time. Done ticks the to-do.
- [ ] Set one reminder to Normal in Settings > Alerts > Your reminders: it comes as a plain notification; the others stay call-like.
- [ ] Turn off full screen notifications for Parn: Settings > Alerts shows "Full-screen alerts are off" with Open settings; alerts come as heads-up notifications.
- [ ] Restart the phone and do not open Parn: call-like alerts still come.

## Widget
- [ ] Add the small, medium and large widgets. They show today's water in your theme, light and dark.
- [ ] Log next sip opens Parn, logs the sip and shows the undo. The widget updates.
- [ ] Change the theme in Settings: the widget follows.

## History
- [ ] The calendar dots, the chosen day's list and the week summary match what you logged.
- [ ] Change and delete a past log (within 30 days). Older days are view only.
- [ ] Search by words and by kind finds the right logs.

## Settings
- [ ] Theme (3 colours, light, dark, system), Language (English, Hindi, Marathi), Text size and High contrast all change the app at once. No text is cut off at the largest size.
- [ ] PIN lock: set it, leave the app for over a minute, come back: it asks. 5 wrong tries starts a wait. Change PIN and turning it off ask for the old PIN.
- [ ] Delete account: needs the 4-digit code; offline it says so and deletes nothing.

## AI chat
- [ ] Asking the chat to log or change something shows the change first and only does it after Apply.
- [ ] With AI help off, the rule-based mode still understands simple logs like "2 glasses of water".

## Everywhere
- [ ] No emojis, sentence case, every tap target is easy to hit.
- [ ] TalkBack reads every button with a clear name.
- [ ] Airplane mode: everything still logs; it syncs when you are back online.
- [ ] "Not medical advice" shows on Water and at the bottom of Settings.
