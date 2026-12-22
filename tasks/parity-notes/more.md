# Parity notes: lane "more" (More, Friends, Share, Forest, Lock, Sign-in)

- 22 Dec: More tiles follow Daily Log Next's order (Insights, Plans, Your forest, Friends, Reminders, Medicines, Habits, Weight); Snippets left out. Friends tile uses the user icon.
- 22 Dec: Share today now sits above Invite a friend. Invite keeps Parn's sub line ("Make a group and share its code") because it opens Friends on Groups (decision), but takes Daily Log Next's heart icon and mood colour.
- 22 Dec: Medicines, Habits and Weight open their sheets over More (new more/WeightSheet.tsx wraps track/WeightForm). MoreScreen's onOpenTrack and onOpenWeight props are now unused and optional, so navigation/AppTabs.tsx needed no change.
- 22 Dec: More page enter (fade plus 8 px rise, 220 ms ease-out) replays on each tab focus. With reduced motion or battery saver it stands still (no fade either), per the lane rule.
