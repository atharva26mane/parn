// The pieces of DLN's onboarding look (.onb-* rules): cream background, chips, sliders, cards, dots, links,
// the big main button and the rank list. Colours come from src/dln/onboarding/look.ts; motion from DLN's CSS.
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View, type LayoutChangeEvent, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, interpolateColor, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { KitText } from '../../components/kit/KitText';
import { Tappable } from '../../components/kit/Tappable';
import { Glyph, type IconName } from '../../components/kit/icons';
import { haptic } from '../../lib/haptics';
import { buildTheme, useTheme, type Theme } from '../../theme/core';
import { motion, useMotionEnabled } from '../../theme/motion';
import { size } from '../../theme/tokens';
import { ONB_MOTION, ONB_SIZE, onbLook, type OnbLook } from '../../dln/onboarding/look';

/** CSS "ease" and "ease-out", as DLN's onboarding rules use them. */
const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);
const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);
const PRESS = 0.985;

/**
 * DLN's onboarding is not themed: always cream and green, whatever the person's theme or dark mode
 * (Volcano only swaps in its orange). This gives the kit parts inside (text, switch) those colours,
 * while keeping the person's text size and language font.
 */
export function onbTheme(outer: Theme): { theme: Theme; look: OnbLook } {
  const look = onbLook(outer.name);
  const light = buildTheme({ name: outer.name === 'volcano' ? 'volcano' : 'forest', dark: false });
  const colors = { ...light.colors, text: look.ink, text2: look.sub, text3: look.sub, accent: look.accent, onAccent: look.onAccent, surface: look.field, knob: look.field, primary: look.primary, onPrimary: look.onPrimary };
  return { look, theme: { ...outer, dark: false, colors, shadow: light.shadow } };
}

export function useLook(): OnbLook {
  return onbLook(useTheme().name);
}

/** The cream gradient behind everything (#fefae0 to #eef2dc, top to bottom). */
export function OnbBackground() {
  const look = useLook();
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" accessible={false} importantForAccessibility="no-hide-descendants">
      <Defs>
        <LinearGradient id="onbBg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={look.bgTop} />
          <Stop offset="1" stopColor={look.bgBottom} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#onbBg)" />
    </Svg>
  );
}

