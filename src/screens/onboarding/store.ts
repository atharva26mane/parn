// Where the questionnaire keeps its answers. Weight, height, goals, activity and the plan's categories stay on
// this phone only (the settings table never syncs). Name, age, wake, bed, meal times and the water goal go in the
// profile, the same fields the old onboarding filled, so the water plan and reminders keep working.
import { completeOnboarding, getProfile, getSetting, saveProfile, setSetting, type Db } from '../../db';
import { getAiOn } from '../../ai/aiPrefs';
import { getCategoryPrefs, planHidden, saveCategoryPrefs } from '../../settings/categories';
import { onbDefaults, onbResult, readDraft, readStored, type OnbAnswers, type OnbDraft } from '../../dln/onboarding';

const storedKey = (userId: string) => `plan.profile:${userId}`;
const draftKey = (userId: string) => `onboarding.draft:${userId}`;

export async function loadOnboarding(db: Db, userId: string, googleName: string): Promise<{ P: OnbAnswers; draft: OnbDraft | null; aiOn: boolean; hasProfile: boolean }> {
  const [profile, storedRaw, draftRaw, aiOn] = await Promise.all([getProfile(db, userId), getSetting(db, storedKey(userId)), getSetting(db, draftKey(userId)), getAiOn(db, userId)]);
  const stored = readStored(storedRaw);
  const P = onbDefaults({
    name: profile?.name ?? googleName,
    age: profile?.age,
    wake: profile?.wake_time,
    bed: profile?.sleep_time,
    breakfast: profile?.breakfast_time,
    lunch: profile?.lunch_time,
    dinner: profile?.dinner_time,
    ...stored,
  });
  return { P, draft: readDraft(draftRaw), aiOn, hasProfile: !!profile };
}

export function saveDraft(db: Db, userId: string, draft: OnbDraft): Promise<void> {
  return setSetting(db, draftKey(userId), JSON.stringify(draft));
}

/** "Start tracking": profile (synced) plus the phone-only record. First run also marks onboarding done. */
export async function finishOnboarding(db: Db, userId: string, P: OnbAnswers, first: boolean): Promise<void> {
  const r = onbResult(P);
  await saveProfile(db, userId, r.profile);
  await setSetting(db, storedKey(userId), JSON.stringify(r.stored));
  // The plan's category switches become your categories' show switches (Settings > Categories, the + sheet).
  await saveCategoryPrefs(db, userId, planHidden(await getCategoryPrefs(db, userId), r.stored.cats));
  if (first) {
    await setSetting(db, draftKey(userId), '');
    await completeOnboarding(db, userId);
  }
}

/** "Skip all" on the first run: keep the defaults, make sure a profile exists, and mark onboarding done. */
export async function skipOnboarding(db: Db, userId: string, name: string): Promise<void> {
  const trimmed = name.trim();
  await saveProfile(db, userId, trimmed ? { name: trimmed } : {});
  await setSetting(db, draftKey(userId), '');
  await completeOnboarding(db, userId);
}
