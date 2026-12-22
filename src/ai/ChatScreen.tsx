import { useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, FadeIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, ZoomIn } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import i18n from '../i18n';
import { joinVoice, startVoice, stopVoice } from './voice';
import { getDb } from '../db';
import { AiMark } from '../components/AiMark';
import { AIInputBar, Alert, Button, Chip, Glyph, IconButton, Icons, KitText, Tappable, ToastProvider, useToast } from '../components/kit';
import type { Icon } from '../components/kit/icons';
import { haptic } from '../lib/haptics';
import { useTodayKey } from '../lib/useTodayKey';
import type { UiSettingKey } from '../logic/ai/actions';
import { UNDO_MS, UndoBatch } from '../logic/ai/undo';
import { size, useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { getAiOn, getAiStarters, getAiTone, setAiOn } from './aiPrefs';
import type { ToneId } from '../dln/ai/tone';
import { applyCard } from './applyCard';
import { RingMark } from './chatArt';
import { ChatCards, type CardMark, type UndoLive } from './ChatCards';
import { easeInOut, MSG_RISE_MS, RevealText, Rise } from './chatMotion';
import { helloKey, helloSubKey, suggestChips, type ChipIcon } from './chatPage';
import type { Invoke } from './client';
import { describeProposal, proposalSummary } from './describe';
import { loadChatState } from './loadState';
import type { ChatState } from './state';
import type { HistoryItem } from './prompt';
import { runTurn, type AiMsg, type CardStatus, type Proposal, type Say } from './turn';
import { askedLately, recentPending } from './pendingCards';

export type ChatUi = { values: Record<UiSettingKey, string>; setUi: (key: UiSettingKey, value: string) => void };

type Props = {
  visible: boolean;
  userId: string;
  /** Words to send as soon as the chat opens, like what the + sheet could not read. */
  firstText?: string;
  /** Words to put in the typing box without sending, like "Start with AI" on the Plans sheet (Daily Log Next's `text`). */
  prefill?: string;
  /** Open in plan mode (Daily Log Next's `plan`). */
  plan?: boolean;
  /** Start voice input as the chat opens: the + sheet's mic (Daily Log Next's `mic`). */
  listen?: boolean;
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
const More: Icon = (p) => <Glyph name="more" {...p} />;
const ListIcon: Icon = (p) => <Glyph name="list" {...p} />;
/** r2Halo: 0.92 to 1.08 and back in 3.2 s, in 1.2 s while thinking, ease-in-out. */
const HALO_MS = 3200;
const HALO_THINK_MS = 1200;
/** r2Pop: 1, then 1.22 turned 8° at 35%, then 1, in 700 ms ease-spring (each part on the spring curve, as CSS does). */
const POP_MS = 700;
const POP_UP = 0.35;
const TAPS_MS = 900;
/** The empty page's mark box is 108 px; its halo reaches 24 px past it on every side. */
const MARK_BOX = 108;
const HALO_PAD = 24;
const HALO_SIZE = MARK_BOX + 2 * HALO_PAD;

/** Cards still waiting for Add or Skip, in the order they were shown. */
function pendingIn(items: readonly Item[]): CardMark[] {
  return items.flatMap((it) => (it.role === 'ai' ? (it.msg.proposals ?? []).map((p, i) => ({ p, msg: it.id, card: i })).filter((x) => x.p.status === 'pending').map(({ msg, card }) => ({ msg, card })) : []));
}

/** A card's words after the person fixed them by tapping the line. */
function withText(p: Proposal, text: string): Proposal {
  if (p.kind !== 'save') return p;
  const op = p.op;
  if (op.table === 'food' || op.table === 'note' || op.table === 'entry') return { ...p, op: { ...op, text } };
  if (op.table === 'supplement') return { ...p, op: { ...op, name: text } };
  if (op.table === 'todo' || op.table === 'reminder') return { ...p, op: { ...op, title: text } };
  return p;
}

/** The big mark in the middle of an empty chat, with its soft halo. */
function BigMark({ thinking }: { thinking: boolean }) {
  const { colors } = useTheme();
  const moving = useMotionEnabled();
  const k = useSharedValue(1);
  useEffect(() => {
    if (!moving) {
      k.set(1);
      return;
    }
    k.set(0.92);
    k.set(withRepeat(withTiming(1.08, { duration: (thinking ? HALO_THINK_MS : HALO_MS) / 2, easing: easeInOut }), -1, true));
    return () => cancelAnimation(k);
  }, [k, moving, thinking]);
  const halo = useAnimatedStyle(() => ({ transform: [{ scale: k.get() }] }));
  return (
    <View style={styles.bigMark}>
      <Animated.View style={[styles.halo, halo]} pointerEvents="none">
        <Svg width={HALO_SIZE} height={HALO_SIZE}>
          <Defs>
            <RadialGradient id="aiHalo" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.accentSoft} stopOpacity={1} />
              <Stop offset="0.7" stopColor={colors.accentSoft} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={HALO_SIZE / 2} cy={HALO_SIZE / 2} r={HALO_SIZE / 2} fill="url(#aiHalo)" />
        </Svg>
      </Animated.View>
      <AiMark size={92} thinking={thinking} />
    </View>
  );
}

/** The AI's words: plain text on the page with the ring beside them. Tap 3 times to see how it was answered. */
function AiWords({ text, debug, reveal, children }: { text: string; debug?: string; reveal: boolean; children?: ReactNode }) {
  const [dbg, setDbg] = useState(false);
  const taps = useRef<number[]>([]);
  const tap = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((x) => now - x < TAPS_MS), now];
    if (taps.current.length >= 3) { taps.current = []; setDbg((d) => !d); }
  };
  return (
    <View style={styles.aiRow}>
      <RingMark />
      <View style={styles.grow}>
        <Pressable onPress={debug ? tap : undefined} accessible={false}>
          <RevealText text={text} reveal={reveal} />
          {dbg && debug ? <KitText size="caption" tone="text3" style={styles.debug}>{debug}</KitText> : null}
        </Pressable>
        {children}
      </View>
    </View>
  );
}

