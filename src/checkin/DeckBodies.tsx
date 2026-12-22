// The body of each check-in card, drawn like Daily Log Next's (.ck-faces, .ck-batt, .ck-step, .ck-sw, .ck-opts,
// .ck-meals, .ck-chips, .ck-seg, .ck-rems, .ck-add). Answers go up through `set` (store) and `pick` (one tap,
// then the card moves on by itself).
import { useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { Glyph, KitText, Tappable, type IconName } from '../components/kit';
import { C } from '../dln/design/jsPalette';
import { addFood, addTomorrow, nudgeMeal, setQty, stepBy, toggleFood, toggleMed, toggleSignal, type Signals } from '../dln/checkins/answers';
import { useTheme } from '../theme/core';
import { size } from '../theme/tokens';
import { clockText } from '../welcome/rules';
import { dayMinutes, mealsOf, nowDayMinutes, type MealTimes, type Routine } from '../logic/checkinSlots';
import { hm } from '../dln/checkins/time';
import { BATT_COLS, MEAL_ICON, MEALS3, MEALTIME_KEYS, MEALTIME_OPTS, QTY, SIGS, URINE_COLS, type DeckCard, type FoodAnswer, type Meal3, type MedsAnswer } from './deck';
import { Drop, Face } from './deckArt';
import { Lift } from './Lift';

/** The faces Daily Log Next draws 48 wide. */
const FACE = 48;
const STEP = 56;
const ICON_BOX = 36;
const TIME_W = 72;
const INPUT_TIME_W = 112;
const DROPS = 8;
const DROP_MAX = 40;
const DROP_GAP = 4;
const DROP_SLOP = { left: 4, right: 4, top: 0, bottom: 0 };

export type BodyProps = {
  c: DeckCard;
  a: unknown;
  routine: Routine;
  foods: Record<Meal3, string[]>;
  meds: string[];
  reminders: { id: string; title: string; time: string }[];
  now: Date;
  set: (v: unknown) => void;
  pick: (v: number) => void;
  /** a medicine reminder or a to-do for tomorrow, saved at once (as Daily Log Next does) */
  addReminder: (name: string, time: string) => void;
  addTodo: (title: string) => void;
};

/** .ck-chip: a pill, accent when on. */
export function DeckChip({ label, on, icon, small, onPress, testID }: { label: string; on: boolean; icon?: IconName; small?: string; onPress: () => void; testID?: string }) {
  const { colors, radius } = useTheme();
  return (
    <Tappable label={small ? `${label} ${small}` : label} role="button" state={{ selected: on }} hapticKind="tick" onPress={onPress} testID={testID} style={[styles.chip, { borderRadius: radius.pill, borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : colors.surface }]}>
      {icon ? <Glyph name={icon} size={size.iconSm} color={on ? colors.onAccent : colors.text} /> : null}
      <KitText size="label" role="bodySemi" tone={on ? 'onAccent' : 'text'}>{label}</KitText>
      {small ? <KitText size="caption" role="bodySemi" tone={on ? 'onAccent' : 'text3'}>{small}</KitText> : null}
    </Tappable>
  );
}

function Chips({ children, center }: { children: ReactNode; center?: boolean }) {
  return <View style={[styles.chips, center ? styles.center : null]}>{children}</View>;
}

function Lab({ children }: { children: string }) {
  return (
    <View style={styles.lab}>
      <KitText size="caption" role="bodyBold" tone="text3">{children}</KitText>
    </View>
  );
}

/** A time field: the time in bold, opening the system clock picker. */
function TimeField({ value, label, onValue, width, testID }: { value: string; label: string; onValue: (v: string) => void; width: number; testID?: string }) {
  const { colors, radius } = useTheme();
  const [open, setOpen] = useState(false);
  const [h, m] = value.split(':').map(Number);
  const d = new Date();
  d.setHours(h || 0, m || 0, 0, 0);
  return (
    <>
      <Tappable label={`${label} ${clockText(value)}`} onPress={() => setOpen(true)} testID={testID} style={[styles.timeField, { width, borderRadius: radius.md, borderColor: colors.line, backgroundColor: colors.surface }]}>
        <KitText role="bodyBold" tabular align="center">{clockText(value)}</KitText>
      </Tappable>
      {open ? (
        <DateTimePicker
          value={d}
          mode="time"
          is24Hour
          onChange={(e, picked) => {
            setOpen(false);
            if (e.type === 'set' && picked) onValue(`${String(picked.getHours()).padStart(2, '0')}:${String(picked.getMinutes()).padStart(2, '0')}`);
          }}
        />
      ) : null}
    </>
  );
}

/** .ck-add: a text box and an Add button. */
function AddRow({ placeholder, label, addLabel, max, onAdd, children, testID }: { placeholder: string; label: string; addLabel: string; max: number; onAdd: (v: string) => void; children?: ReactNode; testID?: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { colors, radius } = theme;
  const [text, setText] = useState('');
  const submit = () => {
    const v = text.trim();
    if (!v) return;
    onAdd(v);
    setText('');
  };
  // With a second field (the medicine's time) the name gets a row of its own: on a 360 wide phone the three side by
  // side left the name box about 100 wide, too narrow for its own hint.
  const input = (
    <TextInput
      value={text}
      onChangeText={setText}
      onSubmitEditing={submit}
      placeholder={placeholder}
      placeholderTextColor={colors.text3}
      accessibilityLabel={label}
      maxLength={max}
      returnKeyType="done"
      autoComplete="off"
      testID={testID}
      style={[theme.text('body', 'body'), styles.input, { borderRadius: radius.md, borderColor: colors.line, backgroundColor: colors.surface, color: colors.text }]}
    />
  );
  const add = (
    <Tappable label={addLabel} onPress={submit} hapticKind="press" testID={testID ? `${testID}-add` : undefined} style={[styles.addBtn, { borderRadius: radius.pill, backgroundColor: colors.accent }]}>
      <KitText size="label" role="bodyBold" tone="onAccent">{t('checkin.deck.food.add')}</KitText>
    </Tappable>
  );
  if (!children) {
    return (
      <View style={styles.add}>
        {input}
        {add}
      </View>
    );
  }
  return (
    <View style={styles.addCol}>
      <View style={styles.addName}>{input}</View>
      <View style={styles.addTwo}>
        {children}
        {add}
      </View>
    </View>
  );
}

function Faces({ a, pick }: { a: unknown; pick: (v: number) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const labels = t('checkin.deck.face', { returnObjects: true }) as string[];
  return (
    <View style={styles.faces} accessibilityRole="radiogroup">
      {[0, 1, 2, 3, 4].map((i) => {
        const on = a === i;
        return (
          <Tappable key={i} label={labels[i]} role="radio" state={{ checked: on }} hapticKind="none" onPress={() => pick(i)} testID={`deck-face-${i}`} style={[styles.face, { borderRadius: radius.md, backgroundColor: on ? colors.surface2 : 'transparent' }]}>
            <Lift on={on} kind="face">
              <Face m={i} size={FACE} line={colors.text} />
            </Lift>
            <KitText size="caption" role="bodySemi" tone={on ? 'text' : 'text2'} align="center">{labels[i]}</KitText>
          </Tappable>
        );
      })}
    </View>
  );
}

function Battery({ a, pick }: { a: unknown; pick: (v: number) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const lv = typeof a === 'number' ? a : -1;
  const names = t('checkin.deck.batt.levels', { returnObjects: true }) as string[];
  return (
    <>
      <View style={styles.battRow}>
        <View style={[styles.battBody, { borderRadius: radius.md, borderColor: colors.text }]} accessibilityRole="radiogroup" accessibilityLabel={t('checkin.deck.batt.label')}>
          {BATT_COLS.map((col, i) => (
            <Tappable key={col} label={names[i]} role="radio" state={{ checked: lv === i }} hapticKind="none" onPress={() => pick(i)} testID={`deck-batt-${i}`} style={[styles.cell, { borderRadius: radius.sm, backgroundColor: i <= lv ? C[BATT_COLS[lv]] : colors.surface2 }]}>
              <View />
            </Tappable>
          ))}
          <View style={[styles.nub, { backgroundColor: colors.text, borderTopRightRadius: radius.sm, borderBottomRightRadius: radius.sm }]} />
        </View>
      </View>
      <View style={styles.battLabels}>
        <KitText size="label" tone="text2">{t('checkin.deck.batt.low')}</KitText>
        <KitText role="bodyBold">{lv >= 0 ? names[lv] : ''}</KitText>
        <KitText size="label" tone="text2">{t('checkin.deck.batt.high')}</KitText>
      </View>
    </>
  );
}

function Stepper({ a, set }: { a: unknown; set: (v: unknown) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const n = typeof a === 'number' ? a : 0;
  const round = [styles.stepBtn, { borderRadius: radius.pill, borderColor: colors.line, backgroundColor: colors.surface }];
  return (
    <>
      <View style={styles.step}>
        <Tappable label={t('checkin.deck.step.less')} onPress={() => set(stepBy(a, -1))} hapticKind="tick" testID="deck-step-less" style={round}>
          <Glyph name="minus" size={size.iconMd} color={colors.text} />
        </Tappable>
        <View style={styles.stepOut} accessibilityLiveRegion="polite">
          <KitText size="hero" role="display" tabular align="center">{n >= 5 ? '5+' : String(n)}</KitText>
        </View>
        <Tappable label={t('checkin.deck.step.more')} onPress={() => set(stepBy(a, 1))} hapticKind="tick" testID="deck-step-more" style={round}>
          <Glyph name="plus" size={size.iconMd} color={colors.text} />
        </Tappable>
      </View>
      <Chips center>
        {[0, 1, 2, 3, 4, 5].map((v) => (
          <DeckChip key={v} label={v === 0 ? t('checkin.deck.step.zero') : v === 5 ? '5+' : String(v)} on={n === v} onPress={() => set(v)} testID={`deck-step-${v}`} />
        ))}
      </Chips>
    </>
  );
}

function Swatch({ a, pick }: { a: unknown; pick: (v: number) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [w, setW] = useState(0);
  const u = typeof a === 'number' ? a : null;
  const names = t('checkin.deck.urine.names', { returnObjects: true }) as string[];
  // DLN .ck-sw: eight columns with 4 between them, inside the card's text width, each drop filling its column. A column
  // is about 37 wide on a phone, so each tap area reaches 4 more each side (hitSlop) to make the 44 a finger needs.
  const cell = w ? (w - DROP_GAP * (DROPS - 1)) / DROPS : 0;
  const drop = Math.min(cell, DROP_MAX);
  return (
    <>
      <View style={styles.drops} accessibilityRole="radiogroup" onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {URINE_COLS.map((col, i) => (
          <Tappable key={col} label={names[i]} role="radio" state={{ checked: u === i }} hapticKind="none" onPress={() => pick(i)} testID={`deck-drop-${i}`} style={[styles.drop, { width: cell }]} hitSlop={DROP_SLOP}>
            <Lift on={u === i} kind="drop">{cell ? <Drop color={C[col]} width={drop} /> : null}</Lift>
            <View style={[styles.dropDot, { borderRadius: radius.pill, backgroundColor: u === i ? colors.text : 'transparent' }]} />
          </Tappable>
        ))}
      </View>
      <View style={styles.scale}>
        <KitText size="caption" tone="text2">{t('checkin.deck.urine.clear')}</KitText>
        <KitText size="caption" tone="text2">{t('checkin.deck.urine.dark')}</KitText>
      </View>
      <View style={[styles.note, { borderRadius: radius.md, backgroundColor: colors.surface2 }]} accessibilityLiveRegion="polite">
        <KitText size="label">
          {u != null ? (
            <>
              <KitText size="label" role="bodyBold">{`${names[u]}.`}</KitText>
              {` ${t(`checkin.deck.urine.tip.${u}`)}`}
            </>
          ) : (
            t('checkin.deck.urine.pick')
          )}
        </KitText>
      </View>
    </>
  );
}

function Choice({ c, a, pick }: { c: DeckCard; a: unknown; pick: (v: number) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.opts} accessibilityRole="radiogroup">
      {(c.o ?? []).map(([label, small, icon], i) => {
        const on = a === i;
        return (
          <Tappable key={label} label={t(`checkin.deck.opt.${label}`)} role="radio" state={{ checked: on }} hapticKind="none" onPress={() => pick(i)} testID={`deck-opt-${i}`} style={[styles.opt, { borderRadius: radius.md, borderColor: colors.line, backgroundColor: colors.surface }]}>
            {icon ? (
              <View style={[styles.iconBox, { borderRadius: radius.sm, backgroundColor: colors.accentSoft }]}>
                <Glyph name={icon} size={size.iconSm} color={colors.accent} />
              </View>
            ) : null}
            <View style={styles.grow}>
              <KitText role="bodySemi">{t(`checkin.deck.opt.${label}`)}</KitText>
              {small ? <KitText size="label" role="bodyMedium" tone="text2">{t(`checkin.deck.opt.${small}`)}</KitText> : null}
            </View>
            {on ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.optRing, { borderRadius: radius.md, borderColor: colors.accent }]} /> : null}
          </Tappable>
        );
      })}
    </View>
  );
}

function Meals({ a, routine, set }: { a: unknown; routine: Routine; set: (v: unknown) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const v = (a as MealTimes | undefined) ?? mealsOf(routine);
  const settings = { mealTimes: mealsOf(routine) } as Parameters<typeof nudgeMeal>[1];
  const nudge = [styles.nudge, { borderRadius: radius.md, backgroundColor: colors.surface }];
  return (
    <View style={styles.meals}>
      {MEALS3.map((k) => (
        <View key={k} style={[styles.meal, { borderRadius: radius.md, backgroundColor: colors.surface2 }]}>
          <View style={[styles.iconBox, { borderRadius: radius.sm, backgroundColor: colors.accentSoft }]}>
            <Glyph name={MEAL_ICON[k]} size={size.iconSm} color={colors.accent} />
          </View>
          <View style={styles.grow}>
            <KitText role="bodyBold">{t(`checkin.deck.meal.${k}`)}</KitText>
          </View>
          <Tappable label={t('checkin.deck.meal.earlier')} onPress={() => set(nudgeMeal(a ?? v, settings, k, -15))} hapticKind="tick" testID={`deck-meal-${k}-less`} style={nudge}>
            <KitText size="label" role="bodyBold" tone="text2">-15</KitText>
          </Tappable>
          <TimeField value={v[k]} label={t(`checkin.deck.meal.time_${k}`)} width={TIME_W} testID={`deck-meal-${k}`} onValue={(val) => set({ ...v, [k]: val })} />
          <Tappable label={t('checkin.deck.meal.later')} onPress={() => set(nudgeMeal(a ?? v, settings, k, 15))} hapticKind="tick" testID={`deck-meal-${k}-more`} style={nudge}>
            <KitText size="label" role="bodyBold" tone="text2">+15</KitText>
          </Tappable>
        </View>
      ))}
    </View>
  );
}

function MealTime({ c, a, routine, pick }: { c: DeckCard; a: unknown; routine: Routine; pick: (v: number) => void }) {
  const { t } = useTranslation();
  const t0 = mealsOf(routine)[c.meal ?? 'breakfast'];
  return (
    <Chips>
      {MEALTIME_OPTS.map((x, i) => (
        <DeckChip key={MEALTIME_KEYS[i]} label={t(`checkin.deck.mealtime.${MEALTIME_KEYS[i]}`)} small={typeof x === 'number' ? clockText(hm((dayMinutes(t0) ?? 0) + x)) : undefined} on={a === i} onPress={() => pick(i)} testID={`deck-mealtime-${i}`} />
      ))}
    </Chips>
  );
}

function Food({ c, a, foods, set }: { c: DeckCard; a: unknown; foods: Record<Meal3, string[]>; set: (v: unknown) => void }) {
  const { t } = useTranslation();
  const { colors, radius, shadow } = useTheme();
  const f = (a as FoodAnswer | undefined) ?? { items: [], qty: 'normal' };
  const list = foods[c.meal ?? 'breakfast'].slice();
  f.items.forEach((x) => {
    if (!list.includes(x)) list.push(x);
  });
  return (
    <>
      <Chips>
        {list.map((x) => (
          <DeckChip key={x} label={x} on={f.items.includes(x)} onPress={() => set(toggleFood(a, x))} testID={`deck-food-${x}`} />
        ))}
      </Chips>
      <AddRow placeholder={t('checkin.deck.food.other')} label={t('checkin.deck.food.otherLabel')} addLabel={t('checkin.deck.food.add')} max={40} testID="deck-food-other" onAdd={(v) => { const r = addFood(a, v); if (r) set(r); }} />
      <Lab>{t('checkin.deck.food.howMuch')}</Lab>
      <View style={[styles.seg, { borderRadius: radius.md, backgroundColor: colors.surface2 }]} accessibilityRole="radiogroup">
        {QTY.map((q) => {
          const on = f.qty === q;
          return (
            <Tappable key={q} label={t(`checkin.deck.food.qty.${q}`)} role="radio" state={{ checked: on }} hapticKind="tick" onPress={() => set(setQty(a, q))} testID={`deck-qty-${q}`} style={[styles.segBtn, { borderRadius: radius.sm, backgroundColor: on ? colors.surface : 'transparent' }, on ? shadow(1) : null]}>
              <KitText size="label" role="bodySemi" tone={on ? 'text' : 'text2'} align="center">{t(`checkin.deck.food.qty.${q}`)}</KitText>
            </Tappable>
          );
        })}
      </View>
    </>
  );
}

function SignalsBody({ a, set }: { a: unknown; set: (v: unknown) => void }) {
  const { t } = useTranslation();
  const s = (a as Signals | undefined) ?? {};
  return (
    <Chips>
      {SIGS.map(([kind, , icon]) => (
        <DeckChip key={kind} label={t(`checkin.deck.sig.${kind}`)} icon={icon} on={!!s[kind]} onPress={() => set(toggleSignal(a, kind))} testID={`deck-sig-${kind}`} />
      ))}
      <DeckChip label={t('checkin.deck.sig.fine')} icon="check" on={!!s.fine} onPress={() => set(toggleSignal(a, 'fine'))} testID="deck-sig-fine" />
    </Chips>
  );
}

function Row({ children }: { children: ReactNode }) {
  const { colors, radius } = useTheme();
  return <View style={[styles.rem, { borderRadius: radius.md, backgroundColor: colors.surface2 }]}>{children}</View>;
}

function Meds({ a, meds, reminders, now, set, addReminder }: Pick<BodyProps, 'a' | 'meds' | 'reminders' | 'now' | 'set' | 'addReminder'>) {
  const { t } = useTranslation();
  const md = (a as MedsAnswer | undefined) ?? { took: [] };
  const [time, setTime] = useState('09:00');
  const nm = nowDayMinutes(now);
  return (
    <>
      {meds.length ? (
        <Chips>
          {meds.map((x) => {
            const on = md.took.includes(x);
            return <DeckChip key={x} label={x} icon={on ? 'check' : 'pill'} on={on} onPress={() => set(toggleMed(a, x))} testID={`deck-med-${x}`} />;
          })}
        </Chips>
      ) : (
        <KitText size="label" tone="text2">{t('checkin.deck.meds.none')}</KitText>
      )}
      <Lab>{t('checkin.deck.meds.today')}</Lab>
      <View style={styles.rems}>
        {reminders.length ? (
          <>
            {reminders.slice(0, 4).map((r) => (
              <Row key={r.id}>
                <View style={styles.remTime}>
                  <KitText size="label" role="bodyBold" tabular>{clockText(r.time)}</KitText>
                </View>
                <View style={styles.grow}>
                  <KitText size="label">{r.title}</KitText>
                </View>
                {(dayMinutes(r.time) ?? 0) < nm ? <KitText size="caption" tone="text3">{t('checkin.deck.meds.passed')}</KitText> : null}
              </Row>
            ))}
            {reminders.length > 4 ? (
              <Row>
                <KitText size="label">{t('checkin.deck.meds.more', { count: reminders.length - 4 })}</KitText>
              </Row>
            ) : null}
          </>
        ) : (
          <Row>
            <KitText size="label">{t('checkin.deck.meds.noRems')}</KitText>
          </Row>
        )}
      </View>
      <AddRow placeholder={t('checkin.deck.meds.name')} label={t('checkin.deck.meds.name')} addLabel={t('checkin.deck.meds.addLabel')} max={40} testID="deck-med-name" onAdd={(v) => addReminder(v, time)}>
        <TimeField value={time} label={t('checkin.deck.meds.time')} width={INPUT_TIME_W} onValue={setTime} testID="deck-med-time" />
      </AddRow>
    </>
  );
}

function Tomorrow({ a, set, addTodo }: { a: unknown; set: (v: unknown) => void; addTodo: (title: string) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const tl = (a as string[] | undefined) ?? [];
  return (
    <>
      {tl.length ? (
        <View style={styles.rems}>
          {tl.map((x, i) => (
            <Row key={`${i}-${x}`}>
              <Glyph name="check" size={size.iconSm} color={colors.text} />
              <View style={styles.grow}>
                <KitText size="label">{x}</KitText>
              </View>
            </Row>
          ))}
        </View>
      ) : null}
      <AddRow
        placeholder={t('checkin.deck.tomorrow.placeholder')}
        label={t('checkin.deck.tomorrow.label')}
        addLabel={t('checkin.deck.tomorrow.add')}
        max={80}
        testID="deck-todo"
        onAdd={(v) => {
          const r = addTomorrow(a, v);
          if (!r) return;
          addTodo(r.todo);
          set(r.list);
        }}
      />
    </>
  );
}

export function CardBody(p: BodyProps) {
  const { c, a } = p;
  if (c.t === 'faces') return <Faces a={a} pick={p.pick} />;
  if (c.t === 'battery') return <Battery a={a} pick={p.pick} />;
  if (c.t === 'stepper') return <Stepper a={a} set={p.set} />;
  if (c.t === 'swatch') return <Swatch a={a} pick={p.pick} />;
  if (c.t === 'choice') return <Choice c={c} a={a} pick={p.pick} />;
  if (c.t === 'meals') return <Meals a={a} routine={p.routine} set={p.set} />;
  if (c.t === 'mealtime') return <MealTime c={c} a={a} routine={p.routine} pick={p.pick} />;
  if (c.t === 'food') return <Food c={c} a={a} foods={p.foods} set={p.set} />;
  if (c.t === 'signals') return <SignalsBody a={a} set={p.set} />;
  if (c.t === 'meds') return <Meds {...p} />;
  if (c.t === 'tomorrow') return <Tomorrow a={a} set={p.set} addTodo={p.addTodo} />;
  return null;
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  center: { justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: size.tap, paddingHorizontal: 16, borderWidth: StyleSheet.hairlineWidth * 2 },
  lab: { marginTop: 16, marginBottom: 8 },
  faces: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  face: { flex: 1, minHeight: size.tap, alignItems: 'center', gap: 8, paddingTop: 8, paddingBottom: 4 },
  // DLN .ck-batt-body takes the full width; its nub sits in the card's padding, 10 past the right edge.
  battRow: { flexDirection: 'row', alignItems: 'center' },
  battBody: { flex: 1, flexDirection: 'row', gap: 4, padding: 8, borderWidth: 2.5 },
  cell: { flex: 1, height: STEP, minWidth: size.tap },
  nub: { position: 'absolute', right: -10, top: '50%', width: 6, height: 22, marginTop: -12 },
  battLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  step: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, marginTop: 4, marginBottom: 16 },
  stepBtn: { width: STEP, height: STEP, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth * 2 },
  stepOut: { minWidth: 72 },
  drops: { flexDirection: 'row', gap: DROP_GAP },
  drop: { alignItems: 'center', minHeight: size.tap, minWidth: 0 },
  dropDot: { width: 6, height: 6, marginTop: 4 },
  scale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  note: { marginTop: 12, padding: 12 },
  opts: { gap: 8 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: size.tap, padding: 12, borderWidth: StyleSheet.hairlineWidth * 2 },
  optRing: { borderWidth: 2 },
  iconBox: { width: ICON_BOX, height: ICON_BOX, alignItems: 'center', justifyContent: 'center' },
  meals: { gap: 8 },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingLeft: 12, paddingRight: 8 },
  nudge: { minWidth: size.tap, minHeight: size.tap, alignItems: 'center', justifyContent: 'center' },
  timeField: { minHeight: size.tap, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth * 2 },
  add: { flexDirection: 'row', gap: 8, marginTop: 12 },
  addCol: { gap: 8, marginTop: 12 },
  addName: { flexDirection: 'row' },
  addTwo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: size.tap, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth * 2 },
  addBtn: { minHeight: size.tap, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', gap: 4, padding: 4 },
  segBtn: { flex: 1, minHeight: size.tap, alignItems: 'center', justifyContent: 'center' },
  rems: { gap: 8 },
  rem: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  remTime: { minWidth: 48 },
});