/** Each step slides up 14 px and fades in over 280 ms (DLN onbIn). Still when motion is off. */
export function StepIn({ children }: { children: ReactNode }) {
  const animate = useMotionEnabled();
  const t = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (animate) t.set(withTiming(1, { duration: ONB_MOTION.bodyIn, easing: EASE_OUT }));
    else t.set(1);
  }, [animate, t]);
  const style = useAnimatedStyle(() => ({ opacity: t.get(), transform: [{ translateY: (1 - t.get()) * ONB_MOTION.bodyRise }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function Dot({ state }: { state: 'on' | 'done' | '' }) {
  const look = useLook();
  const animate = useMotionEnabled();
  const on = useSharedValue(state === 'on' ? 1 : 0);
  useEffect(() => {
    const v = state === 'on' ? 1 : 0;
    on.set(animate ? withTiming(v, { duration: ONB_MOTION.dots, easing: EASE }) : v);
  }, [animate, on, state]);
  const base = state === 'done' ? look.done : look.dotRest;
  const accent = look.accent;
  const style = useAnimatedStyle(() => ({
    width: ONB_SIZE.dot + on.get() * (ONB_SIZE.dotOn - ONB_SIZE.dot),
    backgroundColor: interpolateColor(on.get(), [0, 1], [base, accent]),
  }));
  return <Animated.View style={[styles.dot, { borderRadius: ONB_SIZE.dot / 2 }, style]} />;
}

/** Progress dots: the current one is a 26 px bar, done ones light green. Read out as "Step 3 of 10". */
export function Dots({ states, label }: { states: ('on' | 'done' | '')[]; label: string }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={styles.dots}>
      {states.map((s, i) => (
        <Dot key={i} state={s} />
      ))}
    </View>
  );
}

/** Back, Skip, Skip all, Not now: plain text links, 44 tall. Hidden ones keep their place (DLN: visibility hidden). */
export function OnbLink({ label, onPress, hidden, testID }: { label: string; onPress: () => void; hidden?: boolean; testID?: string }) {
  if (hidden) return <View style={styles.linkSpace} />;
  return (
    <Tappable testID={testID} label={label} onPress={onPress} pressScale={PRESS} style={styles.link}>
      <KitText role="bodySemi" tone="text2">{label}</KitText>
    </Tappable>
  );
}

/** The big main button: 56 tall, 20 corners, dark green (Volcano orange), soft shadow; fades when off. */
export function OnbPrimary({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  const look = useLook();
  return (
    <Tappable testID={testID} label={label} onPress={onPress} disabled={disabled} pressScale={PRESS} hapticKind="tap" style={[styles.primary, { backgroundColor: look.primary, borderRadius: ONB_SIZE.radiusButton }, disabled ? null : { boxShadow: look.primaryShadow }]}>
      <KitText size="subhead" role="bodyBold" style={{ color: look.onPrimary }} align="center">{label}</KitText>
    </Tappable>
  );
}

/** Title (31 px display, DLN .onb-h) and the line under it (.onb-p). */
export function StepHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={styles.head}>
      <KitText header size="heading" role="displayBold">{title}</KitText>
      {sub ? <KitText tone="text2">{sub}</KitText> : null}
    </View>
  );
}

/** A choice chip: 60 tall, white with a soft outline; picked = dark green with cream text and a check. */
export function OnbChip({ on, icon, title, sub, onPress, radio, testID }: { on: boolean; icon: IconName; title: string; sub?: string; onPress: () => void; radio?: boolean; testID?: string }) {
  const look = useLook();
  const animate = useMotionEnabled();
  const t = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    t.set(animate ? withTiming(on ? 1 : 0, { duration: motion.base - 20, easing: EASE }) : on ? 1 : 0);
  }, [animate, on, t]);
  const field = look.field;
  const accent = look.accent;
  const line = look.chipLine;
  const fill = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(t.get(), [0, 1], [field, accent]), borderColor: interpolateColor(t.get(), [0, 1], [line, accent]) }));
  const ink = on ? look.onAccent : look.ink;
  return (
    <Tappable testID={testID} label={sub ? `${title}, ${sub}` : title} role={radio ? 'radio' : 'checkbox'} state={radio ? { selected: on } : { checked: on }} onPress={onPress} hapticKind="tick" pressScale={PRESS}>
      <Animated.View style={[styles.chip, { borderRadius: ONB_SIZE.radiusField }, fill]}>
        <View style={styles.chipIcon}><Glyph name={icon} size={size.iconLg} color={ink} weight={on ? 'fill' : 'regular'} /></View>
        <View style={styles.grow}>
          <KitText role="bodySemi" style={{ color: ink }}>{title}</KitText>
          {sub ? <KitText size="label" style={{ color: ink, opacity: on ? 0.85 : 0.7 }}>{sub}</KitText> : null}
        </View>
        {on ? <Glyph name="check" size={size.iconSm} color={ink} weight="fill" /> : null}
      </Animated.View>
    </Tappable>
  );
}

/** A white card with a small heading (DLN .onb-card). */
export function OnbCard({ title, children, style }: { title?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const look = useLook();
  return (
    <View style={[styles.card, { backgroundColor: look.field, borderColor: look.cardLine, borderRadius: ONB_SIZE.radiusButton }, style]}>
      {title ? <KitText size="label" role="bodyBold" tone="text2" style={styles.cardTitle}>{title}</KitText> : null}
      {children}
    </View>
  );
}

/** A row inside a card: text on the left, a control on the right (DLN .onb-row). */
export function OnbRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

/** Text box (58 tall, 2 px outline that turns green on focus) and the bigger text area. */
export function OnbInput({ multiline, ...rest }: TextInputProps) {
  const look = useLook();
  const theme = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <TextInput
      {...rest}
      multiline={multiline}
      placeholderTextColor={look.sub}
      onFocus={(e) => { setFocus(true); rest.onFocus?.(e); }}
      onBlur={(e) => { setFocus(false); rest.onBlur?.(e); }}
      style={[
        multiline ? styles.area : styles.input,
        theme.text(multiline ? 'body' : 'title'),
        { color: look.ink, backgroundColor: look.field, borderColor: focus ? look.accent : look.fieldLine, borderRadius: ONB_SIZE.radiusField },
      ]}
    />
  );
}

