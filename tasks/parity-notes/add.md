# Lane "add" decisions (+ sheet, Add entry, Track signal, welcome, check-in deck)

- 22 Dec: Track signal's Quick log is one tap per colour (4 colours, DLN's URINE_TRACK) instead of DLN's slider that logs on let-go; same entry and plan signal as the Urine widget, with a 5-second undo toast inside the sheet.
- 22 Dec: Track signal stays inside the + sheet with Back (audit A7), so its Save / Ask AI / Done buttons sit at the end of the panel, not in a bar fixed to the bottom of a full page.
- 22 Dec: Track signal shows "These are simple tips, not medical advice." on the form and on the Saved view (CLAUDE.md rule 2); DLN has no such line.
- 22 Dec: Track signal keeps Parn's own tip words (already in hi and mr) and Parn's short row names; the choice words per row now follow DLN (No / Mild / Strong, Little / Some / A lot, Low / Some / High).
- 22 Dec: Track signal saves with an undo toast inside the sheet (Parn rule 5); DLN has none. Undo also closes the sheet.
- 22 Dec: Add entry's AI category pick never saves by itself (Parn rule 3): Save shows "AI suggests: X" with "Save as X" and "Save as <current>" buttons. "Unsure" asks you to pick, as in DLN; AI down saves by the words with DLN's "AI not available" note.
- 22 Dec: Add entry treats a category asked for from outside the sheet (a card's +, a check-in's Food) as DLN's forced `cat` (hint placeholder, Again filtered); Log by category inside the sheet is DLN's `pick`.
- 22 Dec: Caffeine opens its four drinks under the tiles like DLN; the cutoff chips stay under the drinks until Settings has a caffeine cutoff row (DLN keeps it in Settings).
- 22 Dec: Welcome's AI line is asked only when the app is in English, because DLN's prompt and its health-word filter (cleanAiLine) are English only; Hindi and Marathi keep the fixed lines. One call a day, kept on the phone.
- 22 Dec: Welcome greets by first name (audit M2, kept as before).
- 22 Dec: DLN's welcome has no sparkles on Saved (only the badge pop), so the kit Glimmer is used on the check-in done card and the Track signal Saved tick only.
