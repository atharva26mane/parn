# Design rules

These are Daily Log Next's design rules (`src/design/RULES.md` in atharva26mane/daily-log-react), written for React Native, so both apps look and feel the same.
Every screen and every later task follows them. If a design needs to break one, change the rule in Daily Log first (with the owner's OK), then here, never only in the screen.

1. **No card inside a card.** One surface level. Group things inside a card with spacing or a `<Divider />`. A `<Card>` inside a `<Card>` draws flat and warns.
2. **One main action per screen.** Only one `variant="primary"` button visible at a time. Everything else is secondary, outline or ghost.
3. **Spacing only from the scale:** 4, 8, 12, 16, 20, 24, 32, 40, 48. No random values.
4. **Normal sentence capitals** for all headings and buttons ("Good morning", not "good morning." and not "GOOD MORNING").
5. **Rounded everywhere.** Radius comes from `radius` in `src/theme/tokens.ts` only.
6. **Animation with purpose.** Every user action (tap, log, tick, open sheet, change tab, swipe) gets a short animation and a vibration (`haptic.tap`, `tick`, `success`, `warn`). Nothing moves on its own just for decoration. With reduced motion or battery saver: fade only, no movement.
7. **No emojis in the UI.** Icons come from Daily Log's icon set (Phosphor, `<Glyph name="drop" />`). Faces and illustrations are custom SVG (react-native-svg).
8. **Everything themes.** No raw colours inside components. Only `theme.colors.<role>`.
9. **Text never cut off** with "..." on main labels. Wrap or shorten the copy instead.
10. **Tap targets** at least 44 by 44.

## How to use the kit

- Tokens: `src/theme/tokens.ts` and `src/theme/palettes.ts`, built into the theme by `src/theme/core.tsx`. The values match `docs/design/daily-log-tokens.css` (Daily Log Next's kit tokens), and a test checks them.
- Components: `src/components/kit/`, one file each, imported from `src/components/kit`. They match Daily Log Next's `src/components/kit` part for part (same names where React Native allows: `Alert` is its `AlertCard`, `RowCard` its `ListRowCard`).
- Icons: `<Glyph name="drop" />`, with `weight="fill"` for the active or selected look.
- Vibration: `haptic.tap`, `tick`, `success`, `warn` from `src/lib/haptics.ts`. Settings, Vibration turns them all off. Kit parts already call them.
- See every part in every theme and mode: Settings, About, tap the version 5 times to open the Gallery.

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