function Chat({ userId, firstText, prefill, plan, listen, ui, invoke, onClose, onOpenWater, onOpenSettings }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const moving = useMotionEnabled();
  const today = useTodayKey();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [aiOn, setAiOnState] = useState(false);
  // Settings → AI: personality and starter ideas.
  const [tone, setTone] = useState<ToneId>('calm');
  const [starters, setStarters] = useState(true);
  const [consent, setConsent] = useState(false);
  const [menu, setMenu] = useState(false);
  const [planMode, setPlanMode] = useState(!!plan);
  const [typing, setTyping] = useState(false);
  // Voice input: the words heard go into the box after what was typed; nothing is sent until Send.
  const typed = useRef('');
  const [listening, setListening] = useState(false);
  const [fill, setFill] = useState<{ text: string; n: number } | undefined>(undefined);
  const mic = () => {
    if (listening) {
      void stopVoice();
      return;
    }
    const base = typed.current;
    void startVoice(i18n.language, {
      onText: (heard) => {
        const v = joinVoice(base, heard);
        typed.current = v;
        setTyping(!!v.trim());
        setFill((f) => ({ text: v, n: (f?.n ?? 0) + 1 }));
      },
      onEnd: () => setListening(false),
      onError: (code) => {
        setListening(false);
        if (code === 'aborted') return;
        toast({ message: t(code === 'no-speech' || code === 'speech-timeout' ? 'ai.voice.noSpeech' : code === 'not-allowed' ? 'ai.voice.denied' : 'ai.voice.failed'), kind: 'warning' });
      },
    }).then((r) => {
      if (r === 'started') setListening(true);
      else toast({ message: t(`ai.voice.${r}`), kind: 'warning' });
    });
  };
  useEffect(() => () => { void stopVoice(); }, []);
  // Opened from the + sheet's mic: start listening a moment after the page shows (Daily Log Next waits 250 ms).
  useEffect(() => {
    if (!listen) return;
    const id = setTimeout(mic, 250);
    return () => clearTimeout(id);
    // Only once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [page, setPage] = useState<ChatState | null>(null);
  const nextId = useRef(1);
  const scroll = useRef<ScrollViewInstance>(null);
  const itemsRef = useRef<Item[]>([]);
  const undoMarks = useRef<CardMark[]>([]);
  const batch = useRef<UndoBatch<string> | null>(null);
  const [undoLive, setUndoLive] = useState<UndoLive | null>(null);
  const pop = useSharedValue(0);
  // Made on first use (in a tap), never during render. While the window is open, saved cards show Undo and a line.
  const getBatch = () => {
    if (batch.current == null)
      batch.current = new UndoBatch<string>((st) => {
        if (!st.count) undoMarks.current = [];
        setUndoLive(st.count ? { until: Date.now() + UNDO_MS, marks: [...undoMarks.current] } : null);
      });
    return batch.current;
  };
  const sentFirst = useRef(false);

  const put = (next: Item[]) => { itemsRef.current = next; setItems(next); };
  const loadState = async () => loadChatState(await getDb(), userId, today, ui.values);
  const refresh = async () => { try { setPage(await loadState()); } catch { /* the page still works without it */ } };
  const setCards = (marks: CardMark[], status: CardStatus) => {
    put(itemsRef.current.map((it) => {
      if (it.role !== 'ai' || !it.msg.proposals) return it;
      const mine = marks.filter((m) => m.msg === it.id);
      if (!mine.length) return it;
      return { ...it, msg: { ...it.msg, proposals: it.msg.proposals.map((p, i) => (mine.some((m) => m.card === i) ? { ...p, status } : p)) } };
    }));
  };
  const changeCard = (m: CardMark, f: (p: Proposal) => Proposal) => {
    put(itemsRef.current.map((it) => (it.role !== 'ai' || it.id !== m.msg || !it.msg.proposals ? it : { ...it, msg: { ...it.msg, proposals: it.msg.proposals.map((p, i) => (i === m.card ? f(p) : p)) } })));
  };
  const happy = () => {
    if (!moving) return;
    pop.set(0);
    pop.set(withSequence(withTiming(1, { duration: POP_MS * POP_UP, easing: motion.easeSpring }), withTiming(0, { duration: POP_MS * (1 - POP_UP), easing: motion.easeSpring })));
  };

  // Closing the chat ends the undo window, like closing the + sheet.
  useEffect(() => () => batch.current?.close(), []);

  useEffect(() => {
    let live = true;
    void getDb().then((db) => getAiOn(db, userId)).then((on) => { if (live) setAiOnState(on); }).catch(() => undefined);
    void getDb().then(async (db) => { const [tn, st] = await Promise.all([getAiTone(db, userId), getAiStarters(db, userId)]); if (live) { setTone(tn); setStarters(st); } }).catch(() => undefined);
    void loadState().then((st) => { if (live) setPage(st); }).catch(() => undefined);
    return () => { live = false; };
    // The page's state is read once when the chat opens, then after each change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const history = (): HistoryItem[] => {
    const T = en();
    return itemsRef.current.map((it) => (it.role === 'user'
      ? { role: 'user' as const, text: it.text, local: it.local }
      : { role: 'model' as const, text: it.msg.text ?? sayText(T, it.msg.say), local: it.msg.local, proposals: it.state ? it.msg.proposals?.map((p) => ({ summary: proposalSummary(T, p, it.state!), status: p.status })) : undefined }));
  };

  const pendingMarks = (): CardMark[] => pendingIn(itemsRef.current);

  const cardAt = (m: CardMark) => {
    const it = itemsRef.current.find((x) => x.id === m.msg);
    return it?.role === 'ai' ? { card: it.msg.proposals?.[m.card], state: it.state } : undefined;
  };

  const applyMany = async (marks: CardMark[]) => {
    const done: CardMark[] = [];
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
        undoMarks.current.push(m);
        getBatch().push(lastWhat, r.undo);
        done.push(m);
        setCards([m], 'added');
      } catch {
        toast({ message: t('ai.failed'), kind: 'warning' });
      }
    }
    if (!done.length) return;
    haptic.success();
    happy();
    void refresh();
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
    void refresh();
  };

  const skip = (m: CardMark) => { haptic.tap(); setCards([m], 'skipped'); };
  const skipAll = () => { haptic.tap(); setCards(pendingMarks(), 'skipped'); };

  const send = async (text: string) => {
    if (busy) return;
    haptic.tap();
    setMenu(false);
    const userItem: Item = { id: nextId.current++, role: 'user', text };
    put([...itemsRef.current, userItem]);
    setBusy(true);
    try {
      const state = await loadState();
      setPage(state);
      const hist = history().slice(0, -1);
      const recent = recentPending(itemsRef.current);
      const r = await runTurn(text, { state, history: hist, aiOn, invoke: aiOn ? invoke : undefined, now: new Date(), hasPending: pendingMarks().length > 0, tone, pending: recent.ops, earlier: itemsRef.current.filter((it) => it.role === 'user' && it.id !== userItem.id).map((it) => (it.role === 'user' ? it.text : '')), asked: askedLately(itemsRef.current), planMode });
      // A correction changed the waiting cards: the old ones step aside for the new ones.
      if (r.replacePending) setCards(recent.marks, 'replaced');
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

  // Words to put in the box without sending ("Start with AI"): the person reads them, may change them, and taps Send.
  useEffect(() => {
    const v = prefill?.trim();
    if (!v) return;
    typed.current = v;
    const id = setTimeout(() => {
      setTyping(true);
      setFill((f) => ({ text: v, n: (f?.n ?? 0) + 1 }));
    }, 0);
    return () => clearTimeout(id);
    // Only once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePlan = (on: boolean) => {
    haptic.tap();
    setMenu(false);
    setPlanMode(on);
  };

  const turnOn = async () => {
    haptic.success();
    setConsent(false);
    setAiOnState(true);
    await setAiOn(await getDb(), userId, true).catch(() => undefined);
  };

  const clear = () => {
    haptic.warn();
    setMenu(false);
    batch.current?.close();
    batch.current = null;
    undoMarks.current = [];
    setConsent(false);
    setUndoLive(null);
    put([]);
  };

  useEffect(() => {
    const id = setTimeout(() => scroll.current?.scrollToEnd({ animated: moving }), 0);
    return () => clearTimeout(id);
  }, [items.length, busy, moving, consent]);

  const empty = !items.length && !busy;
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.22 * pop.get() }, { rotate: `${8 * pop.get()}deg` }] }));
  const lastAi = [...items].reverse().find((it) => it.role === 'ai');
  const chips = busy || typing || (empty && !starters && !planMode)
    ? []
    : suggestChips({
        now: new Date(),
        lastAiText: lastAi?.role === 'ai' ? lastAi.msg.text ?? sayText(en(), lastAi.msg.say) : undefined,
        pending: pendingIn(items).map((m) => { const it = items.find((x) => x.id === m.msg); return { change: it?.role === 'ai' && it.msg.proposals?.[m.card]?.kind === 'change' }; }),
        waterTimes: (page?.logs ?? []).filter((l) => l.table === 'water_logs' && l.day === page?.today).map((l) => { const [h, mi] = l.time.split(':').map(Number); return h * 60 + mi; }),
        empty,
        planMode,
      });

  const aiItem = (it: Extract<Item, { role: 'ai' }>) => {
    const m = it.msg;
    const said = sayText(t, m.say);
    const words = [m.text, said].filter(Boolean).join(' ');
    const offAsk = !aiOn && (m.say ?? []).some((x) => x.key === 'ai.offHint');
    return (
      <View testID={`chat-ai-${it.id}`}>
        <AiWords text={words} debug={m.debug} reveal>
          {offAsk && !consent ? <View style={styles.open}><Button small variant="outline" label={t('ai.off.turnOn')} onPress={() => { haptic.tap(); setConsent(true); }} testID="chat-turn-on" /></View> : null}
          {m.open ? <View style={styles.open}><Button small variant="outline" label={t(m.open === 'water' ? 'ai.openWater' : 'ai.openSettings')} onPress={() => { haptic.tap(); (m.open === 'water' ? onOpenWater : onOpenSettings)(); }} testID="chat-open" /></View> : null}
        </AiWords>
        {m.proposals?.length ? (
          <ChatCards
            msgId={it.id}
            proposals={m.proposals}
            state={it.state}
            goalMl={it.state?.snapshot.waterGoalMl ?? 2500}
            onAdd={(marks) => void applyMany(marks)}
            onSkip={skip}
            onLink={(mark, link) => changeCard(mark, (p) => (p.kind === 'save' && p.op.table === 'reminder' ? { ...p, op: { ...p.op, link } } : p))}
            onEdit={(mark, text) => changeCard(mark, (p) => withText(p, text))}
            onCups={(mark, text) => changeCard(mark, (p) => withText(p, text))}
            onTomorrow={(mark) => { haptic.tap(); changeCard(mark, (p) => ({ ...p, tomorrow: true })); }}
            undo={undoLive}
            onUndo={() => void undoBatch()}
          />
        ) : null}
      </View>
    );
  };

  const hk = helloKey(new Date());
  const name = page?.snapshot.name?.trim();

  return (
    <View style={[styles.fill, { backgroundColor: colors.bg }]}>
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <IconButton icon={Icons.CaretLeft} label={t('ai.page.back')} variant="plain" onPress={onClose} testID="chat-close" />
        {!empty ? <Animated.View style={[styles.headMark, popStyle]}><AiMark size={32} thinking={busy} /></Animated.View> : null}
        <KitText size="title" role="display" header style={styles.grow}>{t('ai.page.title')}</KitText>
        <Chip label={t('ai.page.plan')} icon={ListIcon} selected={planMode} onPress={() => togglePlan(!planMode)} testID="chat-plan" />
        <IconButton icon={More} label={t('ai.page.more')} variant="plain" onPress={() => setMenu((x) => !x)} testID="chat-menu" />
      </View>
      {menu ? (
        <>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenu(false)} accessibilityLabel={t('ai.page.closeMenu')} testID="chat-menu-shade" />
          <Animated.View entering={moving ? ZoomIn.duration(motion.base) : FadeIn.duration(motion.fast)} style={[styles.menu, { top: insets.top + 56, backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.lg }, theme.shadow(2)]} accessibilityRole="menu" testID="chat-menu-list">
            <Tappable label={t('ai.page.planMode', { state: t(planMode ? 'ai.page.on' : 'ai.page.off') })} onPress={() => togglePlan(!planMode)} role="menuitem" style={[styles.menuRow, { borderRadius: radius.md }]} pressedStyle={{ backgroundColor: colors.surface2 }} testID="chat-plan-menu">
              <Glyph name="list" size={size.iconMd} color={colors.text2} />
              <KitText role="bodySemi" style={styles.grow}>{t('ai.page.planModeItem')}</KitText>
              <KitText size="caption" role="bodyBold" tone="text2">{t(planMode ? 'ai.page.on' : 'ai.page.off')}</KitText>
            </Tappable>
            <Tappable label={t('ai.page.clear')} onPress={clear} role="menuitem" style={[styles.menuRow, { borderRadius: radius.md }]} pressedStyle={{ backgroundColor: colors.surface2 }} testID="chat-clear">
              <Glyph name="trash" size={size.iconMd} color={colors.text2} />
              <KitText role="bodySemi">{t('ai.page.clear')}</KitText>
            </Tappable>
            <Tappable label={t('ai.page.settings')} onPress={() => { setMenu(false); onOpenSettings(); }} role="menuitem" style={[styles.menuRow, { borderRadius: radius.md }]} pressedStyle={{ backgroundColor: colors.surface2 }} testID="chat-ai-settings">
              <Glyph name="settings" size={size.iconMd} color={colors.text2} />
              <KitText role="bodySemi">{t('ai.page.settings')}</KitText>
            </Tappable>
          </Animated.View>
        </>
      ) : null}
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {empty && !consent ? (
          <View style={styles.hello} testID="chat-hello">
            <Animated.View style={popStyle}><BigMark thinking={busy} /></Animated.View>
            <KitText size="heading" role="display" align="center" header>{name ? t(`ai.page.hello.${hk}Name`, { name }) : t(`ai.page.hello.${hk}`)}</KitText>
            <KitText size="subhead" tone="text2" align="center">{t(`ai.page.${helloSubKey(planMode)}`)}</KitText>
            <KitText size="caption" tone="text3" align="center">{t('ai.notMedical')}</KitText>
          </View>
        ) : (
          <ScrollView ref={scroll} style={styles.fill} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" accessibilityLiveRegion="polite">
            {items.map((it) => (
              <Rise key={it.id} ms={MSG_RISE_MS}>
                {it.role === 'user' ? (
                  <View style={[styles.user, { backgroundColor: colors.accent, borderRadius: radius.lg, borderBottomRightRadius: radius.sm / 2 }]}>
                    <KitText role="bodySemi" tone="onAccent">{it.text}</KitText>
                  </View>
                ) : aiItem(it)}
              </Rise>
            ))}
            {consent ? (
              <Rise ms={MSG_RISE_MS}>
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
              </Rise>
            ) : null}
            {busy ? (
              <Animated.View entering={FadeIn.duration(motion.base)} style={styles.aiRow} accessibilityLabel={t('ai.thinking')} testID="chat-thinking">
                <RingMark thinking />
                <Dots />
              </Animated.View>
            ) : null}
          </ScrollView>
        )}
        <View style={[styles.foot, { paddingBottom: insets.bottom + 8 }]}>
          {chips.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled" testID="chat-chips">
              {chips.map((c, i) => (
                <Chip key={c.key} variant="suggest" label={t(`ai.page.chip.${c.key}`, c.params ?? {})} icon={c.icon ? CHIP_ICON[c.icon] : undefined} onPress={() => (c.skip ? skipAll() : void send(c.text))} testID={`chat-chip-${i}`} />
              ))}
            </ScrollView>
          ) : null}
          <AIInputBar onSend={(v) => { typed.current = ''; if (listening) void stopVoice(); void send(v); }} onTextChange={(v) => { typed.current = v; setTyping(!!v.trim()); }} onMic={mic} listening={listening} fill={fill} busy={busy} placeholder={t(planMode ? 'ai.page.planPlaceholder' : 'ai.page.placeholder')} testID="chat-input" />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const CHIP_ICON: Record<ChipIcon, Icon> = {
  drop: (p) => <Glyph name="drop" {...p} />,
  sun: (p) => <Glyph name="sun" {...p} />,
  bell: (p) => <Glyph name="bell" {...p} />,
  check: (p) => <Glyph name="check" {...p} />,
  list: (p) => <Glyph name="list" {...p} />,
  chart: (p) => <Glyph name="chart" {...p} />,
};

