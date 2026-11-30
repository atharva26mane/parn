# Daily Log --- Product Requirements & Decision Register

> **READ THIS FIRST (added when this file was saved into the repo)**
>
> 1. `docs/decisions.md` **wins** wherever it differs from this file. Known differences: sign-in is **Google now** (mobile OTP comes later, no guest mode), not OTP-first as section 2 says; minimum Android is **12**, not 11; default water slot is **60 min** with at most **500 ml planned per hour**; units are **glass 250 / cup 200 / katori 150 ml**; the first badges are **First Log, 7-Day Streak, Comeback**; health data has **no 90-day auto-delete and no indefinite retention** (7-day deletion grace). Many items in section 18 ("undecided") were decided later in `docs/decisions.md`.
> 2. The line "implementation has not been authorised" below is out of date. Building started on 29 Nov 2026, one task file at a time.
> 3. **Build only the task file you were given.** Anything in this file that no task file covers (for example voice input, AI logging from sentences, AI changing settings, on-device AI, Pro plan) is **not to be built** until a task file says so. Do not turn "undecided" items into requirements. Do not build anything listed under "Not in Version 1" in `docs/decisions.md`.
> 4. Read **only the sections your task names**. The full original questionnaire is in `docs/requirements-original-questions.md`; do not read it unless asked.

**Status:** Planning complete; implementation has not been authorised\
**Prepared:** 29 November 2026\
**Product:** Daily Log\
**Audience:** Adults in India, with Hindi, Marathi and English support

> **Question-count correction:** The original file is titled "Daily Log:
> 200 Planning Questions", but it contains **380 numbered questions
> across 17 sections (A--Q)**. The original identifiers and wording are
> retained in the appendix. Answers and decisions below follow the
> discussion, including later corrections that supersede earlier
> assumptions.

## 1. Product direction

Daily Log is intended to be a daily-life companion for adults, not only
a water tracker. It should support water, food, check-ins, habits and
optional health tracking, while remaining calm, premium and occasionally
playful.

-   Primary audience: everyone / any adult.
-   Product personality: mostly a companion.
-   Visual direction: calm, premium, playful at times.
-   The app should value users' time and attention. Avoid hardcoded,
    rigid behaviour.
-   The app should adapt to the user's schedule, preferences, activity
    and context.
-   UI and tracking must work reliably. Users must be able to correct,
    redo or delete incorrect entries.
-   AI mistakes and assumptions must be correctable. Reminders should be
    reliable.
-   The name "Daily Log" and tagline are not final; decide later through
    curation.
-   MyFitnessPal is admired for detailed and precise diet tracking,
    including macros and micronutrients.
-   First users: close friends and family. Three-month success is
    expected to mean growth and more users; no numeric target has been
    set.

## 2. First run, account and onboarding

### Current decisions

-   Language selection comes before the rest of onboarding. Detect the
    phone language and suggest it.
-   Support Hindi, Marathi and English from day one.
-   Intro should be skippable with one tap. Animation and voice guidance
    are both acceptable.
-   Ask for the user's name and age once; do not repeatedly ask after
    the information is provided.
-   Explain why each first-run question is being asked.
-   Offer an optional guided tour after first-run questions. Tour length
    depends on the features; show progress dots and allow replay from
    Settings.
-   Offer Simple Mode and Full Mode. Simple Mode is intended for people
    setting up the app for parents or older users.
-   Simple Mode should not automatically disable forest scenes or
    animations. It should have three large primary buttons: Water, Food
    and Check-in. Larger text may depend on setup answers.
-   Include "I'm setting this up for someone else". Reminders go to the
    person whose settings are being configured.
-   Family-linking and reciprocal family log visibility are later
    considerations, not Version 1 requirements.
-   Each permission needs its own explanatory screen describing its
    purpose and data use. Check the Android permission state accurately
    and offer Skip. If permission is refused, keep the app usable where
    possible and explain what may not work.
-   Do not request battery-optimisation exemption automatically during
    first run. Show contextual guidance when a feature needs it.