/** DLN's body slider: a big number with its unit, then a 10 px track and a 36 px thumb with a cream ring. */
export function OnbSlider({ label, unit, value, min, max, onChange, testID }: { label: string; unit: string; value: number; min: number; max: number; onChange: (v: number) => void; testID?: string }) {
  const look = useLook();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => { x.set(width ? ((value - min) / (max - min)) * width : 0); }, [max, min, value, width, x]);
  const pick = (px: number) => {
    const ratio = width > 0 ? Math.max(0, Math.min(1, px / width)) : 0;
    const v = Math.round(min + ratio * (max - min));
    if (v !== value) { haptic.tick(); onChange(v); }
  };
  const pan = Gesture.Pan().minDistance(0).onBegin((e) => { runOnJS(pick)(e.x); }).onUpdate((e) => { runOnJS(pick)(e.x); });
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() - ONB_SIZE.thumb / 2 }] }));
  const set = (v: number) => { const n = Math.max(min, Math.min(max, v)); if (n !== value) { haptic.tick(); onChange(n); } };
  return (
    <View>
      <View style={styles.big} accessible={false} importantForAccessibility="no-hide-descendants">
        <KitText size="hero" role="displayBold" tabular align="center">{String(value)}</KitText>
        <KitText size="subhead" role="bodySemi" style={styles.unit}>{unit}</KitText>
      </View>
      <GestureDetector gesture={pan}>
        <View
          testID={testID}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min, max, now: value, text: `${value} ${unit}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
          onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
          style={styles.hit}
        >
          <View style={[styles.track, { backgroundColor: look.track, borderRadius: ONB_SIZE.track / 2 }]} />
          <Animated.View style={[styles.thumb, { backgroundColor: look.accent, borderColor: look.thumbRing, borderRadius: ONB_SIZE.thumb / 2, boxShadow: look.thumbShadow }, thumb]} />
        </View>
      </GestureDetector>
    </View>
  );
}

/** A 44 px round - or + button for the water stepper. */
export function RoundButton({ icon, label, onPress, disabled, testID }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  const look = useLook();
  return (
    <Tappable testID={testID} label={label} onPress={onPress} disabled={disabled} hapticKind="tick" style={[styles.round, { borderColor: look.fieldLine, borderRadius: size.tap / 2 }]}>
      <Glyph name={icon} size={size.iconMd} color={look.ink} weight="fill" />
    </Tappable>
  );
}

type RankItem = { id: string; label: string };

/**
 * DLN's rank list: drag the grip to move a goal; the others slide out of the way. Each row also has
 * Move up / Move down for screen readers, and is read as "Number 1: Drink more water".
 */
export function RankList({ items, onMove, itemLabel, gripLabel, upLabel, downLabel }: { items: RankItem[]; onMove: (from: number, to: number) => void; itemLabel: (n: number, label: string) => string; gripLabel: string; upLabel: string; downLabel: string }) {
  const [rowH, setRowH] = useState<number>(ONB_SIZE.rankRow);
  const [active, setActive] = useState(-1);
  const from = useSharedValue(-1);
  const over = useSharedValue(-1);
  const dy = useSharedValue(0);
  const step = rowH + ONB_SIZE.rankGap;
  const finish = (a: number, b: number) => {
    setActive(-1);
    if (a !== b) { haptic.tick(); onMove(a, b); }
  };
  return (
    <View style={styles.rank}>
      {items.map((it, i) => (
        <RankRow key={it.id} index={i} count={items.length} item={it} step={step} from={from} over={over} dy={dy} lifted={active === i} onLift={setActive} onDrop={finish} onMeasure={(h) => { if (h > rowH) setRowH(h); }} label={itemLabel(i + 1, it.label)} gripLabel={gripLabel} upLabel={upLabel} downLabel={downLabel} onMove={onMove} />
      ))}
    </View>
  );
}

type Shared = ReturnType<typeof useSharedValue<number>>;

function RankRow({ index, count, item, step, from, over, dy, lifted, onLift, onDrop, onMeasure, label, gripLabel, upLabel, downLabel, onMove }: { index: number; count: number; item: RankItem; step: number; from: Shared; over: Shared; dy: Shared; lifted: boolean; onLift: (i: number) => void; onDrop: (a: number, b: number) => void; onMeasure: (h: number) => void; label: string; gripLabel: string; upLabel: string; downLabel: string; onMove: (a: number, b: number) => void }) {
  const look = useLook();
  const animate = useMotionEnabled();
  const pan = Gesture.Pan()
    .minDistance(0)
    .onStart(() => {
      from.set(index);
      over.set(index);
      dy.set(0);
      runOnJS(onLift)(index);
    })
    .onUpdate((e) => {
      dy.set(e.translationY);
      over.set(Math.max(0, Math.min(count - 1, index + Math.round(e.translationY / step))));
    })
    .onFinalize(() => {
      if (from.get() !== index) return;
      const to = over.get();
      from.set(-1);
      over.set(-1);
      dy.set(0);
      runOnJS(onDrop)(index, to);
    });
  const style = useAnimatedStyle(() => {
    const f = from.get();
    if (f === index) return { transform: [{ translateY: dy.get() }, { scale: 1.03 }], zIndex: 3 };
    if (f < 0) return { transform: [{ translateY: 0 }, { scale: 1 }], zIndex: 0 };
    const o = over.get();
    const shift = f < index && index <= o ? -step : o <= index && index < f ? step : 0;
    return { transform: [{ translateY: animate ? withTiming(shift, { duration: motion.fast + 30, easing: EASE }) : shift }, { scale: 1 }], zIndex: 0 };
  });
  return (
    <Animated.View
      onLayout={(e: LayoutChangeEvent) => onMeasure(e.nativeEvent.layout.height)}
      accessible
      accessibilityLabel={label}
      accessibilityActions={[...(index > 0 ? [{ name: 'up', label: upLabel }] : []), ...(index < count - 1 ? [{ name: 'down', label: downLabel }] : [])]}
      onAccessibilityAction={(e) => onMove(index, index + (e.nativeEvent.actionName === 'up' ? -1 : 1))}
      style={[styles.rankRow, { backgroundColor: look.field, borderColor: lifted ? look.accent : look.cardLine, borderRadius: ONB_SIZE.radiusField }, lifted ? { boxShadow: look.dragShadow } : null, style]}
    >
      <View style={[styles.rankNum, { backgroundColor: look.accent, borderRadius: ONB_SIZE.rankNum / 2 }]}>
        <KitText size="caption" role="bodyBold" style={{ color: look.onAccent }}>{String(index + 1)}</KitText>
      </View>
      <KitText role="bodySemi" style={styles.grow}>{item.label}</KitText>
      <GestureDetector gesture={pan}>
        <View style={styles.grip} accessibilityLabel={gripLabel} importantForAccessibility="no">
          <Glyph name="list" size={size.iconMd} color={look.sub} />
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  head: { gap: 8, marginBottom: 20 },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: size.tap },
  dot: { height: ONB_SIZE.dot },
  link: { minHeight: size.tap, minWidth: size.tap, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  linkSpace: { minHeight: size.tap, minWidth: size.tap },
  primary: { flex: 1, minHeight: ONB_SIZE.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: ONB_SIZE.chip, paddingVertical: 8, paddingHorizontal: 16, borderWidth: ONB_SIZE.border },
  chipIcon: { width: ONB_SIZE.chipIcon, alignItems: 'center' },
  cardTitle: { textTransform: 'uppercase', marginBottom: 4 },
  card: { paddingVertical: 12, paddingHorizontal: 16, borderWidth: ONB_SIZE.border, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: ONB_SIZE.row, flexWrap: 'wrap' },
  input: { minHeight: ONB_SIZE.input, paddingHorizontal: 16, borderWidth: ONB_SIZE.border },
  area: { minHeight: ONB_SIZE.textArea, paddingVertical: 12, paddingHorizontal: 16, borderWidth: ONB_SIZE.border, textAlignVertical: 'top' },
  big: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4, marginTop: 8, marginBottom: 4 },
  unit: { opacity: 0.6 },
  hit: { height: size.tap, justifyContent: 'center', marginTop: 4, marginBottom: 20 },
  track: { height: ONB_SIZE.track },
  thumb: { position: 'absolute', left: 0, width: ONB_SIZE.thumb, height: ONB_SIZE.thumb, borderWidth: ONB_SIZE.thumbRing },
  round: { width: size.tap, height: size.tap, alignItems: 'center', justifyContent: 'center', borderWidth: ONB_SIZE.border },
  rank: { gap: ONB_SIZE.rankGap },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: ONB_SIZE.rankRow, paddingLeft: 16, paddingRight: 8, borderWidth: ONB_SIZE.border },
  rankNum: { width: ONB_SIZE.rankNum, height: ONB_SIZE.rankNum, alignItems: 'center', justifyContent: 'center' },
  grip: { width: ONB_SIZE.grip, height: ONB_SIZE.grip, alignItems: 'center', justifyContent: 'center' },
});
