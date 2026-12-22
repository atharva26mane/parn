// Check-ins as a stack of swipeable cards over the app (after waking, before meals, before sleep), drawn like
// Daily Log Next's #ck deck: a pill with the check-in's name and "2 of 8", Later, the live card with two cards
// behind it, Skip, the dots and Next. Drag a card sideways: left skips it, right moves on. One-tap answers move
// on by themselves. The last card says what was saved. The rules live in deck.ts; saving in saveDeck.ts.
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Glimmer, Glyph, KitText, Tappable } from '../components/kit';
import { answered } from '../dln/checkins/cards';
import { autoAdvanceMs, FLY_MS, goNext, isOneTap, QTY_SKIP_MS } from '../dln/checkins/answers';
import type { Card } from '../dln/checkins/cards';
import { getDb } from '../db';
import { saveOps } from '../home/saveCards';
import { setSnooze } from '../home/prefs';
import { haptic } from '../lib/haptics';
import type { SlotId, SlotState } from '../logic/checkinSlots';
import { mealsOf } from '../logic/checkinSlots';
import { useTheme } from '../theme/core';
import { motion, useMotionEnabled } from '../theme/motion';
import { size } from '../theme/tokens';
import { clockText } from '../welcome/rules';
import { CardBody } from './DeckBodies';
import { doneCard, laterSnooze, SLOT_ICON, type DeckCard, type FoodAnswer, type Line } from './deck';
import { loadDeck, reloadReminders, type DeckData } from './deckData';
import { ProgressDot } from './Lift';
import { saveDeck } from './saveDeck';

export type DeckRequest = { slot: SlotId | null; force: boolean; n: number };

/** Far enough to throw a card (Daily Log Next: 90 px). */
const THROW = 90;
const PILL_ICON = 24;
const CARD_ICON = 32;
const BIG = 72;
const DOT = 6;
const DOT_ON = 18;
const NEXT_MIN = 96;
const BODY_MIN = 120;
const MAX_W = 460;
const BAR = 4;
/** A thrown card turns to this many degrees as it flies off (DLN .ck-card.fly-l / .fly-r). */
const FLY_ROT = 14;
/** The fly-off itself: 300 ms ease-in; the next card still comes after FLY_MS (230 ms). */
const FLY_OUT = { duration: 300, easing: Easing.bezier(0.42, 0, 1, 1) }; // CSS ease-in
/** A card let go before the throw line goes back: 220 ms ease-spring. */
const SNAP = { duration: motion.base, easing: motion.easeSpring };
/** The deck rises in 380 ms on ease-spring (DLN ck-up). */
const OPEN = { duration: motion.slow, easing: motion.easeSpring };
/** The done card's big tick: from scale 0.3 and faded, 520 ms ease-spring (DLN ck-pop). */
const TICK_MS = 520;

/** DLN ck-pop: the big tick on the done card grows from 0.3 and fades in. */
function tickIn() {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.3 }] },
    animations: {
      opacity: withTiming(1, { duration: TICK_MS, easing: motion.easeSpring }),
      transform: [{ scale: withTiming(1, { duration: TICK_MS, easing: motion.easeSpring }) }],
    },
  };
}

type Deck = { i: number; a: Record<string, unknown>; done: Record<string, boolean>; lines: Line[]; after: SlotState | null; saving: boolean };
const START: Deck = { i: 0, a: {}, done: {}, lines: [], after: null, saving: false };

type Props = {
  request: DeckRequest | null;
  userId: string;
  /** after the deck has gone (closed, Later, or nothing to show) */
  onClosed: () => void;
};

export function CheckinDeck({ request, userId, onClosed }: Props) {
  const [data, setData] = useState<DeckData | null>(null);
  useEffect(() => {
    if (!request) return;
    let live = true;
    void loadDeck(userId, new Date(), request.force, request.slot).then((d) => {
      if (!live) return;
      if (d) setData(d);
      else onClosed();
    }, () => { if (live) onClosed(); });
    return () => {
      live = false;
    };
  }, [request, userId, onClosed]);
  if (!request || !data) return null;
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={() => undefined}>
      <DeckView key={request.n} data={data} userId={userId} onGone={() => { setData(null); onClosed(); }} />
    </Modal>
  );
}