-   End first run with a real first water log and a short celebration.

### Sign-in correction --- supersedes the original questionnaire's guest-first assumption

The original questionnaire says to start without sign-in and nudge
guests to sign in. This was later changed:

-   Require sign-in at the beginning using mobile number + OTP.
-   No guest mode.
-   Firebase or Supabase are possible backend options; final choice
    remains open.
-   The user cannot skip sign-in indefinitely.
-   Whether Google sign-in and/or email should also be supported is
    undecided.
-   Guest backup reminders and guest phone-change warnings are not
    applicable under the current no-guest decision.

## 3. Daily check-in

### Experience

-   Daily check-in should open automatically each morning.
-   Timing must adapt to the user's schedule, weekday/weekend/holiday
    patterns and time zone. Example discussed: if the user's normal wake
    time is 6:30, opening between 6:30 and 7:00 can trigger the
    check-in; if they have not opened by 7:00, a contextual nudge may
    ask them to plan the day. These are examples, not universal fixed
    times.
-   Begin with sleep quality. Use an approximately 0--10 slider.
-   Ask whether the user woke during the night and, if yes, how many
    times.
-   Ask whether breakfast has happened and about the morning toilet
    visit.
-   Full-screen, welcoming experience; greeting adapts to morning,
    afternoon or evening.
-   One-tap skip. If skipped, do not ask again later that day.
-   Update the daily plan after each answer.
-   Use the user's name naturally and warmly, so the experience feels
    supportive and homely.
-   Show one question at a time, with a progress bar, large tap targets
    and voice-answer support.
-   Answers may create a short contextual line for the day, e.g. a
    relevant hydration reminder.
-   Preferred post-check-in concept: "Let's redesign your day," rather
    than a generic "Thank you."
-   Fetch weather through a weather API; do not ask the user to describe
    the weather manually.
-   Mood may be asked contextually, but it should be optional and off by
    default. Energy level should be asked.
-   Ask about planned activity (office, gym, travel, etc.) and use it
    when relevant to adjust the water plan.
-   Ask about fasting/festival days. Whether to reduce a target or pause
    reminders should be user-configurable.
-   Ask about illness or fever. If reported, suggest consulting a
    doctor; do not diagnose.
-   Ask about meals already eaten using simple buttons, not free-text
    typing. Ask about caffeine/chai. Do not ask about alcohol.
-   Night summary: user supports a one-word reflection, depending on
    context. Do not focus the evening summary on what remains for
    tomorrow.
-   Remember answers, including those from the same weekday last week.
    Adapt questions to past answers but do not assume facts.
-   AI should choose relevant questions. When AI is offline, use a fixed
    question set.
-   User can pause, close or stop the water timeline whenever they want.

### Additional check-in ideas --- captured separately from the original numbered questions

These came from an earlier misnumbered discussion and are preserved as
extra ideas, not as answers to the original C15--C24:

-   Mood input should be skippable; a mood slider with emoji markers is
    one possible design.
-   Energy slider from 0--10.
-   Ask about today's priorities or important tasks.
-   Allow free-text priorities and let AI convert them into concise
    To-do / Plans items.
-   Suggest a daily plan based on check-in answers; let users edit it.
-   Remember unfinished tasks and ask whether to carry them forward.
-   Let users choose or disable individual check-in questions.
-   Important UX risk: a long daily check-in may feel hectic to ordinary
    users. The initial questionnaire may be enough for many users;
    validate a short, configurable check-in with real users rather than
    assuming everyone wants to answer many questions daily.

## 4. Water plan and dynamic timeline

-   Generate a plan from wake time and sleep time.
-   Use check-in answers when they provide relevant information;
    otherwise use the initial questionnaire's schedule.
-   Personalise the daily target from questionnaire data and allow users
    to edit it.
-   Display units in litres, glasses or bottles; keep canonical
    quantities in ml/litres.
-   Slot sizes and intervals depend on the user's needs and context; no
    universal slot duration has been selected.
