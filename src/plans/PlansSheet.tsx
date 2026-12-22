// Plans (Daily Log Next features/plans): "Plan with AI" and "Write my own" side by side at the top, the form, then the
// plan cards (title, why, a progress bar, the steps line). One plan's page has "Plan" with Back in the header, the plan's
// card, "How to achieve it", its steps (tick, send to the to-dos, remove), an add-step row with a + button, and
// "Adjust with AI" beside "Delete plan" (tap twice). The rules are Daily Log Next's (src/dln/plans); Parn keeps them in
// its own table.
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { BottomSheet, Button, Card, EmptyState, IconButton, Icons, KitText, Tappable, TextField, Tick, useToast } from '../components/kit';
import { motion, useMotionEnabled } from '../theme/motion';
import { size } from '../theme/tokens';
import { flushTodos, getDb, listPlans, planTodos, savePlans } from '../db';
import { todoCollector } from '../db/plans';
import { emitDayChanged } from '../lib/dayEvents';
import { haptic } from '../lib/haptics';
import { dateToKey, keyToDate } from '../logic/dates';
import { dayKey } from '../lib/day';
import { useTheme } from '../theme';
import { activePlans, addStep, createPlan, DELETE_ARM_MS, deleteStep, okDate, planDiff, progress, stepDone, stepToTodo, todoOf, toggleStep, type PlanItem, type PlanTodo } from '../dln/plans/plans';
import { longDay } from '../history/format';

type Props = {
  visible: boolean;
  onClose: () => void;
  userId: string;
  /** Opens the chat with these words sent (Start with AI, Adjust with AI). */
  onOpenChat?: (text: string) => void;
};

/** "today", "tomorrow", a weekday or a date, in the app's words. */
export function niceDay(t: TFunction, lang: string, key: string, now: Date): string {
  if (!okDate(key)) return '';
  const n = planDiff(dayKey(now), key);
  if (n === 0) return t('plans.today');
  if (n === 1) return t('plans.tomorrow');
  if (n === -1) return t('plans.yesterday');
  return longDay(lang, key);
}

export function PlansSheet(props: Props) {
  const { t } = useTranslation();
  // The plan's own page draws its own header ("Plan", Back, close), so the sheet's title row is only for the list.
  const [detail, setDetail] = useState(false);
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose} title={detail ? undefined : t('plans.title')} testID="plans-sheet" toasts>
      {props.visible ? <PlansBody {...props} onDetail={setDetail} /> : null}
    </BottomSheet>
  );
}

