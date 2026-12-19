// Plans (Daily Log Next features/plans): a list of big goals with their progress, and one plan's page with its steps
// (tick, send to the to-dos, remove), "Add a step" and "Delete plan" (tap twice). "Write my own" makes a plan with a
// name and an optional goal date. The rules are Daily Log Next's (src/dln/plans); Parn keeps them in its own table.
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { BottomSheet, Button, Card, Divider, EmptyState, IconButton, Icons, KitText, Tappable, TextField, Tick, useToast } from '../components/kit';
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

export function PlansSheet({ visible, onClose, userId, onOpenChat }: Props) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { colors, radius } = useTheme();
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [todos, setTodos] = useState<PlanTodo[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState(false);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [picking, setPicking] = useState(false);
  const [titleError, setTitleError] = useState<string | undefined>();
  const [step, setStep] = useState('');
  const [sure, setSure] = useState(false);
  const sureT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lang = i18n.language;
  const now = new Date();

  const load = useCallback(async () => {
    const db = await getDb();
    const [p, td] = await Promise.all([listPlans(db, userId), planTodos(db, userId)]);
    setPlans(p);
    setTodos(td);
  }, [userId]);

  useEffect(() => {
    if (!visible) return;
    void Promise.resolve().then(load);
  }, [visible, load]);
  useEffect(() => () => { if (sureT.current) clearTimeout(sureT.current); }, []);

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

  const plan = open ? plans.find((p) => p.id === open) ?? null : null;

  if (plan) {
    const g = progress(plan, todos);
    return (
      <BottomSheet visible={visible} onClose={close} title={t('plans.title')} testID="plans-sheet">
        <View style={styles.wrap}>
          <View style={styles.back}><Button small variant="ghost" icon={Icons.CaretLeft} label={t('plans.back')} onPress={() => { setOpen(null); setSure(false); }} testID="plan-back" /></View>
          <Card>
            <KitText size="title" role="bodyBold" header>{plan.title}</KitText>
            {plan.why ? <KitText tone="text2">{plan.why}</KitText> : null}
            <View style={[styles.bar, { backgroundColor: colors.surface2, borderRadius: radius.pill }]}>
              <View style={[styles.fill, { width: `${g.pct}%`, backgroundColor: colors.accent, borderRadius: radius.pill }]} />
            </View>
            <KitText size="label" tone="text2">{plan.due ? t('plans.doneOfGoal', { d: g.d, n: g.n, day: niceDay(t, lang, plan.due, now) }) : t('plans.doneOf', { d: g.d, n: g.n })}</KitText>
          </Card>
          {plan.how ? (
            <Card title={t('plans.how')}>
              <KitText>{plan.how}</KitText>
            </Card>
          ) : null}
          <Card testID="plan-steps">
            {plan.steps.length ? plan.steps.map((st, i) => {
              const done = stepDone({ ...st }, todos);
              const linked = st.todoId ? todoOf(st, todos) : null;
              return (
                <View key={st.id}>
                  {i ? <Divider /> : null}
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
                      <KitText tone={done ? 'text3' : 'text'}>{st.text}</KitText>
                      {st.due ? <KitText size="caption" tone="text2">{niceDay(t, lang, st.due, now)}</KitText> : null}
                    </View>
                    {done ? null : linked ? (
                      <KitText size="caption" tone="text2">{t('plans.inTodos')}</KitText>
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
            }) : <KitText tone="text2">{t('plans.noSteps')}</KitText>}
          </Card>
          <View style={styles.row}>
            <View style={styles.grow}>
              <TextField label={t('plans.addStep')} value={step} onChangeText={setStep} maxLength={100} placeholder={t('plans.stepPlaceholder')} onSubmitEditing={() => {
                if (!step.trim()) return;
                const v = step;
                setStep('');
                void change(plan.id, (p) => { addStep(p, v); });
              }} testID="plan-new-step" />
            </View>
          </View>
          <Button full variant="secondary" icon={Icons.Plus} label={t('plans.addStepButton')} disabled={!step.trim()} onPress={() => {
            const v = step;
            setStep('');
            void change(plan.id, (p) => { addStep(p, v); });
          }} testID="plan-add-step" />
          {onOpenChat ? <Button full variant="secondary" icon={Icons.Sparkle} label={t('plans.adjustAi')} onPress={() => inChat(t('plans.adjustText', { title: plan.title }))} testID="plan-adjust" /> : null}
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
      </BottomSheet>
    );
  }

  const active = activePlans(plans);
  const done = plans.filter((p) => p.doneAt);
  const card = (p: PlanItem) => {
    const g = progress(p, todos);
    const next = p.steps.find((s) => !stepDone({ ...s }, todos));
    const line = [t('plans.doneOf', { d: g.d, n: g.n }), p.due ? t('plans.goal', { day: niceDay(t, lang, p.due, now) }) : '', next ? t('plans.next', { text: next.text }) : ''].filter(Boolean).join(' · ');
    return (
      <Tappable key={p.id} label={`${p.title}. ${line}`} onPress={() => setOpen(p.id)} pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.card }]} testID={`plan-${p.id}`}>
        <View style={styles.cardTop}>
          <KitText role="bodyBold" style={styles.grow}>{p.title}</KitText>
          <KitText size="label" role="bodyBold" tone="text2" tabular>{`${g.pct}%`}</KitText>
        </View>
        <KitText size="caption" tone="text2">{line}</KitText>
      </Tappable>
    );
  };

  return (
    <BottomSheet visible={visible} onClose={close} title={t('plans.title')} testID="plans-sheet">
      <View style={styles.wrap}>
        {!plans.length && !form ? (
          <>
            <EmptyState icon={Icons.Target} title={t('plans.emptyTitle')} body={t('plans.emptyText')} actionLabel={onOpenChat ? t('plans.startAi') : t('plans.writeOwn')} onAction={() => (onOpenChat ? inChat(t('plans.startText')) : setForm(true))} />
            {onOpenChat ? <Button full variant="ghost" label={t('plans.orOwn')} onPress={() => setForm(true)} testID="plans-own" /> : null}
          </>
        ) : null}
        {active.map(card)}
        {plans.length && !form && onOpenChat ? <Button full icon={Icons.Sparkle} label={t('plans.startAi')} onPress={() => inChat(t('plans.startText'))} testID="plans-ai" /> : null}
        {plans.length && !form ? <Button full variant="secondary" icon={Icons.Plus} label={t('plans.writeOwn')} onPress={() => setForm(true)} testID="plans-new" /> : null}
        {form ? (
          <Card testID="plans-form">
            <TextField label={t('plans.name')} value={title} onChangeText={(v) => { setTitle(v); setTitleError(undefined); }} maxLength={60} placeholder={t('plans.namePlaceholder')} error={titleError} testID="plans-name" />
            <Tappable label={t('plans.goalDate')} onPress={() => setPicking(true)} pressedStyle={{ backgroundColor: colors.surface2 }} style={[styles.date, { backgroundColor: colors.surface2, borderRadius: radius.md }]} testID="plans-date">
              <KitText size="label" role="bodySemi" tone="text2">{t('plans.goalDate')}</KitText>
              <KitText>{due ? longDay(lang, due) : t('plans.noDate')}</KitText>
            </Tappable>
            <View style={styles.row}>
              <View style={styles.grow}><Button full variant="outline" label={t('plans.cancel')} onPress={() => { setForm(false); setTitle(''); setDue(''); }} /></View>
              <View style={styles.grow}><Button full label={t('plans.create')} onPress={() => void create()} testID="plans-create" /></View>
            </View>
          </Card>
        ) : null}
        {done.length ? (
          <>
            <KitText size="label" role="bodyBold" tone="text2" header>{t('plans.done')}</KitText>
            {done.map(card)}
          </>
        ) : null}
      </View>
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
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, paddingBottom: 8 },
  back: { alignItems: 'flex-start' },
  bar: { height: 8, overflow: 'hidden', marginTop: 8 },
  fill: { height: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', gap: 8 },
  card: { padding: 16, gap: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  date: { padding: 12, gap: 4, marginVertical: 12 },
});