-   Default to stopping scheduled water prompts around two hours before
    bedtime, but never prohibit drinking. Users remain free to drink
    when thirsty or when circumstances require it.
-   Recalculate remaining slots after intake and adjust them
    intelligently. Consider activity, timing, fullness, urine-colour
    context and relevant health circumstances; do not use a simplistic
    fixed rule.
-   Do not force missed amounts into later slots. Shift missed intake
    only when sensible; otherwise allow it to be lost, especially near
    bedtime.
-   Make the next sip prominent. Past/current/upcoming colours are
    acceptable, subject to design review.
-   Show amounts in the user's selected unit.
-   One tap should log the planned amount; incorrect entries must be
    editable.
-   Keep drag-to-pour and the bottle/glass animation. Provide an
    animated gesture hint. Drag-to-pour may be configurable; default
    setting is tentative.
-   Bottle shape selection is a later-version Settings option.
-   Turn off water animation in battery-saver mode; animation is not off
    by default.
-   Adjust for heat/humidity and exercise. Use both weight and a
    user-entered target as relevant. Support a doctor-set target.
-   The plan can change dynamically throughout the day. Explain why the
    next sip changed through an info control.
-   Adapt sip sizes to fullness, especially after meals. Ask "How full
    are you?" contextually to avoid encouraging intake when the user
    feels bloated or uncomfortable.
-   Allow a user-selected fixed slot pattern as an option. Multiple
    daily targets are undecided.
-   Track other drinks: chai, coffee, juice, milk, coconut water,
    buttermilk and soft drinks. AI should assess and explain their
    hydration contribution in context; no fixed percentage has been
    selected.
-   Warn about potentially excessive water intake, but do not block
    logging. Consider both intake amount and drinking rate, plus
    relevant user context.

### Clinical research notes --- hydration timing and rapid intake

These are research notes for product safety, not medical instructions
for individual users.

**Pre-bed timing** - Urology guidance commonly recommends reducing
fluids for roughly two hours before bedtime for people affected by
nocturia. Some guidance gives a broader 2--4 hour window. - Product
interpretation: use a configurable two-hour reduction in scheduled
prompts as a default, not a ban on drinking. Users who are thirsty,
dehydrated, exercising or following clinician instructions should not be
pushed to avoid necessary fluids. - A pre-bed toilet reminder may be
more practical than assuming a water cutoff guarantees an empty bladder.

**Rapid water intake** - Acute water-intoxication risk relates to intake
rate and the body's ability to excrete water; there is no single
universal safe daily maximum. - A commonly cited approximate renal
excretion range is around 0.8--1.0 L/hour, but it varies substantially.
It must not be treated as a universal safe threshold. - Kidney function,
medicines, low dietary solute, nausea, exercise and other factors can
change risk. Exercise-associated hyponatremia can occur at lower rates
in susceptible circumstances. - Product interpretation: use cautious,
contextual rapid-intake warnings rather than a universal daily cap. Do
not encourage drinking to hit a target when the user feels full,
nauseated or bloated. Severe confusion, seizures or significant
drowsiness require urgent medical care.

## 5. Urine-colour tracker (optional)

-   Optional and off by default.
-   Use an established clinical colour chart with pictures; do not
    invent a colour scale.
-   Show pictures and descriptive words on a slider.
-   Allow logging each urination, while recognising this is a
    specialised tracker many users may not want.
-   No arbitrary "extra water" amount should be prescribed from a colour
    reading.
-   Very dark or unusual readings should trigger stronger, cautious
    guidance and a recommendation to seek medical evaluation when
    appropriate.
-   Medicine and supplement use must be considered because they can
    change urine colour.
-   Ask about relevant medicines/context before assuming dehydration.
    Prioritise medical review for concerning or persistent unusual
    colours rather than automatically telling the user to drink more.