/** The progress bar; its width moves over 220 ms (still with reduced motion). */
function Bar({ pct }: { pct: number }) {
  const { colors, radius } = useTheme();
  const animate = useMotionEnabled();
  const w = useSharedValue(pct);
  useEffect(() => { w.set(animate ? withTiming(pct, { duration: motion.base, easing: motion.ease }) : pct); }, [pct, animate, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.get()}%` }));
  return (
    <View style={[styles.bar, { backgroundColor: colors.surface2, borderRadius: radius.pill }]} accessible={false}>
      <Animated.View style={[styles.fill, { backgroundColor: colors.accent, borderRadius: radius.pill }, fill]} />
    </View>
  );
}

function PlansBody({ onClose, userId, onOpenChat, onDetail }: Props & { onDetail: (on: boolean) => void }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const theme = useTheme();
  const { colors, radius } = theme;
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [todos, setTodos] = useState<PlanTodo[]>([]);
  const [open, setOpenState] = useState<string | null>(null);
  const [form, setForm] = useState(false);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [picking, setPicking] = useState(false);
  const [titleError, setTitleError] = useState<string | undefined>();
  const [step, setStep] = useState('');
  const [stepFocus, setStepFocus] = useState(false);
  const [sure, setSure] = useState(false);
  const sureT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lang = i18n.language;
  const now = new Date();

  const setOpen = (id: string | null) => { setOpenState(id); onDetail(!!id); };

  const load = useCallback(async () => {
    const db = await getDb();
    const [p, td] = await Promise.all([listPlans(db, userId), planTodos(db, userId)]);
    setPlans(p);
    setTodos(td);
  }, [userId]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  useEffect(() => () => { if (sureT.current) clearTimeout(sureT.current); onDetail(false); }, [onDetail]);

  const close = () => { setOpen(null); setForm(false); setSure(false); onClose(); };
  const inChat = (text: string) => { close(); onOpenChat?.(text); };

  /** Changes one plan (a copy), saves the list and any to-dos the change made. */
  const change = async (id: string, fn: (p: PlanItem, add: ReturnType<typeof todoCollector>['add']) => string | null | void) => {
    const list = plans.map((p) => ({ ...p, steps: p.steps.map((s) => ({ ...s })) }));
    const plan = list.find((p) => p.id === id);
    if (!plan) return;
    const at = new Date();
    const todo = todoCollector(at);
    const msg = fn(plan, todo.add);
    const db = await getDb();
    await flushTodos(db, userId, todo.pending, at);
    await savePlans(db, userId, list, at);
    emitDayChanged();
    await load();
    if (msg) toast({ message: msg, kind: 'success' });
  };

  const create = async () => {
    const r = createPlan(plans, title, due, new Date());
    if (!r.ok) { setTitleError(t('plans.nameError')); haptic.warn(); return; }
    await savePlans(await getDb(), userId, r.plans);
    emitDayChanged();
    haptic.success();
    setTitle('');
    setDue('');
    setForm(false);
    await load();
    setOpen(r.plan.id);
  };

  const addTheStep = (planId: string) => {
    if (!step.trim()) return;
    const v = step;
    setStep('');
    void change(planId, (p) => { addStep(p, v); });
  };

  const plan = open ? plans.find((p) => p.id === open) ?? null : null;

  if (plan) {
    const g = progress(plan, todos);
    return (
      <View style={styles.wrap}>
        <View style={styles.head}>
          <KitText size="title" role="bodyBold" header style={styles.grow}>{t('plans.planTitle')}</KitText>
          <Button small variant="ghost" label={t('plans.back')} onPress={() => { setOpen(null); setSure(false); }} testID="plan-back" />
          <IconButton icon={Icons.X} label={t('kit.close')} variant="plain" onPress={close} testID="plan-close" />
        </View>
        <Card>
          <View style={styles.cardBody}>
            <KitText size="subhead" role="bodyBold" header>{plan.title}</KitText>
            {plan.why ? <KitText size="label" tone="text2">{plan.why}</KitText> : null}
            <Bar pct={g.pct} />
            <KitText size="label" tone="text2">{plan.due ? t('plans.doneOfGoal', { d: g.d, n: g.n, day: niceDay(t, lang, plan.due, now) }) : t('plans.doneOf', { d: g.d, n: g.n })}</KitText>
          </View>
        </Card>
        {plan.how ? (
          <View style={[styles.how, { borderLeftColor: colors.accentSoft }]} testID="plan-how">
            <KitText role="bodyBold" header>{t('plans.how')}</KitText>
            <KitText size="label" tone="text2">{plan.how}</KitText>
          </View>
        ) : null}
        <Card testID="plan-steps" style={styles.stepsCard}>
          {plan.steps.length ? plan.steps.map((st, i) => {
            const done = stepDone({ ...st }, todos);
            const linked = st.todoId ? todoOf(st, todos) : null;
            return (
              <View key={st.id}>
                {i ? <View style={[styles.line, { backgroundColor: colors.line }]} /> : null}
                <View style={styles.step} testID={`plan-step-${st.id}`}>
                  <Tick
                    label={done ? t('plans.markOpen', { text: st.text }) : t('plans.markDone', { text: st.text })}
                    checked={done}
                    onChange={() => void change(plan.id, (p) => {
                      const r = toggleStep(p, st.id, todos, new Date());
                      if (r.toast) { haptic.success(); return t('plans.complete'); }
                      return null;
                    })}
                    testID={`plan-tick-${st.id}`}
                  />
                  <View style={styles.grow}>
                    <KitText tone={done ? 'text3' : 'text'} style={done ? styles.struck : null}>{st.text}</KitText>
                    {st.due ? <KitText size="caption" tone="text2">{niceDay(t, lang, st.due, now)}</KitText> : null}
                  </View>
                  {done ? null : linked ? (
                    <KitText size="caption" role="bodySemi" tone="good">{t('plans.inTodos')}</KitText>
                  ) : (
                    <Button small variant="ghost" label={t('plans.toTodo')} onPress={() => void change(plan.id, (p, add) => {
                      const s2 = p.steps.find((x) => x.id === st.id);
                      if (!s2 || !stepToTodo(s2, new Date(), add)) return null;
                      const d = s2.due && planDiff(dayKey(new Date()), s2.due) >= 0 ? s2.due : dayKey(new Date());
                      return t('plans.addedTodo', { day: niceDay(t, lang, d, new Date()) });
                    })} testID={`plan-todo-${st.id}`} />
                  )}
                  <IconButton icon={Icons.X} label={t('plans.removeStep', { text: st.text })} variant="plain" onPress={() => void change(plan.id, (p) => { deleteStep(p, st.id); })} testID={`plan-del-${st.id}`} />
                </View>
              </View>
            );
          }) : <KitText tone="text2" style={styles.noSteps}>{t('plans.noSteps')}</KitText>}
        </Card>
        <View style={styles.addRow}>
          <TextInput
            value={step}
            onChangeText={setStep}
            maxLength={100}
            placeholder={t('plans.addStep')}
            placeholderTextColor={colors.text3}
            accessibilityLabel={t('plans.addStep')}
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={() => addTheStep(plan.id)}
            onFocus={() => setStepFocus(true)}
            onBlur={() => setStepFocus(false)}
            style={[theme.text('body'), styles.input, { color: colors.text, backgroundColor: stepFocus ? colors.surface : colors.surface2, borderColor: stepFocus ? colors.accent : 'transparent', borderRadius: radius.input }]}
            testID="plan-new-step"
          />
          <IconButton icon={Icons.Plus} variant="accent" label={t('plans.addStepButton')} onPress={() => addTheStep(plan.id)} testID="plan-add-step" />
        </View>
        <View style={styles.pair}>
          {onOpenChat ? <View style={styles.grow}><Button full variant="secondary" label={t('plans.adjustAi')} onPress={() => inChat(t('plans.adjustText', { title: plan.title }))} testID="plan-adjust" /></View> : null}
          <View style={styles.grow}>
            <Button full variant="danger" label={sure ? t('plans.tapAgain') : t('plans.delete')} onPress={() => {
              if (!sure) {
                haptic.tick();
                setSure(true);
                if (sureT.current) clearTimeout(sureT.current);
                sureT.current = setTimeout(() => setSure(false), DELETE_ARM_MS);
                return;
              }
              haptic.warn();
              setSure(false);
              setOpen(null);
              void getDb().then((db) => savePlans(db, userId, plans.filter((p) => p.id !== plan.id))).then(() => { emitDayChanged(); return load(); }).then(() => toast({ message: t('plans.deleted'), kind: 'warning' }));
            }} testID="plan-delete" />
          </View>
        </View>
      </View>
    );
  }

  const active = activePlans(plans);
  const done = plans.filter((p) => p.doneAt);
  const card = (p: PlanItem) => {
    const g = progress(p, todos);
    const next = p.steps.find((s) => !stepDone({ ...s }, todos));
    const line = [t('plans.stepsOf', { d: g.d, n: g.n }), p.due ? t('plans.goal', { day: niceDay(t, lang, p.due, now) }) : '', next ? t('plans.next', { text: next.text }) : ''].filter(Boolean).join(' · ');
    return (
      <Tappable key={p.id} label={[p.title, p.why, line].filter(Boolean).join('. ')} onPress={() => setOpen(p.id)} pressScale={1} pressedStyle={{ backgroundColor: colors.surfacePress }} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card }, theme.shadow(1)]} testID={`plan-${p.id}`}>
        <KitText size="subhead" role="bodyBold">{p.title}</KitText>
        {p.why ? <KitText size="label" tone="text2">{p.why}</KitText> : null}
        <Bar pct={g.pct} />
        <KitText size="caption" tone="text2">{line}</KitText>
      </Tappable>
    );
  };
  const toggleForm = () => { setForm(!form); setTitleError(undefined); };

  return (
    <View style={styles.wrap}>
      {!plans.length && !form ? (
        <>
          <EmptyState icon={Icons.Target} title={t('plans.emptyTitle')} body={t('plans.emptyText')} actionLabel={onOpenChat ? t('plans.startAi') : t('plans.writeOwn')} onAction={() => (onOpenChat ? inChat(t('plans.startText')) : setForm(true))} />
          {onOpenChat ? <Button full variant="ghost" label={t('plans.orOwn')} onPress={toggleForm} testID="plans-own" /> : null}
        </>
      ) : (
        <View style={styles.pair}>
          {onOpenChat ? <View style={styles.grow}><Button full variant={form ? 'secondary' : 'primary'} label={t('plans.withAi')} onPress={() => inChat(t('plans.startText'))} testID="plans-ai" /></View> : null}
          <View style={styles.grow}><Button full variant="outline" label={t('plans.writeOwn')} onPress={toggleForm} testID="plans-new" /></View>
        </View>
      )}
      {form ? (
        <Card testID="plans-form">
          <View style={styles.form}>
            <TextField label={t('plans.name')} value={title} onChangeText={(v) => { setTitle(v.slice(0, 60)); setTitleError(undefined); }} placeholder={t('plans.namePlaceholder')} error={titleError} testID="plans-name" />
            <View style={styles.field}>
              <KitText size="label" role="bodySemi" tone="text2">{t('plans.goalDate')}</KitText>
              <Tappable label={`${t('plans.goalDate')}, ${due ? longDay(lang, due) : t('plans.noDate')}`} onPress={() => setPicking(true)} pressScale={1} pressedStyle={{ backgroundColor: colors.surfacePress }} style={[styles.date, { backgroundColor: colors.surface2, borderRadius: radius.input }]} testID="plans-date">
                <KitText style={styles.grow}>{due ? longDay(lang, due) : t('plans.noDate')}</KitText>
                <Icons.CalendarIcon size={size.iconSm} color={colors.text2} />
              </Tappable>
            </View>
            <Button full label={t('plans.create')} onPress={() => void create()} testID="plans-create" />
          </View>
        </Card>
      ) : null}
      {active.map(card)}
      {done.length ? (
        <>
          <KitText size="label" role="bodySemi" tone="text2" header style={styles.doneHead}>{t('plans.done')}</KitText>
          {done.map(card)}
        </>
      ) : null}
      {picking ? (
        <DateTimePicker
          value={keyToDate(due || dayKey(new Date()))}
          mode="date"
          minimumDate={keyToDate(dayKey(new Date()))}
          onChange={(_, date) => {
            setPicking(false);
            if (date) setDue(dateToKey(date));
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, paddingBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardBody: { gap: 8 },
  bar: { height: 8, overflow: 'hidden' },
  fill: { height: 8 },
  how: { gap: 4, paddingLeft: 16, borderLeftWidth: 4 },
  // Daily Log Next's .pl-steps-card (8 by 16) and .pl-step: a thin line between steps, no extra space around it.
  stepsCard: { paddingVertical: 8, gap: 0 },
  line: { height: size.line },
  noSteps: { paddingVertical: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: size.tap, paddingVertical: 8 },
  struck: { textDecorationLine: 'line-through' },
  grow: { flex: 1 },
  pair: { flexDirection: 'row', gap: 8 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minHeight: size.control, paddingHorizontal: 16, paddingVertical: 8, borderWidth: 1 },
  card: { padding: 16, gap: 8, borderWidth: 1 },
  form: { gap: 16 },
  field: { gap: 8 },
  date: { minHeight: size.control, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  doneHead: { marginTop: 12 },
});