function DeckView({ data: start, userId, onGone }: { data: DeckData; userId: string; onGone: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius, shadow } = theme;
  const moving = useMotionEnabled();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [data, setData] = useState(start);
  const [d, setD] = useState<Deck>(START);
  const dRef = useRef(d);
  const flying = useRef(false);
  const closing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const deckY = useSharedValue(moving ? height : 0);
  const scrim = useSharedValue(moving ? 0 : 1);
  const x = useSharedValue(0);
  const enter = useSharedValue(1);
  // While a card flies off, its turn goes from the drag's to ±14°.
  const thrown = useSharedValue(0);
  const spin = useSharedValue(0);

  const put = (n: Deck) => {
    dRef.current = n;
    setD(n);
  };

  useEffect(() => {
    if (moving) {
      deckY.set(withTiming(0, OPEN));
      scrim.set(withTiming(1, { duration: motion.base, easing: motion.ease }));
    }
  }, [deckY, moving, scrim]);
  // A waiting move (auto-advance, fly-away) is dropped only when the deck goes away, never on a re-render.
  useEffect(() => () => clearTimeout(timer.current), []);

  const total = data.cards.length;
  const c: DeckCard | null = d.i < total ? data.cards[d.i] : null;
  const a = c ? d.a[c.id] : undefined;

  // each new card comes forward from behind (.ck-card.live: from translateY(-12px) scale(.955))
  const cardId = c?.id ?? 'done';
  useEffect(() => {
    x.set(0);
    thrown.set(0);
    spin.set(0);
    if (!moving) return;
    enter.set(0);
    enter.set(withTiming(1, { duration: motion.slow, easing: motion.ease }));
  }, [cardId, enter, thrown, moving, spin, x]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    clearTimeout(timer.current);
    if (!moving) {
      onGone();
      return;
    }
    scrim.set(withTiming(0, { duration: motion.base, easing: motion.ease }));
    deckY.set(withTiming(height, { duration: motion.base, easing: Easing.in(Easing.ease) }, (f) => { if (f) runOnJS(onGone)(); }));
  }, [deckY, height, moving, onGone, scrim]);

  const later = () => {
    const cur = dRef.current;
    const z = laterSnooze(data.slot, cur.i < total, data.dayKey, new Date());
    if (z) void getDb().then((db) => setSnooze(db, userId, z));
    close();
  };

  const step = async (skip: boolean) => {
    flying.current = false;
    const cur = dRef.current;
    const n = { ...cur, ...goNext(cur, data.cards as unknown as Card[], skip) };
    if (n.i < total) {
      put(n);
      return;
    }
    put({ ...n, saving: true });
    const qtyWord = (q: string) => t(`checkin.deck.food.word.${q}`);
    try {
      const r = await saveDeck({ userId, slot: data.slot, a: n.a, done: n.done, routine: data.routine, dayKey: data.dayKey, qtyWord });
      haptic.success();
      put({ ...n, lines: r.lines, after: r.after, saving: false });
    } catch {
      put({ ...n, lines: [], after: data.slots, saving: false });
    }
  };

  /** go(dir, skip): the card flies away, then the next one (or the done card) shows. */
  const go = (dir: number, skip: boolean) => {
    const cur = dRef.current;
    if (closing.current || flying.current || cur.i >= total) return;
    clearTimeout(timer.current);
    if (!moving) {
      void step(skip);
      return;
    }
    flying.current = true;
    spin.set(x.get() / 22);
    thrown.set(1);
    spin.set(withTiming(dir * FLY_ROT, FLY_OUT));
    x.set(withTiming(dir * width * 1.3, FLY_OUT));
    timer.current = setTimeout(() => void step(skip), FLY_MS);
  };

  const setAns = (v: unknown) => {
    const cur = dRef.current;
    const card = data.cards[cur.i];
    if (!card) return;
    put({ ...cur, a: { ...cur.a, [card.id]: v } });
  };
  const goSoon = (id: string, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const cur = dRef.current;
      if (data.cards[cur.i]?.id === id) go(1, false);
    }, ms);
  };
  const pick = (v: number) => {
    const card = data.cards[dRef.current.i];
    if (!card || !isOneTap(card as unknown as Card)) return;
    setAns(v);
    haptic.tick();
    goSoon(card.id, autoAdvanceMs(card as unknown as Card));
  };
  const set = (v: unknown) => {
    const card = data.cards[dRef.current.i];
    setAns(v);
    if (card?.t === 'food' && (v as FoodAnswer).qty === 'skipped') goSoon(card.id, QTY_SKIP_MS);
  };
  const swiped = (left: boolean) => {
    const cur = dRef.current;
    const card = data.cards[cur.i];
    if (!card) return;
    haptic.press();
    if (left) go(-1, true);
    else go(1, !answered(card as unknown as Card, cur.a[card.id]));
  };
  const addReminder = (name: string, time: string) => {
    void (async () => {
      await saveOps(userId, [{ table: 'reminder', title: name, time, repeat: 'daily' }]);
      const reminders = await reloadReminders(userId, new Date());
      setData((x0) => ({ ...x0, reminders }));
    })();
  };
  const addTodo = (title: string) => {
    void saveOps(userId, [{ table: 'todo', title, due: 'tomorrow' }]);
  };

  const pan = Gesture.Pan()
    .enabled(!!c)
    .activeOffsetX([-10, 10])
    .failOffsetY([-10, 10])
    .onUpdate((e) => {
      x.set(e.translationX);
    })
    // The callback runs when a drag ends, never while drawing, so reading the deck's refs there is safe.
    // eslint-disable-next-line react-hooks/refs
    .onEnd((e) => {
      if (Math.abs(e.translationX) > THROW) runOnJS(swiped)(e.translationX < 0);
      else x.set(moving ? withTiming(0, SNAP) : 0);
    });

  const deckStyle = useAnimatedStyle(() => ({ transform: [{ translateY: deckY.get() }] }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.get() }));
  const liveStyle = useAnimatedStyle(() => {
    const e = enter.get();
    const dx = x.get();
    return {
      transform: [{ translateY: -12 * (1 - e) }, { scale: 0.955 + 0.045 * e }, { translateX: dx }, { rotate: `${thrown.get() ? spin.get() : dx / 22}deg` }],
      opacity: Math.max(0, 1 - Math.max(0, Math.abs(dx) - width * 0.6) / (width * 0.7)),
    };
  });

  const dc = c ? null : doneCard(data.slot, d.lines, data.routine, d.after ?? data.slots, data.name, new Date());
  const meal = c?.meal;
  const mealTime = meal ? clockText(mealsOf(data.routine)[meal]) : '';
  const canNext = c ? answered(c as unknown as Card, a) : false;
  const last = d.i === total - 1;
  const lineText = (l: Line) => t(l.key, { ...l.params, context: typeof l.params?.meal === 'string' ? l.params.meal : undefined });

  return (
    <GestureHandlerRootView style={styles.fill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, scrimStyle]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('checkin.deck.later')} style={styles.fill} onPress={later} testID="deck-scrim" />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={styles.end} pointerEvents="box-none">
        <Animated.View accessibilityViewIsModal accessibilityLabel={t('checkin.deck.dialog')} testID="checkin-deck" style={[styles.deck, { paddingBottom: insets.bottom + 16, maxHeight: height - insets.top }, deckStyle]}>
          <View style={styles.head}>
            <View style={[styles.pill, { borderRadius: radius.pill, backgroundColor: colors.surface }]}>
              <View style={[styles.pillIcon, { borderRadius: radius.pill, backgroundColor: colors.accentSoft }]}>
                <Glyph name={SLOT_ICON[data.slot]} size={size.iconSm} color={colors.accent} />
              </View>
              <KitText size="label" role="bodyBold">{t(`checkin.deck.title.${data.slot}`)}</KitText>
            </View>
            <View testID="deck-count">
              <KitText size="label" role="bodySemi" tone="onAccent">{c ? t('checkin.deck.count', { n: d.i + 1, total }) : t('checkin.deck.doneCount')}</KitText>
            </View>
            <View style={styles.grow} />
            <Tappable label={c ? t('checkin.deck.later') : t('checkin.deck.close')} onPress={c ? later : close} testID="deck-later" style={[styles.later, { borderRadius: radius.pill, backgroundColor: colors.surface }]}>
              <KitText size="label" role="bodyBold">{c ? t('checkin.deck.later') : t('checkin.deck.close')}</KitText>
            </Tappable>
          </View>
          <View style={styles.stack}>
            {c && d.i + 2 < total ? <View pointerEvents="none" style={[styles.back, styles.b2, { borderRadius: radius.sheet, backgroundColor: colors.surface }, shadow(2)]} /> : null}
            {c && d.i + 1 < total ? <View pointerEvents="none" style={[styles.back, styles.b1, { borderRadius: radius.sheet, backgroundColor: colors.surface }, shadow(2)]} /> : null}
            <GestureDetector gesture={pan}>
              <Animated.View key={cardId} testID={c ? `deck-card-${c.id}` : 'deck-card-done'} style={[styles.card, { borderRadius: radius.sheet, backgroundColor: colors.surface }, shadow(2), liveStyle]}>
                <View style={[styles.bar, { backgroundColor: colors.accent }]} />
                <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.cardIn}>
                  {c ? (
                    <>
                      <Stamp x={x} side="skip" label={t('checkin.deck.skip')} />
                      <Stamp x={x} side="next" label={t('checkin.deck.next')} />
                      <View style={styles.top}>
                        <View style={[styles.cardIcon, { borderRadius: radius.sm, backgroundColor: colors.accentSoft }]}>
                          <Glyph name={c.ic} size={size.iconSm} color={colors.accent} />
                        </View>
                        <KitText size="caption" role="bodyBold" tone="text3">{t(c.eb, { context: meal })}</KitText>
                      </View>
                      <View style={styles.q}>
                        <KitText size="title" role="bodyBold" header>{t(c.q, { context: meal, time: mealTime })}</KitText>
                      </View>
                      {c.sub ? (
                        <View style={styles.sub}>
                          <KitText size="label" tone="text2">{t(c.sub)}</KitText>
                        </View>
                      ) : null}
                      <View style={styles.body}>
                        <CardBody c={c} a={a} routine={data.routine} foods={data.foods} meds={data.meds} reminders={data.reminders} now={new Date()} set={set} pick={pick} addReminder={addReminder} addTodo={addTodo} />
                      </View>
                      <View style={styles.foot}>
                        <Tappable label={t('checkin.deck.skip')} onPress={() => go(-1, true)} testID="deck-skip" style={styles.skip}>
                          <KitText role="bodyBold" tone="text2">{t('checkin.deck.skip')}</KitText>
                        </Tappable>
                        <View style={styles.dots} importantForAccessibility="no-hide-descendants">
                          {data.cards.map((x0, k) => (
                            <ProgressDot key={x0.id} on={k === d.i} width={DOT} onWidth={DOT_ON} height={DOT} radius={radius.pill} color={k === d.i ? colors.accent : k < d.i ? colors.text3 : colors.line} />
                          ))}
                        </View>
                        <Tappable label={last ? t('checkin.deck.finish') : t('checkin.deck.next')} onPress={() => go(1, false)} disabled={!canNext} dimWhenDisabled={false} hapticKind="press" testID="deck-next" style={[styles.next, { borderRadius: radius.pill, backgroundColor: canNext ? colors.accent : colors.surface2 }]}>
                          <KitText role="bodyBold" tone={canNext ? 'onAccent' : 'text3'}>{last ? t('checkin.deck.finish') : t('checkin.deck.next')}</KitText>
                        </Tappable>
                      </View>
                    </>
                  ) : dc && !d.saving ? (
                    <View style={styles.done}>
                      <View style={styles.bigWrap}>
                        <View style={styles.bigBox}>
                          <Animated.View entering={moving ? tickIn : undefined} style={[styles.big, { borderRadius: radius.pill, backgroundColor: colors.accent }]}>
                            <Glyph name="check" size={size.iconLg + 6} color={colors.onAccent} />
                          </Animated.View>
                          <Glimmer x={BIG / 2} y={BIG / 2} />
                        </View>
                      </View>
                      <KitText size="title" role="bodyBold" align="center" header>{t(dc.head, { name: dc.name })}</KitText>
                      {dc.lines.length ? (
                        <View style={styles.lines}>
                          {dc.lines.map((l, k) => (
                            <View key={k} style={[styles.line, { borderRadius: radius.md, backgroundColor: colors.surface2 }]}>
                              <KitText size="label">{lineText(l)}</KitText>
                            </View>
                          ))}
                        </View>
                      ) : (
                        <View style={styles.saved}>
                          <KitText size="label" tone="text2" align="center">{t('checkin.deck.doneCard.saved')}</KitText>
                        </View>
                      )}
                      {dc.next ? (
                        <View style={styles.nextLine}>
                          <KitText size="label" tone="text2" align="center">{t('checkin.deck.doneCard.next', { slot: t(`checkin.deck.titleLower.${dc.next.slot}`), time: clockText(dc.next.time) })}</KitText>
                        </View>
                      ) : null}
                      <View style={styles.doneFoot}>
                        <Tappable label={t('checkin.deck.done')} onPress={close} hapticKind="press" testID="deck-done" style={[styles.next, { borderRadius: radius.pill, backgroundColor: colors.accent }]}>
                          <KitText role="bodyBold" tone="onAccent">{t('checkin.deck.done')}</KitText>
                        </Tappable>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.body} />
                  )}
                </ScrollView>
              </Animated.View>
            </GestureDetector>
          </View>
          {c && d.i === 0 ? (
            <View style={styles.hint}>
              <KitText size="caption" tone="onAccent" align="center">{t('checkin.deck.hint')}</KitText>
            </View>
          ) : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  );
}