-   Display a "not medical advice" disclaimer near the chart.
-   Include entries in history.
-   The original E5 question remains unresolved: whether a darker
    reading should produce only a gentle hydration nudge or first
    prioritise checking medicines, symptoms and possible medical causes.
    The broader safety preference is to avoid assumptions and recommend
    medical review when warranted.

**Research reference:** Healthdirect Australia, "Urine colour chart" ---
https://www.healthdirect.gov.au/symptoms/urine-colour-chart. The chart
describes an eight-shade guide and notes that foods, medicines and
vitamin supplements can affect colour. Treat it as a guide, not a
diagnosis or substitute for a health professional.

## 6. Health trackers (optional)

-   Users choose which trackers to enable. All health trackers remain
    optional.
-   Stool tracking: use a Bristol-style medical scale with images and a
    slider.
-   Acne photos, body-area pain tracking, and a separate injury tracker
    are deferred to a later version.
-   Food-reaction tracker should allow users to note foods that cause
    problems, but do not automatically link reactions to meal logs.
-   Include a free-text tracker and allow users to name their own
    trackers.
-   Suggest trackers based on lifestyle answers and explain why each is
    suggested.
-   Medicine tracker and reminders are wanted later, not in the current
    version.
-   Symptom tracking (e.g. headache, fever) is wanted, with
    doctor-consultation guidance rather than diagnosis.
-   Period tracking is deferred to a later version.
-   Health data should be stored on the phone, and users should be asked
    whenever data is collected.
-   Cloud sync is wanted, subject to consent.
-   Include health data in exports only when the user chooses.
-   Provide a doctor-friendly PDF export in Hindi, Marathi and English.
-   Protect health data using phone fingerprint or PIN; provide a
    separate private health section.
-   Health trackers should be easily accessible, not hidden by default.
-   Show trend-based health insights after 14 days of data by default.
    Users may view raw logs or request an earlier basic summary; label
    early summaries as preliminary.

## 7. Reminders, notifications and alarms

-   Users can choose notification or alarm-style reminders; alarm style
    is configurable per reminder.
-   Alarms must not override silent mode. In silent mode they vibrate;
    users may optionally select sound. Explain this behaviour clearly.
-   No fixed daily reminder cap.
-   Stop a reminder once its relevant goal is met.
-   Skip logic should follow the dynamic water plan, not a hardcoded
    "logged water in last 30 minutes" rule. Whether skip time is
    separately configurable remains undecided.
-   Reminders should be plan-driven and adapt to wake-time changes and
    delayed breakfast.
-   Show a catch-up card for missed reminders where useful.
-   Explain that battery saver may delay reminders.
-   Provide separate battery/background setup guidance for Xiaomi, Vivo,
    Oppo and Samsung, using pictures or short text. Include a test
    button; do not run the test automatically every week.
-   Support dynamic notification categories/actions. Include Snooze and
    Done actions where relevant.
-   Notification taps should deep-link to the relevant content, not
    always the home screen.
-   Provide multiple categories; let users enable/disable each category
    separately. AI may help interpret requests to manage categories.
-   Use the user's selected language. Notification style (funny,
    friendly, plain, etc.) should be configurable globally and per
    category.
-   Memes depend on opted-in categories; do not put memes in every
    notification. Funny messages should vary. User will review message
    copy.
-   Health-related notification content depends on user preference.
    Never joke about body, weight or illness.
-   Quiet hours are configurable and should follow sleep time. Users can
    set office hours; weekends may have different settings.
-   Include silent mode (no sound, vibration only), notification badge
    count, optional friend Snippet notifications, and lock-screen
    notifications.
-   Re-engagement after three days without opening the app is
    acceptable, but keep it gentle and limit to one per week.

## 8. Streaks, rewards and progress

-   Let users choose what counts toward a streak. Water is the default
    emphasis; users may opt in other activities such as five minutes of
    meditation or reading.
-   Count a streak when the relevant daily goal is met.
-   Preserve and show the user's previous best streak after a break. A
    broken streak resets to zero and uses a welcome-back message.
-   Celebration design remains for review during development.
-   Badges are wanted in Version 1; the first three badges are
    undecided.
