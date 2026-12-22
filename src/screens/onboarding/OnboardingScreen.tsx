// First run (and Settings, My plan, Redo questions): DLN's questionnaire (features/onboarding/index.tsx) in DLN's
// own cream look, with Parn's language, privacy and notification steps placed around it.
// First run: language, welcome, privacy, goals, (rank), body, activity, rhythm, notifications, extra, plan.
// Redo: goals, (rank), body, activity, rhythm, extra, plan, starting from the saved answers.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, PermissionsAndroid, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KitText } from '../../components/kit/KitText';
import { callAi } from '../../ai/client';
import { supabaseInvoke } from '../../ai/invoke';
import { getDb, getPlanPrefs, setSetting } from '../../db';
import {
  AI_PLAN_TIMEOUT_MS,
  aiPlanRequest,
  clearAiPlan,
  onbBack,
  onbButtons,
  onbDots,
  onbNextAnswers,
  onbResult,
  onbSkip,
  parnSteps,
  rhythmError,
  stepIndexOf,
  withAiPlan,
  type OnbAnswers,
  type OnbMode,
} from '../../dln/onboarding';
import type { LanguageCode } from '../../i18n';
import { emitDayChanged } from '../../lib/dayEvents';
import { haptic } from '../../lib/haptics';
import { emitWaterChanged } from '../../lib/waterEvents';
import type { SlotMinutes } from '../../plan/engine';
import { validateSchedule } from '../../plan/validate';
import { emitRemindersChanged } from '../../reminders/events';
import { ThemeProvider, usePreferences, useTheme } from '../../theme';
import { Dots, OnbBackground, OnbLink, OnbPrimary, StepIn, onbTheme } from './parts';
import { StepView, type TimeKey } from './steps';
import { finishOnboarding, loadOnboarding, saveDraft, skipOnboarding } from './store';

type Props = {
  userId: string;
  googleName: string;
  /** First run without a saved draft: the step to open at (the screenshot build uses it). */
  initialStep?: number;
  /** Called once the questionnaire is finished, skipped or (redo) closed. */
  onDone: () => void;
  mode?: OnbMode;
};

/** How long "Your plan is ready" shows before the app opens (as the old first-glass step did). */
const READY_MS = 800;

const toDate = (value: string) => {
  const [hour, minute] = value.split(':').map(Number);
  const date = new Date();
  date.setHours(hour || 0, minute || 0, 0, 0);
  return date;
};
const hhmm = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

export function OnboardingScreen(props: Props) {
  const outer = useTheme();
  const { theme } = useMemo(() => onbTheme(outer), [outer]);
  return (
    <ThemeProvider theme={theme}>
      <Flow {...props} />
    </ThemeProvider>
  );
}

