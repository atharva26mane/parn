// The cards under an AI answer, drawn like Daily Log Next's AI page (src/features/ai/ChatLog.tsx there):
// one card for one thing, with its picture (glass and ring, meal chips, pill, to-do, clock), Skip and Add;
// several things share one card with rows and an Add all button. A saved card shows its state in a footer.
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Button, Glyph, KitText, Tappable } from '../components/kit';
import { formatTime } from '../lib/water';
import { MealLinkEdit } from '../reminders/MealLinkEdit';
import type { MealLink } from '../reminders/mealLink';
import { mealWhen } from '../add/describe';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { size } from '../theme/tokens';
import { CARD_COL, Glass, GoalRing, PillArt, ReminderClock } from './chatArt';
import { foodChips, mealOfHour } from './chatPage';
import { describeProposal } from './describe';
import type { ChatState } from './state';
import type { Proposal } from './turn';

export type CardMark = { msg: number; card: number };
/** A water card that was saved by itself: Undo shows until `until`. */
export type AutoSaved = { mark: CardMark; until: number };

type Props = {
  msgId: number;
  proposals: Proposal[];
  state?: ChatState;
  goalMl: number;
  auto: AutoSaved | null;
  onAdd: (marks: CardMark[]) => void;
  onSkip: (mark: CardMark) => void;
  onLink: (mark: CardMark, link: MealLink) => void;
  onEdit: (mark: CardMark, text: string) => void;
  onAutoUndo: () => void;
};

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');
const hhmm = (d: Date | null) => (d ? formatTime(d) : '');

