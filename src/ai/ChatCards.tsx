// The cards under an AI answer, drawn like Daily Log Next's AI page (src/features/ai/ChatLog.tsx there):
// one card for one thing, with its picture (glass and ring, meal chips, pill, to-do, clock), Skip and Add;
// several things share one card with rows and an Add all button. A saved card shows its state in a footer.
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button, Glyph, KitText, Stepper, Tappable } from '../components/kit';
import { formatTime } from '../lib/water';
import { MealLinkEdit } from '../reminders/MealLinkEdit';
import type { MealLink } from '../reminders/mealLink';
import { mealWhen } from '../add/describe';
import { useTheme } from '../theme/core';
import { motion } from '../theme/motion';
import { size } from '../theme/tokens';
import { BellRing, CARD_COL, ChipPop, Glass, GoalRing, PillArt, PillTumble, PlanSteps, ReminderClock, TodoDrop } from './chatArt';
import { CARD_RISE_MS, Rise, UndoLine } from './chatMotion';
import { foodChips, mealOfHour, PLAN_STEPS_MAX, reminderPassed } from './chatPage';
import { CUPS_MAX, CUPS_MIN, drinkOf, drinkText, drinkTitle } from './drink';
import { describeProposal, type LineSplit } from './describe';
import type { ChatState } from './state';
import type { Proposal } from './turn';

export type CardMark = { msg: number; card: number };
/** Cards saved in the last few seconds: their footer shows Undo and a line that runs out at `until`. */
export type UndoLive = { until: number; marks: CardMark[] };

type Props = {
  msgId: number;
  proposals: Proposal[];
  state?: ChatState;
  goalMl: number;
  onAdd: (marks: CardMark[]) => void;
  onSkip: (mark: CardMark) => void;
  onLink: (mark: CardMark, link: MealLink) => void;
  onEdit: (mark: CardMark, text: string) => void;
  /** "Set for tomorrow" on a one-time reminder whose time today has gone. */
  onTomorrow?: (mark: CardMark) => void;
  /** The drink card's cups stepper: the card's words become "2 cups coffee". */
  onCups?: (mark: CardMark, text: string) => void;
  undo?: UndoLive | null;
  onUndo?: () => void;
};

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');
const hhmm = (d: Date | null) => (d ? formatTime(d) : '');

/** The small grey line at the top of a card, like "Water · 10:18" or "Reminder · every day". In a card of several
 * things (no pictures) a food line also names the meal and a drink reads "Drink · 23:00 · caffeine", as in DLN. */
function cardLabel(t: TFunction, p: Proposal, s: ChatState | undefined, multi = false): string {
  if (p.kind === 'change') return s ? describeProposal(t, p, s).title : '';
  const op = p.op;
  const kind = t(`ai.page.cat.${op.table}`);
  if (multi && op.table === 'food') {
    const when = op.at ? hhmm(op.at) : t('add.confirm.now');
    if (drinkOf(op.text)) return t('ai.page.drinkLabel', { time: when });
    return [kind, t(`home.meal.${op.meal ?? mealOfHour(op.at ? op.at.getHours() : new Date().getHours())}`), when].join(' · ');
  }
  if (op.table === 'todo') return `${kind} · ${t(`home.due.${op.due}`)}`;
  if (op.table === 'reminder') return [kind, op.link ? mealWhen(t, op.link) : '', (p.tomorrow ? t('ai.page.repeatTomorrow') : t(`ai.page.repeat.${op.repeat}`))].filter(Boolean).join(' · ');
  if (op.table === 'sleep') return kind;
  const at = 'at' in op ? op.at : null;
  return `${kind} · ${at ? hhmm(at) : t('add.confirm.now')}`;
}

/** The words a card can be fixed by tapping (Daily Log Next lets you edit the line before Add). */
export function editableText(p: Proposal): string | null {
  if (p.kind !== 'save' || p.status !== 'pending') return null;
  const op = p.op;
  if (op.table === 'food' || op.table === 'note' || op.table === 'entry') return op.text;
  if (op.table === 'supplement') return op.name;
  if (op.table === 'todo' || op.table === 'reminder') return op.title;
  return null;
}

