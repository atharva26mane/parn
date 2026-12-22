// Daily Log Next's Track signal (features/water/SignalSheet): a lead line, a Quick log card (one tap logs a bathroom
// visit), Urine colour with 8 drops, Body, Mood and cravings with faces, Anything else, and "Save N signals". After
// saving, a Saved view in place: the tick, the words, "What helps now", the water plan's next sip, Ask AI and Done.
// Saved as one How I feel record (data, not a note); the water plan reads the water signals from it. 5 seconds to undo.
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Glimmer, Glyph, KitText, MoodShape, Tappable, TextField, useToast, type IconName } from '../components/kit';
import { AiMark } from '../components/AiMark';
import { Drop } from '../checkin/deckArt';
import { URINE_COLS } from '../checkin/deck';
import { Lift } from '../checkin/Lift';
import { getDb } from '../db';
import { C } from '../dln/design/jsPalette';
import { saveOps, undoSaved } from '../home/saveCards';
import { haptic } from '../lib/haptics';
import { loadPlan } from '../lib/planData';
import { BODY_ROWS, MIND_ROWS, MOODS, NOTE_MAX, answerCount, signalTips, type BodyRow, type MindRow, type SignalAnswers } from '../logic/trackSignal';
import { useTheme, type Palette } from '../theme/core';
import { useMotionEnabled } from '../theme/motion';
import { size } from '../theme/tokens';
import { choiceWords, signalAskMessage, signalPlanLine, signalResultTitle, signalResultWords, signalSaveButton } from './describe';
import { UrineQuick } from './UrineQuick';

/** DLN tips' dot colours, by tip. The words beside each dot carry the meaning. */
const TIP_DOT: Record<string, string> = {
  urineClear: C.c_4f9db8,
  urineBrown: C.c_b4552d,
  urineDark: C.c_e07a2c,
  drinkNow: C.c_e07a2c,
  headache: C.c_b4552d,
  headacheStrong: C.c_b4552d,
  dizzy: C.c_b4552d,
  tired: C.c_4b3d8f,
  sweat: C.c_1f5f80,
  cramps: C.c_1f5f80,
  sweet: C.c_8a2d50,
  salty: C.c_1f5f80,
  hunger: C.c_2d6a3e,
  stress: C.c_4b3d8f,
  lowMood: C.c_4b3d8f,
  allFine: C.c_1d6a33,
};
/** DLN TS_GLIM: the sparkles from the tick after Save. */
const TS_GLIM = [C.c_7ee0c3, C.c_6aa8ff, C.c_ffd27a];
/** DLN tsPop: the tick grows from 0.4 over 600 ms on a springy curve. */
const TICK = { duration: 600, easing: Easing.bezier(0.2, 0.9, 0.25, 1.5) };
const BIG = 48;
const HEAD_ICON = 32;
const DROP_H = 52;
const DROP_MAX_W = 39;
const DOT = 6;
const SEG_MIN = 58;
const FACE = 32;
const TIP_DOT_SIZE = 10;

function tickIn() {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.4 }] },
    animations: { opacity: withTiming(1, TICK), transform: [{ scale: withTiming(1, TICK) }] },
  };
}

/** One DLN .ts-card: an icon in a tinted circle, a title, then its body. */
function SigCard({ icon, tint, ink, title, children, testID }: { icon: IconName; tint: keyof Palette; ink: keyof Palette; title: string; children: ReactNode; testID?: string }) {
  const theme = useTheme();
  const { colors, radius } = theme;
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.card }, theme.shadow(1)]} testID={testID}>
      <View style={styles.cardHead}>
        <View style={[styles.cardIcon, { backgroundColor: colors[tint], borderRadius: radius.pill }]}>
          <Glyph name={icon} size={size.iconSm} color={colors[ink]} />
        </View>
        <KitText size="subhead" role="bodyBold" header>{title}</KitText>
      </View>
      {children}
    </View>
  );
}

type Props = {
  userId: string;
  /** Ask AI: close the sheet and send this message to the chat. */
  onAsk?: (message: string) => void;
  /** Done on the Saved view, and after Undo. */
  onDone: () => void;
};