/** "Skip" (left drag) and "Next" (right drag) stamps, showing as the card is dragged. */
function Stamp({ x, side, label }: { x: SharedValue<number>; side: 'skip' | 'next'; label: string }) {
  const { colors, radius } = useTheme();
  const tone = side === 'skip' ? colors.text3 : colors.good;
  const s = useAnimatedStyle(() => {
    const dx = x.get();
    const p = Math.min(1, Math.abs(dx) / THROW);
    return { opacity: side === 'skip' ? (dx < 0 ? p : 0) : dx > 0 ? p : 0 };
  });
  return (
    <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={[styles.stamp, side === 'skip' ? styles.stampSkip : styles.stampNext, { borderRadius: radius.sm, borderColor: tone }, s]}>
      <KitText size="label" role="display" style={{ color: tone }}>{label}</KitText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flex: 1 },
  end: { flex: 1, justifyContent: 'flex-end' },
  deck: { width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 4, marginBottom: 12 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingLeft: 8, paddingRight: 12, flexShrink: 1 },
  pillIcon: { width: PILL_ICON, height: PILL_ICON, alignItems: 'center', justifyContent: 'center' },
  later: { minHeight: size.tap, minWidth: size.tap, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  stack: { flexShrink: 1 },
  back: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  b1: { transform: [{ translateY: -12 }, { scale: 0.955 }], opacity: 0.9 },
  b2: { transform: [{ translateY: -24 }, { scale: 0.91 }], opacity: 0.7 },
  card: { overflow: 'hidden', flexShrink: 1 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, height: BAR, zIndex: 1 },
  cardIn: { paddingTop: 20, paddingHorizontal: 20, paddingBottom: 16 },
  stamp: { position: 'absolute', top: 20, paddingVertical: 4, paddingHorizontal: 12, borderWidth: 2, zIndex: 2 },
  stampSkip: { right: 16, transform: [{ rotate: '10deg' }] },
  stampNext: { left: 16, transform: [{ rotate: '-10deg' }] },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  cardIcon: { width: CARD_ICON, height: CARD_ICON, alignItems: 'center', justifyContent: 'center' },
  q: { marginTop: 12, marginBottom: 4 },
  sub: { marginBottom: 16 },
  body: { minHeight: BODY_MIN },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  // DLN #ck .ck-foot button: 16 each side (it wins over .ck-skip's 4), so Skip lines up with the card's text + 16.
  skip: { minHeight: size.tap, paddingHorizontal: 16, justifyContent: 'center' },
  dots: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 4 },
  next: { minHeight: size.tap, minWidth: NEXT_MIN, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  hint: { marginTop: 8 },
  done: { paddingTop: 8, alignItems: 'stretch' },
  bigWrap: { alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 12 },
  bigBox: { width: BIG, height: BIG },
  big: { width: BIG, height: BIG, alignItems: 'center', justifyContent: 'center' },
  lines: { gap: 8, marginTop: 16 },
  line: { padding: 12 },
  saved: { marginTop: 4 },
  nextLine: { marginTop: 12 },
  doneFoot: { alignItems: 'center', marginTop: 16 },
});
