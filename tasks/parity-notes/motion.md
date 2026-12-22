# Parity notes: motion lane (motion core, kit motion, theme engine)

- 22 Dec: Battery saver is not wired yet. MotionProvider is now mounted in App.tsx with `!useBatterySaver()`; `src/theme/battery.ts` is the single hook point and returns false until a power-saver source is added (expo-battery or a ParnAlarm method; both need a native build, so left out). Today only the phone's Reduce Motion stops movement.
- 22 Dec: App starts in Light like DLN (default mode `light`, was Follow phone). Follow phone and Dark stay as choices; a saved choice still wins.
- 22 Dec: `userInterfaceStyle` stays `automatic` in app.config.ts, because `light` would make Follow phone always read light. Android's own pickers can therefore turn dark on a dark phone while the app is light.
- 22 Dec: No splash colour change: expo-splash-screen is not in node_modules, so the DLN splash background #FDF8E3 is left out. Only the adaptive icon background moved to DLN's #C6F5DA (the icon also has a background image, so this colour shows only where that image is not used).
- 22 Dec: Theme flash: PreferencesProvider now draws only the page colour until the saved look is read from the database, instead of drawing Forest and then jumping. The loading screen before it uses Forest light's page colour, not the phone's white or black.
- 22 Dec: Status bar follows the app's look once signed in (dark icons on light, light on dark). Sign-in still follows the phone (SignInScreen is outside this lane).
- 22 Dec: Tab bar floats over the page with a fade in the page colour, without DLN's blur layers (expo-blur would be a new package). Tab screens need 96 px plus the safe area under their content: `useTabBarSpace()` gives it. Water and Settings were raised to 120 for now.
- 22 Dec: Text size steps are DLN's 1.12 and 1.25, but Parn keeps scaling all text (DLN scales only sheets and chat), for easier reading.
- 22 Dec: Swipe row keeps Parn's soft rubber band when a side has no action (DLN rows always have both). Delete now slides out, fades, closes up and then calls onDelete; with `rowKey` the row fades back in after Undo. The undo toast stays with the caller, not inside the row as in DLN.
- 22 Dec: Toasts without an action now go after 2.6 s like DLN; toasts with Undo still stay 5 s (rule 5).
- 22 Dec: Mood shape glide uses a 340 ms ease-out on the UI thread instead of DLN's 22% per frame (same feel, no React render per frame). The breathing loop repeats every 40 pi, where both the breath and the rays line up, so it never jumps.
- 22 Dec: Page enter under reduced motion plays nothing (as DLN); the soft enter (More, Settings) and list enter fade, as DLN.