/** The small grey line at the top of a card, like "Water · 10:18" or "Reminder · every day". */
function cardLabel(t: TFunction, p: Proposal, s: ChatState | undefined): string {
  if (p.kind === 'change') return s ? describeProposal(t, p, s).title : '';
  const op = p.op;
  const kind = t(`ai.page.cat.${op.table}`);
  if (op.table === 'todo') return `${kind} · ${t(`home.due.${op.due}`)}`;
  if (op.table === 'reminder') return [kind, op.link ? mealWhen(t, op.link) : '', t(`ai.page.repeat.${op.repeat}`)].filter(Boolean).join(' · ');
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

function Art({ p, s, goalMl, played }: { p: Proposal; s?: ChatState; goalMl: number; played: boolean }) {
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
            <View key={i} style={[styles.foodChip, { borderRadius: radius.pill, backgroundColor: colors.surface2 }]}>
              <KitText size="label" role="bodySemi">{x}</KitText>
            </View>
          ))}
        </View>
      </>
    );
  }
  if (op.table === 'supplement')
    return (
      <View style={styles.art}>
        <View style={[styles.pill, { borderRadius: radius.lg, backgroundColor: colors.surface2 }]}>
          <PillArt />
        </View>
        <View style={styles.big}>
          <KitText size="title" role="display">{op.dose ? `${op.name}, ${op.dose}` : op.name}</KitText>
          <KitText size="label" tone="text2" tabular>{op.at ? hhmm(op.at) : t('add.confirm.now')}</KitText>
        </View>
      </View>
    );
  if (op.table === 'todo')
    return (
      <View style={[styles.art, styles.todo]}>
        <View style={[styles.tick, { borderRadius: radius.pill, borderColor: p.status === 'added' ? CARD_COL.todo : colors.text3, backgroundColor: p.status === 'added' ? CARD_COL.todo : 'transparent' }]} />
        <KitText size="subhead" role="bodyBold" style={styles.grow}>{op.title}</KitText>
      </View>
    );
  if (op.table === 'reminder')
    return (
      <View style={styles.art}>
        <ReminderClock time={op.time} />
        <View style={styles.big}>
          <View style={styles.row}>
            <KitText size="title" role="display" tabular>{op.time}</KitText>
            <Glyph name="bell" size={size.iconSm} color={colors.catFood} weight="fill" />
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

/** The words of a card with no picture: a change reads "old to new", a log reads its title. */
function CardText({ p, s }: { p: Proposal; s?: ChatState }) {
  const { t } = useTranslation();
  if (!s) return null;
  const d = describeProposal(t, p, s);
  if (p.kind === 'change') return <>{d.lines.map((l, i) => <KitText key={i} size="subhead" role="bodySemi">{l}</KitText>)}</>;
  return (
    <>
      <KitText size="subhead" role="bodySemi">{d.title}</KitText>
      {d.lines.map((l, i) => <KitText key={i} size="label" tone="text2">{l}</KitText>)}
    </>
  );
}

function stateLabel(t: TFunction, p: Proposal, autoLive: boolean): string {
  if (autoLive) return t('ai.page.state.saved');
  if (p.status === 'added') return t(p.kind === 'change' ? 'ai.page.state.done' : 'ai.page.state.saved');
  return t(`ai.status.${p.status}`);
}

/** The line under the Undo button that runs out in 5 seconds. */
function UndoLine({ until }: { until: number }) {
  const { colors } = useTheme();
  const moving = useMotionEnabled();
  const [start] = useState(() => Date.now());
  const left = Math.max(0, until - start);
  const k = useSharedValue(1);
  useEffect(() => {
    if (moving) k.set(withTiming(0, { duration: left, easing: Easing.linear }));
  }, [k, left, moving]);
  const st = useAnimatedStyle(() => ({ transform: [{ scaleX: k.get() }] }));
  return <Animated.View style={[styles.undoLine, { backgroundColor: colors.accent, transformOrigin: 'left' }, st]} />;
}

function OneCard({ p, mark, props, multi }: { p: Proposal; mark: CardMark; props: Props; multi: boolean }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [played, setPlayed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [now] = useState(() => Date.now());
  useEffect(() => {
    const id = setTimeout(() => setPlayed(true), motion.fast);
    return () => clearTimeout(id);
  }, []);
  const pending = p.status === 'pending';
  const editText = editableText(p);
  const autoLive = !!(props.auto && props.auto.mark.msg === mark.msg && props.auto.mark.card === mark.card && p.status === 'added' && now < props.auto.until);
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
        <KitText size="caption" role="bodyBold" tone="text2" style={styles.grow}>{cardLabel(t, p, props.state)}</KitText>
      </View>
      {!multi && hasArt(p) ? (
        editText && !editing ? (
          <Tappable label={t('ai.page.editHint')} onPress={() => { setDraft(editText); setEditing(true); }} testID={`chat-line-${id}`}>
            <Art p={p} s={props.state} goalMl={props.goalMl} played={played} />
          </Tappable>
        ) : (
          <Art p={p} s={props.state} goalMl={props.goalMl} played={played} />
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
            <CardText p={p} s={props.state} />
          </Tappable>
        ) : (
          <CardText p={p} s={props.state} />
        )
      ) : null}
      {pending && p.kind === 'save' && p.op.table === 'reminder' && p.op.link ? (
        <MealLinkEdit link={p.op.link} onChange={(link) => props.onLink(mark, link)} testID={`chat-meal-link-${id}`} />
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
        <KitText size="label" role="bodyBold" tone={p.status === 'added' ? 'good' : 'text2'}>{stateLabel(t, p, autoLive)}</KitText>
      </View>
      {autoLive ? <Button variant="ghost" small label={t('ai.undo')} onPress={props.onAutoUndo} testID={`chat-auto-undo-${id}`} /> : null}
      {autoLive && props.auto ? <UndoLine until={props.auto.until} /> : null}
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
  const moving = useMotionEnabled();
  const ps = props.proposals;
  const multi = ps.length > 1;
  const waiting = ps.map((p, i) => ({ p, i })).filter((x) => x.p.status === 'pending').map((x) => ({ msg: props.msgId, card: x.i }));
  const hint = ps.some((p) => p.status === 'pending' && p.kind === 'save') ? t('ai.page.hintFix') : waiting.length ? t('ai.page.hintApply') : '';
  const box = [styles.card, { backgroundColor: colors.surface, borderColor: colors.cardEdge, borderRadius: radius.card }, theme.shadow(1)];
  return (
    <Animated.View entering={moving ? FadeInDown.duration(motion.slow) : FadeIn.duration(motion.base)} style={styles.list}>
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
    </Animated.View>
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
  undoLine: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4 },
  edit: { marginTop: 4, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, minHeight: size.tap },
  hint: { marginHorizontal: 4 },
  hintMulti: { marginTop: 12 },
});