function Art({ p, s, goalMl, played, play }: { p: Proposal; s?: ChatState; goalMl: number; played: boolean; play: boolean }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  if (p.kind !== 'save') return null;
  const op = p.op;
  if (op.table === 'water') {
    const tot = s?.waterToday ?? 0;
    // The card keeps the state from when the answer came, so the total is the one before this water.
    const after = p.status === 'pending' || p.status === 'added' ? tot + op.ml : tot;
    const before = tot;
    const goal = goalMl || 2500;
    return (
      <View style={styles.art}>
        <Glass level={after / goal} from={played ? after / goal : before / goal} />
        <View style={styles.big}>
          <KitText size="title" role="display" tabular>{t('ai.page.plusMl', { ml: fmt(op.ml) })}</KitText>
          <KitText size="label" tone="text2" tabular>{t('ai.page.ofToday', { ml: fmt(after), goal: fmt(goal) })}</KitText>
        </View>
        <View style={styles.ring}>
          <GoalRing from={played ? after / goal : before / goal} to={after / goal} />
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <KitText size="caption" role="bodyBold" tabular>{fmt(after)}</KitText>
          </View>
        </View>
      </View>
    );
  }
  if (op.table === 'food') {
    const h = op.at ? op.at.getHours() : new Date().getHours();
    const drink = drinkOf(op.text);
    if (drink)
      return (
        <View style={styles.art}>
          <View style={[styles.icBox, { borderRadius: radius.md, backgroundColor: colors.surface2 }]}>
            <Glyph name="coffee" size={size.iconLg} color={CARD_COL.food} />
          </View>
          <View style={styles.big}>
            <KitText size="title" role="display">{drinkTitle(drink.name)}</KitText>
            <KitText size="label" tone="text2" tabular>{t('ai.page.drinkSub', { time: op.at ? hhmm(op.at) : t('add.confirm.now') })}</KitText>
          </View>
        </View>
      );
    return (
      <>
        <View style={styles.art}>
          <View style={[styles.icBox, { borderRadius: radius.md, backgroundColor: colors.surface2 }]}>
            <Glyph name="bowl" size={size.iconLg} color={CARD_COL.food} />
          </View>
          <View style={styles.big}>
            <KitText size="title" role="display">{t(`home.meal.${op.meal ?? mealOfHour(h)}`)}</KitText>
            <KitText size="label" tone="text2" tabular>{op.at ? hhmm(op.at) : t('add.confirm.now')}</KitText>
          </View>
        </View>
        <View style={styles.chips}>
          {foodChips(op.text).map((x, i) => (
            <ChipPop key={i} i={i} play={play}>
              <View style={[styles.foodChip, { borderRadius: radius.pill, backgroundColor: colors.surface2 }]}>
                <KitText size="label" role="bodySemi">{x}</KitText>
              </View>
            </ChipPop>
          ))}
        </View>
      </>
    );
  }
  if (op.table === 'supplement')
    return (
      <View style={styles.art}>
        <View style={[styles.pill, { borderRadius: radius.lg, backgroundColor: colors.surface2 }]}>
          <PillTumble play={play}>
            <PillArt />
          </PillTumble>
        </View>
        <View style={styles.big}>
          <KitText size="title" role="display">{op.dose ? `${op.name}, ${op.dose}` : op.name}</KitText>
          <KitText size="label" tone="text2" tabular>{op.at ? hhmm(op.at) : t('add.confirm.now')}</KitText>
        </View>
      </View>
    );
  if (op.table === 'todo')
    return (
      <TodoDrop play={play} style={[styles.art, styles.todo]}>
        <View style={[styles.tick, { borderRadius: radius.pill, borderColor: p.status === 'added' ? CARD_COL.todo : colors.text3, backgroundColor: p.status === 'added' ? CARD_COL.todo : 'transparent' }]} />
        <KitText size="subhead" role="bodyBold" style={styles.grow}>{op.title}</KitText>
      </TodoDrop>
    );
  if (op.table === 'reminder')
    return (
      <View style={styles.art}>
        <ReminderClock time={op.time} play={play} />
        <View style={styles.big}>
          <View style={styles.row}>
            <KitText size="title" role="display" tabular>{op.time}</KitText>
            <BellRing play={play}>
              <Glyph name="bell" size={size.iconSm} color={colors.catFood} weight="fill" />
            </BellRing>
          </View>
          <KitText size="label" tone="text2">{op.title}</KitText>
        </View>
      </View>
    );
  return null;
}

function hasArt(p: Proposal): boolean {
  return p.kind === 'save' && ['water', 'food', 'supplement', 'todo', 'reminder'].includes(p.op.table);
}

/** The words of a card with no picture: a change reads "old → new" (old struck through, new heavy, as DLN's
 * r2-old / r2-arrow / r2-new), a log reads its title. In a card of several things the words are body size. */
function CardText({ p, s, multi }: { p: Proposal; s?: ChatState; multi?: boolean }) {
  const { t } = useTranslation();
  if (!s) return null;
  const big = multi ? 'body' : 'subhead';
  const d = describeProposal(t, p, s);
  if (p.kind === 'change') return <>{d.lines.map((l, i) => <ChangeLine key={i} line={l} split={d.splits?.[i]} size={big} />)}</>;
  return (
    <>
      <KitText size={big} role="bodySemi">{d.title}</KitText>
      {d.lines.map((l, i) => <KitText key={i} size="label" tone="text2">{l}</KitText>)}
    </>
  );
}

