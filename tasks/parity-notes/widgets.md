# Widgets lane: parity decisions

- 22 Dec: New Next sip (4x1), Timeline (4x2) and To-do (3x2) widgets, matching Daily Log Next's NextSipWidget, TimelineWidget and TodoWidget in layout, sizes and words.
- 22 Dec: Widgets use the app's theme (Forest, Himalaya, Volcano) in light and dark. Daily Log Next's widgets were Forest only; Parn keeps its existing themed widgets on purpose.
- 22 Dec: "Drank X ml" (Next sip, Timeline) and "Log next sip" (Small, Medium, Large water) now log in place in the widget task, without opening the app, through the notification Done button's code (once per sip). Like Daily Log Next. Unlike Daily Log Next, a 5-second Undo is shown after each tap (Parn rule: every log can be undone).
- 22 Dec: Undo of a widget sip also frees that sip again, so a notification Done or the next widget tap can log it.
- 22 Dec: Timeline +100 and +250 are fixed amounts, as in Daily Log Next; they log like the Quick water widget.
- 22 Dec: The Timeline strip shows drinks so far, planned sips, the next sip and now. Daily Log Next's strip also draws meal dots and quiet/busy windows; Parn leaves those out to keep the widget's saved data small.
- 22 Dec: The Timeline widget hides the start and end times under the strip when shorter than 160dp, so the buttons keep their 44dp.
- 22 Dec: The To-do widget shows the next three open to-dos' titles (cut to 40 characters). Titles are kept in the encrypted widget snapshot on the phone.
- 22 Dec: Widget body taps open Water (water widgets) or To-do (To-do widget) through parn://widget/open/water and parn://widget/open/todo; routing them to the screen needs one line in the app's navigation (widgetLinkGo in src/widget/link.ts).
- 22 Dec: 15-minute tick: the JS side starts it while a Next sip, Timeline, water or Signals widget is on the home screen and stops it when the last one goes; it does nothing until the native startWidgetTick/stopWidgetTick are in parn-alarm.
