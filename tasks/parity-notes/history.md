# History lane: parity notes (22 Dec)

- 22 Dec: History day card is a new `src/history/DayLines.tsx` (DLN DayPanel); Home's LoggedCard is untouched. Its delete code is copied into `src/history/removeRow.ts` so Home's file did not change.
- 22 Dec: Swipe delete in History: the row slides off left and fades (220 ms), the rows below close up after it (220 ms delay, 220 ms), Undo rises it back 8 px (220 ms). Done with layout animations on the row wrapper, so it works with today's kit SwipeRow and with the motion lane's new one.
- 22 Dec: A new line on the picked History day slides in from -14 px with a soft water-coloured highlight over 900 ms (up to 3 new lines, as DLN); none with reduced motion. The highlight uses the theme's `waterSoft`, not DLN's raw rgba.
- 22 Dec: Month change: the grid fades in from 24 px on the side of the arrow (DLN histSlideL/R). Month swipe is still not added (PARITY #270).
- 22 Dec: Search keeps words, category and dates between openings (module `keep`, like DLN). Results show the newest 200 with "Showing the newest 200 of N", or "Nothing found."; Parn's "Show more" paging is gone.
- 22 Dec: Search category stays a single picker sheet of Parn's fixed categories (H-9) until the Categories sheet exists.
- 22 Dec: All days pages by 30-day windows with "Show more" (DLN), and new rows rise in with a 20 ms stagger.
- 22 Dec: H-12 (a search hit flashes its entry in the opened day) not done: the open day lists rows with Home's LoggedCard, which this lane does not own.
- 22 Dec: H-14 left as is: DLN's best/worst name is "Monday 2 Mar" (short month), which Parn's `dayMonth` already gives; the audit's "Monday 9 March" was wrong.
- 22 Dec: Insights: the gentle water streak (with freezes) is in `src/history/insightsLogic.ts` (not in dln/), and counts within the 70 days Insights loads.
- 22 Dec: Insights Trends: Weight / Sleep / Stool switch, remembered between openings; Stool shows only once there are entries (Parn rule), and a remembered Stool falls back to Weight.
- 22 Dec: Insights weight keeps Parn's inline Log weight form; the week average and month change are DLN's two note lines.
- 22 Dec: "See my week" stays in History (decision 5d), not added to Insights (I-5).
- 22 Dec: Day detail sheet (Home week strip) is on the kit BottomSheet; its title is the long day name instead of the raw date key; the extra Close button is gone (the sheet has its own close).