/** One "from → to" line of a change card. Without the split it reads as plain words. */
function ChangeLine({ line, split, size: sz }: { line: string; split?: LineSplit; size: 'body' | 'subhead' }) {
  if (!split) return <KitText size={sz} role="bodySemi">{line}</KitText>;
  return (
    <KitText size={sz} role="bodySemi">
      {split.before}
      <KitText size={sz} tone="text3" style={styles.old}>{split.from}</KitText>
      <KitText size={sz} role="display">{' → '}</KitText>
      <KitText size={sz} role="display">{split.to}</KitText>
      {split.after}
    </KitText>
  );
}

function stateLabel(t: TFunction, p: Proposal): string {
  if (p.status === 'added') return t(p.kind === 'change' ? 'ai.page.state.done' : 'ai.page.state.saved');
  return t(`ai.status.${p.status}`);
}

function OneCard({ p, mark, props, multi }: { p: Proposal; mark: CardMark; props: Props; multi: boolean }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [played, setPlayed] = useState(false);
  // The art plays only while the card is new: a picture drawn again later (after Add) shows its end frame.
  const play = !played;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setPlayed(true), motion.fast);
    return () => clearTimeout(id);
  }, []);
  const pending = p.status === 'pending';
  const editText = editableText(p);
  const drink = p.kind === 'save' && p.op.table === 'food' ? drinkOf(p.op.text) : null;
  const undoLive = p.status === 'added' && !!props.undo && props.undo.marks.some((m) => m.msg === mark.msg && m.card === mark.card);
  const id = `${mark.msg}-${mark.card}`;
  const finish = () => {
    setEditing(false);
    const v = draft.trim();
    if (v && v !== editText) props.onEdit(mark, v);
  };
  const main = (
    <View style={styles.grow}>
      <View style={styles.cat}>
        <View style={[styles.dot, { borderRadius: radius.pill, backgroundColor: CARD_COL[p.kind === 'save' ? p.op.table : 'change'] ?? colors.accent }]} />
        <KitText size="caption" role="bodyBold" tone="text2" style={styles.grow}>{cardLabel(t, p, props.state, multi)}</KitText>
      </View>
      {!multi && hasArt(p) ? (
        editText && !editing ? (
          <Tappable label={t('ai.page.editHint')} onPress={() => { setDraft(editText); setEditing(true); }} testID={`chat-line-${id}`}>
            <Art p={p} s={props.state} goalMl={props.goalMl} played={played} play={play} />
          </Tappable>
        ) : (
          <Art p={p} s={props.state} goalMl={props.goalMl} played={played} play={play} />
        )
      ) : null}
      {editing ? (
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onBlur={finish}
          onSubmitEditing={finish}
          autoFocus
          maxLength={140}
          accessibilityLabel={t('ai.page.editLabel')}
          style={[styles.edit, { color: colors.text, borderColor: colors.accent, borderRadius: radius.input }]}
          testID={`chat-edit-${id}`}
        />
      ) : multi || !hasArt(p) ? (
        editText ? (
          <Tappable label={t('ai.page.editHint')} onPress={() => { setDraft(editText); setEditing(true); }} testID={`chat-line-${id}`}>
            <CardText p={p} s={props.state} multi={multi} />
          </Tappable>
        ) : (
          <CardText p={p} s={props.state} multi={multi} />
        )
      ) : null}
      {p.kind === 'save' && p.op.table === 'plan' ? (
        <PlanSteps steps={p.op.plan.steps.slice(0, PLAN_STEPS_MAX).map((x) => x.text)} play={play} color={CARD_COL.todo} />
      ) : null}
      {pending && p.kind === 'save' && p.op.table === 'reminder' && reminderPassed(p.op, new Date(), p.tomorrow) ? (
        <View style={[styles.passed, { backgroundColor: colors.warnSoft, borderRadius: radius.md }]} accessibilityLiveRegion="polite" testID={`chat-passed-${id}`}>
          <KitText size="label" style={styles.grow}>{t('ai.page.passedAsk')}</KitText>
          <Button small variant="secondary" label={t('ai.page.setTomorrow')} onPress={() => props.onTomorrow?.(mark)} testID={`chat-tomorrow-${id}`} />
        </View>
      ) : null}
      {pending && p.kind === 'save' && p.op.table === 'reminder' && p.op.link ? (
        <MealLinkEdit link={p.op.link} onChange={(link) => props.onLink(mark, link)} testID={`chat-meal-link-${id}`} />
      ) : null}
      {pending && drink ? (
        <View style={styles.cups}>
          <Stepper label={t('ai.page.cupsLabel')} value={drink.cups} min={CUPS_MIN} max={CUPS_MAX} format={(n) => t('ai.page.cups', { count: n })} onChange={(n) => props.onCups?.(mark, drinkText(drink.name, n))} testID={`chat-cups-${id}`} />
        </View>
      ) : null}
    </View>
  );
  const actions = pending ? (
    <View style={[styles.actions, multi && styles.actionsMulti]}>
      <View style={multi ? undefined : styles.grow}>
        <Button small={multi} variant="ghost" label={t('ai.skip')} onPress={() => props.onSkip(mark)} full={!multi} testID={`chat-skip-${id}`} />
      </View>
      <View style={multi ? undefined : styles.grow}>
        <Button small={multi} variant="secondary" label={p.kind === 'save' ? t('ai.add') : t('ai.apply')} onPress={() => props.onAdd([mark])} full={!multi} testID={`chat-apply-${id}`} />
      </View>
    </View>
  ) : (
    <View style={multi ? styles.row : [styles.foot, { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth }]}>
      <View style={[styles.row, styles.grow]} accessibilityLiveRegion="polite">
        {p.status === 'added' ? <Glyph name="check-circle" size={size.iconSm} color={colors.good} weight="fill" /> : null}
        <KitText size="label" role="bodyBold" tone={p.status === 'added' ? 'good' : 'text2'}>{stateLabel(t, p)}</KitText>
      </View>
      {undoLive && props.onUndo ? <Button small variant="ghost" label={t('ai.undo')} onPress={props.onUndo} testID={`chat-undo-${id}`} /> : null}
      {undoLive && props.undo ? <UndoLine until={props.undo.until} /> : null}
    </View>
  );
  return (
    <View style={[multi ? styles.multiRow : styles.inner, !pending && p.status !== 'added' && styles.off]} testID={`chat-card-${id}`}>
      {main}
      {actions}
    </View>
  );
}

