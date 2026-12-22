# Parity notes: look pass "v4" (More, Friends, Forest, Share, Talk to AI, Gallery)

- 22 Dec: The AI bar (kit AIInputBar) hides Send while the box is empty when it has a microphone, as DLN's chat bar does. Parn keeps the microphone beside Send once there are words (DLN hides it), so you can still speak after typing. The + sheet (onEmptySend) keeps both, as before.
- 22 Dec: Suggested replies stay under the chat after you send, as Parn already did. DLN hides them until you type and clear the box again (its own OLD-BUG note), which is why its pictures show none.
- 22 Dec: BottomSheet takes an optional doneLabel; only Your forest and the Leaderboard use it ("Done", as DLN's r5 sheets). Every other sheet keeps the X.
- 22 Dec: Leaderboard hero shows the place as a big number with a small "st/nd/rd/th" in English; Hindi and Marathi show the number alone (as the Home card). Screen readers still hear "Number 3". The day letters under the bars reuse remSheet.dayLetter.
- 22 Dec: Leaderboard "Leave global board" is the danger button, as DLN. The join form, the "Your own league" card and the invite card use the star icon in DLN's 48 px soft box (Parn has no trophy icon).
- 22 Dec: Change cards draw "old → new" with the old value struck through and the new one heavy (DLN r2-old / r2-arrow / r2-new). When a language puts the new value first, the line stays plain.
- 22 Dec: In a card of several things, a food line names the meal ("Food · Dinner · 23:00") and a drink reads "Drink · 23:00 · caffeine", as DLN.
- 22 Dec: Share today: the preview is framed (radius 20, quiet fill, soft shadow) and sized like DLN's (sheet width, at most (screen height - 300) x 0.8). The picture is drawn in Plus Jakarta Sans (the phone's font for Hindi and Marathi) instead of the SVG default font. Save to gallery stays out.
