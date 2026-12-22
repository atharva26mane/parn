# Parity notes: lane "more" (More, Friends, Share, Forest, Lock, Sign-in)

- 22 Dec: More tiles follow Daily Log Next's order (Insights, Plans, Your forest, Friends, Reminders, Medicines, Habits, Weight); Snippets left out. Friends tile uses the user icon.
- 22 Dec: Share today now sits above Invite a friend. Invite keeps Parn's sub line ("Make a group and share its code") because it opens Friends on Groups (decision), but takes Daily Log Next's heart icon and mood colour.
- 22 Dec: Medicines, Habits and Weight open their sheets over More (new more/WeightSheet.tsx wraps track/WeightForm). MoreScreen's onOpenTrack and onOpenWeight props are now unused and optional, so navigation/AppTabs.tsx needed no change.
- 22 Dec: More page enter (fade plus 8 px rise, 220 ms ease-out) replays on each tab focus. With reduced motion or battery saver it stands still (no fade either), per the lane rule.
- 22 Dec: Home Friends card is now Daily Log Next's slim line ("451 points this week · 3rd"). English uses "3rd"; Hindi and Marathi say "स्थान 3" / "क्रमांक 3" instead of an English ordinal. The old friends.card.* strings were replaced.
- 22 Dec: Friends sheet title is "Leaderboard" with the week line first. The empty-groups "Your own league" card uses the star icon because Parn's icon set has no trophy (adding one is a kit change outside this lane).
- 22 Dec: Leaderboard motion copied from Daily Log Next: rows fade and rise 8 px (320 ms, 35 ms apart), a skeleton shimmer while loading (1.2 s loop, also replaces the bare "…"), podium bars grow (520 ms, 0/80/160 ms delays) and my points count up (700 ms). All still with reduced motion or battery saver. Kept in social/boardMotion.tsx, not theme/motion.ts (another lane owns it).
- 22 Dec: Lock: the wrong-PIN shake is Daily Log Next's r4-shake (-8, 8, -8, 8, 0 over 380 ms, ease-out per step) on the dots only, as before; Daily Log Next shakes the whole box. Titles for turning the lock off and typing the new PIN again now match.
