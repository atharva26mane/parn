# Lane "glue" decisions (wiring the wave 1 and 2 lanes together)

- 22 Dec: The + sheet chips and Add entry read `useCategories(userId).state`, so renamed, hidden and your own categories show there. History search keeps its fixed category list (its rows come from Parn's fixed tables, not a small change); onboarding's plan step still shows the built-in names.
- 22 Dec: Onboarding's "Start tracking" now turns the plan's category switches into the Categories show switches (DLN finishOnboarding catHidden): built-in ones switched off are hidden, water stays on, gudlax keeps how it was, your own keep theirs. Redo does the same, as in DLN.
- 22 Dec: One redo path: Settings "My plan, Redo questions" calls openOnboardingRedo(); App.tsx shows it over the tabs. Settings' back handler steps aside while redo is open (isOnboardingRedoOpen), so Android back goes to the questionnaire.
- 22 Dec: Widget body taps (parn://widget/open/water, /todo) open the Water tab or the to-do sheet through the alert-tap routing (onAlertTap, whenReady). A tap that starts the app is kept for 60 s, like a "Log next sip" link.
- 22 Dec: "Try a call-like alert" calls the native testCall (data {"kind":"test"}); without it, it is scheduled 1.5 s ahead as before.
- 22 Dec: Call specs carry DLN's kicker line: "Parn · water" for water sips and bottle steps, "Parn · reminder" for your reminders, medicines, to-dos and the test (DLN: sip or not). Calls already scheduled get it when they are next re-sent.
- 22 Dec: The + sheet's Reminder tile opens Reminders with the add form first (addFirst); other ways in open it as before.
- 22 Dec: The + sheet's mic opens the chat and starts listening 250 ms after it shows (DLN `mic`).
- 22 Dec: Gap 14 was already covered: water, bottle and to-do Done buttons (normal and call-like) run afterButton, which redrew the widgets with its own copy of the 15 s race. It now calls refreshWidgetsAfterAlert, so there is one function.
- 22 Dec: The water plop watcher is app-wide (useWaterPlop in AppTabs): it re-reads today's water logs on every water change and plops on a rise, once per log, wherever it was logged. A new day counts from 0, so its first glass plops (DLN compares with yesterday's total and stays quiet). It also loads the sound switch itself; before, the plop only played after Settings had been opened.
- 22 Dec: Removed props nothing used: MoreScreen onOpenTrack/onOpenWeight, SettingsScreen onOpenReminders, WaterScreen onTrackSignal, ShoreStrip now.
