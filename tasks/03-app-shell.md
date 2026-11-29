# Task: App shell

**Tool:** Codex   **Branch:** feat/app-shell   **Phase:** 2

## Goal (one sentence)
Give Parn its frame: bottom tabs with a centre "+" button, colour themes, a Settings page with search, and a language switch that works without restarting.

## Read first
- AGENTS.md, CLAUDE.md, docs/decisions.md
- Relevant section of docs/requirements.md: 10 (home), 13 (settings), 15 (languages)
- Use the design-mobile-apps and ui-ux-pro-max skills for layout, colour and touch sizes, if they are installed.

## Build exactly this
1. Navigation: bottom tabs **Home, History, Settings**, with a round **"+"** button in the middle. Use @react-navigation (native and bottom-tabs). This is the only new dependency group allowed, because tabs need it.
2. The "+" button opens an empty bottom sheet titled "Add" with a placeholder line. Real water logging comes in a later task. Do not build fake content.
3. Home tab: keep what the screen shows today (greeting, debug counters, sign out), moved into the Home tab. History tab: an empty state with one clear line of text and nothing that looks like a text box.
4. Themes in `src/theme/`: colour tokens, spacing, corner radius and text sizes in one place. No colour or size written directly inside screens.
   - Light: calm nature colours, a soft cream background with greens, and one accent colour.
   - Dark: deep green-grey background. All text must be readable. Fix the black text on a dark background that the app has now.
   - High contrast: a separate option that works in both light and dark.
   - Theme setting: Follow phone, Light, Dark. Saved on the phone.
5. Text size: respect the phone's font size, plus an in-app larger-text setting with three steps (Normal, Large, Extra large). Saved on the phone.
6. Settings screen: grouped into sections with a search bar at the top. Sections: Language, Look (theme, high contrast, text size), Account (sign out), About. Each item has a one-line explanation. Icons only on the important items, not every row. Search filters items as you type.
7. Language: move the picker into Settings. Switching English, Hindi or Marathi changes every screen at once without a restart, and is saved.
8. A small sync status dot in the header of the Home tab. It uses the "waiting to sync" count and last sync from the sync layer: green when nothing is waiting, amber when logs are waiting, grey when offline. A tap shows the count and last sync time in a short message. Do not use colour alone: also show a short text label in that message.
9. Settings values are stored in the existing `settings` table from the data layer. Do not create a new storage method.

## Files to create or change
- `src/theme/`, `src/navigation/`, `src/screens/` (Home, History, Settings), `src/components/` (tab bar, add sheet, sync dot, setting row, search bar)
- Translation files for en, hi, mr
- Update README.md if run steps change

## Do NOT
- Touch other features or add new dependencies without saying why.
- Touch the database, sync or sign-in logic.
- Build anything listed under "Not in Version 1".
- Build water logging, plan, reminders, food, check-in or the nature scene.

## Edge cases to handle
- Offline / no internet
- Large font size and the largest in-app text step: no cut-off text, no overlapping buttons
- Long Hindi/Marathi text in tabs, settings rows and the sheet
- Phone with gesture navigation or 3-button navigation: the tab bar must not sit under the system bar
- Dark mode and high contrast: check every screen
- Tap targets at least 44 dp, with a text label on each control for screen readers

## Done when (checks I will run)
- [ ] typecheck, lint and tests pass
- [ ] Works on Samsung S23 (Android 16/17) and an Android 12 device or emulator
- [ ] All new text exists in en, hi, mr
- [ ] I can switch tabs, and the "+" opens and closes the sheet
- [ ] Switching language changes all text immediately, and it stays after restarting the app
- [ ] Light, Dark and High contrast all look readable. No unreadable text anywhere.
- [ ] The text size setting makes everything bigger without breaking the layout
- [ ] Settings search finds items in all three languages

## Report back (short)
What changed, what you ran, anything unsure. List any new dependency and why.
