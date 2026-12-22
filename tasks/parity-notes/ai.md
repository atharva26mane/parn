# Parity notes: lane "ai" (Talk to AI page, AI mark)

- 22 Dec: Plan mode is client-only. Parn builds the AI prompt on the phone (src/ai/prompt.ts), so plan mode adds Daily Log Next's "PLAN MODE IS ON" line and always asks for the plan field. The AI server function was not changed.
- 22 Dec: In plan mode with AI help on, the phone's own log and change readers are skipped, so a goal like "drink my water goal every day" goes to the AI and is not logged as water. With AI help off, plan mode reads logs on the phone as before (Daily Log Next has no AI-off state).
- 22 Dec: The menu keeps "AI settings" after Plan mode and Clear chat (a Parn extra; Daily Log Next has only the first two).
- 22 Dec: The empty page keeps the "Not medical advice" line under Daily Log Next's two lines (Parn rule 2).
- 22 Dec: Plan chips on an empty page show even when starter ideas are off, as in Daily Log Next (starters there only hide the "Try" buttons).
- 22 Dec: "Set for tomorrow" is on one-time reminder cards only. Parn's AI to-do cards carry no clock time, so the to-do case never comes up. Parn already saves a passed one-time reminder for tomorrow; the button makes that visible and the card then reads "tomorrow".
- 22 Dec: Drink cards are food cards whose words name a caffeine drink (chai, coffee, tea, cola, using dln/track/caffeine). The cups stepper rewrites the words ("2 cups coffee"); no new save field. It uses the kit Stepper, so its buttons read "Less cups" and "More cups" (Daily Log Next: "One cup less", "One cup more").
- 22 Dec: Parn does not save water by itself (Parn rule 3), so the undo countdown line shows on any card saved from the chat while its 5-second undo is open, with an Undo button beside it (same undo as the toast).
- 22 Dec: Word reveal uses opacity and a 4 px rise per word; React Native cannot draw the 6 px blur. The reveal swaps back to plain text when it ends, and screen readers get the whole answer at once.
- 22 Dec: Plan steps are drawn on Daily Log Next's timeline (dots, no numbers), at most 9.
- 22 Dec: With reduced motion or battery saver, every chat animation shows its end frame (Daily Log Next sets them to none). The old FadeIn on messages under reduced motion is gone.
- 22 Dec: "Start with AI" and "Adjust with AI" on the Plans sheet now open the chat in plan mode with the words in the box (AppTabs passes `plan` and `prefill`). The box is not focused by itself: the kit AIInputBar has no focus hook.