function Flow({ userId, googleName, initialStep = 0, onDone, mode = 'first' }: Props) {
  const { t } = useTranslation();
  const preferences = usePreferences();
  const insets = useSafeAreaInsets();
  const [P, setP] = useState<OnbAnswers | null>(null);
  const [step, setStep] = useState(0);
  const [privacyRead, setPrivacyRead] = useState(mode === 'redo');
  const [aiOn, setAiOn] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState<'done' | 'failed' | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState<TimeKey | null>(null);
  /** Every step change replays the body animation and scrolls to the top (DLN `draw`). */
  const [drawn, setDrawn] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    void (async () => {
      const db = await getDb();
      const loaded = await loadOnboarding(db, userId, googleName);
      if (!alive.current) return;
      setAiOn(loaded.aiOn);
      if (mode === 'first' && loaded.draft) {
        setP(loaded.draft.P);
        setPrivacyRead(loaded.draft.privacyRead);
        setStep(stepIndexOf(parnSteps(mode, loaded.draft.P.goals), loaded.draft.stepId, 0));
      } else {
        setP(loaded.P);
        setStep(Math.max(0, Math.min(initialStep, parnSteps(mode, loaded.P.goals).length - 1)));
      }
    })();
  }, [googleName, initialStep, mode, userId]);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(onDone, READY_MS);
    return () => clearTimeout(timer);
  }, [ready, onDone]);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [drawn]);

  const list = useMemo(() => (P ? parnSteps(mode, P.goals) : []), [P, mode]);
  const id = list[step];

  const go = useCallback(
    (n: number, nextP: OnbAnswers, read: boolean) => {
      setStep(n);
      setDrawn((d) => d + 1);
      setError(null);
      if (mode === 'first') {
        const stepId = parnSteps(mode, nextP.goals)[n];
        void getDb()
          .then((db) => saveDraft(db, userId, { P: nextP, stepId, privacyRead: read }))
          .catch(() => undefined);
      }
    },
    [mode, userId],
  );

  const back = useCallback(() => {
    if (!P || busy || ready) return;
    go(onbBack(step), P, privacyRead);
  }, [P, busy, go, privacyRead, ready, step]);

  const close = useCallback(async () => {
    if (!P || busy || ready) return;
    if (mode === 'redo') {
      onDone();
      return;
    }
    setBusy(true);
    try {
      await skipOnboarding(await getDb(), userId, P.name);
      onDone();
    } catch {
      setError(t('onboarding.errors.save'));
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [P, busy, mode, onDone, ready, t, userId]);

  // Android back: one step back; on a redo's first step it closes; on the first run's first step the phone decides.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step > 0) {
        back();
        return true;
      }
      if (mode === 'redo') {
        onDone();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [back, mode, onDone, step]);

  const finish = async (cur: OnbAnswers) => {
    const db = await getDb();
    const prefs = await getPlanPrefs(db, userId);
    const problem = validateSchedule({ wake: cur.wake, sleep: cur.bed, goalMl: onbResult(cur).profile.daily_goal_ml, slotMinutes: prefs.slotMinutes as SlotMinutes, stopHours: prefs.stopHours });
    if (problem) {
      setError(t(`plan.errors.${problem}`));
      return;
    }
    await finishOnboarding(db, userId, cur, mode === 'first');
    emitWaterChanged();
    emitRemindersChanged();
    emitDayChanged();
    haptic.success();
    if (alive.current) setReady(true);
  };

  const next = async () => {
    if (!P || !id || busy || ready) return;
    setError(null);
    setBusy(true);
    try {
      if (id === 'plan') {
        await finish(P);
        return;
      }
      let read = privacyRead;
      if (id === 'language') await setSetting(await getDb(), `language:${userId}`, preferences.language);
      if (id === 'privacy') {
        read = true;
        setPrivacyRead(true);
      }
      if (id === 'rhythm') {
        const problem = rhythmError(P);
        if (problem) {
          setError(t(`onboarding.errors.${problem}`));
          return;
        }
      }
      if (id === 'notify' && Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      }
      const nextP = onbNextAnswers(P, id);
      setP(nextP);
      go(Math.min(step + 1, parnSteps(mode, nextP.goals).length - 1), nextP, read);
    } catch {
      setError(t('onboarding.errors.save'));
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const skip = () => {
    if (!P || busy || ready) return;
    go(onbSkip(P.goals, step, mode), P, privacyRead);
  };

  // The AI plan: only when Parn's AI is on, and only after the person taps the card that says what it sends.
  // Its picks only change the switches on this step; nothing is saved until "Start tracking".
  const askAi = async () => {
    if (!P || aiBusy) return;
    setAiBusy(true);
    setAiNote(null);
    const cur = clearAiPlan(P);
    const answer = await callAi(supabaseInvoke, aiPlanRequest(cur), AI_PLAN_TIMEOUT_MS);
    if (!alive.current) return;
    const picked = withAiPlan(cur, 'text' in answer ? answer.text : null);
    setP((p) => (p ? { ...p, aiPlan: picked.aiPlan, aiCats: picked.aiCats, show: picked.aiPlan ? {} : p.show } : p));
    setAiNote(picked.aiPlan ? 'done' : 'failed');
    setAiBusy(false);
  };

  const upd = useCallback((f: (p: OnbAnswers) => OnbAnswers) => setP((p) => (p ? f(p) : p)), []);
  const onLanguage = (code: LanguageCode) => preferences.setLanguage(code);

  if (!P || !id)
    return (
      <View style={styles.fill}>
        <OnbBackground />
      </View>
    );

  const btn = onbButtons(step, id, mode, privacyRead);
  const labels = { start: t('onboarding.start'), go: t('onboarding.go'), understand: t('onboarding.privacy.button'), allow: t('onboarding.notifications.allow'), continue: t('onboarding.continue') };
  const nextLabel = ready ? t('onboarding.plan.ready') : labels[btn.next];

  return (
    <View style={styles.fill} testID="onboarding">
      <OnbBackground />
      <StatusBar style="dark" />
      <View style={[styles.fill, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.top}>
          <Dots states={onbDots(list.length, step)} label={t('onboarding.progressLabel', { step: step + 1, total: list.length })} />
          <OnbLink testID="onb-skipall" label={t('onboarding.skipAll')} hidden={!btn.skipAll} onPress={() => void close()} />
        </View>
        <ScrollView ref={scroll} style={styles.fill} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <StepIn key={`${id}:${drawn}`}>
            <StepView id={id} P={P} upd={upd} language={preferences.language} onLanguage={onLanguage} onPickTime={setPicker} aiOn={aiOn} aiBusy={aiBusy} aiNote={aiNote} onAskAi={() => void askAi()} />
          </StepIn>
          {error ? (
            <View accessibilityLiveRegion="polite" style={styles.error}>
              <KitText role="bodySemi" tone="bad">{error}</KitText>
            </View>
          ) : null}
        </ScrollView>
        <View style={styles.foot}>
          <OnbLink testID="onb-back" label={t('onboarding.back')} hidden={!btn.back} onPress={back} />
          {id === 'notify' ? (
            <OnbLink testID="onb-notnow" label={t('onboarding.notifications.notNow')} onPress={skip} />
          ) : (
            <OnbLink testID="onb-skip" label={t('onboarding.skip')} hidden={!btn.skip} onPress={skip} />
          )}
          <OnbPrimary testID="onb-next" label={nextLabel} disabled={busy || aiBusy || ready} onPress={() => void next()} />
        </View>
      </View>
      {picker ? (
        <DateTimePicker
          value={toDate(P[picker])}
          mode="time"
          is24Hour
          onChange={(e, date) => {
            const k = picker;
            setPicker(null);
            if (date && e.type !== 'dismissed') upd((p) => ({ ...p, [k]: hhmm(date) }));
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: 20 },
  body: { flexGrow: 1, paddingTop: 16, paddingBottom: 8, paddingHorizontal: 20 },
  error: { marginTop: 12 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, paddingHorizontal: 20 },
});