-   Whether badges unlock scenes or only display as badges is undecided.
-   Rewards should appear in the profile; implementation is deferred
    until after the next version.
-   Weekly summary should include the best day and appear both in-app
    and as a notification.
-   Allow weekly summaries to be shared as images.
-   Whether weekly summaries show averages, totals or both is undecided.
-   Include monthly colour-coded view and a calendar showing goal days.
-   Do not rely on colour alone: make goal days distinguishable for
    colour-blind users. Progress bars need labels as well as colour.
-   Use confetti, sound and haptics for celebrations, respecting
    silent/vibrate device mode. Celebrations remain enabled by default.
-   Prefer personal, meaningful messages over generic "Good job";
    personalise rewards using the user's chosen name.

## 9. Widgets

-   First widget: today's water intake and one-tap add.
-   Show the next planned sip dynamically.
-   Support drag-to-drink.
-   Adapt to phone theme; provide small, medium and large sizes.
-   Check-in status display is undecided.
-   Show streak number.
-   Tapping opens the relevant screen.
-   Allow interactions without opening the app where Android supports
    it.
-   Show a message when the plan is behind.
-   Refresh after water logs.
-   Refresh cadence while the app is closed is undecided; hourly was
    only a tentative idea pending Android constraints and battery
    impact.
-   Show background-permission guidance if updates stop.
-   Support a lock-screen widget if Android allows it.
-   Snippet widgets are planned for a later version.

## 10. Home screen and scene

-   Home screen should be dynamic and configurable, not limited to
    water, next sip and quick-add.
-   Keep the forest/tree scene.
-   Scene may change with weather and time of day; use the user's real
    location for weather.
-   Prefer animated scenes, with a static option for slower phones.
-   Low-battery animation behaviour is undecided.
-   Support seasonal scenes such as monsoon.
-   Scenes should ship with the app, but the developer wants a
    CI/CD-like pipeline to publish scene updates without requiring a
    full app release for every new scene.
-   Users may optionally choose a scene or keep the default.
-   Show greeting with user's name; do not show date; show weather
    temperature.
-   Choose Add-button layout based on usability and visual clarity
    rather than a fixed one-large/many-small preference.
-   Tapping water card opens full water screen.
-   Swipe left/right to change day.
-   Show a small progress ring, sync-status dot and notification bell
    with a real inbox.

## 11. Food logging and Indian units

-   Provide quick presets for common Indian portions and retain the
    user's previously entered foods/inputs for reuse.
-   Allow custom presets.
-   Do not include calorie tracking in the current version; defer it to
    the next version.
-   Organise food by breakfast, lunch, dinner and snacks. Ask which meal
    is being logged.
-   Provide a late option for every meal. Meal times should adapt
    automatically to early/late eating.
-   No plate/thali picture.
-   Support voice food logging in Hindi, Marathi and English.
-   No food-photo logging; therefore photo-storage decisions for food
    photos do not apply.
-   Do not provide a fixed default list of common Indian foods;
    user-created and recent presets remain useful.
-   Do not hardcode chai's hydration contribution. Ask AI to assess and
    explain it in context.
-   Provide standard glass, cup and katori units. Exact ml values are
    not final; ask AI to propose reasonable values or use clearly
    labelled defaults.
-   Convert automatically between ml, glass, cup and katori. Let users
    choose units separately for each drink.
-   Do not link food reactions to meals.
-   Meal reminders are opt-in.
-   AI may suggest a lighter dinner after a heavy day.

## 12. History

-   Calendar navigation to any date.
-   Show water, food, check-in and health together.
-   Filter by category.
-   Allow editing past logs for 30 days.
-   Confirm before deleting a log.
-   Provide a five-second undo after changes.
-   Weekly, monthly and yearly charts.
-   Show best and worst day of the week.
-   Searchable history.

## 13. Settings and customisation

-   Group Settings into sections and include a search bar.
-   Use icons only for important Settings items, not every row.
-   Include an "AI changes my settings" option; AI must ask for
    confirmation before applying changes.