/** All cards of one answer. */
export function ChatCards(props: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const ps = props.proposals;
  const multi = ps.length > 1;
  const waiting = ps.map((p, i) => ({ p, i })).filter((x) => x.p.status === 'pending').map((x) => ({ msg: props.msgId, card: x.i }));
  const hint = ps.some((p) => p.status === 'pending' && p.kind === 'save') ? t('ai.page.hintFix') : waiting.length ? t('ai.page.hintApply') : '';
  const box = [styles.card, { backgroundColor: colors.surface, borderColor: colors.cardEdge, borderRadius: radius.card }, theme.shadow(1)];
  return (
    <Rise ms={CARD_RISE_MS} style={styles.list}>
      {multi ? (
        <View style={box}>
          <KitText size="caption" role="bodyBold" tone="text2">{t('ai.page.things', { count: ps.length })}</KitText>
          {ps.map((p, i) => (
            <View key={i} style={i < ps.length - 1 ? { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth } : undefined}>
              <OneCard p={p} mark={{ msg: props.msgId, card: i }} props={props} multi />
            </View>
          ))}
          {hint ? <KitText size="caption" tone="text2" style={styles.hintMulti}>{hint}</KitText> : null}
          {waiting.length > 1 ? <Button variant="secondary" full label={t('ai.page.addAll', { count: waiting.length })} onPress={() => props.onAdd(waiting)} testID={`chat-add-all-${props.msgId}`} /> : null}
        </View>
      ) : (
        <>
          {ps.map((p, i) => (
            <View key={i} style={box}>
              <OneCard p={p} mark={{ msg: props.msgId, card: i }} props={props} multi={false} />
            </View>
          ))}
          {hint ? <KitText size="caption" tone="text2" style={styles.hint}>{hint}</KitText> : null}
        </>
      )}
    </Rise>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 12 },
  card: { padding: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  inner: { gap: 0 },
  multiRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  off: { opacity: 0.7 },
  grow: { flex: 1, minWidth: 0 },
  cat: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8 },
  art: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 8, marginBottom: 12 },
  todo: { gap: 12, marginBottom: 4 },
  big: { flex: 1, minWidth: 0, gap: 4 },
  ring: { width: 66, height: 66 },
  center: { alignItems: 'center', justifyContent: 'center' },
  icBox: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  pill: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 24, height: 24, borderWidth: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  foodChip: { paddingHorizontal: 12, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  actionsMulti: { marginTop: 0 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginHorizontal: -16, marginBottom: -16, paddingHorizontal: 16, paddingVertical: 8, minHeight: size.tap },
  edit: { marginTop: 4, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, minHeight: size.tap },
  hint: { marginHorizontal: 4 },
  hintMulti: { marginTop: 12 },
  // DLN .r2-passed: a warm tint, 8 / 12 padding.
  passed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8, paddingVertical: 8, paddingHorizontal: 12 },
  old: { textDecorationLine: 'line-through' },
  cups: { marginTop: 8 },
});
