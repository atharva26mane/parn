// Wake and bed times the plan uses until the profile has its own. Kept apart from planData so code that must
// not load the phone's database (pure logic, tests) can read them.
export const PLAN_DEFAULT_WAKE = '06:30';
export const PLAN_DEFAULT_SLEEP = '23:00';
