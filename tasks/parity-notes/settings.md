# Settings lane: decisions (where Parn differs from Daily Log Next on purpose)

- 22 Dec: Categories (S-4) are kept on this phone only (settings table key `category_prefs:<user>`), in the same shape as the server's category_prefs row, so they can sync later. No database change.
- 22 Dec: Deleting your own category only removes it from the list. Daily Log Next moves its entries to Notes; nothing in Parn files entries under your own categories yet, so there is nothing to move. When the + sheet starts using them, delete should move entries to Notes.
- 22 Dec: The + sheet chips and Add entry still read the built-in DEFAULT_STATE. They can switch to `useCategories(userId).state` from src/settings/categories.ts (another lane owns those files).
- 22 Dec: A name typed in Categories is saved when the box is left or Done is pressed (Daily Log Next saves on every letter).
- 22 Dec: Theme sheet keeps Parn's Light / Dark / Follow phone choice as a smaller control under the three theme rows (themes audit gap 10, option b). The Theme row shows the theme name alone in Light, and "name · mode" otherwise.
- 22 Dec: Reminders and alerts group: the Reminders row is gone (it is in More, as in Daily Log Next). Parn keeps Vibrate on silent, the scheduled list and Check-ins in that group.
- 22 Dec: Caffeine cutoff row opens the phone's time picker (Daily Log Next has a time box in the row).
- 22 Dec: "My plan, Redo questions" opens the onboarding questions in a full-screen window over Settings with a `redo` flag. Until the onboarding work reads `redo`, it runs Parn's current questions from the start; the "done" mark stays, so closing halfway never brings onboarding back on the next start.
- 22 Dec: Water sound, Weather sky and Tilt test (S-9) not built: each needs a package or a permission. Waiting on the owner.
