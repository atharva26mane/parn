# Lane oldkit: decisions (move older pieces onto the kit)

- 22 Dec: EditLogSheet is rebuilt on the kit BottomSheet with TextFields and a Delete (danger) / Cancel (outline) / Save (primary, 1.4x wide) row, like DLN's Edit entry sheet. Delete still asks first with the system dialog (DLN deletes at once and offers undo); kept so a water log is never lost by one stray tap.
- 22 Dec: EditLogSheet keeps typed date and time boxes (DLN uses a time picker). A native picker needs no package but is a bigger change; left for a later task.
- 22 Dec: An edit error now shows under the box it belongs to (amount, date or time) and is also announced for screen readers.
- 22 Dec: WaterUnitsSheet now matches DLN's Water sizes sheet: a note, one settings card with drop / coffee / bowl rows in the water colour, a small number box on the right, one Save button. Its Cancel button is gone; the sheet's own close button closes it (DLN's header Cancel).
- 22 Dec: The number boxes in WaterUnitsSheet copy the kit InlineField look locally, because InlineField takes no keyboard type and the kit belongs to another lane. If InlineField gets a keyboardType prop, switch to it.
- 22 Dec: UndoToast now uses the kit Toast look (dark pill, 14 semibold, actions bold in accentSoft, fade up in/out, fade only with reduced motion) and sits tab bar + 24 above the bottom, like DLN's .ds-toast. It stays its own component because it has the Undone / Kept apart follow-up line.
- 22 Dec: SyncDot has no DLN twin. It now uses KitText (label, semibold, text2), the warn colour for its dot plus the word Waiting (not colour alone), and a kit card look (surface, line edge, radius 14, shadow 2) for its explanation.
- 22 Dec: Deleted unused NextSipCard, WaterCard, SwitchRow, PermissionCard, SettingRow and ChoiceButton after grep found no importers anywhere (app, tests, web). They had no tests of their own.
