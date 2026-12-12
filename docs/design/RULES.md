# Design rules

These are Daily Log's design rules (`design/RULES.md` on its `ui/design-system` branch), so both apps look and feel the same.
If a design needs to break one, change the rule in Daily Log first (with the owner's OK), then here.

1. **No card inside a card.** One surface level. Group things inside a card with spacing or a `<Divider />`. A `<Card>` inside a `<Card>` draws flat and warns.
2. **One main action per screen.** Only one `variant="primary"` button visible at a time. Everything else is secondary, outline or ghost.
3. **Spacing only from the scale:** 4, 8, 12, 16, 20, 24, 32, 40, 48.
4. **Normal sentence capitals** for all headings and buttons ("Good morning", not "GOOD MORNING").
5. **Rounded everywhere.** Radius comes from `radius` in `src/theme/tokens.ts` only.
6. **Animation with purpose.** Every user action (tap, log, tick, open sheet, change tab, swipe) gets a short animation and a vibration (`haptic.tap`, `tick`, `success`, `warn`). Nothing moves on its own just for decoration. With reduced motion or battery saver: fade only, no movement.
7. **No emojis in the UI.** Icons come from Daily Log's icon set (`<Glyph name="drop" />`).
8. **Everything themes.** No raw colours inside components. Only `theme.colors.<role>`.
9. **Text never cut off** with "..." on main labels. Wrap or shorten the copy instead.
10. **Tap targets** at least 44 by 44.

## Checklist before a screen is done

- Only theme colours; no raw colours.
- Spacing, radius, type size and shadow all come from tokens.
- One primary button.
- No nested cards.
- Every tappable thing is 44 by 44 or larger, has a pressed state and a vibration.
- Looks right in Forest, Volcano and Himalaya, light and dark, on a 390 wide screen (Samsung S23 is 360 to 412).
- With reduced motion on, nothing moves (fades are fine).
- No emojis, no "..." on main labels, sentence case everywhere.

`src/components/kit/rules.test.ts` checks rules 3, 5, 7, 8 and 9 on the kit's source. `src/theme/dailyLog.test.ts` checks every token against Daily Log's.
