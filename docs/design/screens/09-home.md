# Screen 09 — Home

Winner style: ZERO (single hero + one big action) + NUMO (to-do rows) + CAL AI (tab bar with centre +) + LOVI (greeting).
Refs: refs/09-home-zero-1.png, 09-home-numo-todos-1.png, 09-home-calai-tabbar-01.png, 09-home-lovi-greeting-1.png

Why: Zero shows ONE big ring/number with ONE button, which is what we need for the BIG next sip. Numo's simple checklist rows suit our top 3 to-dos. Bevel and Cal AI stack many cards, which is the cluttered feel we are avoiding.

## Layout, top to bottom
1. Greeting row: "Good afternoon, Badshah" + small weather chip (right). Small profile avatar not needed (it is in You tab).
2. HERO (takes ~45% of screen): large ring = today's water progress (e.g. 1.2 / 2.8 L), animated fill. Inside the ring: next sip amount in BIG text ("200 ml") and under it "at 3:30 pm · in 25 min".
3. One pill button under the ring: "Drank it" (logs the planned sip). Small secondary text link "Add different amount" opens quick-add sheet.
4. Section "Today" — max 3 to-do rows (checkbox, title, time). "See all" goes to Plan tab.
5. Tab bar + floating AI button.

## Not on Home (moved)
Body signals, food logs, meal logs, history, plan details -> + menu, Plan tab, History tab.
Moments (wake-up, meal, mood, night) appear as a bottom sheet over Home, then disappear.

## States
- Before wake-up check-in: hero shows "Good morning — start your day" with Begin button instead of sip.
- All sips done: ring full, green, "Goal done" message + confetti once.
- Offline: small grey "Offline" chip near greeting; everything still works.
## Interactions to add later (motion pass)
Ring fill animation on log; number count-up; light haptic on "Drank it".