-   Include "Reset to simple".
-   Each setting gets a one-line explanation.
-   Support selectable themes beyond light/dark; theme may follow
    sunrise and sunset.
-   Use one notification sound rather than separate sounds per category.
-   Include master sound mute.
-   Haptics on by default, with strength setting.
-   In-app larger-text setting; respect system font size; include
    high-contrast option.

## 14. Data, privacy and account

-   One-tap export of all data; offer both CSV and PDF.
-   One-tap whole-account deletion.
-   Server-side deletion grace period: seven days before permanent
    removal. Design confirmation and deletion flow carefully.
-   Privacy summary during first run.
-   Separate consent for health data.
-   Ask permission before sending any privacy-related information or
    logs to an AI service; no blanket consent.
-   Start with a free AI service, then change providers as the product
    evolves.
-   Support on-device/offline AI if technically possible.
-   **Retention conflict unresolved:** one earlier answer supported
    deleting health answers after 90 days, while another required
    retaining every answer for legal/court purposes. Do not implement
    either automatic 90-day deletion or indefinite retention until data
    categories, retention periods, legal basis and user disclosures are
    defined.
-   Analytics are opt-in. Screen-usage tracking may be used for product
    improvement.
-   Easy-to-understand privacy policy link in Settings.
-   Ask before sharing anything with friends.
-   Encrypt data stored on the phone.
-   PIN lock to open the app.
-   No child-specific data or parent-visibility feature.
-   Multi-device use for one account is not in this version.
-   Warn if data changes on another device.
-   Restore/sync data before showing an empty screen after a phone
    change.

## 15. Languages, offline and AI

-   Translate every screen into Hindi, Marathi and English before
    release.
-   Switch language without restarting.
-   Separate voice-language setting is undecided.
-   AI responds in user's chosen language.
-   Understand mixed Hindi-English / Marathi-English style input,
    e.g. "2 glass paani piya".
-   AI can log food and water from a sentence.
-   Ask for confirmation when uncertain before logging.
-   AI may give advice as well as log entries, but safety guardrails are
    mandatory.
-   General tips need a "not medical advice" notice.
-   For medical questions, do not act as a medical adviser; recommend
    consulting a doctor.
-   Offline rule-based handling should support common phrases.
-   Store unsent logs locally and sync when internet returns.
-   Show how many logs are waiting to sync.
-   Show a daily AI usage limit.
-   When the limit is reached, switch to basic offline rules.
-   AI features require internet; when offline, show a clear "turn on
    internet" message where the feature cannot run. Preserve offline
    logging and local queueing.

## 16. Phones, testing and timeline

-   Friends mostly use Android; one friend uses iPhone. Parents use
    Android.
-   Minimum Android support: around Android 11 or later was discussed,
    but exact minimum must be confirmed before implementation.
-   Prioritise newer Android versions (15, 16, 17); the original target
    wording asked about 16 and 17.
-   Main test device: Samsung Galaxy S23.
-   Tablet support is wanted later.
-   iPhone support is wanted later.
-   Available project hours depend on free time; no weekly commitment.
-   No fixed Version 1 finish date. Prioritise completeness, clarity and
    polish over rushing.
-   No fixed date for friends to begin testing; testing comes after the
    app is finished.
-   Closed-group test duration/process is undecided.
-   User wants zero errors before testing, but acceptable bug threshold
    and release criteria need a practical definition.
-   Include crash reporter, feedback button and "Report a problem"
    screen.
-   Use GitHub Actions for automated builds.
-   Wait until friends' testing is finished before Play Store release.
-   Willing to pay for necessary services/accounts depending on expected
    ROI.
-   If Supabase free plan reaches limits, willing to pay a small amount
    rather than automatically migrate.
-   Target monthly running-cost budget: ₹1,000.

## 17. Pro plan and later versions

-   Free/Pro feature split will be decided later based on build time and
    the value of the offering.
