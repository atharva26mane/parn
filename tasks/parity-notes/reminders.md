# Parity notes: reminders lane (notification JS side)

- 22 Dec: Water sips and bottle steps moved to a new high-importance channel `water-plan-v2` (pops up like DLN's "Water plan"); Android can't raise an old channel's importance, so the old `water-plan` channel is deleted once. A water or bottle snooze that was set on the old channel just before the update may not show.
- 22 Dec: Own reminders, medicines and to-dos have their own high-importance channel `parn-reminders-v1`, "Reminders and to-dos", as DLN. The silent "Quiet for today" channel stays as it was (importance DEFAULT, DLN uses LOW); changing it would need a new id too.
- 22 Dec: Channels are now made on every resync even with water reminders off, because reminders and to-dos use them too.
- 22 Dec: Sip alert words follow DLN: "Water: 250 ml", body "A glass." plus "Meal hour: sips only." in a meal slot, plus the plan's reason on today's first alert. Parn's reason is the urine line, else the morning check-in goal line; DLN's body-signal line ("Lips are dry, so +50 ml…") is not added (Parn has no such sentence yet).
- 22 Dec: Water buttons are "Drank it" and "Snooze 10 min" (was Done / 15 min), on normal and call-like alerts.
- 22 Dec: Bottle words: title "Your water bottle"; a catch-up step says "Drink 150 ml". Parn's extra "Last step:" wording was dropped to match DLN.
- 22 Dec: Bottle "Finished it? Tap to log it." nudge, 3 h after the start, is always a plain notification (DLN follows the bottle style); a call-like screen with Done/Snooze would have nothing to log.
- 22 Dec: Snooze rules: a snooze within 5 min of the next planned alert of the same kind is dropped (water and bottle; reminders and to-dos have no next time that close). A sip or bottle snooze is dropped when water was logged after its first alert, and when it is over an hour late. Parn has no ring-time engine (expo-notifications), so these run at snooze time and at each resync, not at ring time.
- 22 Dec: Notification buttons that log water or tick a to-do now also redraw the home screen widgets (at most 15 s).
- 22 Dec: Notification permission is asked on each app open while Android still shows the question (DLN asks every open); after "Don't allow", the blocked card in Reminders stays the way to fix it.
- 22 Dec: Own reminder alerts: title is the label, body "Your reminder for 9:00 am" (Parn's clock format, not DLN's 09:00) or the meal reason. Medicines: title the name, body "1 tab, your dose for 9:00 am." (+ "Running low: 3 left."). Normal-style ones get Done and Snooze 10 min (category `parn-custom`).
- 22 Dec: A snooze of a reminder or medicine that was deleted, switched off or changed is dropped (each alert carries the reminder id and a short "how it is set" string).
- 22 Dec: Medicine alerts are set 7 days ahead (DLN rolls them on the phone; Parn has no native roll), so they keep coming without opening the app.
- 22 Dec: To-do morning (wake + 45 min) and 18:30 nudges, and tomorrow's morning nudge, as DLN; the body says "Open Parn". They are plain notifications with no buttons.
- 22 Dec: DLN's every-day to-do alert from the saved pattern (gap 10) is skipped: Parn has no every-day to-do patterns, so there is nothing to set.
- 22 Dec: Defaults now match DLN for people who never changed them: water sips call-like, and "Vibrate on silent" on. Both switches stay.