export function SignalPanel({ userId, onAsk, onDone }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const toast = useToast();
  const moving = useMotionEnabled();
  const [a, setA] = useState<SignalAnswers>({});
  const [view, setView] = useState<'form' | 'done'>('form');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [plan, setPlan] = useState<string | null>(null);
  const [dropsW, setDropsW] = useState(0);

  // After saving, the plan line reads the plan again (the signals just saved move the next sip).
  useEffect(() => {
    if (view !== 'done') return;
    let live = true;
    void getDb()
      .then((db) => loadPlan(db, userId, new Date()))
      .then(({ plan: p }) => { if (live) setPlan(signalPlanLine(t, p.nextSip, new Date())); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [t, userId, view]);

  /** Tapping the chosen choice again clears it (DLN toggleAnswer). */
  const pick = (k: keyof SignalAnswers, v: number) => {
    haptic.tick();
    setA((p) => ({ ...p, [k]: p[k] === v ? undefined : v }));
  };

  const count = answerCount(a);
  const sb = signalSaveButton(t, count);
  const words = signalResultWords(t, a);
  const note = a.note?.trim() ?? '';

  const save = async () => {
    if (busy || !count) return;
    setBusy(true);
    setFailed(false);
    try {
      const answers: SignalAnswers = { ...a, note: note || undefined };
      const saved = await saveOps(userId, [{ table: 'feel', answers, at: null }]);
      haptic.success();
      setView('done');
      toast({ message: t('add.signal.savedToast'), kind: 'success', actionLabel: t('home.undo'), onAction: () => { void undoSaved(userId, saved); onDone(); } });
    } catch {
      setFailed(true);
      haptic.warn();
    } finally {
      setBusy(false);
    }
  };

  const row = (r: BodyRow | MindRow, steps: number) => {
    const labels = choiceWords(t, r);
    const label = t(`add.signal.rows.${r}`);
    return (
      <View key={r} style={[styles.row, { borderTopColor: colors.line }]}>
        <KitText role="bodySemi" style={styles.rowLabel}>{label}</KitText>
        <View style={[styles.seg, { backgroundColor: colors.surface2, borderRadius: radius.md }]} accessibilityRole="radiogroup" accessibilityLabel={label}>
          {Array.from({ length: steps }, (_, i) => {
            const on = a[r] === i;
            return (
              <Tappable key={i} label={`${label}: ${labels[i] ?? ''}`} role="radio" state={{ checked: on }} hapticKind="none" onPress={() => pick(r, i)} testID={`signal-${r}-${i}`} style={[styles.segBtn, { borderRadius: radius.sm, backgroundColor: on ? colors.accent : 'transparent' }]}>
                <KitText size="label" role="bodyBold" tone={on ? 'onAccent' : 'text2'}>{labels[i] ?? ''}</KitText>
              </Tappable>
            );
          })}
        </View>
      </View>
    );
  };

  if (view === 'done') {
    const tips = signalTips(a);
    return (
      <View style={styles.wrap} testID="signal-done">
        <View style={styles.doneHead} accessibilityLiveRegion="polite">
          <View style={styles.bigBox}>
            <Animated.View entering={moving ? tickIn : undefined} style={[styles.big, { backgroundColor: colors.good, borderRadius: radius.pill }]}>
              <Glyph name="check" size={size.iconLg} color={colors.onAccent} />
            </Animated.View>
            <Glimmer x={BIG / 2} y={BIG / 2} n={16} colors={TS_GLIM} />
          </View>
          <KitText size="title" role="displayBold" align="center" header>{t('add.signal.saved')}</KitText>
          <KitText tone="text2" align="center">{signalResultTitle(t, words)}</KitText>
        </View>
        <SigCard icon="sparkle" tint="warnSoft" ink="warn" title={t('add.signal.helpsNow')} testID="signal-tips">
          {tips.map((tip, i) => (
            <View key={tip.code} style={[styles.tip, i ? { borderTopColor: colors.line, borderTopWidth: size.line } : null]}>
              <View style={[styles.tipDot, { backgroundColor: TIP_DOT[tip.code] ?? colors.good, borderRadius: radius.pill }]} />
              <KitText style={styles.grow}>{t(`add.signal.tips.${tip.code}`)}</KitText>
            </View>
          ))}
        </SigCard>
        {plan ? (
          <SigCard icon="drop" tint="waterSoft" ink="catWater" title={t('add.signal.planTitle')} testID="signal-plan">
            <View style={styles.planText}>
              <KitText size="subhead" role="bodyBold">{plan}</KitText>
              <KitText size="label" tone="text2">{t('add.signal.planSub')}</KitText>
            </View>
          </SigCard>
        ) : null}
        <KitText size="caption" tone="text3">{t('add.signal.notMedical')}</KitText>
        <View style={styles.bar}>
          {onAsk ? (
            <Tappable label={t('add.signal.askAi')} onPress={() => onAsk(signalAskMessage(t, words, note))} testID="signal-ask" style={[styles.ai, { borderColor: colors.line, backgroundColor: colors.surface, borderRadius: radius.btn }]}>
              <AiMark size={size.iconMd} />
              <KitText role="bodyBold">{t('add.signal.askAi')}</KitText>
            </Tappable>
          ) : null}
          <View style={styles.grow}><Button full label={t('add.signal.done')} onPress={onDone} testID="signal-finish" /></View>
        </View>
      </View>
    );
  }

  const u = a.urine;
  const names = t('checkin.deck.urine.names', { returnObjects: true }) as string[];
  const cell = dropsW ? dropsW / URINE_COLS.length : 0;
  const dropW = Math.min(Math.max(cell - 6, 0), DROP_MAX_W);
  const faceLabels = MOODS.map((m) => t(`home.mood.${m}`));
  return (
    <View style={styles.wrap} testID="signal-form">
      {failed ? <Alert tone="warn" title={t('add.signal.saveFailed')} /> : null}
      <KitText size="subhead" tone="text2">{t('add.signal.lead')}</KitText>
      <SigCard icon="toilet" tint="waterSoft" ink="catWater" title={t('add.signal.quickTitle')} testID="signal-quick">
        <UrineQuick userId={userId} />
      </SigCard>
      <SigCard icon="drop" tint="waterSoft" ink="catWater" title={t('add.signal.urine')}>
        <View style={styles.drops} accessibilityRole="radiogroup" accessibilityLabel={t('add.signal.urine')} onLayout={(e) => setDropsW(e.nativeEvent.layout.width)}>
          {URINE_COLS.map((col, i) => (
            <Tappable key={col} label={names[i] ?? ''} role="radio" state={{ checked: u === i }} hapticKind="none" onPress={() => pick('urine', i)} testID={`signal-urine-${i}`} style={styles.drop}>
              <Lift on={u === i} kind="drop">{dropW ? <Drop color={C[col]} width={dropW} /> : null}</Lift>
              <View style={[styles.dropDot, { borderRadius: radius.pill, backgroundColor: u === i ? colors.text : 'transparent' }]} />
            </Tappable>
          ))}
        </View>
        <View style={styles.scale}>
          <KitText size="caption" tone="text2">{t('checkin.deck.urine.clear')}</KitText>
          <KitText size="caption" tone="text2">{t('checkin.deck.urine.dark')}</KitText>
        </View>
        <View accessibilityLiveRegion="polite">
          {u != null ? <KitText size="label" role="bodyBold">{`${names[u] ?? ''}.`}</KitText> : <KitText size="label">{t('add.signal.skipNote')}</KitText>}
        </View>
      </SigCard>
      <SigCard icon="heart" tint="warnSoft" ink="catBody" title={t('add.signal.body')}>
        <View>{(Object.entries(BODY_ROWS) as [BodyRow, number][]).map(([r, n]) => row(r, n))}</View>
      </SigCard>
      <SigCard icon="mood" tint="accentSoft" ink="catMood" title={t('add.signal.moodTitle')}>
        <View style={styles.faces} accessibilityRole="radiogroup" accessibilityLabel={t('add.signal.mood')}>
          {faceLabels.map((label, i) => {
            const on = a.mood === i;
            return (
              <Tappable key={label} label={label} role="radio" state={{ checked: on }} hapticKind="none" onPress={() => pick('mood', i)} testID={`signal-mood-${i}`} style={[styles.face, { borderRadius: radius.md, backgroundColor: on ? colors.accentSoft : colors.surface2, borderColor: on ? colors.accent : 'transparent' }]}>
                <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                  <MoodShape value={i + 1} width={FACE} />
                </View>
                <KitText size="caption" role="bodySemi" tone={on ? 'accent' : 'text2'} align="center">{label}</KitText>
              </Tappable>
            );
          })}
        </View>
        <View>{(Object.entries(MIND_ROWS) as [MindRow, number][]).map(([r, n]) => row(r, n))}</View>
      </SigCard>
      <SigCard icon="edit" tint="surface2" ink="text" title={t('add.signal.noteTitle')}>
        <TextField label={t('add.signal.noteTitle')} value={a.note ?? ''} onChangeText={(v) => setA((p) => ({ ...p, note: v }))} placeholder={t('add.signal.notePlaceholder')} maxLength={NOTE_MAX} multiline testID="signal-note" />
      </SigCard>
      <KitText size="caption" tone="text3">{t('add.signal.notMedical')}</KitText>
      <Button full label={sb.label} disabled={sb.disabled || busy} loading={busy} onPress={() => void save()} testID="signal-save" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  grow: { flex: 1 },
  card: { padding: 16, gap: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardIcon: { width: HEAD_ICON, height: HEAD_ICON, alignItems: 'center', justifyContent: 'center' },
  drops: { flexDirection: 'row' },
  drop: { flex: 1, height: DROP_H + DOT + 8, minHeight: size.tap, alignItems: 'center', justifyContent: 'flex-end', gap: 4, minWidth: 0 },
  dropDot: { width: DOT, height: DOT },
  scale: { flexDirection: 'row', justifyContent: 'space-between' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: size.line },
  rowLabel: { flex: 1, minWidth: SEG_MIN * 2 },
  seg: { flexDirection: 'row', gap: 4, padding: 4 },
  segBtn: { minWidth: SEG_MIN, minHeight: size.tap, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  faces: { flexDirection: 'row', gap: 8 },
  face: { flex: 1, minHeight: size.tap + 32, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 8, borderWidth: size.line },
  doneHead: { alignItems: 'center', gap: 4, paddingTop: 16 },
  bigBox: { width: BIG, height: BIG, marginBottom: 8 },
  big: { width: BIG, height: BIG, alignItems: 'center', justifyContent: 'center' },
  tip: { flexDirection: 'row', gap: 12, paddingVertical: 12 },
  tipDot: { width: TIP_DOT_SIZE, height: TIP_DOT_SIZE, marginTop: 8 },
  planText: { gap: 4 },
  bar: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  ai: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: size.control, paddingHorizontal: 20, borderWidth: size.line },
});
