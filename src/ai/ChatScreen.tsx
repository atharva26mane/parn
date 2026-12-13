import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import i18n from '../i18n';
import { getDb } from '../db';
import { AIInputBar, Alert, Button, Divider, IconButton, Icons, KitText, ToastProvider, useToast } from '../components/kit';
import { haptic } from '../lib/haptics';
import { useTodayKey } from '../lib/useTodayKey';
import type { UiSettingKey } from '../logic/ai/actions';
import { UndoBatch } from '../logic/ai/undo';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { getAiOn, setAiOn } from './aiPrefs';
import { applyCard } from './applyCard';
import type { Invoke } from './client';
import { describeProposal, proposalSummary } from './describe';
import { loadChatState } from './loadState';
import type { ChatState } from './state';
import type { HistoryItem } from './prompt';
import { MealLinkEdit } from '../reminders/MealLinkEdit';
import type { MealLink } from '../reminders/mealLink';
import { runTurn, type AiMsg, type CardStatus, type Proposal, type Say } from './turn';

export type ChatUi = { values: Record<UiSettingKey, string>; setUi: (key: UiSettingKey, value: string) => void };

type Props = {
  visible: boolean;
  userId: string;
  /** Words to send as soon as the chat opens, like what the + sheet could not read. */
  firstText?: string;
  ui: ChatUi;
  invoke?: Invoke;
  onClose: () => void;
  onOpenWater: () => void;
  onOpenSettings: () => void;
};

/**
 * Daily Log's chat, as its own screen: say what you did or what to change, get cards, tap Add or Apply.
 * Simple messages are read on the phone; longer ones go to the AI only when AI help is on.
 * Every change can be undone for 5 seconds. Nothing changes without a tap.
 */