/** Three dots that fade in turn while the AI thinks; still with reduced motion. */
function Dots() {
  const { colors, radius } = useTheme();
  const moving = useMotionEnabled();
  return (
    <View style={styles.row}>
      {[0, 1, 2].map((i) => <Dot key={i} i={i} moving={moving} color={colors.text3} r={radius.pill} />)}
    </View>
  );
}
function Dot({ i, moving, color, r }: { i: number; moving: boolean; color: string; r: number }) {
  const o = useSharedValue(moving ? 0.25 : 1);
  useEffect(() => {
    if (!moving) return;
    o.set(withDelay(i * 150, withRepeat(withTiming(1, { duration: 500 }), -1, true)));
    return () => cancelAnimation(o);
  }, [i, moving, o]);
  const st = useAnimatedStyle(() => ({ opacity: o.get() }));
  return <Animated.View style={[styles.dotT, { backgroundColor: color, borderRadius: r }, st]} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingBottom: 8 },
  // DLN places the small mark 8 px further right, so it sits against the title.
  headMark: { marginLeft: 8, marginRight: -8 },
  hello: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24, paddingBottom: 24 },
  bigMark: { width: MARK_BOX, height: MARK_BOX, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  // DLN .r2-mascot::before on the empty page: inset -24, a radial fade from accent-soft to clear at 70%.
  halo: { position: 'absolute', top: -HALO_PAD, left: -HALO_PAD, width: HALO_SIZE, height: HALO_SIZE },
  body: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, gap: 12 },
  user: { alignSelf: 'flex-end', maxWidth: '84%', paddingHorizontal: 16, paddingVertical: 12 },
  aiRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingTop: 4 },
  debug: { marginTop: 8 },
  open: { marginTop: 12, alignItems: 'flex-start' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  menu: { position: 'absolute', right: 12, zIndex: 30, minWidth: 220, padding: 8, borderWidth: StyleSheet.hairlineWidth },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: size.tap, paddingHorizontal: 12 },
  foot: { paddingHorizontal: 16, paddingTop: 8, gap: 8 },
  chips: { gap: 8, paddingRight: 16 },
  dotT: { width: 8, height: 8 },
});
