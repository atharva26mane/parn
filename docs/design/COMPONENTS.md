# Daily Log — Components, Icons, Motion, Toasts (custom, no stock UI kit)
Live reference page: "Daily Log Design Kit" artifact. Rule for agents: build each component ONCE in /components and reuse everywhere. No screen styles its own buttons, chips, toasts or icons. Do not use a ready-made UI library look (no Material/iOS default widgets visible).

## Icons
Custom SVG set, 24x24 grid, 2 px stroke, round caps and joins, no fills, colour = currentColor (text dark, active tab blue). Stored as react-native-svg components in /icons. Current 27: Home Plan History You Plus Water Food Body Activity Todo Reminder AI Mic Camera Close Back Settings Calendar Moon Sun Send Edit Trash Check Info Streak. Paths are in the Design Kit page source. New icons must copy this style. Later: drawn weather icons and a droplet mascot as illustrations (separate task).

## Components (names)
Button (primary, dark, secondary, text, danger, disabled; pill, 52 high; press scales to 97%) · Chip (selectable) · Toggle (spring knob) · TextField (blue focus ring) · Slider · FacesRow (5 faces, selected scales 135%) · TodoRow (animated check) · Card · HeroRing (ring + big number) · NextSipCard · BottomSheet (28 radius, grab handle, drag to close) · Toast · TabBar + PlusButton · AiFab · ProgressBar (setup) · EmptyState.
States for each: default, pressed, disabled, loading (button shows small spinner), error (field red border + one-line message).

## Toasts
Bottom, above tab bar, dark #101828, 16 radius, coloured round icon (success green, info blue, warning amber, error red). Appear 420 ms spring, stay 3 s, swipe down to dismiss, max 2 stacked. Optional action word on the right (Undo). Copy is short and human ("Water added · 250 ml"). Errors never block the screen. Deleting anything shows a toast with Undo for 5 s.

## Motion tokens
fast 120 ms (press, chip, focus) · base 220 ms (toggle, check, fade) · slow 420 ms (sheet, toast in, screen change) · ring 700 ms (ring fill, number count-up).
ease cubic-bezier(.2,.8,.2,1) for moves; spring cubic-bezier(.34,1.56,.64,1) for pops. Use Reanimated; transform and opacity only. Respect the phone's Reduce Motion setting (swap animations for instant changes).
Signature animations: ring fill + count-up on log · droplet fills · check draws itself · confetti once a day on goal · faces bounce · wake-up "Building your day" sips slide in one by one · screen transitions slide 420 ms, sheets rise 420 ms.
Haptics: light tap on Drank it, check, chip; success pattern on goal reached. No sounds in v1.
Dark mode later; all colours must come from tokens in DESIGN.md.