export function ChatScreen(props: Props) {
  if (!props.visible) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={props.onClose}>
      <GestureHandlerRootView style={styles.fill}>
        <ToastProvider bottomOffset={88}>
          <Chat {...props} />
        </ToastProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

// Each answer keeps the app state it was made from, so its cards can name the entries they change.
type Item = { id: number; role: 'user'; text: string; local?: boolean } | { id: number; role: 'ai'; msg: AiMsg; state?: ChatState };

const en = () => i18n.getFixedT('en');
const sayText = (t: TFunction, say?: Say[]) => (say ?? []).map((s) => t(s.key, s.params ?? {})).join(' ');

function Chat({ userId, firstText, ui, invoke, onClose, onOpenWater, onOpenSettings }: Props) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const moving = useMotionEnabled();
  const today = useTodayKey();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [aiOn, setAiOnState] = useState(false);
  const [consent, setConsent] = useState(false);
  const [offShut, setOffShut] = useState(false);
  const nextId = useRef(1);
  const scroll = useRef<ScrollViewInstance>(null);
  const itemsRef = useRef<Item[]>([]);
  const undoMarks = useRef<{ msg: number; card: number }[]>([]);
  const batch = useRef<UndoBatch<string> | null>(null);
  // Made on first use (in a tap), never during render.
  const getBatch = () => {
    if (batch.current == null) batch.current = new UndoBatch<string>((st) => { if (!st.count) undoMarks.current = []; });
    return batch.current;
  };
  const sentFirst = useRef(false);

  const put = (next: Item[]) => { itemsRef.current = next; setItems(next); };
  const loadState = async () => loadChatState(await getDb(), userId, today, ui.values);
  const setCards = (marks: { msg: number; card: number }[], status: CardStatus) => {
    put(itemsRef.current.map((it) => {
      if (it.role !== 'ai' || !it.msg.proposals) return it;
      const mine = marks.filter((m) => m.msg === it.id);
      if (!mine.length) return it;
      return { ...it, msg: { ...it.msg, proposals: it.msg.proposals.map((p, i) => (mine.some((m) => m.card === i) ? { ...p, status } : p)) } };
    }));
  };

  // Closing the chat ends the undo window, like closing the + sheet.
  useEffect(() => () => batch.current?.close(), []);

  useEffect(() => {
    let live = true;
    void getDb().then((db) => getAiOn(db, userId)).then((on) => { if (live) setAiOnState(on); }).catch(() => undefined);
    return () => { live = false; };
  }, [userId]);

  const history = (): HistoryItem[] => {
    const T = en();
    return itemsRef.current.map((it) => (it.role === 'user'
      ? { role: 'user' as const, text: it.text, local: it.local }
      : { role: 'model' as const, text: it.msg.text ?? sayText(T, it.msg.say), local: it.msg.local, proposals: it.state ? it.msg.proposals?.map((p) => ({ summary: proposalSummary(T, p, it.state!), status: p.status })) : undefined }));
  };

  const pendingMarks = (): { msg: number; card: number }[] => itemsRef.current.flatMap((it) => (it.role === 'ai' ? (it.msg.proposals ?? []).map((p, i) => ({ p, msg: it.id, card: i })).filter((x) => x.p.status === 'pending').map(({ msg, card }) => ({ msg, card })) : []));

  const cardAt = (m: { msg: number; card: number }) => {
    const it = itemsRef.current.find((x) => x.id === m.msg);
    return it?.role === 'ai' ? { card: it.msg.proposals?.[m.card], state: it.state } : undefined;
  };

  const applyMany = async (marks: { msg: number; card: number }[]) => {
    const done: { msg: number; card: number }[] = [];
    let lastWhat = '';
    let lastKind: 'save' | 'change' = 'save';
    for (const m of marks) {
      const found = cardAt(m);
      const card = found?.card;
      if (!card || card.status !== 'pending') continue;
      try {
        const r = await applyCard(userId, card, loadState, { setUi: ui.setUi });
        if (!r.ok) {
          setCards([m], 'refused');
          toast({ message: r.refusal ? t(`ai.refuse.${r.refusal.err}`, r.refusal.params ?? {}) : t('ai.stale'), kind: 'warning' });
          continue;
        }
        lastWhat = found?.state ? describeProposal(t, card, found.state).title : '';
        lastKind = card.kind;
        getBatch().push(lastWhat, r.undo);
        undoMarks.current.push(m);
        done.push(m);
        setCards([m], 'added');
      } catch {
        toast({ message: t('ai.failed'), kind: 'warning' });
      }
    }
    if (!done.length) return;
    haptic.success();
    const count = getBatch().count;
    toast({
      message: count > 1 ? t('ai.done.many', { count }) : t(lastKind === 'save' ? 'ai.done.added' : 'ai.done.changed', { what: lastWhat }),
      kind: 'success',
      actionLabel: t('ai.undo'),
      onAction: () => void undoBatch(),
    });
  };

  const undoBatch = async () => {
    const marks = [...undoMarks.current];
    haptic.warn();
    await getBatch().undoAll();
    setCards(marks, 'undone');
  };

  // The meal and gap on a meal-linked reminder card can be changed before it is added.
  const setLink = (m: { msg: number; card: number }, link: MealLink) => {
    put(itemsRef.current.map((it) => {
      if (it.role !== 'ai' || it.id !== m.msg || !it.msg.proposals) return it;
      return { ...it, msg: { ...it.msg, proposals: it.msg.proposals.map((p, i) => (i === m.card && p.kind === 'save' && p.op.table === 'reminder' ? { ...p, op: { ...p.op, link } } : p)) } };
    }));
  };
  const skip = (m: { msg: number; card: number }) => { haptic.tap(); setCards([m], 'skipped'); };

  const send = async (text: string) => {
    if (busy) return;
    haptic.tap();
    const userItem: Item = { id: nextId.current++, role: 'user', text };
    put([...itemsRef.current, userItem]);
    setBusy(true);
    try {
      const state = await loadState();
      const hist = history().slice(0, -1);
      const r = await runTurn(text, { state, history: hist, aiOn, invoke: aiOn ? invoke : undefined, now: new Date(), hasPending: pendingMarks().length > 0 });
      const aiItem: Item = { id: nextId.current++, role: 'ai', msg: r.msg, state };
      put([...itemsRef.current.map((it) => (it.id === userItem.id ? { ...userItem, local: r.msg.local } : it)), aiItem]);
      haptic.tick();
      if (r.addPending) await applyMany(pendingMarks().filter((m) => m.msg !== aiItem.id));
    } catch {
      put([...itemsRef.current, { id: nextId.current++, role: 'ai', msg: { role: 'ai', say: [{ key: 'ai.errors.other' }], local: true } }]);
      haptic.warn();
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (sentFirst.current || !firstText?.trim()) return;
    sentFirst.current = true;
    void send(firstText.trim());
    // Only once, when the screen opens with words from the + sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstText]);

  const turnOn = async () => {
    haptic.success();
    setConsent(false);
    setAiOnState(true);
    await setAiOn(await getDb(), userId, true).catch(() => undefined);
  };

  useEffect(() => {
    const id = setTimeout(() => scroll.current?.scrollToEnd({ animated: moving }), 0);
    return () => clearTimeout(id);
  }, [items.length, busy, moving]);

  const enter = moving ? FadeInDown.duration(motion.slow) : FadeIn.duration(motion.base);
  const pendingIn = (msgId: number, ps: Proposal[]) => ps.map((p, i) => ({ p, i })).filter((x) => x.p.status === 'pending').map((x) => ({ msg: msgId, card: x.i }));

  const aiBubble = (it: Extract<Item, { role: 'ai' }>) => {
    const m = it.msg;
    const said = sayText(t, m.say);
    const ps = m.proposals ?? [];
    const waiting = pendingIn(it.id, ps);
    return (
      <View style={[styles.bubble, styles.ai, { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.lg }]} testID={`chat-ai-${it.id}`}>
        {m.text ? <KitText>{m.text}</KitText> : null}
        {said ? <KitText tone={m.text ? 'text2' : 'text'}>{said}</KitText> : null}
        {ps.map((p, i) => {
          const d = it.state ? describeProposal(t, p, it.state) : { title: '', lines: [] };
          const mark = { msg: it.id, card: i };
          return (
            <View key={i} testID={`chat-card-${it.id}-${i}`}>
              <Divider />
              <View style={styles.card}>
                <KitText size="subhead" role="bodySemi">{d.title}</KitText>
                {d.lines.map((l, j) => <KitText key={j} size="caption" tone="text2">{l}</KitText>)}
                {p.status === 'pending' && p.kind === 'save' && p.op.table === 'reminder' && p.op.link ? (
                  <MealLinkEdit link={p.op.link} onChange={(link) => setLink(mark, link)} testID={`chat-meal-link-${it.id}-${i}`} />
                ) : null}
                {p.status === 'pending' ? (
                  <View style={styles.row}>
                    <Button small label={p.kind === 'save' ? t('ai.add') : t('ai.apply')} onPress={() => void applyMany([mark])} testID={`chat-apply-${it.id}-${i}`} />
                    <Button small variant="ghost" label={t('ai.skip')} onPress={() => skip(mark)} testID={`chat-skip-${it.id}-${i}`} />
                  </View>
                ) : (
                  <KitText size="caption" tone={p.status === 'added' ? 'good' : 'text3'} role="bodySemi">{t(`ai.status.${p.status}`)}</KitText>
                )}
              </View>
            </View>
          );
        })}
        {waiting.length > 1 ? <Button small variant="secondary" label={t('ai.addAll', { count: waiting.length })} onPress={() => void applyMany(waiting)} testID={`chat-add-all-${it.id}`} /> : null}
        {m.open ? <Button small variant="outline" label={t(m.open === 'water' ? 'ai.openWater' : 'ai.openSettings')} onPress={() => { haptic.tap(); (m.open === 'water' ? onOpenWater : onOpenSettings)(); }} testID="chat-open" /> : null}
      </View>
    );
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <KitText size="title" role="display" header style={styles.grow}>{t('ai.title')}</KitText>
        <IconButton icon={Icons.X} label={t('ai.close')} variant="plain" onPress={onClose} testID="chat-close" />
      </View>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <KitText size="subhead" tone="text2">{t('ai.intro')}</KitText>
          {!aiOn && !consent && !offShut ? (
            <Animated.View entering={enter}>
              <Alert tone="accent" title={t('ai.off.title')} text={t('ai.off.text')} onClose={() => setOffShut(true)} actions={<Button small label={t('ai.off.turnOn')} onPress={() => { haptic.tap(); setConsent(true); }} testID="chat-turn-on" />} testID="chat-off" />
            </Animated.View>
          ) : null}
          {consent ? (
            <Animated.View entering={enter}>
              <Alert
                tone="warn"
                title={t('ai.consent.title')}
                text={t('ai.consent.text')}
                actions={
                  <View style={styles.row}>
                    <Button small label={t('ai.consent.agree')} onPress={() => void turnOn()} testID="chat-consent-yes" />
                    <Button small variant="ghost" label={t('ai.consent.cancel')} onPress={() => { haptic.tap(); setConsent(false); }} testID="chat-consent-no" />
                  </View>
                }
                testID="chat-consent"
              />
            </Animated.View>
          ) : null}
          {items.map((it) => (
            <Animated.View key={it.id} entering={enter} style={it.role === 'user' ? styles.right : styles.left}>
              {it.role === 'user' ? (
                <View style={[styles.bubble, { backgroundColor: colors.accentSoft, borderRadius: radius.lg }]}>
                  <KitText>{it.text}</KitText>
                </View>
              ) : aiBubble(it)}
            </Animated.View>
          ))}
          {busy ? (
            <Animated.View entering={FadeIn.duration(motion.base)} style={styles.left}>
              <View style={[styles.bubble, { backgroundColor: colors.surface2, borderRadius: radius.lg }]} accessibilityLiveRegion="polite" testID="chat-thinking">
                <KitText tone="text2">{t('ai.thinking')}</KitText>
              </View>
            </Animated.View>
          ) : null}
        </ScrollView>
        <View style={[styles.foot, { paddingBottom: insets.bottom + 8, borderTopColor: colors.line, backgroundColor: colors.bg }]}>
          <AIInputBar onSend={(v) => void send(v)} busy={busy} placeholder={t('ai.placeholder')} testID="chat-input" />
          <KitText size="caption" tone="text3" align="center">{t('ai.notMedical')}</KitText>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  grow: { flex: 1 },
  body: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 12 },
  left: { alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  bubble: { maxWidth: '88%', paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  ai: { borderWidth: 1, width: '88%' },
  card: { gap: 4, paddingTop: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  foot: { paddingHorizontal: 16, paddingTop: 8, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
});