-   Possible Pro benefits: more AI credits, access to a higher AI model,
    more themes, more widgets and additional features. Final scope is
    undecided.
-   Whether leaderboard/friends and Snippets are Pro features is
    undecided.
-   Health trackers should be included in Pro.
-   Basic logging should always remain free.
-   Pro users should receive a higher AI usage limit.
-   Locked Pro-feature visibility for free users is wanted, but whether
    it is part of Version 1 remains unclear.
-   Show Pro pricing in Indian rupees.
-   UPI should be the only payment option in India, per current
    preference.
-   Offer a yearly discount.
-   Do not offer a free trial before purchase.
-   Decide later which other later-version features should be
    documented.
-   Version 2 should include Snippets, leaderboard and the tappable
    forest.
-   No additional Version 1 feature is remembered at present; additions
    can be made later.

## 18. Deferred, undecided and conflicting items

The following must remain open rather than being silently converted into
firm requirements.

### Undecided

1.  App tagline and final brand/name curation.
2.  Exact free-versus-Pro feature boundary and Pro price.
3.  Pro inclusion of leaderboard/friends and Snippets.
4.  Whether locked Pro features appear in Version 1.
5.  Exact first-run duration and tour screen count.
6.  Google/email sign-in in addition to mandatory mobile OTP.
7.  Exact minimum Android version.
8.  Voice language separate from UI language.
9.  Whether check-in status appears on widgets.
10. Widget refresh interval while app is closed.
11. Low-battery animation policy.
12. Exact water-slot intervals and sizes; multiple daily targets.
13. How fasting changes target versus reminders.
14. Whether skip interval is separately configurable.
15. Whether urine-colour darker readings get a gentle hydration nudge or
    first prompt medicine/symptom context.
16. Weekly summary averages, totals or both.
17. First three badges; whether badges unlock scenes.
18. Exact notification category set and reviewed message library.
19. Exact ml values for glass/cup/katori.
20. Closed testing duration and bug threshold.
21. Health-data retention and legal-purpose policy.

### Conflicts / superseded decisions

-   **Sign-in:** original source says guest-first; later user decision
    requires mobile OTP at the beginning and no guest mode. The later
    decision wins.
-   **Health retention:** 90-day deletion and legal retention of every
    answer conflict. Neither is approved for implementation yet.
-   **Questionnaire count:** source title says 200, actual count is 380.
    Preserve original IDs.
-   **C15--C24 correction:** a previous assistant asked a misnumbered
    batch. The user's responses to that incorrect batch are additional
    ideas only. The corrected original C15--C24 answers are the ones in
    this document.
-   **C34:** user did not answer the original night-summary question
    clearly; a separate water-timeline pause/close/stop control was
    added. Do not treat that as a "yes" to C34.

## 19. Additional product principles

-   Users must be able to correct AI mistakes and incorrect logs.
-   Do not force users through lengthy daily check-ins; validate what is
    useful.
-   Respect attention, accessibility, device performance and battery.
-   Do not use rigid water-intake rules or present the app as a
    clinician.
-   Health and privacy features should be consent-led and transparent.
-   Offline-first logging should remain dependable even when AI or sync
    is unavailable.
-   Do not build deferred features into Version 1 merely because they
    appear in the original brainstorm.

## Appendix --- Implementation cautions

1.  Treat clinical notes as product-safety research, not personalised
    medical advice.
2.  Do not infer a medical diagnosis from urine colour, stool
    appearance, symptoms, weight or hydration patterns.
3.  Any AI-generated changes to user settings require confirmation.
4.  Any sharing of personal or health data requires explicit user
    consent.
5.  Do not ship a hardcoded hydration prescription as if it were
    clinically validated.
6.  Before release, review privacy, retention, deletion, security and
    AI-data handling with appropriate legal and technical expertise.

------------------------------------------------------------------------

**Planning status:** The 380-question planning discussion is complete.
This document records the current decisions and open items; it is not a
statement that development has started or that every feature is approved
for Version 1.
